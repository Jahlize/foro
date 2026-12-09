# Conexzion Crew · Comunidad que conecta

Foro comunitario **Conexzion Crew** en español, construido únicamente con **HTML5, CSS3 y JavaScript vanilla**. No necesita frameworks, dependencias ni proceso de compilación: los datos se guardan en el navegador con **LocalStorage**.

## Funcionalidades

- Registro e inicio de sesión con validaciones y medidor de seguridad de contraseña.
- Sesión persistente con la opción «Mantener mi sesión en este dispositivo» (LocalStorage) o sesión temporal (sessionStorage).
- Creación, edición y eliminación de publicaciones propias. Las cuentas con rol **Administrador/a** pueden editar y eliminar las publicaciones de cualquier miembro.
- Categorías: General, Noticias, Eventos, Ayuda y colaboración, Preguntas y respuestas, Recomendaciones y Entretenimiento.
- Comentarios y respuestas anidadas, con edición visual, likes y eliminación de comentarios propios.
- Me gusta en publicaciones y comentarios.
- Publicaciones con hasta **4 imágenes** (JPG, PNG, WebP o GIF) y hasta **3 reproductores incrustados** de YouTube, Spotify, Apple Music, SoundCloud y Vimeo.
- Autoguardado de borradores mientras se escribe, con restauración al reabrir o recargar la página y opción para descartarlos.
- Guardado verificado: cada publicación se comprueba en LocalStorage; si no cabe, la app reintenta comprimiendo las imágenes y, si aun así falla, mantiene el editor abierto con un aviso claro.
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

### Opción recomendada: servidor local con Python

Desde la carpeta del proyecto:

```bash
python3 -m http.server 8000
```

Abre el navegador en:

```text
http://localhost:8000/index.html
```

Para detener el servidor, pulsa `Ctrl + C` en la terminal.

> Usar `localhost` es importante porque LocalStorage se guarda por origen. Si abres el proyecto con `file://`, algunos navegadores pueden tratar cada archivo como un origen distinto y la sesión o los datos no se compartirán entre páginas.

### Otras alternativas

- **VS Code + Live Server**: abre la carpeta del proyecto y pulsa «Go Live».
- **Abrir `index.html` directamente**: funciona en la mayoría de navegadores modernos, pero se recomienda el servidor local para que LocalStorage sea consistente entre `index.html`, `login.html` y `profile.html`.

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

La información se guarda en las siguientes claves de LocalStorage:

- `nexo.users.v1`
- `nexo.posts.v1`
- `nexo.notifications.v1`
- `nexo.session.v1`
- `nexo.seed.v1`
- `nexo.migrations.v1`
- `nexo.drafts.v1` (borradores automáticos del compositor)
- `nexo.flash.v1`
- `nexo.radio.v1` (emisora, volumen y silencio de la radio)

Para volver a los datos iniciales, abre las herramientas de desarrollo del navegador (F12), ve a **Application → Local Storage**, elimina las claves que empiezan por `nexo.` y recarga la página. La aplicación volverá a sembrar los usuarios, publicaciones y notificaciones de demostración.

## Notas técnicas

- No se usan React, Angular, Vue ni librerías externas.
- Los iconos son SVG en línea y la tipografía usa la pila del sistema, por lo que funciona sin conexión.
- Las contraseñas se guardan con un hash ligero **solo para fines demostrativos**. No es criptográfico y no debe usarse en producción; una aplicación real validaría las credenciales en un servidor.
- El control de acceso del panel de administración se comprueba en el navegador y sirve para la demo. En una aplicación real, la autorización y la edición de credenciales deben ocurrir en el servidor.
- Los datos viven únicamente en el navegador del visitante. Limpiar el almacenamiento borra las cuentas, publicaciones y reacciones creadas.
- **Radio Conexzion** reproduce audio en directo desde servidores externos (conexzion.net, Radio Paradise y FIP), por lo que necesita conexión a internet. La app no descarga ni guarda la música: solo recuerda en `nexo.radio.v1` la emisora y el volumen elegidos. Si una señal no responde, se muestra un aviso y se puede probar otra emisora.
- Las imágenes del perfil se guardan dentro de LocalStorage como data URLs ya optimizadas (máx. 12 MB por archivo original): foto de perfil en 512 × 512 px y fondo en 1600 × 640 px. Las imágenes de las publicaciones también se redimensionan (lado máximo 1600 px) y se comprimen antes de guardarse; se admiten hasta 4 por publicación. Al ser almacenamiento local, el espacio total ronda los 5 MB según el navegador; si se llena, la app reintenta comprimir las imágenes de la publicación y, si todavía no cabe, avisa y mantiene el formulario abierto para probar con imágenes más ligeras.
- Los embeds solo aceptan enlaces de YouTube (incluido `youtu.be` y Shorts), Spotify, Apple Music, SoundCloud y Vimeo. No se inserta HTML del usuario: el reproductor se construye a partir del identificador validado y los iframes usan `loading="lazy"`. Los reproductores cargan contenido de esos servicios externos, por lo que necesitan conexión a internet.
- Probado con navegadores modernos basados en Chromium y Safari. Requiere soporte para `color-mix()` y `mask-image` para algunos detalles visuales.

## Recorrido rápido de prueba

1. Entra con la cuenta demo o crea una cuenta nueva.
2. Crea una publicación desde **«+ Crear publicación»**, añade una o varias imágenes y pega enlaces de YouTube, Spotify, Apple Music, SoundCloud o Vimeo en **«Insertar reproductor»**.
3. Sin publicar, espera a que aparezca **«Borrador guardado automáticamente»**, cierra el editor y recarga la página. Al volver a abrir el compositor deben restaurarse el título, la categoría, el contenido y las imágenes. Prueba también **«Descartar borrador»**.
4. Abre la publicación: comprueba la galería, amplía una imagen y reproduce alguno de los embeds. Después comenta, responde a tu comentario y reacciona con un like.
5. Cierra sesión y entra con otra cuenta: la campana debe mostrar el aviso del nuevo post; al pulsarlo se abre la publicación y queda marcado como leído.
6. Entra con `@sanko`: desde el menú de la cuenta abre **Administrar usuarios**. Edita el correo o la contraseña de otra cuenta, guarda, cierra sesión e inicia sesión con las credenciales nuevas. Comprueba también que un miembro normal no ve ese enlace y recibe **Acceso restringido** si abre `admin.html` directamente.
7. Con `@sanko`, abre el menú **⋯** de una publicación de otro miembro: debe mostrar **Editar publicación** y **Eliminar publicación**. Edita el contenido, guarda y comprueba que el autor original se mantiene.
8. Edita una publicación propia desde el menú **⋯** de la tarjeta y confirma que las imágenes y los reproductores siguen asociados. Después puedes eliminarla.
9. Busca una palabra desde la barra superior y prueba las categorías y el orden **Populares**.
10. Entra en **Explorar → Radio**, pulsa **«Escuchar ahora»**, cambia de emisora con las tarjetas de **«Elige tu frecuencia»** y ajusta el volumen. Recarga la página para comprobar que se recuerdan la emisora y el volumen.
11. Visita tu perfil, edita tu biografía, sube una foto de perfil y una imagen de fondo, guarda los cambios y revisa las pestañas de actividad.
12. Abre las notificaciones y marca todas como leídas.
13. Reduce la ventana a tamaño móvil y prueba el menú lateral, el compositor multimedia (incluido el aviso de borrador), el panel de administración y la radio desde el menú deslizante.
