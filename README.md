# Conexzion Crew · Comunidad que conecta

Foro comunitario **Conexzion Crew** en español, construido únicamente con **HTML5, CSS3 y JavaScript vanilla**. No necesita frameworks, dependencias ni proceso de compilación: funciona en cualquier hosting estático. Las publicaciones, cuentas y preferencias se guardan en el navegador con **LocalStorage**.

## Funcionalidades

- Registro e inicio de sesión con validaciones y medidor de seguridad de contraseña.
- Sesión persistente con la opción «Mantener mi sesión en este dispositivo» (LocalStorage) o sesión temporal (sessionStorage).
- Creación, edición y eliminación de publicaciones propias. Las cuentas con rol **Administrador/a** pueden editar y eliminar las publicaciones de cualquier miembro.
- Categorías: General, Noticias, Eventos, Ayuda y colaboración, Preguntas y respuestas, Recomendaciones y Entretenimiento.
- Comentarios y respuestas anidadas, con edición visual, likes y eliminación de comentarios propios.
- Me gusta en publicaciones y comentarios.
- Publicaciones con hasta **4 imágenes** (JPG, PNG, WebP o GIF) y hasta **3 reproductores incrustados** de YouTube, Spotify, Apple Music, SoundCloud y Vimeo.
- Autoguardado de borradores mientras se escribe, con restauración al reabrir o recargar la página y opción para descartarlos.
- Guardado inmediato en LocalStorage: al publicar, comentar, reaccionar, editar o eliminar, el cambio queda guardado al momento. Al actualizar la página, las publicaciones aparecen tal como quedaron.
- Actualización automática entre pestañas del mismo navegador: si abres el foro en otra pestaña, los cambios se reflejan al instante y aparece un aviso cuando hay publicaciones nuevas.
- Guardado verificado con reintento: si una publicación no cabe por el peso de las imágenes, la app las comprime y vuelve a intentarlo; si aun así falla, mantiene el editor abierto con un aviso claro.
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

Puedes abrir `index.html` directamente, pero lo más fiable es usar un servidor estático para que todas las páginas compartan el mismo origen de LocalStorage.

### Opción recomendada: servidor local con Python

```bash
python3 -m http.server 8000
```

Abre el navegador en:

```text
http://localhost:8000/index.html
```

Para detener el servidor, pulsa `Ctrl + C` en la terminal.

### Otras alternativas

- **VS Code + Live Server**: abre la carpeta y pulsa «Go Live».
- **Netlify / Vercel / GitHub Pages / cualquier hosting estático**: sube la carpeta tal cual (no hace falta build ni backend).

No hay que instalar paquetes ni ejecutar `npm install`.

## Publicar en un hosting

Como el foro es 100 % estático, puedes subirlo a cualquier hosting de archivos:

1. Sube toda la carpeta del proyecto (HTML, `css/`, `js/`, `assets/`).
2. Configura `index.html` como página inicial.
3. Abre la URL del sitio y listo.

Funciona en GitHub Pages, Netlify, Vercel, Cloudflare Pages, hosting compartido, etc.

> **Importante:** las publicaciones se guardan en el **LocalStorage del navegador** de cada persona. Eso significa que se ven al momento y se mantienen al actualizar la página en ese mismo navegador/dispositivo, pero **no se comparten entre dispositivos ni entre usuarios distintos**. Para que varios usuarios vean las mismas publicaciones en tiempo real haría falta un backend/base de datos (por ejemplo Supabase, Firebase o una API propia). `server.py` queda en la carpeta solo como referencia local, pero no es necesario para esta versión.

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

La información se guarda en LocalStorage (por origen):

- `nexo.users.v1`
- `nexo.posts.v1` (publicaciones, comentarios y reacciones)
- `nexo.notifications.v1`
- `nexo.session.v1`
- `nexo.seed.v1`
- `nexo.migrations.v1`
- `nexo.drafts.v1` (borradores automáticos del compositor)
- `nexo.flash.v1`
- `nexo.radio.v1` (emisora, volumen y silencio de la radio)

Para volver a los datos iniciales, abre las herramientas de desarrollo (F12), ve a **Application → Local Storage**, elimina las claves que empiezan por `nexo.` y recarga la página. La app volverá a sembrar usuarios, publicaciones y notificaciones de demostración.

## Notas técnicas

- No se usan React, Angular, Vue ni librerías externas.
- Los iconos son SVG en línea y la tipografía usa la pila del sistema, por lo que funciona sin conexión.
- Las contraseñas se guardan con un hash ligero **solo para fines demostrativos**. No es criptográfico y no debe usarse en producción; una aplicación real validaría las credenciales en un servidor.
- El control de acceso del panel de administración se comprueba en el navegador y sirve para la demo. En una aplicación real, la autorización y la edición de credenciales deben ocurrir en el servidor.
- Los datos viven en el navegador del visitante (LocalStorage). Las publicaciones se guardan al momento y aparecen al actualizar la página en ese mismo navegador/origen. No se comparten entre dispositivos ni entre usuarios distintos porque no hay backend.
- La sincronización automática funciona entre pestañas/ventanas del mismo navegador (evento `storage`). Para un feed compartido entre personas en hosting haría falta un servicio de datos en tiempo real (Supabase, Firebase, etc.).
- **Radio Conexzion** reproduce audio en directo desde servidores externos (conexzion.net, Radio Paradise y FIP), por lo que necesita conexión a internet. La app no descarga ni guarda la música: solo recuerda en `nexo.radio.v1` la emisora y el volumen elegidos. Si una señal no responde, se muestra un aviso y se puede probar otra emisora.
- Las imágenes del perfil se guardan dentro de LocalStorage como data URLs ya optimizadas (máx. 12 MB por archivo original): foto de perfil en 512 × 512 px y fondo en 1600 × 640 px. Las imágenes de las publicaciones también se redimensionan (lado máximo 1600 px) y se comprimen antes de guardarse; se admiten hasta 4 por publicación. Al ser almacenamiento local, el espacio total ronda los 5 MB según el navegador; si se llena, la app reintenta comprimir las imágenes y, si todavía no cabe, avisa y mantiene el formulario abierto para probar con imágenes más ligeras.
- Los embeds solo aceptan enlaces de YouTube (incluido `youtu.be` y Shorts), Spotify, Apple Music, SoundCloud y Vimeo. No se inserta HTML del usuario: el reproductor se construye a partir del identificador validado y los iframes usan `loading="lazy"`. Los reproductores cargan contenido de esos servicios externos, por lo que necesitan conexión a internet.
- Probado con navegadores modernos basados en Chromium y Safari. Requiere soporte para `color-mix()` y `mask-image` para algunos detalles visuales.

## Recorrido rápido de prueba

1. Abre el foro (local o en tu hosting), entra con la cuenta demo o crea una cuenta nueva.
2. Crea una publicación desde **«+ Crear publicación»**, añade una o varias imágenes y pega enlaces de YouTube, Spotify, Apple Music, SoundCloud o Vimeo en **«Insertar reproductor»**.
3. Actualiza la página: la publicación debe seguir visible (queda guardada en LocalStorage).
4. Abre el foro en una segunda pestaña, crea otra publicación y vuelve a la primera: debe aparecer un aviso y la nueva publicación sin recargar.
5. Sin publicar, espera a que aparezca **«Borrador guardado automáticamente»**, cierra el editor y recarga la página. Al volver a abrir el compositor deben restaurarse el título, la categoría, el contenido y las imágenes. Prueba también **«Descartar borrador»**.
6. Abre una publicación: comprueba la galería, amplía una imagen y reproduce alguno de los embeds. Después comenta, responde y reacciona con un like; recarga y verifica que siguen ahí.
7. Cierra sesión y entra con otra cuenta: la campana debe mostrar el aviso del nuevo post; al pulsarlo se abre la publicación y queda marcado como leído.
8. Entra con `@sanko`: desde el menú de la cuenta abre **Administrar usuarios**. Edita el correo o la contraseña de otra cuenta, guarda, cierra sesión e inicia sesión con las credenciales nuevas.
9. Con `@sanko`, abre el menú **⋯** de una publicación de otro miembro: debe poder editarla/eliminarla y conservar al autor original.
10. Busca una palabra desde la barra superior y prueba las categorías y el orden **Populares**.
11. Entra en **Explorar → Radio**, reproduce una emisora y recarga para comprobar que se recuerda.
12. Visita tu perfil, edita biografía/fotos y revisa las pestañas de actividad.
13. Reduce la ventana a tamaño móvil y prueba el menú, el compositor y la radio.
