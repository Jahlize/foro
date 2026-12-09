/* ==========================================================================
   CONEXZON CREW · Comunidad
   app.js — núcleo compartido de la aplicación
   --------------------------------------------------------------------------
   Contiene:
   - Utilidades generales (fechas, avatares, HTML seguro...).
   - Acceso a LocalStorage y datos de demostración.
   - Cabecera, menú lateral y notificaciones.
   - Sistema de modales, avisos flotantes y confirmaciones.
   - Búsqueda global y menú móvil.
   ========================================================================== */

(function () {
  'use strict';

  const Forum = (window.Forum = window.Forum || {});

  /* ------------------------------------------------------------------------
     Constantes
     ------------------------------------------------------------------------ */

  const STORAGE_KEYS = {
    users: 'nexo.users.v1',
    posts: 'nexo.posts.v1',
    notifications: 'nexo.notifications.v1',
    session: 'nexo.session.v1',
    seed: 'nexo.seed.v1',
    migrations: 'nexo.migrations.v1',
    drafts: 'nexo.drafts.v1',
    flash: 'nexo.flash.v1'
  };

  const SEED_VERSION = '2026-12-08-v1';

  // API de publicaciones. El servidor local (server.py) guarda los datos en
  // data/posts.json; LocalStorage se usa como caché de lectura.
  const POSTS_API_PATH = '/api/posts';
  let postsServerState = 'unknown';
  let postsSaveChain = Promise.resolve();
  let localOnlyWarningShown = false;

  // Cuenta de administración solicitada para la demo local.
  const ADMIN_ACCOUNT = {
    id: 'user-sanko',
    name: 'Sanko',
    username: 'sanko',
    email: 'jahlice.selector@gmail.com',
    password: 'Rockshock00123',
    bio: 'Fundador y administrador de Conexzion Crew.',
    avatarColor: '#eab308'
  };

  const CATEGORIES = [
    {
      id: 'general',
      name: 'General',
      icon: 'grid',
      color: '#6c5ce7',
      description: 'Conversaciones de todo tipo'
    },
    {
      id: 'noticias',
      name: 'Noticias',
      icon: 'newspaper',
      color: '#0ea5e9',
      description: 'Novedades de la comunidad y del sector'
    },
    {
      id: 'eventos',
      name: 'Eventos',
      icon: 'calendar',
      color: '#f59e0b',
      description: 'Encuentros, talleres y actividades'
    },
    {
      id: 'ayuda',
      name: 'Ayuda y colaboración',
      icon: 'help-circle',
      color: '#10b981',
      description: 'Colabora y resuelve dudas en equipo'
    },
    {
      id: 'preguntas',
      name: 'Preguntas y respuestas',
      icon: 'message-square',
      color: '#8b5cf6',
      description: 'Respuestas claras de la comunidad'
    },
    {
      id: 'recomendaciones',
      name: 'Recomendaciones',
      icon: 'star',
      color: '#ec4899',
      description: 'Herramientas, lecturas y descubrimientos'
    },
    {
      id: 'entretenimiento',
      name: 'Entretenimiento',
      icon: 'film',
      color: '#f97316',
      description: 'Series, música, juegos y mucho más'
    }
  ];

  const AVATAR_COLORS = [
    '#6c5ce7',
    '#0ea5e9',
    '#f97316',
    '#10b981',
    '#ec4899',
    '#8b5cf6',
    '#eab308',
    '#ef4444'
  ];

  /* ------------------------------------------------------------------------
     Iconos SVG (sin dependencias externas)
     ------------------------------------------------------------------------ */

  const ICONS = {
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-3.8-3.8"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    user: '<path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="7" r="4"/>',
    'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
    'message-circle': '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.5 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.1A8.5 8.5 0 1 1 21 11.5Z"/>',
    'share-2': '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    'more-horizontal': '<circle cx="5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1" fill="currentColor" stroke="none"/>',
    'edit-3': '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
    'trash-2': '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    flame: '<path d="M12 22c4.4 0 7-2.8 7-6.5 0-3.1-2-5.6-4-7.5-.6 2-1.6 3.1-2.5 3.7.1-2.7-1.2-5.7-3.5-7.7.3 3-1.5 4.7-2.6 6.6A8.4 8.4 0 0 0 5 15.5C5 19.2 7.6 22 12 22Z"/>',
    'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
    'alert-circle': '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    sparkles: '<path d="m12 3 1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/><path d="m5 14 .6 1.6L7 16l-1.4.6L5 18l-.6-1.4L3 16l1.4-.4L5 14Z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    newspaper: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2V9h4"/><path d="M10 6h8M10 10h8M10 14h5M10 18h5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    'help-circle': '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.7 2.7 0 0 1 5.2.9c0 1.8-2.7 2.1-2.7 3.6"/><path d="M12 17h.01"/>',
    'message-square': '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.1-5.6-2.9-5.6 2.9 1.1-6.1L3 9.6l6.2-.9L12 3Z"/>',
    film: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 3v18M17 3v18M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1-1"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    'trending-up': '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/><path d="M9 21v-7h6v7"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    'corner-down-right': '<path d="m15 10 5 5-5 5"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="m3 3 18 18"/><path d="M10.6 6.2A10.8 10.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-2.1 2.8M6.6 6.6C3.6 8.5 2 12 2 12s3.5 6 10 6a9.8 9.8 0 0 0 4.4-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    'at-sign': '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    'external-link': '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>',
    quote: '<path d="M10 11H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v7a4 4 0 0 1-4 4"/><path d="M20 11h-4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v7a4 4 0 0 1-4 4"/>',
    camera: '<path d="M4 8h3l1.6-2.2h6.8L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.2"/>',
    upload: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 20h16"/>',
    radio: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="m7 8 10-5"/><circle cx="16" cy="14.5" r="2.8"/><path d="M7.5 13h.01M7.5 17h.01"/>',
    play: '<path d="m8 5 11 7-11 7V5Z"/>',
    pause: '<path d="M9 5v14M15 5v14"/>',
    volume: '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
    'volume-off': '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m16 9 5 6M21 9l-5 6"/>',
    headphones: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3v5ZM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3v5Z"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'
  };

  /* ------------------------------------------------------------------------
     Utilidades
     ------------------------------------------------------------------------ */

  function icon(name, className = '') {
    const paths = ICONS[name] || ICONS.info;
    return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function safeColor(value) {
    return /^#[0-9a-f]{6}$/i.test(String(value)) ? value : AVATAR_COLORS[0];
  }

  // Solo aceptamos imágenes raster incrustadas como data URL.
  function safeImage(value) {
    return typeof value === 'string' && /^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(value)
      ? value
      : '';
  }

  function storageAvailable() {
    try {
      const key = '__nexo_test__';
      window.localStorage.setItem(key, '1');
      window.localStorage.removeItem(key);
      return true;
    } catch (error) {
      return false;
    }
  }

  function readStorage(key, fallback) {
    if (!storageAvailable()) return fallback;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch (error) {
      console.warn(`No se pudo leer ${key}`, error);
      return fallback;
    }
  }

  function writeStorage(key, value, options = {}) {
    if (!storageAvailable()) {
      if (!options.silent) {
        toast('No se pudo guardar la información. Revisa el espacio disponible.', 'error');
      }
      return false;
    }
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error(`No se pudo guardar ${key}`, error);
      if (!options.silent) {
        toast('No se pudo guardar la información. Revisa el espacio disponible.', 'error');
      }
      return false;
    }
  }

  function removeStorage(key) {
    if (!storageAvailable()) return;
    try {
      window.localStorage.removeItem(key);
    } catch (error) {
      console.warn(error);
    }
  }

  function getUsers() {
    const users = readStorage(STORAGE_KEYS.users, []);
    return Array.isArray(users) ? users : [];
  }

  function saveUsers(users) {
    return writeStorage(STORAGE_KEYS.users, users);
  }

  function getUser(id) {
    return getUsers().find((user) => user.id === id) || null;
  }

  function getUserByUsername(username) {
    const normalized = String(username || '').toLowerCase();
    return getUsers().find((user) => user.username.toLowerCase() === normalized) || null;
  }

  function getPosts() {
    const posts = readStorage(STORAGE_KEYS.posts, []);
    return Array.isArray(posts) ? posts : [];
  }

  function savePostsLocal(posts, options) {
    return writeStorage(STORAGE_KEYS.posts, posts, options);
  }

  function postsServerSupported() {
    return typeof window.fetch === 'function' && window.location.protocol !== 'file:';
  }

  function readRawStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      console.warn('No se pudo leer la caché de publicaciones.', error);
      return null;
    }
  }

  function restoreRawStorage(key, raw) {
    try {
      if (raw === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, raw);
    } catch (error) {
      console.warn('No se pudo restaurar la caché de publicaciones.', error);
    }
  }

  function warnLocalOnly(options = {}) {
    if (localOnlyWarningShown || options.silent) return;
    localOnlyWarningShown = true;
    toast(
      'No se pudo conectar con el servidor. Las publicaciones se guardarán solo en este navegador.',
      'warning',
      'Modo local'
    );
  }

  async function fetchPostsFromServer() {
    const response = await fetch(POSTS_API_PATH, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store'
    });
    if (!response.ok) throw new Error(`El servidor respondió ${response.status}.`);
    const payload = await response.json();
    if (!payload || !Array.isArray(payload.posts)) {
      throw new Error('El servidor devolvió una respuesta inválida.');
    }
    return payload;
  }

  async function pushPostsToServer(posts) {
    const response = await fetch(POSTS_API_PATH, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ posts })
    });
    if (!response.ok) {
      let message = `El servidor respondió ${response.status}.`;
      try {
        const payload = await response.json();
        if (payload && payload.error) message = payload.error;
      } catch (error) {
        // La respuesta de error no tiene por qué ser JSON.
      }
      throw new Error(message);
    }
    return true;
  }

  async function hydratePostsFromServer() {
    if (!postsServerSupported()) {
      postsServerState = 'unsupported';
      return { ok: false, reason: 'unsupported' };
    }
    try {
      const payload = await fetchPostsFromServer();
      postsServerState = 'online';
      if (payload.exists) {
        // El servidor es la fuente de verdad: reemplazamos la caché local.
        savePostsLocal(Array.isArray(payload.posts) ? payload.posts : [], { silent: true });
        return { ok: true, source: 'server', count: payload.posts.length };
      }
      // Primera ejecución: subimos las publicaciones de demostración.
      const localPosts = getPosts();
      await pushPostsToServer(localPosts);
      return { ok: true, source: 'local-seed', count: localPosts.length };
    } catch (error) {
      postsServerState = 'offline';
      console.warn('No se pudieron cargar las publicaciones del servidor.', error);
      return { ok: false, reason: 'offline', error };
    }
  }

  async function performPostsSave(posts, options = {}) {
    const list = Array.isArray(posts) ? posts : [];

    if (!postsServerSupported()) {
      const saved = savePostsLocal(list, { ...options, silent: true });
      if (saved) warnLocalOnly(options);
      else if (!options.silent) {
        toast('No se pudieron guardar las publicaciones en este navegador.', 'error');
      }
      return saved;
    }

    const previous = readRawStorage(STORAGE_KEYS.posts);
    const cached = savePostsLocal(list, { ...options, silent: true });
    if (!cached) {
      if (!options.silent) {
        toast('No hay espacio local para actualizar las publicaciones.', 'error');
      }
      return false;
    }

    try {
      await pushPostsToServer(list);
      postsServerState = 'online';
      return true;
    } catch (error) {
      // Si el servidor falla, dejamos la caché como estaba para no mostrar
      // cambios que no se han guardado de verdad.
      restoreRawStorage(STORAGE_KEYS.posts, previous);
      postsServerState = 'offline';
      console.error('No se pudieron guardar las publicaciones en el servidor.', error);
      if (!options.silent) {
        toast(
          'No se pudo guardar en el servidor. Comprueba que server.py esté en marcha.',
          'error',
          'Servidor no disponible'
        );
      }
      return false;
    }
  }

  function savePosts(posts, options = {}) {
    // Serializamos las escrituras para que dos acciones rápidas no se pisen.
    const operation = postsSaveChain
      .catch(() => {})
      .then(() => performPostsSave(posts, options));
    postsSaveChain = operation.catch(() => {});
    return operation;
  }

  function getCategory(id) {
    return CATEGORIES.find((category) => category.id === id) || CATEGORIES[0];
  }

  function readSession() {
    // La sesión puede vivir en LocalStorage (recordar dispositivo) o en
    // sessionStorage (solo hasta cerrar la pestaña).
    const stored = readStorage(STORAGE_KEYS.session, null);
    if (stored && stored.userId) return stored;
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEYS.session);
      if (raw) return JSON.parse(raw);
    } catch (error) {
      console.warn('No se pudo leer la sesión temporal', error);
    }
    return null;
  }

  function getCurrentUser() {
    const session = readSession();
    if (!session || !session.userId) return null;
    return getUser(session.userId);
  }

  function setSession(userId, remember = true) {
    const session = {
      userId,
      remember: Boolean(remember),
      createdAt: new Date().toISOString()
    };

    try {
      window.sessionStorage.removeItem(STORAGE_KEYS.session);
    } catch (error) {
      // sessionStorage puede no estar disponible en algunos navegadores.
    }

    if (remember) {
      if (writeStorage(STORAGE_KEYS.session, session)) {
        removeStorageTemporary();
        return true;
      }
    }

    try {
      window.sessionStorage.setItem(STORAGE_KEYS.session, JSON.stringify(session));
      removeStorage(STORAGE_KEYS.session);
      return true;
    } catch (error) {
      console.warn('No se pudo guardar la sesión temporal; se usará LocalStorage.', error);
      return writeStorage(STORAGE_KEYS.session, session);
    }
  }

  function removeStorageTemporary() {
    try {
      window.sessionStorage.removeItem(STORAGE_KEYS.session);
    } catch (error) {
      // Sin acción: la sesión ya se guardó en LocalStorage.
    }
  }

  function clearSession() {
    removeStorage(STORAGE_KEYS.session);
    removeStorageTemporary();
  }

  function timeAgo(dateValue) {
    const date = new Date(dateValue);
    const seconds = Math.max(1, Math.round((Date.now() - date.getTime()) / 1000));
    if (seconds < 60) return 'hace un momento';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `hace ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `hace ${hours} h`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `hace ${days} d`;
    const weeks = Math.floor(days / 7);
    if (weeks < 5) return `hace ${weeks} sem`;
    return date.toLocaleDateString('es-ES', {
      day: 'numeric',
      month: 'short',
      year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined
    });
  }

  function formatDate(dateValue, options = {}) {
    return new Date(dateValue).toLocaleDateString('es-ES', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      ...options
    });
  }

  function initials(name) {
    return String(name || 'Usuario')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
  }

  function avatar(user, size = 'md', extraClass = '') {
    if (!user) {
      return `<span class="avatar avatar-${size} ${extraClass}" style="--avatar-color:#94a3b8" aria-hidden="true">?</span>`;
    }
    const color = safeColor(user.avatarColor);
    const image = safeImage(user.avatarImage);
    const content = image
      ? `<img class="avatar-image" src="${escapeHTML(image)}" alt="" loading="lazy" decoding="async">`
      : escapeHTML(initials(user.name));
    return `<span class="avatar avatar-${size} ${extraClass}" style="--avatar-color:${color}" aria-hidden="true">${content}</span>`;
  }

  function logoMark(extraClass = '') {
    return `<span class="brand-mark ${extraClass}" aria-hidden="true">
      <img class="brand-logo" src="assets/logo.png" alt="" width="240" height="240" decoding="async">
    </span>`;
  }

  function brand(link = 'index.html', simplified = false) {
    return `<a class="brand" href="${link}" aria-label="Conexzion Crew, ir al inicio">
      ${logoMark()}
      <span class="brand-copy">
        <span class="brand-name">conexzion</span>
        ${simplified ? '' : '<span class="brand-tagline">crew</span>'}
      </span>
    </a>`;
  }

  function debounce(fn, wait = 220) {
    let timer;
    return function debounced(...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  function safeRedirect(value, fallback = 'index.html') {
    if (!value) return fallback;
    try {
      const url = new URL(value, window.location.href);
      if (url.origin !== window.location.origin) return fallback;
      if (url.protocol !== 'http:' && url.protocol !== 'https:' && url.protocol !== 'file:') {
        return fallback;
      }
      const path = url.pathname.split('/').pop() || 'index.html';
      const allowed = ['index.html', 'profile.html', 'login.html', 'register.html'];
      if (!allowed.includes(path)) return fallback;
      return `${path}${url.search}${url.hash}`;
    } catch (error) {
      return fallback;
    }
  }

  /* ------------------------------------------------------------------------
     Notificaciones persistentes
     ------------------------------------------------------------------------ */

  function getNotifications(userId) {
    const notifications = readStorage(STORAGE_KEYS.notifications, []);
    return (Array.isArray(notifications) ? notifications : [])
      .filter((notification) => notification.userId === userId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  function saveNotifications(notifications) {
    return writeStorage(STORAGE_KEYS.notifications, notifications);
  }

  function createNotification(payload) {
    if (!payload || !payload.userId) return;
    if (payload.actorId && payload.actorId === payload.userId) return;
    const notifications = readStorage(STORAGE_KEYS.notifications, []);
    const list = Array.isArray(notifications) ? notifications : [];
    list.push({
      id: uid('notif'),
      userId: payload.userId,
      actorId: payload.actorId || null,
      type: payload.type || 'system',
      postId: payload.postId || null,
      commentId: payload.commentId || null,
      message: payload.message || '',
      read: false,
      createdAt: new Date().toISOString()
    });
    saveNotifications(list);
  }

  // Avisa a toda la comunidad cuando se publica algo nuevo. Se escribe una
  // sola vez en LocalStorage en lugar de leer y guardar por cada usuario.
  function notifyNewPost(post) {
    if (!post || !post.id || !post.authorId) return;
    const notifications = readStorage(STORAGE_KEYS.notifications, []);
    const list = Array.isArray(notifications) ? notifications : [];
    const createdAt = new Date().toISOString();
    let added = 0;

    getUsers().forEach((user) => {
      if (!user || !user.id || user.id === post.authorId) return;
      list.push({
        id: uid('notif'),
        userId: user.id,
        actorId: post.authorId,
        type: 'post',
        postId: post.id,
        commentId: null,
        message: '',
        read: false,
        createdAt
      });
      added += 1;
    });

    if (added) saveNotifications(list);
  }

  function markNotificationRead(id) {
    const notifications = readStorage(STORAGE_KEYS.notifications, []);
    const list = Array.isArray(notifications) ? notifications : [];
    let changed = false;
    list.forEach((notification) => {
      if (notification.id === id && !notification.read) {
        notification.read = true;
        changed = true;
      }
    });
    if (changed) saveNotifications(list);
  }

  function markAllNotificationsRead(userId) {
    const notifications = readStorage(STORAGE_KEYS.notifications, []);
    const list = Array.isArray(notifications) ? notifications : [];
    let changed = false;
    list.forEach((notification) => {
      if (notification.userId === userId && !notification.read) {
        notification.read = true;
        changed = true;
      }
    });
    if (changed) saveNotifications(list);
    return changed;
  }

  function notificationText(notification) {
    if (notification.message) return escapeHTML(notification.message);
    const actor = notification.actorId ? getUser(notification.actorId) : null;
    const name = actor ? `<strong>${escapeHTML(actor.name)}</strong>` : '<strong>Alguien</strong>';
    switch (notification.type) {
      case 'like':
        return `${name} reaccionó a tu publicación.`;
      case 'comment':
        return `${name} comentó en tu publicación.`;
      case 'reply':
        return `${name} respondió a tu comentario.`;
      case 'post': {
        const post = notification.postId
          ? getPosts().find((item) => item.id === notification.postId)
          : null;
        const title = post && post.title ? String(post.title) : '';
        const shortTitle = title.length > 70 ? `${title.slice(0, 70).trim()}…` : title;
        return shortTitle
          ? `${name} publicó «${escapeHTML(shortTitle)}».`
          : `${name} publicó algo nuevo en la comunidad.`;
      }
      case 'welcome':
        return 'Tu cuenta está lista. ¡Bienvenido/a a Conexzion Crew!';
      default:
        return `${name} interactuó contigo.`;
    }
  }

  function notificationHref(notification) {
    if (notification.postId) {
      return `index.html?post=${encodeURIComponent(notification.postId)}`;
    }
    if (notification.type === 'welcome') return 'profile.html';
    return 'index.html';
  }

  /* ------------------------------------------------------------------------
     Avisos flotantes y mensajes entre páginas
     ------------------------------------------------------------------------ */

  function ensureToastRoot() {
    let root = document.getElementById('toast-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'toast-root';
      root.className = 'toast-root';
      root.setAttribute('aria-live', 'polite');
      root.setAttribute('aria-atomic', 'false');
      document.body.appendChild(root);
    }
    return root;
  }

  function toast(message, type = 'success', title = '') {
    if (!document.body) return;
    const root = ensureToastRoot();
    const toastEl = document.createElement('div');
    toastEl.className = `toast toast-${type}`;
    toastEl.setAttribute('role', type === 'error' ? 'alert' : 'status');
    const iconName = type === 'error' ? 'alert-circle' : type === 'info' ? 'info' : 'check-circle';
    const labels = {
      success: 'Listo',
      error: 'Ha ocurrido un problema',
      info: 'Información'
    };
    toastEl.innerHTML = `
      <span class="toast-icon">${icon(iconName)}</span>
      <div class="toast-copy">
        <strong>${escapeHTML(title || labels[type] || labels.info)}</strong>
        <p>${escapeHTML(message)}</p>
      </div>
      <button class="toast-close" type="button" aria-label="Cerrar aviso">${icon('x')}</button>
      <span class="toast-progress" aria-hidden="true"></span>
    `;
    root.appendChild(toastEl);

    const remove = () => {
      if (!toastEl.isConnected) return;
      toastEl.classList.add('is-leaving');
      setTimeout(() => toastEl.remove(), 220);
    };
    toastEl.querySelector('.toast-close').addEventListener('click', remove);
    setTimeout(remove, type === 'error' ? 6500 : 4200);
  }

  function setFlash(message, type = 'success', title = '') {
    try {
      window.sessionStorage.setItem(
        STORAGE_KEYS.flash,
        JSON.stringify({ message, type, title, createdAt: Date.now() })
      );
    } catch (error) {
      console.warn(error);
    }
  }

  function consumeFlash() {
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEYS.flash);
      if (!raw) return;
      window.sessionStorage.removeItem(STORAGE_KEYS.flash);
      const flash = JSON.parse(raw);
      if (Date.now() - flash.createdAt < 15000) {
        setTimeout(() => toast(flash.message, flash.type || 'success', flash.title || ''), 350);
      }
    } catch (error) {
      console.warn(error);
    }
  }

  /* ------------------------------------------------------------------------
     Modales accesibles
     ------------------------------------------------------------------------ */

  let activeModal = null;
  let lastFocusedElement = null;
  const modalStack = [];

  function focusableIn(element) {
    return Array.from(
      element.querySelectorAll(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((node) => node.offsetParent !== null || node === document.activeElement);
  }

  function focusModal(modal) {
    requestAnimationFrame(() => {
      modal.classList.add('is-open');
      const dialog = modal.querySelector('[role="dialog"]') || modal;
      const focusable = focusableIn(dialog);
      const preferred = dialog.querySelector('[data-autofocus]') || focusable[0] || dialog;
      if (preferred && typeof preferred.focus === 'function') {
        setTimeout(() => preferred.focus(), 80);
      }
    });
  }

  function openModal(target) {
    const modal = typeof target === 'string' ? document.getElementById(target) : target;
    if (!modal) return;

    // Si el modal se estaba cerrando, cancelamos ese cierre pendiente.
    if (modal._closeTimer) {
      window.clearTimeout(modal._closeTimer);
      modal._closeTimer = null;
    }
    modal._closing = false;

    // Un modal ya abierto se trae al frente en lugar de duplicarse.
    const existingIndex = modalStack.indexOf(modal);
    if (existingIndex >= 0) {
      modalStack.splice(existingIndex, 1);
      modalStack.push(modal);
      activeModal = modal;
      modal.hidden = false;
      modal.classList.add('is-open');
      document.body.classList.add('modal-open');
      focusModal(modal);
      return;
    }

    // Solo el primer modal guarda el foco original de la página. Los modales
    // apilados (por ejemplo, una confirmación) guardan su propio disparador.
    if (!modalStack.length) lastFocusedElement = document.activeElement;
    modal._returnFocus = document.activeElement;
    modalStack.push(modal);
    activeModal = modal;
    modal.hidden = false;
    modal.classList.remove('is-open');
    document.body.classList.add('modal-open');
    focusModal(modal);
  }

  function closeModal(target) {
    const modal = typeof target === 'string' ? document.getElementById(target) : target || activeModal;
    if (!modal || modal.hidden || modal._closing) return;
    modal._closing = true;
    const wasActive = activeModal === modal;

    modal.classList.remove('is-open');
    if (typeof modal._onClose === 'function') {
      const callback = modal._onClose;
      modal._onClose = null;
      callback(false);
    }

    const stackIndex = modalStack.indexOf(modal);
    if (stackIndex >= 0) modalStack.splice(stackIndex, 1);
    if (wasActive) activeModal = modalStack[modalStack.length - 1] || null;

    modal._closeTimer = window.setTimeout(() => {
      modal._closeTimer = null;
      modal.hidden = true;
      modal._closing = false;

      if (wasActive) {
        if (activeModal) {
          const returnFocus = modal._returnFocus;
          if (returnFocus && activeModal.contains(returnFocus) && typeof returnFocus.focus === 'function') {
            returnFocus.focus();
          } else {
            const dialog = activeModal.querySelector('[role="dialog"]') || activeModal;
            const focusable = focusableIn(dialog);
            if (focusable[0]) focusable[0].focus();
          }
        } else {
          document.body.classList.remove('modal-open');
          if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
            lastFocusedElement.focus();
          }
          lastFocusedElement = null;
        }
      }

      document.dispatchEvent(new CustomEvent('forum:modal-closed', { detail: { modal } }));
    }, 160);
  }

  function confirmDialog({
    title = '¿Seguro que quieres continuar?',
    message = '',
    confirmText = 'Continuar',
    cancelText = 'Cancelar',
    tone = 'danger'
  } = {}) {
    return new Promise((resolve) => {
      const modal = document.createElement('div');
      modal.className = 'modal';
      modal.hidden = true;
      modal.id = uid('confirm');
      modal.innerHTML = `
        <div class="modal-backdrop" data-close-modal></div>
        <div class="modal-card modal-sm" role="dialog" aria-modal="true" aria-labelledby="${modal.id}-title">
          <div class="confirm-card">
            <span class="confirm-icon ${tone}">${icon(tone === 'danger' ? 'trash-2' : 'info')}</span>
            <h2 id="${modal.id}-title">${escapeHTML(title)}</h2>
            <p>${escapeHTML(message)}</p>
            <div class="confirm-actions">
              <button type="button" class="btn btn-ghost" data-close-modal>${escapeHTML(cancelText)}</button>
              <button type="button" class="btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}" data-confirm>${escapeHTML(confirmText)}</button>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
        closeModal(modal);
        setTimeout(() => modal.remove(), 250);
      };

      modal._onClose = () => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
        // La confirmación es temporal: se retira del DOM al cerrarse, incluso
        // si el usuario cancela con Escape o tocando el fondo.
        setTimeout(() => modal.remove(), 250);
      };
      modal.querySelector('[data-confirm]').addEventListener('click', () => finish(true));
      modal.querySelectorAll('[data-close-modal]').forEach((button) => {
        button.addEventListener('click', () => finish(false));
      });
      openModal(modal);
    });
  }

  function ensureAuthPrompt() {
    let modal = document.getElementById('auth-prompt-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'auth-prompt-modal';
    modal.className = 'modal';
    modal.hidden = true;
    modal.innerHTML = `
      <div class="modal-backdrop" data-close-modal></div>
      <div class="modal-card modal-sm" role="dialog" aria-modal="true" aria-labelledby="auth-prompt-title">
        <div class="auth-prompt">
          <span class="auth-prompt-icon">${icon('users')}</span>
          <p class="eyebrow">Comunidad Conexzion Crew</p>
          <h2 id="auth-prompt-title">Únete a la conversación</h2>
          <p data-auth-message>Inicia sesión para publicar, comentar y reaccionar.</p>
          <div class="auth-prompt-actions">
            <a class="btn btn-primary" data-auth-login href="login.html">Iniciar sesión</a>
            <a class="btn btn-ghost" data-auth-register href="register.html">Crear una cuenta</a>
          </div>
          <p class="auth-prompt-note">${icon('shield')} Tus datos se guardan solo en este navegador.</p>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    return modal;
  }

  function requireAuth(message = 'Inicia sesión para participar en la comunidad.') {
    if (getCurrentUser()) return true;
    const modal = ensureAuthPrompt();
    const current = `${window.location.pathname.split('/').pop() || 'index.html'}${window.location.search}`;
    const redirect = safeRedirect(current, 'index.html');
    const login = modal.querySelector('[data-auth-login]');
    const register = modal.querySelector('[data-auth-register]');
    login.href = `login.html?redirect=${encodeURIComponent(redirect)}`;
    register.href = `register.html?redirect=${encodeURIComponent(redirect)}`;
    modal.querySelector('[data-auth-message]').textContent = message;
    openModal(modal);
    return false;
  }

  /* ------------------------------------------------------------------------
     Cabecera
     ------------------------------------------------------------------------ */

  function notificationMenuMarkup(user) {
    const notifications = getNotifications(user.id);
    const unread = notifications.filter((notification) => !notification.read).length;
    const items = notifications.slice(0, 6).map((notification) => {
      const actor = notification.actorId ? getUser(notification.actorId) : null;
      return `<a class="notification-item ${notification.read ? '' : 'is-unread'}"
          href="${notificationHref(notification)}"
          data-notification-id="${notification.id}">
          ${actor ? avatar(actor, 'sm') : `<span class="notification-system">${icon(notification.type === 'welcome' ? 'sparkles' : 'bell')}</span>`}
          <span class="notification-copy">
            <span>${notificationText(notification)}</span>
            <small>${timeAgo(notification.createdAt)}</small>
          </span>
          <span class="notification-dot" aria-hidden="true"></span>
        </a>`;
    }).join('');

    return `
      <div class="menu notif-menu">
        <button class="icon-btn header-icon-btn" type="button" data-toggle-menu aria-label="Notificaciones" aria-expanded="false" data-notif-button>
          ${icon('bell')}
          <span class="badge-dot" data-notif-dot ${unread ? '' : 'hidden'}></span>
        </button>
        <div class="menu-panel notif-panel">
          <div class="notif-head">
            <div>
              <strong>Notificaciones</strong>
              <span>${unread ? `${unread} sin leer` : 'Todo al día'}</span>
            </div>
            ${unread ? '<button type="button" class="text-button" data-mark-all-read>Marcar leídas</button>' : ''}
          </div>
          <div class="notif-list">
            ${items || `<div class="notif-empty">${icon('bell')}<p>Aquí verás la actividad de tu cuenta.</p></div>`}
          </div>
          ${notifications.length ? `<a class="notif-footer" href="profile.html">Ver mi perfil ${icon('chevron-right')}</a>` : ''}
        </div>
      </div>
    `;
  }

  function userMenuMarkup(user) {
    return `
      <div class="menu user-menu">
        <button class="user-trigger" type="button" data-toggle-menu aria-haspopup="true" aria-expanded="false">
          ${avatar(user, 'sm')}
          <span class="user-trigger-copy">
            <strong>${escapeHTML(user.name.split(' ')[0])}</strong>
            <small>@${escapeHTML(user.username)}</small>
          </span>
          ${icon('chevron-down', 'chevron')}
        </button>
        <div class="menu-panel user-panel">
          <div class="user-panel-head">
            ${avatar(user, 'md')}
            <div>
              <strong>${escapeHTML(user.name)}</strong>
              <span>${escapeHTML(user.email)}</span>
            </div>
          </div>
          <a class="menu-item" href="profile.html">${icon('user')} Mi perfil</a>
          ${user.role === 'admin'
            ? `<a class="menu-item" href="admin.html">${icon('shield')} Administrar usuarios</a>`
            : ''}
          <button class="menu-item" type="button" data-action="new-post">${icon('plus')} Nueva publicación</button>
          <div class="menu-separator"></div>
          <button class="menu-item danger" type="button" data-action="logout">${icon('log-out')} Cerrar sesión</button>
        </div>
      </div>
    `;
  }

  function renderHeader() {
    const host = document.getElementById('app-header');
    if (!host) return;
    const page = document.body.dataset.page || 'index';
    const compact = host.dataset.header === 'compact' || page === 'login' || page === 'register';
    const user = getCurrentUser();
    const params = new URLSearchParams(window.location.search);
    const query = page === 'index' ? params.get('q') || '' : '';
    const sort = params.get('sort');

    if (compact) {
      host.innerHTML = `
        <header class="site-header auth-topbar">
          <div class="container header-inner compact-inner">
            ${brand('index.html')}
            <div class="header-actions">
              ${user
                ? `<a class="btn btn-ghost btn-sm auth-profile-link" href="profile.html" aria-label="Mi perfil">${avatar(user, 'xs')} <span class="btn-label">Mi perfil</span></a>`
                : ''}
              <a class="btn btn-ghost btn-sm auth-back-link" href="index.html" aria-label="Volver al foro">${icon('arrow-left')} <span class="btn-label">Volver al foro</span></a>
            </div>
          </div>
        </header>
      `;
      return;
    }

    const isHome = page === 'index';
    const isProfile = page === 'profile';
    const isRadio = page === 'radio';
    host.innerHTML = `
      <header class="site-header" data-site-header>
        <div class="container header-inner">
          <button class="icon-btn mobile-menu-btn" type="button" data-toggle-drawer aria-label="Abrir menú de categorías" aria-expanded="false" aria-controls="app-sidebar">
            ${icon('menu')}
          </button>
          ${brand('index.html')}

          <nav class="main-nav" aria-label="Navegación principal">
            <a href="index.html" class="${isHome && sort !== 'popular' ? 'is-active' : ''}">${icon('home')} Inicio</a>
            <a href="index.html?sort=popular" class="${isHome && sort === 'popular' ? 'is-active' : ''}">${icon('flame')} Popular</a>
            <a href="index.html?category=eventos">${icon('calendar')} Eventos</a>
            <a href="radio.html" class="${isRadio ? 'is-active' : ''}">${icon('radio')} Radio</a>
          </nav>

          <form class="header-search" data-search-form role="search" action="index.html" method="get">
            <span class="search-icon">${icon('search')}</span>
            <input type="search" name="q" value="${escapeHTML(query)}" placeholder="Buscar en la comunidad..." aria-label="Buscar publicaciones" data-search-input autocomplete="off">
            <kbd class="search-kbd">⌘ K</kbd>
          </form>

          <div class="header-actions">
            ${user
              ? `
                <button class="btn btn-primary btn-sm create-post-btn" type="button" data-action="new-post">
                  ${icon('plus')} <span>Nueva publicación</span>
                </button>
                ${notificationMenuMarkup(user)}
                ${userMenuMarkup(user)}
              `
              : `
                <a class="btn btn-ghost btn-sm login-link" href="login.html">Iniciar sesión</a>
                <a class="btn btn-primary btn-sm" href="register.html">${icon('user')} <span>Crear cuenta</span></a>
              `}
          </div>
        </div>
      </header>
    `;

    // Las páginas con barra lateral también tienen menú deslizante en móvil.
    const menuButton = host.querySelector('[data-toggle-drawer]');
    if (menuButton && !isProfile && !isHome && !isRadio) menuButton.hidden = true;
    updateSearchValue(query);
  }

  function refreshHeader() {
    renderHeader();
  }

  function updateSearchValue(value) {
    document.querySelectorAll('[data-search-input]').forEach((input) => {
      if (input.value !== value) input.value = value;
    });
  }

  function updateNotificationUI() {
    const user = getCurrentUser();
    if (!user) return;
    const unread = getNotifications(user.id).filter((notification) => !notification.read).length;
    document.querySelectorAll('[data-notif-dot]').forEach((dot) => {
      dot.hidden = unread === 0;
    });
    const subtitle = document.querySelector('.notif-head span');
    if (subtitle) subtitle.textContent = unread ? `${unread} sin leer` : 'Todo al día';
    const markButton = document.querySelector('[data-mark-all-read]');
    if (markButton) markButton.remove();
    document.querySelectorAll('.notification-item').forEach((item) => {
      item.classList.remove('is-unread');
    });
  }

  /* ------------------------------------------------------------------------
     Menú lateral de categorías
     ------------------------------------------------------------------------ */

  function renderSidebar(activeCategory) {
    const host = document.querySelector('[data-sidebar]');
    if (!host) return;
    const posts = getPosts();
    const current = getCurrentUser();
    const params = new URLSearchParams(window.location.search);
    const active = activeCategory !== undefined ? activeCategory : params.get('category') || '';
    const onRadio = window.location.pathname.endsWith('radio.html');
    const counts = {};
    CATEGORIES.forEach((category) => {
      counts[category.id] = posts.filter((post) => post.category === category.id).length;
    });

    host.innerHTML = `
      <div class="sidebar-mobile-head">
        ${brand('index.html')}
        <button class="icon-btn" type="button" data-close-drawer aria-label="Cerrar menú">${icon('x')}</button>
      </div>

      <div class="sidebar-block">
        <p class="sidebar-label">Explorar</p>
        <nav class="category-nav" aria-label="Categorías del foro">
          <a class="category-link ${!active && window.location.pathname.endsWith('index.html') ? 'is-active' : ''}"
             href="index.html" data-category-link="">
            <span class="category-icon" style="--cat-color:#64748b">${icon('home')}</span>
            <span class="category-name">Todas las publicaciones</span>
            <span class="category-count">${posts.length}</span>
          </a>
          ${CATEGORIES.map((category) => `
            <a class="category-link ${active === category.id ? 'is-active' : ''}"
               href="index.html?category=${category.id}"
               data-category-link="${category.id}">
              <span class="category-icon" style="--cat-color:${category.color}">${icon(category.icon)}</span>
              <span class="category-name">${escapeHTML(category.name)}</span>
              <span class="category-count">${counts[category.id] || 0}</span>
            </a>
          `).join('')}
          <div class="sidebar-nav-divider" aria-hidden="true"></div>
          <a class="category-link sidebar-radio-link ${onRadio ? 'is-active' : ''}" href="radio.html">
            <span class="category-icon" style="--cat-color:#ef5a6f">${icon('radio')}</span>
            <span class="category-name">Radio</span>
            <span class="sidebar-live-badge">En vivo</span>
          </a>
        </nav>
      </div>

      <div class="sidebar-divider"></div>

      <div class="sidebar-block sidebar-community">
        <div class="sidebar-community-head">
          <span class="mini-avatar-stack">
            ${getUsers().slice(0, 3).map((user) => avatar(user, 'xxs')).join('')}
          </span>
          <span class="live-pill"><span></span> Comunidad activa</span>
        </div>
        <p>Comparte una idea, resuelve una duda o descubre algo nuevo.</p>
        <button class="btn btn-primary btn-block" type="button" data-action="new-post">
          ${icon('plus')} Crear publicación
        </button>
        ${!current ? `<a class="sidebar-login-link" href="login.html">Ya tengo cuenta · Entrar ${icon('chevron-right')}</a>` : ''}
      </div>

      <div class="sidebar-footer-links">
        <a href="index.html?category=preguntas">Centro de ayuda</a>
        <span>·</span>
        <a href="index.html?category=general">Normas</a>
        <span>·</span>
        <a href="index.html">Privacidad</a>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Conexión de eventos globales
     ------------------------------------------------------------------------ */

  function closeAllMenus() {
    document.querySelectorAll('.menu.is-open').forEach((menu) => {
      menu.classList.remove('is-open');
      const trigger = menu.querySelector('[data-toggle-menu]');
      if (trigger) trigger.setAttribute('aria-expanded', 'false');
    });
  }

  function setDrawer(open) {
    const sidebar = document.querySelector('[data-sidebar]');
    const backdrop = document.getElementById('drawer-backdrop');
    if (!sidebar) return;
    const wasOpen = document.body.classList.contains('drawer-open');
    document.body.classList.toggle('drawer-open', Boolean(open));
    if (backdrop) backdrop.hidden = !open;
    document.querySelectorAll('[data-toggle-drawer]').forEach((button) => {
      button.setAttribute('aria-expanded', String(Boolean(open)));
    });
    if (open) {
      const firstLink = sidebar.querySelector('a, button');
      if (firstLink) setTimeout(() => firstLink.focus(), 120);
    } else if (wasOpen) {
      // Al cerrar, devolvemos el foco al botón que abrió el menú.
      document.querySelector('[data-toggle-drawer]')?.focus();
    }
  }

  function initGlobalEvents() {
    // Backdrop para el menú móvil.
    if (document.querySelector('[data-sidebar]') && !document.getElementById('drawer-backdrop')) {
      const backdrop = document.createElement('div');
      backdrop.id = 'drawer-backdrop';
      backdrop.className = 'drawer-backdrop';
      backdrop.hidden = true;
      backdrop.addEventListener('click', () => setDrawer(false));
      document.body.appendChild(backdrop);
    }

    // Clic fuera de menús y cierre del drawer.
    document.addEventListener('click', (event) => {
      if (!event.target.closest('.menu')) closeAllMenus();

      const drawerToggle = event.target.closest('[data-toggle-drawer]');
      if (drawerToggle) {
        event.preventDefault();
        setDrawer(!document.body.classList.contains('drawer-open'));
        return;
      }

      if (event.target.closest('[data-close-drawer]') || event.target.closest('[data-category-link]')) {
        setDrawer(false);
      }

      const menuToggle = event.target.closest('[data-toggle-menu]');
      if (menuToggle) {
        event.preventDefault();
        const menu = menuToggle.closest('.menu');
        const willOpen = !menu.classList.contains('is-open');
        closeAllMenus();
        menu.classList.toggle('is-open', willOpen);
        menuToggle.setAttribute('aria-expanded', String(willOpen));
        return;
      }

      const modalClose = event.target.closest('[data-close-modal]');
      if (modalClose) {
        const modal = modalClose.closest('.modal');
        if (modal) closeModal(modal);
      }

      const markAll = event.target.closest('[data-mark-all-read]');
      if (markAll) {
        const user = getCurrentUser();
        if (user && markAllNotificationsRead(user.id)) {
          updateNotificationUI();
          toast('Todas las notificaciones se marcaron como leídas.', 'success');
        }
      }

      const notificationLink = event.target.closest('[data-notification-id]');
      if (notificationLink) {
        markNotificationRead(notificationLink.dataset.notificationId);
      }

      const logout = event.target.closest('[data-action="logout"]');
      if (logout) {
        event.preventDefault();
        if (Forum.Auth && typeof Forum.Auth.logout === 'function') {
          Forum.Auth.logout();
        } else {
          clearSession();
          window.location.href = 'index.html';
        }
      }

      // En páginas sin editor propio, el botón de publicación lleva al feed
      // y abre el compositor allí.
      const newPost = event.target.closest('[data-action="new-post"]');
      const page = document.body.dataset.page;
      if (newPost && page !== 'index' && page !== 'profile') {
        event.preventDefault();
        window.location.href = 'index.html?compose=1';
      }
    });

    // Búsqueda global.
    let searchTimer;
    document.addEventListener('input', (event) => {
      if (!event.target.matches('[data-search-input]')) return;
      if (document.body.dataset.page !== 'index') return;
      clearTimeout(searchTimer);
      const value = event.target.value;
      searchTimer = setTimeout(() => {
        document.dispatchEvent(new CustomEvent('forum:search-change', { detail: { value } }));
      }, 220);
    });

    document.addEventListener('submit', (event) => {
      const form = event.target.closest('[data-search-form]');
      if (!form) return;
      event.preventDefault();
      const input = form.querySelector('[data-search-input]');
      const value = input ? input.value.trim() : '';
      if (document.body.dataset.page === 'index') {
        document.dispatchEvent(new CustomEvent('forum:search-change', { detail: { value, immediate: true } }));
        const params = new URLSearchParams(window.location.search);
        if (value) params.set('q', value);
        else params.delete('q');
        const query = params.toString();
        window.history.replaceState({}, '', `index.html${query ? `?${query}` : ''}`);
        document.querySelector('main')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.location.href = `index.html${value ? `?q=${encodeURIComponent(value)}` : ''}`;
      }
    });

    // Atajos de teclado.
    document.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        const input = document.querySelector('[data-search-input]');
        if (input) {
          event.preventDefault();
          input.focus();
          input.select();
        }
      }

      if (event.key === 'Escape') {
        closeAllMenus();
        setDrawer(false);
        if (activeModal) closeModal(activeModal);
      }

      // Foco atrapado dentro del modal abierto.
      if (event.key === 'Tab' && activeModal) {
        const dialog = activeModal.querySelector('[role="dialog"]') || activeModal;
        const focusable = focusableIn(dialog);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    // Clic en el fondo del modal (fuera de la tarjeta).
    document.addEventListener('click', (event) => {
      if (event.target.classList && event.target.classList.contains('modal')) {
        closeModal(event.target);
      }
    });

    // Cerrar el menú móvil al ampliar la ventana.
    window.addEventListener('resize', debounce(() => {
      if (window.innerWidth > 900) setDrawer(false);
    }, 120));

    // Actualizar cabecera si cambia la sesión o el usuario.
    document.addEventListener('forum:user-updated', () => renderHeader());
  }

  /* ------------------------------------------------------------------------
     Datos de demostración
     ------------------------------------------------------------------------ */

  // Hash ligero y determinista para la demo local. No es criptográfico:
  // en una aplicación real las contraseñas se validarían en el servidor.
  function hashPassword(password, salt) {
    const input = `${salt}::${password}::nexo`;
    let h1 = 0xdeadbeef ^ salt.length;
    let h2 = 0x41c6ce57 ^ salt.length;
    for (let i = 0; i < input.length; i += 1) {
      const code = input.charCodeAt(i);
      h1 = Math.imul(h1 ^ code, 2654435761);
      h2 = Math.imul(h2 ^ code, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }

  function passwordRecord(password) {
    const salt = uid('salt');
    return {
      salt,
      passwordHash: hashPassword(password, salt),
      passwordAlgo: 'demo-hash-v1'
    };
  }

  function verifyPassword(password, user) {
    if (!user || !user.salt || !user.passwordHash) return false;
    return hashPassword(password, user.salt) === user.passwordHash;
  }

  function minutesAgo(minutes) {
    return new Date(Date.now() - minutes * 60 * 1000).toISOString();
  }

  function monthsAgo(months) {
    const date = new Date();
    date.setMonth(date.getMonth() - months);
    return date.toISOString();
  }

  function seedComments() {
    return {
      'seed-1': [
        {
          id: 'comment-1-1',
          authorId: 'user-mateo',
          content: 'Estoy construyendo una pequeña herramienta para organizar lecturas. La idea nació de mi propio caos con las pestañas abiertas. 😅',
          createdAt: minutesAgo(28),
          likes: ['user-valentina', 'user-lucia'],
          replies: [
            {
              id: 'comment-1-1-1',
              authorId: 'user-valentina',
              content: '¡Me encanta! Justo necesito algo así. ¿La vas a compartir cuando esté lista?',
              createdAt: minutesAgo(20),
              likes: ['user-mateo'],
              replies: []
            }
          ]
        },
        {
          id: 'comment-1-2',
          authorId: 'user-lucia',
          content: 'Yo estoy preparando una serie de ilustraciones sobre hábitos creativos. Llevo tres meses y por fin veo la luz al final del túnel.',
          createdAt: minutesAgo(16),
          likes: ['user-valentina', 'user-diego'],
          replies: []
        }
      ],
      'seed-2': [
        {
          id: 'comment-2-1',
          authorId: 'user-sofia',
          content: 'Qué alegría ver crecer este espacio. Llegué hace un mes y ya he aprendido muchísimo. ¡Gracias al equipo! 💜',
          createdAt: minutesAgo(95),
          likes: ['user-mateo', 'user-valentina', 'user-lucia'],
          replies: []
        }
      ],
      'seed-3': [
        {
          id: 'comment-3-1',
          authorId: 'user-diego',
          content: '¿La sesión quedará grabada? Me encantaría asistir, pero tengo otra reunión a esa hora.',
          createdAt: minutesAgo(190),
          likes: ['user-lucia'],
          replies: [
            {
              id: 'comment-3-1-1',
              authorId: 'user-lucia',
              content: '¡Sí! La subiremos a la sección de Eventos al día siguiente. Te aviso por aquí.',
              createdAt: minutesAgo(174),
              likes: ['user-diego'],
              replies: []
            }
          ]
        }
      ],
      'seed-5': [
        {
          id: 'comment-5-1',
          authorId: 'user-valentina',
          content: 'Empieza por lo básico: HTML semántico, contraste suficiente y navegación con teclado. No intentes arreglarlo todo de una vez; revisa una pantalla por semana.',
          createdAt: minutesAgo(420),
          likes: ['user-sofia', 'user-mateo'],
          replies: []
        }
      ],
      'seed-6': [
        {
          id: 'comment-6-1',
          authorId: 'user-sofia',
          content: 'Añado uno: "Diseño y café". Son conversaciones cortitas y perfectas para empezar el día.',
          createdAt: minutesAgo(1350),
          likes: ['user-valentina'],
          replies: []
        }
      ],
      'seed-7': [
        {
          id: 'comment-7-1',
          authorId: 'user-lucia',
          content: 'Acabo de terminar una que se llama "La última frontera". No digo nada más para no hacer spoilers, pero prepárate.',
          createdAt: minutesAgo(1600),
          likes: ['user-mateo', 'user-diego'],
          replies: []
        }
      ]
    };
  }

  function seedPosts() {
    const comments = seedComments();
    return [
      {
        id: 'seed-1',
        authorId: 'user-valentina',
        category: 'general',
        title: '¿Qué proyecto estás construyendo esta semana?',
        content: 'Me encanta empezar la semana conociendo lo que hace la comunidad.\n\nCuéntanos: ¿en qué estás trabajando? Puede ser un proyecto personal, una idea que todavía no tiene forma o ese pequeño hábito que estás intentando mantener.\n\nNo importa si está terminado o recién empieza. A veces compartir una idea es el primer paso para hacerla realidad. ✨',
        createdAt: minutesAgo(42),
        updatedAt: null,
        likes: ['user-mateo', 'user-lucia', 'user-sofia'],
        comments: comments['seed-1']
      },
      {
        id: 'seed-2',
        authorId: 'user-mateo',
        category: 'noticias',
        title: 'Conexzion Crew llega a 2.500 miembros: gracias por hacerlo posible',
        content: 'Hace unos meses abrimos este espacio con una idea sencilla: crear un lugar donde preguntar no dé vergüenza y compartir lo que sabes sea parte de la experiencia.\n\nHoy somos 2.500 personas aprendiendo en compañía. Gracias por cada respuesta, cada duda y cada conversación.\n\nPara celebrarlo, esta semana tendremos dos encuentros virtuales y una ronda de presentaciones. ¡Nos vemos en los comentarios!',
        createdAt: minutesAgo(120),
        updatedAt: null,
        likes: ['user-valentina', 'user-lucia', 'user-diego', 'user-sofia'],
        comments: comments['seed-2']
      },
      {
        id: 'seed-3',
        authorId: 'user-lucia',
        category: 'eventos',
        title: 'Encuentro virtual de creadores · jueves a las 19:00',
        content: 'El próximo jueves nos encontramos para conversar sobre procesos creativos, bloqueos y esas pequeñas rutinas que nos ayudan a avanzar.\n\nFormato: una hora, cámara opcional y muchas ganas de compartir. Habrá un espacio de preguntas al final.\n\nSi quieres participar, deja un comentario y te enviaré el enlace de la videollamada. También subiremos la grabación a la comunidad.',
        createdAt: minutesAgo(245),
        updatedAt: null,
        likes: ['user-valentina', 'user-mateo', 'user-diego'],
        comments: comments['seed-3']
      },
      {
        id: 'seed-4',
        authorId: 'user-diego',
        category: 'ayuda',
        title: '¿Cómo organizan sus notas, ideas y pendientes?',
        content: 'Estoy intentando salir del caos de tener notas repartidas entre cinco aplicaciones distintas.\n\nMe interesa conocer vuestro sistema: ¿usan una sola herramienta? ¿Papel? ¿Métodos como GTD? ¿Alguna plantilla que les funcione especialmente bien?\n\nBusco algo simple que pueda mantener en el tiempo sin dedicarle más tiempo a organizar que a hacer. Se agradece cualquier consejo.',
        createdAt: minutesAgo(360),
        updatedAt: null,
        likes: ['user-valentina', 'user-sofia'],
        comments: []
      },
      {
        id: 'seed-5',
        authorId: 'user-sofia',
        category: 'preguntas',
        title: '¿Cuál es la mejor forma de empezar con accesibilidad web?',
        content: 'Quiero incorporar accesibilidad en un proyecto que ya está en marcha, pero no sé por dónde empezar sin abrumarme.\n\n¿Qué revisarían primero? ¿Hay alguna herramienta o lectura que recomienden para alguien que recién comienza?\n\nMi objetivo es que el sitio sea más fácil de usar para todas las personas, no solo cumplir una lista.',
        createdAt: minutesAgo(480),
        updatedAt: null,
        likes: ['user-mateo', 'user-lucia', 'user-valentina'],
        comments: comments['seed-5']
      },
      {
        id: 'seed-6',
        authorId: 'user-valentina',
        category: 'recomendaciones',
        title: '5 podcasts que me acompañan mientras diseño',
        content: 'Últimamente me han preguntado mucho qué escucho mientras trabajo. Estos son los cinco que más disfruto ahora mismo:\n\n1. Diseño y café — conversaciones honestas sobre la profesión.\n2. Historias para no dormir — narrativa y creatividad.\n3. Futuro imperfecto — tecnología con mirada humana.\n4. La mesa de los viernes — cultura y recomendaciones.\n5. En voz baja — entrevistas largas y pausadas.\n\n¿Cuál es su favorito? Siempre estoy buscando nuevas recomendaciones.',
        createdAt: minutesAgo(1440),
        updatedAt: null,
        likes: ['user-sofia', 'user-mateo'],
        comments: comments['seed-6']
      },
      {
        id: 'seed-7',
        authorId: 'user-mateo',
        category: 'entretenimiento',
        title: 'Comparte la última serie que te atrapó',
        content: 'Hace tiempo que no encuentro algo que me enganche de verdad. Me gustan las historias con personajes complejos, no tanto las series de acción sin pausa.\n\n¿Qué han visto últimamente que les haya dejado pensando? Puede ser de cualquier plataforma, incluso de esas que ya nadie recuerda.\n\nLes dejo mi recomendación: una miniserie de cuatro capítulos que me tuvo una semana entera dándole vueltas al final.',
        createdAt: minutesAgo(1680),
        updatedAt: null,
        likes: ['user-lucia', 'user-diego', 'user-valentina'],
        comments: comments['seed-7']
      },
      {
        id: 'seed-8',
        authorId: 'user-lucia',
        category: 'general',
        title: 'Presentaciones: cuéntanos quién eres en tres líneas',
        content: 'Hace poco hemos recibido muchas personas nuevas, así que me pareció lindo abrir un espacio para presentarnos.\n\nYo empiezo: soy ilustradora, vivo cerca del mar y paso demasiado tiempo pensando en paletas de color. Llegué aquí buscando una comunidad más humana para hablar de procesos creativos.\n\n¿Y tú? ¿Qué te trajo a Conexzion Crew?',
        createdAt: minutesAgo(2940),
        updatedAt: null,
        likes: ['user-valentina', 'user-mateo', 'user-sofia'],
        comments: []
      }
    ];
  }

  // Conserva las cuentas creadas con la marca anterior y actualiza solo el
  // dominio de los correos de demostración. Las claves de LocalStorage se
  // mantienen intactas para no perder datos existentes.
  function migrateDemoEmails() {
    const users = getUsers();
    let changed = false;
    users.forEach((user) => {
      if (user.email && /@(nexo|conexzon)\.local$/i.test(user.email)) {
        user.email = user.email.replace(/@(nexo|conexzon)\.local$/i, '@conexzion.local');
        changed = true;
      }
    });
    if (changed) saveUsers(users);
  }

  // Garantiza que la cuenta de administración exista incluso si la demo ya
  // tenía datos guardados antes de añadirla.
  function ensureAdminAccount() {
    const users = getUsers();
    if (!users.length) return;

    const normalizedEmail = ADMIN_ACCOUNT.email.toLowerCase();
    const admin = users.find((user) => user.id === ADMIN_ACCOUNT.id)
      || users.find((user) => user.email.toLowerCase() === normalizedEmail)
      || users.find((user) => user.username.toLowerCase() === ADMIN_ACCOUNT.username);

    if (!admin) {
      users.push(createAdminUser());
      saveUsers(users);
      return;
    }

    let changed = false;
    if (admin.email !== ADMIN_ACCOUNT.email) {
      admin.email = ADMIN_ACCOUNT.email;
      changed = true;
    }
    if (admin.name !== ADMIN_ACCOUNT.name) {
      admin.name = ADMIN_ACCOUNT.name;
      changed = true;
    }
    if (admin.role !== 'admin') {
      admin.role = 'admin';
      changed = true;
    }

    const usernameTaken = users.some(
      (user) => user !== admin && user.username.toLowerCase() === ADMIN_ACCOUNT.username
    );
    if (!usernameTaken && admin.username !== ADMIN_ACCOUNT.username) {
      admin.username = ADMIN_ACCOUNT.username;
      changed = true;
    }

    // Si la cuenta se creó con otra contraseña, se restablece a la solicitada.
    if (!verifyPassword(ADMIN_ACCOUNT.password, admin)) {
      Object.assign(admin, passwordRecord(ADMIN_ACCOUNT.password));
      changed = true;
    }

    if (changed) saveUsers(users);
  }

  function createAdminUser() {
    return {
      id: ADMIN_ACCOUNT.id,
      name: ADMIN_ACCOUNT.name,
      username: ADMIN_ACCOUNT.username,
      email: ADMIN_ACCOUNT.email,
      ...passwordRecord(ADMIN_ACCOUNT.password),
      bio: ADMIN_ACCOUNT.bio,
      avatarColor: ADMIN_ACCOUNT.avatarColor,
      joinedAt: monthsAgo(24),
      role: 'admin'
    };
  }

  // Deja un único administrador en los datos de demostración. La migración se
  // aplica una sola vez para no revertir promociones hechas desde el panel.
  function migrateSingleAdminRole() {
    const stored = readStorage(STORAGE_KEYS.migrations, {});
    const migrations = stored && typeof stored === 'object' ? stored : {};
    if (migrations.singleAdminRole) return;

    const users = getUsers();
    let changed = false;
    users.forEach((user) => {
      if (user.id === 'user-valentina' && user.role === 'admin') {
        user.role = 'member';
        changed = true;
      }
    });

    if (changed && !saveUsers(users)) return;
    migrations.singleAdminRole = true;
    writeStorage(STORAGE_KEYS.migrations, migrations);
  }

  function seedData() {
    if (!storageAvailable()) return;
    migrateDemoEmails();
    ensureAdminAccount();
    migrateSingleAdminRole();
    const storedUsers = getUsers();
    const seedState = readStorage(STORAGE_KEYS.seed, null);
    const storedPosts = getPosts();

    if (storedUsers.length === 0) {
      const password = passwordRecord('Demo1234!');
      const users = [
        createAdminUser(),
        {
          id: 'user-valentina',
          name: 'Valentina Ríos',
          username: 'valen',
          email: 'demo@conexzion.local',
          ...password,
          bio: 'Diseñadora de producto y coleccionista de ideas. Me gusta construir espacios donde las personas se sientan escuchadas.',
          avatarColor: '#6c5ce7',
          joinedAt: monthsAgo(14),
          role: 'member'
        },
        {
          id: 'user-mateo',
          name: 'Mateo Silva',
          username: 'mateo',
          email: 'mateo@conexzion.local',
          ...passwordRecord('Demo1234!'),
          bio: 'Desarrollador front-end, lector compulsivo y aprendiz de cerámica. Defiendo el café de especialidad y el código sencillo.',
          avatarColor: '#0ea5e9',
          joinedAt: monthsAgo(12),
          role: 'member'
        },
        {
          id: 'user-lucia',
          name: 'Lucía Torres',
          username: 'lucia',
          email: 'lucia@conexzion.local',
          ...passwordRecord('Demo1234!'),
          bio: 'Ilustradora y tallerista. Creo en el poder de las conversaciones para desbloquear ideas.',
          avatarColor: '#f97316',
          joinedAt: monthsAgo(10),
          role: 'member'
        },
        {
          id: 'user-diego',
          name: 'Diego Fernández',
          username: 'diego',
          email: 'diego@conexzion.local',
          ...passwordRecord('Demo1234!'),
          bio: 'Consultor, curioso profesional y organizador frustrado. Aquí para aprender de todas las personas.',
          avatarColor: '#10b981',
          joinedAt: monthsAgo(8),
          role: 'member'
        },
        {
          id: 'user-sofia',
          name: 'Sofía Ramírez',
          username: 'sofia',
          email: 'sofia@conexzion.local',
          ...passwordRecord('Demo1234!'),
          bio: 'Productora audiovisual y entusiasta de la accesibilidad. Siempre con una pregunta bajo el brazo.',
          avatarColor: '#ec4899',
          joinedAt: monthsAgo(6),
          role: 'member'
        }
      ];
      saveUsers(users);

      if (!storedPosts.length) {
        savePostsLocal(seedPosts());
      }

      const notifications = [
        {
          id: 'notif-seed-1',
          userId: 'user-valentina',
          actorId: 'user-mateo',
          type: 'like',
          postId: 'seed-1',
          commentId: null,
          message: '',
          read: false,
          createdAt: minutesAgo(22)
        },
        {
          id: 'notif-seed-2',
          userId: 'user-valentina',
          actorId: 'user-lucia',
          type: 'reply',
          postId: 'seed-1',
          commentId: 'comment-1-1-1',
          message: '',
          read: false,
          createdAt: minutesAgo(14)
        },
        {
          id: 'notif-seed-3',
          userId: 'user-valentina',
          actorId: 'user-sofia',
          type: 'like',
          postId: 'seed-6',
          commentId: null,
          message: '',
          read: true,
          createdAt: minutesAgo(700)
        }
      ];
      saveNotifications(notifications);
      writeStorage(STORAGE_KEYS.seed, { version: SEED_VERSION, seededAt: new Date().toISOString() });
      return;
    }

    if (!seedState && !storedPosts.length && storedUsers.some((user) => user.id === 'user-valentina')) {
      savePostsLocal(seedPosts());
      writeStorage(STORAGE_KEYS.seed, { version: SEED_VERSION, seededAt: new Date().toISOString() });
    }
  }

  /* ------------------------------------------------------------------------
     Inicio
     ------------------------------------------------------------------------ */

  async function bootstrap() {
    seedData();
    const hydration = await hydratePostsFromServer();
    if (!hydration.ok) {
      const message =
        hydration.reason === 'unsupported'
          ? 'Abre el foro con «python3 server.py 8000» para guardar las publicaciones en el servidor.'
          : 'No se pudo conectar con el servidor. Inicia «python3 server.py 8000» para guardar las publicaciones.';
      toast(message, 'error', 'Servidor no disponible');
    }
    renderHeader();
    renderSidebar();
    initGlobalEvents();
    consumeFlash();

    document.querySelectorAll('[data-current-year]').forEach((element) => {
      element.textContent = String(new Date().getFullYear());
    });

    if (!storageAvailable()) {
      toast(
        'LocalStorage no está disponible. Habilítalo o usa un servidor local para guardar tus datos.',
        'error',
        'Almacenamiento no disponible'
      );
    }
  }

  /* ------------------------------------------------------------------------
     API pública compartida
     ------------------------------------------------------------------------ */

  Forum.storageKeys = STORAGE_KEYS;
  Forum.categories = CATEGORIES;
  Forum.avatarColors = AVATAR_COLORS;

  Forum.icon = icon;
  Forum.escapeHTML = escapeHTML;
  Forum.uid = uid;
  Forum.safeColor = safeColor;
  Forum.safeImage = safeImage;
  Forum.storage = {
    read: readStorage,
    write: writeStorage,
    remove: removeStorage
  };

  Forum.getUsers = getUsers;
  Forum.saveUsers = saveUsers;
  Forum.getUser = getUser;
  Forum.getUserByUsername = getUserByUsername;
  Forum.getPosts = getPosts;
  Forum.savePosts = savePosts;
  Forum.savePostsLocal = savePostsLocal;
  Forum.hydratePosts = hydratePostsFromServer;
  Forum.postsServerState = () => postsServerState;
  Forum.getCategory = getCategory;

  Forum.getCurrentUser = getCurrentUser;
  Forum.setSession = setSession;
  Forum.clearSession = clearSession;
  Forum.primaryAdminId = ADMIN_ACCOUNT.id;

  Forum.avatar = avatar;
  Forum.brand = brand;
  Forum.logoMark = logoMark;
  Forum.initials = initials;
  Forum.timeAgo = timeAgo;
  Forum.formatDate = formatDate;
  Forum.debounce = debounce;
  Forum.safeRedirect = safeRedirect;
  Forum.relativeDate = minutesAgo;

  Forum.getNotifications = getNotifications;
  Forum.createNotification = createNotification;
  Forum.notifyNewPost = notifyNewPost;
  Forum.markAllNotificationsRead = markAllNotificationsRead;
  Forum.updateNotificationUI = updateNotificationUI;

  Forum.toast = toast;
  Forum.setFlash = setFlash;
  Forum.consumeFlash = consumeFlash;

  Forum.openModal = openModal;
  Forum.closeModal = closeModal;
  Forum.confirm = confirmDialog;
  Forum.requireAuth = requireAuth;

  Forum.renderHeader = renderHeader;
  Forum.refreshHeader = refreshHeader;
  Forum.renderSidebar = renderSidebar;
  Forum.updateSearchValue = updateSearchValue;
  Forum.setDrawer = setDrawer;

  Forum.hashPassword = hashPassword;
  Forum.passwordRecord = passwordRecord;
  Forum.verifyPassword = verifyPassword;

  Forum.ready = bootstrap();
})();
