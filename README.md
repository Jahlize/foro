# Conexzion Crew · Comunidad que conecta

Foro comunitario **Conexzion Crew** en español, construido únicamente con **HTML5, CSS3 y JavaScript vanilla**. No necesita frameworks ni proceso de compilación. Las **publicaciones se guardan en el servidor local** (`data/posts.json`) mediante una API incluida en `server.py`; las cuentas y preferencias se guardan en el navegador con **LocalStorage**.

## Funcionalidades

- Registro e inicio de sesión con validaciones y medidor de seguridad de contraseña.
- Sesión persistente con la opción «Mantener mi sesión en este dispositivo» (LocalStorage) o sesión temporal (sessionStorage).
- Creación, edición y eliminación de publicaciones propias. Las cuentas con rol **Administrador/a** pueden editar y eliminar las publicaciones de cualquier miembro.
- Categorías: General, Noticias, Eventos, Ayuda y colaboración, Preguntas y respuestas, Recomendaciones y Entretenimiento.
- Comentarios y respuestas anidadas, con edición visual, likes y eliminación de comentarios propios.
- Me gusta en publicaciones y comentarios.
- Publicaciones con hasta **4 imágenes** (JPG, PNG, WebP o GIF) y hasta **3 reproductores incrustados** de YouTube, Spotify, Apple Music, SoundCloud y Vimeo.
- Autoguardado de borradores mientras se escribe, con restauración al reabrir o recargar la página y opción para descartarlos.
- Guardado en servidor: cada publicación, comentario, «me gusta» y eliminación se envía a la API de `server.py` y queda registrada en `data/posts.json`. LocalStorage se usa como caché de lectura.
- Guardado verificado con reintento: si la publicación no cabe en la caché local, la app comprime las imágenes y vuelve a intentarlo; si el servidor no responde, mantiene el editor abierto con un aviso claro.
- Búsqueda global, filtros por categoría y orden por recientes o populares.
- Perfiles públicos, edición de perfil, avatar con color o foto propia, imagen de fondo y pestañas de actividad.
- Subida de foto de perfil e imagen de fondo desde el navegador: se recortan, redimensionan y comprimen automáticamente antes de guardarse.
- Notificaciones visuales de nuevos posts de la comunidad, me gusta, comentarios y respuestas, con contador de no leídas y avisos tipo toast.
- Panel de administración de usuarios, visible solo para cuentas con rol **Administrador/a**: permite editar nombre, usuario, correo, biografía, rol y contraseña. La cuenta principal de la demo mantiene sus credenciales protegidas.
- **Radio Conexzion** dentro de **Explorar**: reproductor de emisoras en directo, con la señal oficial **Radio Conexzion Crew** (`https://conexzion.net/cxz/stream`) y emisoras independientes. Incluye cambio de señal, control de volumen, silencio y memoria de la última emisora y volumen usados.
- Enlaces directos a publicaciones (`index.html?post=ID`) y a perfiles (`profile.html?id=ID`).
- Diseño responsive con menú lateral deslizante en móvil, modales accesibles y foco atrapado.
- Datos de demostración precargados en el primer inicio.

## Estructura del proyecto

```text
.
├── index.html          # Página principal: feed, filtros, buscador y modales
├── login.html          # Inicio de sesión
├── register.html       # Creación de cuenta
├── profile.html        # Perfil público y perfil propio editable
├── admin.html          # Administración de usuarios (solo rol Administrador/a)
├── radio.html          # Radio Conexzion: reproductor y selector de emisoras
├── server.py           # Servidor local + API para guardar publicaciones
├── data/
│   └── posts.json      # Publicaciones persistidas en el servidor
├── assets/
│   ├── logo.png        # Logotipo de la comunidad
│   └── favicon.png     # Icono del navegador
├── css/
│   └── style.css       # Sistema de diseño completo y estilos responsive
├── js/
│   ├── app.js          # Utilidades, almacenamiento, cabecera, sidebar, modales y datos demo
│   ├── auth.js         # Registro, login, sesión y protección de páginas privadas
│   ├── posts.js        # Publicaciones, comentarios, likes, búsqueda y perfiles
│   ├── admin.js        # Panel de administración de usuarios
│   └── radio.js        # Reproductor de radio, emisoras y preferencias de escucha
└── README.md
```

## Cómo ejecutarlo en local

### Opción recomendada: servidor local con Python

Desde la carpeta del proyecto:

```bash
python3 server.py 8000
```

Abre el navegador en:

```text
http://localhost:8000/index.html
```

`server.py` sirve los archivos del foro y expone `GET /api/posts` y `PUT /api/posts`. Las publicaciones se guardan en `data/posts.json`, que se crea automáticamente con los datos de demostración la primera vez.

Para detener el servidor, pulsa `Ctrl + C` en la terminal.

> Usar `localhost` es importante porque LocalStorage se guarda por origen. Si abres el proyecto con `file://`, la app no puede escribir en el servidor y mostrará un aviso; en ese caso los cambios quedarían solo en el navegador.

### Otras alternativas

- **VS Code + Live Server**: sirve el frontend, pero no la API de `server.py`; las publicaciones no se guardarán en el servidor.
- **Servidor estático clásico** (`python3 -m http.server 8000`): permite navegar, pero `PUT /api/posts` no existe. La app avisará de que no puede guardar las publicaciones en el servidor.

No hay que instalar paquetes ni ejecutar `npm install`.

## Cuenta de demostración

```text
Correo:     demo@conexzion.local
Contraseña: Demo1234!
Usuario:    @valen
```

La página de inicio de sesión incluye el botón **«Usar esta cuenta»** para rellenar los datos automáticamente. También puedes crear una cuenta nueva desde `register.html`.

## Cuenta de administración

```text
Usuario:    @sanko
Nombre:     Sanko
Correo:     jahlice.selector@gmail.com
Contraseña: Rockshock00123
Rol:        Administrador/a
```

La cuenta se crea automáticamente al cargar la aplicación, incluso si ya existían datos guardados de una versión anterior. Se puede entrar con el correo o con el usuario `sanko`.

Solo las cuentas con rol **Administrador/a** ven el enlace **Administrar usuarios** en el menú de la cuenta. Ese panel permite editar el nombre, el usuario, el correo, la biografía, el rol y la contraseña de cualquier miembro. Por seguridad de la demo, la cuenta principal `@sanko` mantiene bloqueados su nombre, usuario, correo, contraseña y rol; solo su biografía se puede actualizar. La cuenta demo `@valen` es un miembro normal y no tiene acceso al panel.

## Datos y reinicio de la demo

Las publicaciones, comentarios y reacciones viven en el servidor, dentro de `data/posts.json`. El navegador guarda además una caché de lectura y el resto de datos de la demo en LocalStorage:

- `nexo.users.v1`
- `nexo.posts.v1` (caché de las publicaciones del servidor)
- `nexo.notifications.v1`
- `nexo.session.v1`
- `nexo.seed.v1`
- `nexo.migrations.v1`
- `nexo.drafts.v1` (borradores automáticos del compositor)
- `nexo.flash.v1`
- `nexo.radio.v1` (emisora, volumen y silencio de la radio)

Para reiniciar solo el navegador, abre las herramientas de desarrollo (F12), ve a **Application → Local Storage**, elimina las claves que empiezan por `nexo.` y recarga. Se volverán a sembrar usuarios, notificaciones y la caché local.

Para borrar también las publicaciones del servidor, detén el servidor y elimina `data/posts.json`. Al arrancar de nuevo, la primera visita volverá a subir las publicaciones de demostración.

## API de publicaciones

`server.py` expone dos rutas locales:

```text
GET /api/posts   → { ok, exists, count, posts: [...] }
PUT /api/posts   → guarda { posts: [...] } en data/posts.json
```

El frontend envía la lista completa después de cada cambio (crear, editar, eliminar, comentar o reaccionar). Las escrituras se serializan y, si el servidor falla, la caché local se restaura para no mostrar cambios que no se guardaron.

## Notas técnicas

- No se usan React, Angular, Vue ni librerías externas.
- Los iconos son SVG en línea y la tipografía usa la pila del sistema, por lo que funciona sin conexión.
- Las contraseñas se guardan con un hash ligero **solo para fines demostrativos**. No es criptográfico y no debe usarse en producción; una aplicación real validaría las credenciales en un servidor.
- El control de acceso del panel de administración se comprueba en el navegador y sirve para la demo. En una aplicación real, la autorización y la edición de credenciales deben ocurrir en el servidor.
- `server.py` es un servidor de desarrollo local sin autenticación: no lo expongas directamente a internet. La API solo acepta peticiones GET y PUT sobre `/api/posts`, valida que cada publicación tenga un `id` único y escribe el archivo de forma atómica.
- Las cuentas, notificaciones, sesiones, borradores y preferencias de radio siguen viviendo en LocalStorage. Las publicaciones (incluidos comentarios y likes) se guardan en el servidor y se cachean en el navegador para que la lectura sea inmediata.
- Si el servidor no está disponible, la app no simula un guardado correcto: mantiene el editor abierto, revierte la caché y muestra un aviso. Al recargar, las publicaciones se recuperan de `data/posts.json`; si se borra la caché local, el servidor las vuelve a cargar.
- **Radio Conexzion** reproduce audio en directo desde servidores externos (conexzion.net, Radio Paradise y FIP), por lo que necesita conexión a internet. La app no descarga ni guarda la música: solo recuerda en `nexo.radio.v1` la emisora y el volumen elegidos. Si una señal no responde, se muestra un aviso y se puede probar otra emisora.
- Las imágenes del perfil se guardan dentro de LocalStorage como data URLs ya optimizadas (máx. 12 MB por archivo original): foto de perfil en 512 × 512 px y fondo en 1600 × 640 px. Las imágenes de las publicaciones también se redimensionan (lado máximo 1600 px) y se comprimen antes de enviarse; se admiten hasta 4 por publicación. La caché local ronda los 5 MB según el navegador; si se llena, la app reintenta comprimir las imágenes de la publicación y, si todavía no cabe, avisa y mantiene el formulario abierto para probar con imágenes más ligeras.
- Los embeds solo aceptan enlaces de YouTube (incluido `youtu.be` y Shorts), Spotify, Apple Music, SoundCloud y Vimeo. No se inserta HTML del usuario: el reproductor se construye a partir del identificador validado y los iframes usan `loading="lazy"`. Los reproductores cargan contenido de esos servicios externos, por lo que necesitan conexión a internet.
- Probado con navegadores modernos basados en Chromium y Safari. Requiere soporte para `color-mix()` y `mask-image` para algunos detalles visuales.

## Recorrido rápido de prueba

1. Arranca `python3 server.py 8000`, entra con la cuenta demo o crea una cuenta nueva.
2. Crea una publicación desde **«+ Crear publicación»**, añade una o varias imágenes y pega enlaces de YouTube, Spotify, Apple Music, SoundCloud o Vimeo en **«Insertar reproductor»**.
3. Comprueba que la publicación aparece en `data/posts.json`. Después borra solo la clave `nexo.posts.v1` en **Application → Local Storage** y recarga: la publicación debe volver desde el servidor.
4. Sin publicar, espera a que aparezca **«Borrador guardado automáticamente»**, cierra el editor y recarga la página. Al volver a abrir el compositor deben restaurarse el título, la categoría, el contenido y las imágenes. Prueba también **«Descartar borrador»**.
5. Abre la publicación: comprueba la galería, amplía una imagen y reproduce alguno de los embeds. Después comenta, responde a tu comentario y reacciona con un like; recarga y verifica que el comentario y el like siguen ahí.
6. Cierra sesión y entra con otra cuenta: la campana debe mostrar el aviso del nuevo post; al pulsarlo se abre la publicación y queda marcado como leído.
7. Entra con `@sanko`: desde el menú de la cuenta abre **Administrar usuarios**. Edita el correo o la contraseña de otra cuenta, guarda, cierra sesión e inicia sesión con las credenciales nuevas. Comprueba también que un miembro normal no ve ese enlace y recibe **Acceso restringido** si abre `admin.html` directamente.
8. Con `@sanko`, abre el menú **⋯** de una publicación de otro miembro: debe mostrar **Editar publicación** y **Eliminar publicación**. Edita el contenido, guarda y comprueba que el autor original se mantiene.
9. Edita una publicación propia desde el menú **⋯** de la tarjeta y confirma que las imágenes y los reproductores siguen asociados. Después puedes eliminarla.
10. Busca una palabra desde la barra superior y prueba las categorías y el orden **Populares**.
11. Entra en **Explorar → Radio**, pulsa **«Escuchar ahora»**, cambia de emisora con las tarjetas de **«Elige tu frecuencia»** y ajusta el volumen. Recarga la página para comprobar que se recuerdan la emisora y el volumen.
12. Visita tu perfil, edita tu biografía, sube una foto de perfil y una imagen de fondo, guarda los cambios y revisa las pestañas de actividad.
13. Abre las notificaciones y marca todas como leídas.
14. Reduce la ventana a tamaño móvil y prueba el menú lateral, el compositor multimedia (incluido el aviso de borrador), el panel de administración y la radio desde el menú deslizante.
15. Detén `server.py` e intenta publicar: el editor debe quedarse abierto con el aviso **«No se pudo guardar la publicación en el servidor»**. Vuelve a arrancarlo para seguir probando.
