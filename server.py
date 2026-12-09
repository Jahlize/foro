#!/usr/bin/env python3
"""Servidor de Conexzion Crew.

Sirve los archivos del foro y expone una API mínima para guardar las
publicaciones en `data/posts.json`:

    GET /api/posts    -> { ok, exists, count, posts }
    PUT /api/posts    -> guarda { posts: [...] }
    GET /api/health   -> { ok, posts, storage }

No usa dependencias externas: solo la biblioteca estándar de Python.

Configuración por variables de entorno (útil en un host):

    HOST      interfaz de escucha (por defecto 0.0.0.0)
    PORT      puerto (por defecto 8000; muchos hosts lo definen solos)
    DATA_DIR  carpeta donde guardar posts.json (por defecto ./data)

También se puede pasar el puerto como primer argumento:
`python3 server.py 8000`.
"""

from __future__ import annotations

import json
import os
import signal
import sys
import tempfile
import threading
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get("DATA_DIR", ROOT / "data")).expanduser().resolve()
POSTS_FILE = DATA_DIR / "posts.json"
API_PATH = "/api/posts"
HEALTH_PATH = "/api/health"
MAX_BODY_BYTES = 25 * 1024 * 1024
DEFAULT_PORT = 8000
DEFAULT_HOST = "0.0.0.0"
STORE_LOCK = threading.Lock()


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


class PostsStore:
    """Lee y escribe las publicaciones de forma atómica y segura."""

    @staticmethod
    def read() -> tuple[list, bool]:
        with STORE_LOCK:
            if not POSTS_FILE.exists():
                return [], False
            try:
                with POSTS_FILE.open("r", encoding="utf-8") as handle:
                    payload = json.load(handle)
            except (OSError, json.JSONDecodeError) as error:
                raise RuntimeError(f"No se pudo leer {POSTS_FILE.name}: {error}") from error

        posts = payload.get("posts") if isinstance(payload, dict) else payload
        if not isinstance(posts, list):
            raise RuntimeError("El archivo de publicaciones no contiene una lista válida.")
        return posts, True

    @staticmethod
    def write(posts: list) -> int:
        if not isinstance(posts, list):
            raise ValueError("La carga debe ser una lista de publicaciones.")

        seen: set[str] = set()
        for index, post in enumerate(posts):
            if not isinstance(post, dict):
                raise ValueError(f"La publicación {index + 1} no es un objeto válido.")
            post_id = post.get("id")
            if not isinstance(post_id, str) or not post_id.strip():
                raise ValueError(f"La publicación {index + 1} no tiene un id válido.")
            if post_id in seen:
                raise ValueError(f"El id «{post_id}» está duplicado.")
            seen.add(post_id)

        DATA_DIR.mkdir(parents=True, exist_ok=True)
        payload = {
            "version": 1,
            "savedAt": now_iso(),
            "count": len(posts),
            "posts": posts,
        }

        with STORE_LOCK:
            descriptor, temporary = tempfile.mkstemp(
                prefix=".posts-", suffix=".json", dir=str(DATA_DIR)
            )
            try:
                with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
                    json.dump(payload, handle, ensure_ascii=False, indent=2)
                    handle.flush()
                    os.fsync(handle.fileno())
                os.replace(temporary, POSTS_FILE)
            except Exception:
                try:
                    os.unlink(temporary)
                except OSError:
                    pass
                raise
        return len(posts)


class ForumRequestHandler(SimpleHTTPRequestHandler):
    server_version = "ConexzionCrew/1.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    # ------------------------------------------------------------------
    # Utilidades HTTP
    # ------------------------------------------------------------------
    def end_headers(self) -> None:
        path = urlparse(self.path).path
        if path.startswith("/api/"):
            self.send_header("Cache-Control", "no-store")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, PUT, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
        else:
            # Evita que el navegador reutilice JS/CSS antiguos durante el
            # desarrollo local.
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def send_json(self, status: HTTPStatus, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def api_path(self) -> str:
        return urlparse(self.path).path

    # ------------------------------------------------------------------
    # Rutas HTTP
    # ------------------------------------------------------------------
    def do_OPTIONS(self) -> None:
        if self.api_path() == API_PATH:
            self.send_response(HTTPStatus.NO_CONTENT)
            self.end_headers()
            return
        self.send_error(HTTPStatus.NOT_FOUND)

    def do_GET(self) -> None:
        path = self.api_path()
        if path == API_PATH:
            self.handle_get_posts()
            return
        if path == HEALTH_PATH:
            self.handle_health()
            return
        super().do_GET()

    def do_PUT(self) -> None:
        if self.api_path() == API_PATH:
            self.handle_put_posts()
            return
        self.send_error(HTTPStatus.METHOD_NOT_ALLOWED)

    def handle_get_posts(self) -> None:
        try:
            posts, exists = PostsStore.read()
        except RuntimeError as error:
            self.send_json(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                {"ok": False, "error": str(error)},
            )
            return
        self.send_json(
            HTTPStatus.OK,
            {"ok": True, "exists": exists, "count": len(posts), "posts": posts},
        )

    def handle_health(self) -> None:
        try:
            posts, exists = PostsStore.read()
        except RuntimeError:
            self.send_json(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                {"ok": False, "posts": 0, "exists": False},
            )
            return
        self.send_json(
            HTTPStatus.OK,
            {"ok": True, "posts": len(posts), "exists": exists},
        )

    def handle_put_posts(self) -> None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0

        if length <= 0:
            self.send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "Falta el cuerpo de la petición."},
            )
            return
        if length > MAX_BODY_BYTES:
            self.send_json(
                HTTPStatus.REQUEST_ENTITY_TOO_LARGE,
                {"ok": False, "error": "La carga supera el límite de 25 MB."},
            )
            return

        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self.send_json(
                HTTPStatus.BAD_REQUEST,
                {"ok": False, "error": "El cuerpo no es JSON válido."},
            )
            return

        posts = payload.get("posts") if isinstance(payload, dict) else payload
        try:
            count = PostsStore.write(posts)
        except ValueError as error:
            self.send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": str(error)})
            return
        except OSError as error:
            self.send_json(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                {"ok": False, "error": f"No se pudo escribir en disco: {error}"},
            )
            return

        self.send_json(
            HTTPStatus.OK,
            {"ok": True, "count": count, "savedAt": now_iso()},
        )


def parse_port(value: str) -> int:
    try:
        port = int(value)
    except (TypeError, ValueError):
        print(f"Puerto no válido: {value}", file=sys.stderr)
        raise SystemExit(2)
    if not 1 <= port <= 65535:
        print(f"El puerto debe estar entre 1 y 65535: {value}", file=sys.stderr)
        raise SystemExit(2)
    return port


def main() -> None:
    # Prioridad: argumento de consola > variable PORT > 8000.
    port = DEFAULT_PORT
    if os.environ.get("PORT"):
        port = parse_port(os.environ["PORT"])
    if len(sys.argv) > 1:
        port = parse_port(sys.argv[1])

    host = (os.environ.get("HOST") or DEFAULT_HOST).strip()

    DATA_DIR.mkdir(parents=True, exist_ok=True)

    try:
        server = ThreadingHTTPServer((host, port), ForumRequestHandler)
    except OSError as error:
        print(f"No se pudo abrir {host}:{port}: {error}", file=sys.stderr)
        raise SystemExit(1)

    # En un host (Docker, Render, Railway…) el proceso recibe SIGTERM al
    # reiniciarse. Lo convertimos en un apagado ordenado.
    def request_stop(signum, frame):  # noqa: ARG001
        raise KeyboardInterrupt

    try:
        signal.signal(signal.SIGTERM, request_stop)
    except (AttributeError, ValueError):
        pass

    shown_host = "localhost" if host in ("0.0.0.0", "::") else host
    print("Conexzion Crew · servidor")
    print(f"Escuchando en:  http://{shown_host}:{port}")
    print(f"Publicaciones: {POSTS_FILE}")
    if host == "0.0.0.0":
        print("Acepta conexiones de la red local y de Internet si el puerto está abierto.")
    print("Detén el servidor con Ctrl + C.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
