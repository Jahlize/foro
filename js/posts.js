/* ==========================================================================
   CONEXZON CREW · Comunidad
   posts.js — publicaciones, feed, búsqueda, likes, comentarios y perfiles
   ========================================================================== */

(function () {
  'use strict';

  const Forum = window.Forum;
  if (!Forum) return;

  const state = {
    category: '',
    search: '',
    sort: 'newest',
    openPostId: null,
    profileUser: null,
    profileTab: 'posts'
  };

  // undefined = sin cambios, null = quitar, string = nueva imagen en espera.
  const pendingProfileImages = {
    avatar: undefined,
    cover: undefined
  };

  const PROFILE_IMAGE_CONFIG = {
    avatar: { width: 512, height: 512, maxBytes: 12 * 1024 * 1024 },
    cover: { width: 1600, height: 640, maxBytes: 12 * 1024 * 1024 }
  };

  // Límites de los adjuntos de una publicación. Las imágenes se optimizan
  // antes de guardarse y los embeds solo conservan la URL canónica.
  const POST_MEDIA_CONFIG = {
    maxImages: 4,
    maxImageBytes: 12 * 1024 * 1024,
    maxSide: 1600,
    maxEmbeds: 3
  };

  let pendingPostImages = [];
  let composerToken = 0;
  let postImagesProcessing = false;
  let draftTimer = null;
  const DRAFT_DEBOUNCE = 500;

  let eventsBound = false;

  /* ------------------------------------------------------------------------
     Utilidades de datos
     ------------------------------------------------------------------------ */

  function currentUser() {
    return Forum.getCurrentUser();
  }

  function getPost(id) {
    return Forum.getPosts().find((post) => post.id === id) || null;
  }

  function canManagePost(post) {
    const user = currentUser();
    if (!user || !post) return false;
    // El autor gestiona sus publicaciones y el administrador puede moderar
    // las de cualquier miembro.
    return post.authorId === user.id || user.role === 'admin';
  }

  function commentCount(post) {
    const countComments = (comments) =>
      (comments || []).reduce((total, comment) => total + 1 + countComments(comment.replies), 0);
    return countComments(post.comments);
  }

  function walkComments(comments, callback) {
    (comments || []).forEach((comment) => {
      callback(comment, comments);
      walkComments(comment.replies, callback);
    });
  }

  function findComment(post, commentId) {
    let found = null;
    walkComments(post.comments, (comment, siblings) => {
      if (comment.id === commentId) found = { comment, siblings };
    });
    return found;
  }

  function collectUserComments(userId) {
    const result = [];
    Forum.getPosts().forEach((post) => {
      const walk = (comments, parentId = null) => {
        (comments || []).forEach((comment) => {
          if (comment.authorId === userId) {
            result.push({
              ...comment,
              postId: post.id,
              postTitle: post.title,
              parentId
            });
          }
          walk(comment.replies, comment.id);
        });
      };
      walk(post.comments);
    });
    return result.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  function normalizeSearch(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function postScore(post) {
    return (post.likes || []).length * 2 + commentCount(post) * 3;
  }

  /* ------------------------------------------------------------------------
     Multimedia de las publicaciones
     ------------------------------------------------------------------------ */

  // Convierte texto pegado por el usuario en una URL segura. Acepta enlaces
  // sin protocolo, pero descarta credenciales, puertos y esquemas peligrosos.
  function parseHttpUrl(value) {
    let raw = String(value || '').trim();
    if (!raw) return null;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw}`;
    let url = null;
    try {
      url = new URL(raw);
    } catch (error) {
      return null;
    }
    if (!/^https?:$/.test(url.protocol)) return null;
    if (url.username || url.password || url.port) return null;
    url.hash = '';
    return url;
  }

  function youtubeEmbed(url) {
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const parts = url.pathname.split('/').filter(Boolean);
    let id = '';
    let list = url.searchParams.get('list') || '';

    if (host === 'youtu.be') {
      id = parts[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parts[0] === 'watch') id = url.searchParams.get('v') || '';
      else if (['shorts', 'live', 'embed', 'v'].includes(parts[0])) id = parts[1] || '';
      else if (parts[0] === 'playlist') list = url.searchParams.get('list') || '';
    } else {
      return null;
    }

    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) id = '';
    if (!/^[A-Za-z0-9_-]{10,50}$/.test(list)) list = '';
    if (!id && !list) return null;

    const params = new URLSearchParams({ rel: '0', modestbranding: '1' });
    if (id && list) params.set('list', list);
    const src = id
      ? `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`
      : `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(list)}`;

    return {
      provider: 'youtube',
      label: 'YouTube',
      icon: 'film',
      src,
      source: id
        ? `https://www.youtube.com/watch?v=${id}${list ? `&list=${list}` : ''}`
        : `https://www.youtube.com/playlist?list=${list}`,
      aspect: 'video',
      allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'
    };
  }

  function spotifyEmbed(url) {
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host !== 'open.spotify.com' && host !== 'play.spotify.com') return null;

    let parts = url.pathname.split('/').filter(Boolean);
    if (/^intl-[a-z]{2}$/i.test(parts[0] || '')) parts = parts.slice(1);
    if (parts[0] === 'embed') parts = parts.slice(1);

    const type = (parts[0] || '').toLowerCase();
    const id = parts[1] || '';
    const types = ['track', 'album', 'playlist', 'episode', 'show', 'artist'];
    if (!types.includes(type) || !/^[A-Za-z0-9]{16,32}$/.test(id)) return null;

    return {
      provider: 'spotify',
      label: 'Spotify',
      icon: 'music',
      src: `https://open.spotify.com/embed/${type}/${id}`,
      source: `https://open.spotify.com/${type}/${id}`,
      height: type === 'track' ? 152 : (type === 'episode' ? 232 : 352),
      allow: 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture'
    };
  }

  function appleMusicEmbed(url) {
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (!['music.apple.com', 'embed.music.apple.com', 'geo.music.apple.com'].includes(host)) return null;

    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length < 3 || !/^[a-z]{2}$/i.test(parts[0])) return null;
    const type = (parts[1] || '').toLowerCase();
    if (!['album', 'playlist', 'song', 'music-video', 'artist'].includes(type)) return null;

    const path = `/${parts.join('/')}`;
    const trackId = url.searchParams.get('i') || '';
    const query = /^\d+$/.test(trackId) ? `?i=${trackId}` : '';

    return {
      provider: 'apple-music',
      label: 'Apple Music',
      icon: 'music',
      src: `https://embed.music.apple.com${path}${query}`,
      source: `https://music.apple.com${path}${query}`,
      height: query || type === 'song' ? 175 : 450,
      allow: 'autoplay *; encrypted-media *; clipboard-write'
    };
  }

  function soundcloudEmbed(url) {
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (!['soundcloud.com', 'm.soundcloud.com'].includes(host)) return null;

    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    if (['discover', 'stream', 'you', 'search', 'upload', 'settings', 'pages'].includes(parts[0])) return null;

    const path = parts[1] === 'sets' && parts[2]
      ? parts.slice(0, 3).join('/')
      : parts.slice(0, 2).join('/');
    const source = `https://soundcloud.com/${path}`;
    const src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(source)}&color=%236558e8&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&visual=false`;

    return {
      provider: 'soundcloud',
      label: 'SoundCloud',
      icon: 'music',
      src,
      source,
      height: 166,
      allow: 'autoplay'
    };
  }

  function vimeoEmbed(url) {
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host !== 'vimeo.com' && host !== 'player.vimeo.com') return null;

    const parts = url.pathname.split('/').filter(Boolean);
    const index = parts[0] === 'video' ? 1 : 0;
    const id = parts[index] || '';
    if (!/^\d{6,12}$/.test(id)) return null;

    const hash = parts[index + 1] && /^[a-z0-9]{6,24}$/i.test(parts[index + 1]) ? parts[index + 1] : '';
    return {
      provider: 'vimeo',
      label: 'Vimeo',
      icon: 'film',
      src: `https://player.vimeo.com/video/${id}${hash ? `?h=${hash}` : ''}`,
      source: `https://vimeo.com/${id}${hash ? `/${hash}` : ''}`,
      aspect: 'video',
      allow: 'autoplay; fullscreen; picture-in-picture'
    };
  }

  // Solo se permiten proveedores conocidos; el HTML del embed se construye a
  // partir de identificadores validados, nunca insertando el HTML del usuario.
  function buildEmbed(value) {
    const url = parseHttpUrl(value);
    if (!url) return null;
    return youtubeEmbed(url)
      || spotifyEmbed(url)
      || appleMusicEmbed(url)
      || soundcloudEmbed(url)
      || vimeoEmbed(url);
  }

  function postImages(post) {
    const images = Array.isArray(post && post.images) ? post.images : [];
    return [...new Set(images.map((image) => Forum.safeImage(image)).filter(Boolean))].slice(0, POST_MEDIA_CONFIG.maxImages);
  }

  function postMediaMarkup(post) {
    const images = postImages(post);
    if (!images.length) return '';
    const title = String(post.title || 'publicación');
    return `
      <div class="post-media" data-count="${images.length}" data-post-media="${Forum.escapeHTML(post.id)}">
        ${images.map((src, index) => `
          <button class="post-media-item" type="button"
            data-action="open-image" data-post-id="${Forum.escapeHTML(post.id)}" data-image-index="${index}"
            aria-label="Ampliar imagen ${index + 1} de ${images.length}">
            <img src="${Forum.escapeHTML(src)}" alt="Imagen ${index + 1} de la publicación ${Forum.escapeHTML(title)}" loading="lazy" decoding="async">
          </button>
        `).join('')}
      </div>
    `;
  }

  function postEmbedsMarkup(post) {
    const urls = Array.isArray(post && post.embeds) ? post.embeds : [];
    const embeds = urls.map((url) => buildEmbed(url)).filter(Boolean).slice(0, POST_MEDIA_CONFIG.maxEmbeds);
    if (!embeds.length) return '';

    return `
      <div class="post-embeds">
        ${embeds.map((embed) => `
          <figure class="post-embed" data-provider="${embed.provider}">
            <div class="post-embed-frame ${embed.aspect === 'video' ? 'is-video' : ''}"
              ${embed.height ? `style="height:${embed.height}px"` : ''}>
              <iframe src="${Forum.escapeHTML(embed.src)}" title="${Forum.escapeHTML(embed.label)}"
                loading="lazy" allow="${Forum.escapeHTML(embed.allow)}" allowfullscreen
                referrerpolicy="strict-origin-when-cross-origin"></iframe>
            </div>
            <figcaption>${Forum.icon(embed.icon)} <span>${Forum.escapeHTML(embed.label)}</span> · Reproductor incrustado</figcaption>
          </figure>
        `).join('')}
      </div>
    `;
  }

  function ensureImageLightbox() {
    let modal = document.getElementById('image-lightbox');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.className = 'modal image-lightbox';
    modal.id = 'image-lightbox';
    modal.hidden = true;
    modal.innerHTML = `
      <div class="modal-backdrop" data-close-modal></div>
      <div class="modal-card modal-lg" role="dialog" aria-modal="true" aria-label="Imagen ampliada">
        <div class="image-lightbox-head">
          <span data-lightbox-caption>Imagen</span>
          <button class="icon-btn" type="button" data-close-modal aria-label="Cerrar imagen">${Forum.icon('x')}</button>
        </div>
        <img data-lightbox-image src="" alt="">
      </div>
    `;
    document.body.appendChild(modal);
    return modal;
  }

  function openImageLightbox(postId, index) {
    const post = getPost(postId);
    if (!post) return;
    const images = postImages(post);
    const position = Number(index);
    const src = images[position];
    if (!src) return;

    const modal = ensureImageLightbox();
    const image = modal.querySelector('[data-lightbox-image]');
    const caption = modal.querySelector('[data-lightbox-caption]');
    if (image) {
      image.src = src;
      image.alt = `Imagen ${position + 1} de ${images.length} de la publicación ${post.title}`;
    }
    if (caption) {
      caption.textContent = `${position + 1} / ${images.length} · ${post.title}`;
    }
    Forum.openModal(modal);
  }

  function categoryBadge(category, extraClass = '') {
    return `<a class="category-badge ${extraClass}" href="index.html?category=${category.id}"
      data-category-link="${category.id}" style="--cat-color:${category.color}">
      ${Forum.icon(category.icon)} <span>${Forum.escapeHTML(category.name)}</span>
    </a>`;
  }

  function postMenu(post) {
    return `
      <div class="menu post-menu">
        <button class="icon-btn icon-btn-sm" type="button" data-toggle-menu aria-label="Opciones de la publicación" aria-expanded="false">
          ${Forum.icon('more-horizontal')}
        </button>
        <div class="menu-panel menu-right">
          <button class="menu-item" type="button" data-action="edit-post" data-post-id="${post.id}">
            ${Forum.icon('edit-3')} Editar publicación
          </button>
          <button class="menu-item danger" type="button" data-action="delete-post" data-post-id="${post.id}">
            ${Forum.icon('trash-2')} Eliminar publicación
          </button>
        </div>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Tarjetas de publicación
     ------------------------------------------------------------------------ */

  function postCard(post) {
    const author = Forum.getUser(post.authorId);
    const category = Forum.getCategory(post.category);
    const user = currentUser();
    const liked = Boolean(user && (post.likes || []).includes(user.id));
    const totalComments = commentCount(post);
    const content = String(post.content || '');
    const excerpt = content.length > 280 ? `${content.slice(0, 280).trim()}…` : content;

    return `
      <article class="post-card" data-post-card="${post.id}">
        <header class="post-card-head">
          <a class="post-author" href="profile.html?id=${encodeURIComponent(post.authorId)}" aria-label="Ver perfil de ${Forum.escapeHTML(author ? author.name : 'usuario')}">
            ${Forum.avatar(author, 'md')}
          </a>
          <div class="post-author-copy">
            <a class="post-author-name" href="profile.html?id=${encodeURIComponent(post.authorId)}">${Forum.escapeHTML(author ? author.name : 'Usuario eliminado')}</a>
            <span class="post-meta">
              ${author ? `@${Forum.escapeHTML(author.username)}` : '@usuario'} <span aria-hidden="true">·</span>
              <time datetime="${post.createdAt}" title="${Forum.formatDate(post.createdAt)}">${Forum.timeAgo(post.createdAt)}</time>
              ${post.updatedAt ? '<span class="edited-label">· editado</span>' : ''}
            </span>
          </div>
          ${categoryBadge(category)}
          ${canManagePost(post) ? postMenu(post) : ''}
        </header>

        <a class="post-title" href="index.html?post=${encodeURIComponent(post.id)}" data-action="open-post" data-post-id="${post.id}">
          ${Forum.escapeHTML(post.title)}
        </a>
        ${excerpt ? `<p class="post-excerpt">${Forum.escapeHTML(excerpt)}</p>` : ''}
        ${postMediaMarkup(post)}
        ${postEmbedsMarkup(post)}

        <footer class="post-footer">
          <button class="post-action like-action ${liked ? 'is-liked' : ''}" type="button"
            data-action="like-post" data-post-id="${post.id}" aria-pressed="${liked}"
            aria-label="${liked ? 'Quitar me gusta' : 'Me gusta'} a esta publicación">
            ${Forum.icon('heart')}
            <span data-like-count>${(post.likes || []).length}</span>
            <span class="action-label">Me gusta</span>
          </button>
          <button class="post-action" type="button" data-action="open-post" data-post-id="${post.id}" aria-label="Ver los comentarios de esta publicación">
            ${Forum.icon('message-circle')}
            <span data-comment-count="${post.id}">${totalComments}</span>
            <span class="action-label">Comentarios</span>
          </button>
          <button class="post-action share-action" type="button" data-action="share-post" data-post-id="${post.id}">
            ${Forum.icon('share-2')} <span class="action-label">Compartir</span>
          </button>
          <span class="post-footer-spacer"></span>
          <span class="post-reading-time">${Forum.icon('clock')} ${Math.max(1, Math.ceil(content.split(/\s+/).length / 180))} min de lectura</span>
        </footer>
      </article>
    `;
  }

  /* ------------------------------------------------------------------------
     Feed principal
     ------------------------------------------------------------------------ */

  function filteredPosts() {
    const users = Forum.getUsers();
    const search = normalizeSearch(state.search);
    let posts = Forum.getPosts().slice();

    if (state.category) {
      posts = posts.filter((post) => post.category === state.category);
    }

    if (search) {
      posts = posts.filter((post) => {
        const author = users.find((user) => user.id === post.authorId);
        const category = Forum.getCategory(post.category);
        const haystack = normalizeSearch(
          [post.title, post.content, category.name, category.description, author ? author.name : '', author ? author.username : ''].join(' ')
        );
        return haystack.includes(search);
      });
    }

    if (state.sort === 'popular') {
      posts.sort((a, b) => postScore(b) - postScore(a) || new Date(b.createdAt) - new Date(a.createdAt));
    } else {
      posts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    return posts;
  }

  function updateHero() {
    const user = currentUser();
    const heroTitle = document.querySelector('[data-hero-title]');
    const heroCopy = document.querySelector('[data-hero-copy]');
    const posts = Forum.getPosts();
    const comments = posts.reduce((total, post) => total + commentCount(post), 0);

    if (heroTitle) {
      heroTitle.innerHTML = user
        ? `Hola, ${Forum.escapeHTML(user.name.split(' ')[0])}. <span>¿Qué compartimos hoy?</span>`
        : 'Conversaciones que <span>suman.</span>';
    }
    if (heroCopy) {
      heroCopy.textContent = user
        ? 'Tu próxima idea puede inspirar a alguien. Pregunta, comparte un descubrimiento o abre una conversación.'
        : 'Un espacio para preguntar sin miedo, compartir lo que sabes y aprender en buena compañía.';
    }
    const statPosts = document.querySelector('[data-stat-posts]');
    const statMembers = document.querySelector('[data-stat-members]');
    const statComments = document.querySelector('[data-stat-comments]');
    if (statPosts) statPosts.textContent = posts.length;
    if (statMembers) statMembers.textContent = Forum.getUsers().length;
    if (statComments) statComments.textContent = comments;
  }

  function renderActiveFilters() {
    const host = document.getElementById('active-filters');
    if (!host) return;
    const hasFilters = Boolean(state.category || state.search);
    host.hidden = !hasFilters;
    if (!hasFilters) {
      host.innerHTML = '';
      return;
    }
    const category = state.category ? Forum.getCategory(state.category) : null;
    host.innerHTML = `
      <span class="filter-label">Filtrando por</span>
      ${category ? `<button class="filter-chip" type="button" data-clear-filter="category">
        <span class="category-dot" style="--cat-color:${category.color}"></span>
        ${Forum.escapeHTML(category.name)} ${Forum.icon('x')}
      </button>` : ''}
      ${state.search ? `<button class="filter-chip" type="button" data-clear-filter="search">
        ${Forum.icon('search')} “${Forum.escapeHTML(state.search)}” ${Forum.icon('x')}
      </button>` : ''}
      <button class="clear-filters" type="button" data-clear-filter="all">Limpiar todo</button>
    `;
  }

  function emptyFeed() {
    const iconName = state.search ? 'search' : state.category ? Forum.getCategory(state.category).icon : 'message-circle';
    return `
      <div class="empty-state">
        <span class="empty-icon">${Forum.icon(iconName)}</span>
        <h2>${state.search ? 'No encontramos coincidencias' : 'Todavía no hay conversaciones aquí'}</h2>
        <p>${state.search
          ? `Prueba con otras palabras o explora todas las categorías de la comunidad.`
          : 'Sé la primera persona en abrir una conversación en este espacio.'}</p>
        <div class="empty-actions">
          ${state.search || state.category ? '<button class="btn btn-ghost" type="button" data-clear-filter="all">Ver todo</button>' : ''}
          <button class="btn btn-primary" type="button" data-action="new-post">${Forum.icon('plus')} Crear publicación</button>
        </div>
      </div>
    `;
  }

  function renderHome() {
    const feed = document.getElementById('post-feed');
    if (!feed) return;

    const category = state.category ? Forum.getCategory(state.category) : null;
    const sortNewest = document.querySelector('[data-sort="newest"]');
    const sortPopular = document.querySelector('[data-sort="popular"]');
    if (sortNewest) {
      sortNewest.classList.toggle('is-active', state.sort === 'newest');
      sortNewest.setAttribute('aria-pressed', String(state.sort === 'newest'));
    }
    if (sortPopular) {
      sortPopular.classList.toggle('is-active', state.sort === 'popular');
      sortPopular.setAttribute('aria-pressed', String(state.sort === 'popular'));
    }

    const posts = filteredPosts();
    const feedTitle = document.getElementById('feed-title');
    const feedDescription = document.getElementById('feed-description');
    const feedCount = document.getElementById('feed-count');

    if (feedTitle) {
      feedTitle.textContent = state.search
        ? 'Resultados de búsqueda'
        : category
          ? category.name
          : state.sort === 'popular'
            ? 'Temas populares'
            : 'Conversaciones recientes';
    }
    if (feedDescription) {
      feedDescription.textContent = state.search
        ? `${posts.length} ${posts.length === 1 ? 'publicación encontrada' : 'publicaciones encontradas'} para “${state.search}”.`
        : category
          ? category.description
          : state.sort === 'popular'
            ? 'Las conversaciones con más actividad de la comunidad.'
            : 'Lo último que está pasando en Conexzion Crew.';
    }
    if (feedCount) {
      feedCount.textContent = `${posts.length} ${posts.length === 1 ? 'publicación' : 'publicaciones'}`;
    }

    feed.innerHTML = posts.length
      ? posts.map(postCard).join('')
      : emptyFeed();

    renderActiveFilters();
    Forum.renderSidebar(state.category);
    renderRightRail();
    updateHero();
    updateHomeUrl();
  }

  function updateHomeUrl() {
    if (document.body.dataset.page !== 'index') return;
    const params = new URLSearchParams();
    if (state.category) params.set('category', state.category);
    if (state.search) params.set('q', state.search);
    if (state.sort === 'popular') params.set('sort', 'popular');
    if (state.openPostId) params.set('post', state.openPostId);
    const query = params.toString();
    window.history.replaceState({}, '', `index.html${query ? `?${query}` : ''}`);
  }

  function setCategory(categoryId) {
    state.category = categoryId && Forum.categories.some((category) => category.id === categoryId) ? categoryId : '';
    state.openPostId = null;
    renderHome();
    const main = document.getElementById('main');
    if (main) {
      const y = main.getBoundingClientRect().top + window.scrollY - 90;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  }

  function setSort(sort) {
    state.sort = sort === 'popular' ? 'popular' : 'newest';
    renderHome();
  }

  function setSearch(value) {
    state.search = String(value || '').trim();
    Forum.updateSearchValue(state.search);
    renderHome();
  }

  function clearFilters(which = 'all') {
    if (which === 'category' || which === 'all') state.category = '';
    if (which === 'search' || which === 'all') {
      state.search = '';
      Forum.updateSearchValue('');
    }
    renderHome();
  }

  function renderRightRail() {
    const host = document.getElementById('right-rail');
    if (!host) return;
    const posts = Forum.getPosts();
    const users = Forum.getUsers();
    const popular = posts
      .slice()
      .sort((a, b) => postScore(b) - postScore(a) || new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5);

    const memberStats = users.map((user) => {
      let activity = posts.filter((post) => post.authorId === user.id).length * 2;
      posts.forEach((post) => {
        walkComments(post.comments, (comment) => {
          if (comment.authorId === user.id) activity += 1;
        });
      });
      return { user, activity };
    }).sort((a, b) => b.activity - a.activity).slice(0, 4);

    host.innerHTML = `
      <section class="rail-card">
        <div class="rail-heading">
          <h2>${Forum.icon('flame')} Temas populares</h2>
          <span>Ahora</span>
        </div>
        <ol class="popular-list">
          ${popular.map((post, index) => {
            const category = Forum.getCategory(post.category);
            return `<li>
              <span class="popular-rank">${String(index + 1).padStart(2, '0')}</span>
              <a class="popular-link" href="index.html?post=${encodeURIComponent(post.id)}" data-action="open-post" data-post-id="${post.id}">
                <span class="popular-category" style="--cat-color:${category.color}">${Forum.escapeHTML(category.name)}</span>
                <span class="popular-title">${Forum.escapeHTML(post.title)}</span>
                <small>${(post.likes || []).length} me gusta · ${commentCount(post)} comentarios</small>
              </a>
            </li>`;
          }).join('')}
        </ol>
      </section>

      <section class="rail-card">
        <div class="rail-heading">
          <h2>${Forum.icon('users')} Miembros activos</h2>
        </div>
        <div class="member-list">
          ${memberStats.map(({ user, activity }) => `
            <a class="member-item" href="profile.html?id=${encodeURIComponent(user.id)}">
              ${Forum.avatar(user, 'sm')}
              <span class="member-copy">
                <strong>${Forum.escapeHTML(user.name)}</strong>
                <small>@${Forum.escapeHTML(user.username)}</small>
              </span>
              <span class="member-activity" title="Actividad en la comunidad">${activity}</span>
            </a>
          `).join('')}
        </div>
        <a class="rail-link" href="index.html?sort=popular">Explorar temas populares ${Forum.icon('chevron-right')}</a>
      </section>

      <section class="rail-card rail-welcome">
        <span class="rail-welcome-icon">${Forum.icon('sparkles')}</span>
        <h2>Una comunidad, muchas miradas</h2>
        <p>Comparte con respeto, pregunta con curiosidad y ayuda cuando puedas.</p>
        <div class="rail-mini-avatars">
          ${users.slice(0, 5).map((user) => Forum.avatar(user, 'xxs')).join('')}
          <span>+${Math.max(0, users.length - 5)}</span>
        </div>
      </section>
    `;
  }

  /* ------------------------------------------------------------------------
     Modal de publicación y comentarios
     ------------------------------------------------------------------------ */

  function renderCommentForm(post, parentId = '') {
    const user = currentUser();
    if (!user) return '';
    const isReply = Boolean(parentId);
    return `
      <form class="comment-form ${isReply ? 'comment-form-reply' : ''}" data-comment-form data-post-id="${post.id}" data-parent-id="${parentId}">
        ${Forum.avatar(user, 'sm')}
        <div class="comment-editor">
          <label class="sr-only" for="comment-${parentId || 'main'}">${isReply ? 'Escribe una respuesta' : 'Escribe un comentario'}</label>
          <textarea id="comment-${parentId || 'main'}" name="comment" rows="${isReply ? 2 : 3}" maxlength="1000"
            placeholder="${isReply ? 'Escribe una respuesta...' : 'Comparte tu punto de vista...'}" required></textarea>
          <div class="comment-editor-foot">
            <span>Máx. 1000 caracteres</span>
            <div class="comment-editor-actions">
              ${isReply ? `<button class="btn btn-ghost btn-xs" type="button" data-action="cancel-reply">Cancelar</button>` : ''}
              <button class="btn btn-primary btn-sm" type="submit">${isReply ? 'Responder' : 'Comentar'} ${Forum.icon('send')}</button>
            </div>
          </div>
        </div>
      </form>
    `;
  }

  function renderComment(comment, post, depth = 0) {
    const author = Forum.getUser(comment.authorId);
    const user = currentUser();
    const liked = Boolean(user && (comment.likes || []).includes(user.id));
    const isOwn = Boolean(user && comment.authorId === user.id);
    const isAuthor = comment.authorId === post.authorId;

    return `
      <article class="comment ${depth > 0 ? 'is-reply' : ''}" data-comment-id="${comment.id}">
        <div class="comment-avatar">
          ${Forum.avatar(author, 'sm')}
        </div>
        <div class="comment-main">
          <div class="comment-head">
            <a class="comment-author" href="profile.html?id=${encodeURIComponent(comment.authorId)}">${Forum.escapeHTML(author ? author.name : 'Usuario eliminado')}</a>
            ${isAuthor ? '<span class="author-badge">Autor</span>' : ''}
            <span class="comment-meta">@${Forum.escapeHTML(author ? author.username : 'usuario')} · <time datetime="${comment.createdAt}">${Forum.timeAgo(comment.createdAt)}</time></span>
            ${isOwn ? `<button class="comment-delete" type="button" data-action="delete-comment" data-comment-id="${comment.id}" aria-label="Eliminar comentario">${Forum.icon('trash-2')}</button>` : ''}
          </div>
          <p class="comment-text">${Forum.escapeHTML(comment.content)}</p>
          <div class="comment-actions">
            <button class="comment-action ${liked ? 'is-liked' : ''}" type="button"
              data-action="like-comment" data-comment-id="${comment.id}" aria-pressed="${liked}">
              ${Forum.icon('heart')} <span data-comment-like-count>${(comment.likes || []).length}</span>
            </button>
            <button class="comment-action" type="button" data-action="reply-comment" data-comment-id="${comment.id}">
              ${Forum.icon('corner-down-right')} Responder
            </button>
          </div>
          <div class="reply-slot"></div>
          ${comment.replies && comment.replies.length
            ? `<div class="comment-replies">${comment.replies.map((reply) => renderComment(reply, post, depth + 1)).join('')}</div>`
            : ''}
        </div>
      </article>
    `;
  }

  function detailPostMenu(post) {
    if (!canManagePost(post)) return '';
    return `
      <div class="detail-post-actions">
        <button class="btn btn-ghost btn-sm" type="button" data-action="edit-post" data-post-id="${post.id}">
          ${Forum.icon('edit-3')} Editar
        </button>
        <button class="btn btn-ghost btn-sm danger-text" type="button" data-action="delete-post" data-post-id="${post.id}">
          ${Forum.icon('trash-2')} Eliminar
        </button>
      </div>
    `;
  }

  function renderPostDetail(postId) {
    const host = document.getElementById('post-detail');
    const modal = document.getElementById('post-modal');
    if (!host) return;
    const post = getPost(postId);
    if (!post) {
      host.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">${Forum.icon('alert-circle')}</span>
          <h2>Esta publicación ya no está disponible</h2>
          <p>Es posible que haya sido eliminada por su autor.</p>
          <button class="btn btn-primary" type="button" data-close-modal>Cerrar</button>
        </div>`;
      return;
    }

    const author = Forum.getUser(post.authorId);
    const category = Forum.getCategory(post.category);
    const user = currentUser();
    const liked = Boolean(user && (post.likes || []).includes(user.id));
    const totalComments = commentCount(post);
    const comments = (post.comments || []).slice().sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

    host.innerHTML = `
      <div class="detail-header">
        <div class="detail-author">
          <a href="profile.html?id=${encodeURIComponent(post.authorId)}">${Forum.avatar(author, 'md')}</a>
          <div>
            <a class="detail-author-name" href="profile.html?id=${encodeURIComponent(post.authorId)}">${Forum.escapeHTML(author ? author.name : 'Usuario eliminado')}</a>
            <span>@${Forum.escapeHTML(author ? author.username : 'usuario')} · <time datetime="${post.createdAt}">${Forum.formatDate(post.createdAt)}</time></span>
          </div>
        </div>
        <div class="detail-header-right">
          ${categoryBadge(category)}
          ${detailPostMenu(post)}
        </div>
      </div>

      <h1 class="detail-title">${Forum.escapeHTML(post.title)}</h1>
      ${post.content ? `<div class="detail-body">${Forum.escapeHTML(post.content)}</div>` : ''}
      ${postMediaMarkup(post)}
      ${postEmbedsMarkup(post)}

      <div class="detail-meta">
        <span class="detail-likes" data-detail-like-count>${(post.likes || []).length} ${(post.likes || []).length === 1 ? 'me gusta' : 'me gusta'}</span>
        <span>·</span>
        <span>${totalComments} ${totalComments === 1 ? 'comentario' : 'comentarios'}</span>
        ${post.updatedAt ? `<span>· Editado ${Forum.timeAgo(post.updatedAt)}</span>` : ''}
      </div>

      <div class="detail-action-bar">
        <button class="detail-action like-action ${liked ? 'is-liked' : ''}" type="button"
          data-action="like-post" data-post-id="${post.id}" aria-pressed="${liked}">
          ${Forum.icon('heart')} <span data-like-count>${(post.likes || []).length}</span> <span class="action-label">Me gusta</span>
        </button>
        <button class="detail-action" type="button" data-action="focus-comment">
          ${Forum.icon('message-circle')} <span>${totalComments}</span> <span class="action-label">Comentarios</span>
        </button>
        <button class="detail-action" type="button" data-action="share-post" data-post-id="${post.id}">
          ${Forum.icon('share-2')} <span class="action-label">Compartir</span>
        </button>
        <span class="post-footer-spacer"></span>
        <span class="detail-share-note">${Forum.icon('clock')} ${Math.max(1, Math.ceil(String(post.content || '').split(/\s+/).length / 180))} min de lectura</span>
      </div>

      <section class="comments-section" id="comments-section">
        <div class="comments-head">
          <div>
            <h2>Conversación <span>${totalComments}</span></h2>
            <p>Suma a la conversación con respeto y curiosidad.</p>
          </div>
          ${user ? '' : `<button class="btn btn-ghost btn-sm" type="button" data-action="require-auth">${Forum.icon('log-out')} Inicia sesión para participar</button>`}
        </div>

        ${user
          ? renderCommentForm(post)
          : `<div class="comment-login-prompt">
              <span>${Forum.icon('users')}</span>
              <div>
                <strong>Únete a la conversación</strong>
                <p>Inicia sesión o crea una cuenta para comentar y responder.</p>
              </div>
              <button class="btn btn-primary btn-sm" type="button" data-action="require-auth">Participar</button>
            </div>`}

        <div class="comments-list">
          ${comments.length
            ? comments.map((comment) => renderComment(comment, post, 0)).join('')
            : `<div class="comments-empty">${Forum.icon('message-circle')}<p>Aún no hay comentarios. Abre la conversación con el primero.</p></div>`}
        </div>
      </section>
    `;

    if (modal) {
      const scroller = modal.querySelector('.modal-card');
      if (scroller) scroller.scrollTop = 0;
    }
  }

  function openPost(postId, options = {}) {
    const post = getPost(postId);
    if (!post) {
      Forum.toast('No pudimos encontrar esa publicación.', 'error');
      return;
    }
    state.openPostId = postId;
    const modal = document.getElementById('post-modal');
    if (!modal) return;
    renderPostDetail(postId);
    Forum.openModal(modal);
    if (document.body.dataset.page === 'index') {
      updateHomeUrl();
    }
    if (options.focusComment) {
      setTimeout(() => {
        const textarea = modal.querySelector('.comment-form textarea');
        if (textarea) {
          textarea.focus();
          textarea.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 220);
    }
  }

  function closePostModal() {
    const modal = document.getElementById('post-modal');
    if (modal) Forum.closeModal(modal);
  }

  /* ------------------------------------------------------------------------
     Acciones sobre publicaciones
     ------------------------------------------------------------------------ */

  function syncLikeButtons(post) {
    const user = currentUser();
    const liked = Boolean(user && (post.likes || []).includes(user.id));
    const count = (post.likes || []).length;
    document.querySelectorAll(`[data-action="like-post"][data-post-id="${post.id}"]`).forEach((button) => {
      button.classList.toggle('is-liked', liked);
      button.setAttribute('aria-pressed', String(liked));
      const counter = button.querySelector('[data-like-count]');
      if (counter) counter.textContent = count;
      button.setAttribute('aria-label', `${liked ? 'Quitar me gusta' : 'Me gusta'} (${count})`);
    });
    document.querySelectorAll('[data-detail-like-count]').forEach((element) => {
      if (state.openPostId === post.id) element.textContent = `${count} me gusta`;
    });
    updateProfileLikeStat();
  }

  function updateCommentCounters(post) {
    const total = commentCount(post);
    document.querySelectorAll(`[data-comment-count="${post.id}"]`).forEach((element) => {
      element.textContent = total;
    });
  }

  function updateProfileLikeStat() {
    if (document.body.dataset.page !== 'profile' || !state.profileUser) return;
    const liked = Forum.getPosts()
      .filter((post) => post.authorId === state.profileUser.id)
      .reduce((total, post) => total + (post.likes || []).length, 0);
    const stat = document.querySelector('[data-stat-likes]');
    if (stat) stat.textContent = liked;
  }

  async function handleLikePost(postId) {
    if (!Forum.requireAuth('Inicia sesión para reaccionar a las publicaciones.')) return;
    const posts = Forum.getPosts();
    const post = posts.find((item) => item.id === postId);
    const user = currentUser();
    if (!post || !user) return;
    post.likes = Array.isArray(post.likes) ? post.likes : [];
    const index = post.likes.indexOf(user.id);
    let notifyAuthor = false;
    if (index >= 0) {
      post.likes.splice(index, 1);
    } else {
      post.likes.push(user.id);
      notifyAuthor = true;
    }

    if (!(await Forum.savePosts(posts))) {
      Forum.toast('No se pudo guardar el me gusta. Revisa el espacio disponible en este navegador.', 'error');
      return;
    }

    if (notifyAuthor) {
      const alreadyNotified = Forum.getNotifications(post.authorId).some(
        (notification) =>
          !notification.read &&
          notification.type === 'like' &&
          notification.actorId === user.id &&
          notification.postId === post.id
      );
      if (!alreadyNotified) {
        Forum.createNotification({
          userId: post.authorId,
          actorId: user.id,
          type: 'like',
          postId: post.id
        });
      }
    }

    syncLikeButtons(post);
    renderRightRail();
  }

  async function handleLikeComment(postId, commentId) {
    if (!Forum.requireAuth('Inicia sesión para reaccionar a los comentarios.')) return;
    const posts = Forum.getPosts();
    const post = posts.find((item) => item.id === postId);
    const user = currentUser();
    if (!post || !user) return;
    const ref = findComment(post, commentId);
    if (!ref) return;
    const comment = ref.comment;
    comment.likes = Array.isArray(comment.likes) ? comment.likes : [];
    const index = comment.likes.indexOf(user.id);
    if (index >= 0) comment.likes.splice(index, 1);
    else comment.likes.push(user.id);

    if (!(await Forum.savePosts(posts))) {
      Forum.toast('No se pudo guardar el me gusta. Revisa el espacio disponible en este navegador.', 'error');
      return;
    }

    document.querySelectorAll(`[data-action="like-comment"][data-comment-id="${commentId}"]`).forEach((button) => {
      const liked = comment.likes.includes(user.id);
      button.classList.toggle('is-liked', liked);
      button.setAttribute('aria-pressed', String(liked));
      const count = button.querySelector('[data-comment-like-count]');
      if (count) count.textContent = comment.likes.length;
    });
  }

  async function addComment(postId, parentId, text) {
    const user = currentUser();
    const posts = Forum.getPosts();
    const post = posts.find((item) => item.id === postId);
    if (!user || !post) return false;
    const comment = {
      id: Forum.uid('comment'),
      authorId: user.id,
      content: text,
      createdAt: new Date().toISOString(),
      likes: [],
      replies: []
    };
    let notification = null;

    if (parentId) {
      const ref = findComment(post, parentId);
      if (!ref) {
        Forum.toast('No encontramos el comentario al que quieres responder.', 'error');
        return false;
      }
      ref.comment.replies = Array.isArray(ref.comment.replies) ? ref.comment.replies : [];
      ref.comment.replies.push(comment);
      notification = {
        userId: ref.comment.authorId,
        actorId: user.id,
        type: 'reply',
        postId: post.id,
        commentId: comment.id
      };
    } else {
      post.comments = Array.isArray(post.comments) ? post.comments : [];
      post.comments.push(comment);
      notification = {
        userId: post.authorId,
        actorId: user.id,
        type: 'comment',
        postId: post.id,
        commentId: comment.id
      };
    }

    if (!(await Forum.savePosts(posts))) {
      Forum.toast('No se pudo guardar el comentario. Revisa el espacio disponible en este navegador.', 'error');
      return false;
    }
    if (notification) Forum.createNotification(notification);
    updateCommentCounters(post);
    renderRightRail();
    renderPostDetail(post.id);
    if (document.body.dataset.page === 'profile' && state.profileTab === 'comments') renderProfile();
    return true;
  }

  async function deleteComment(postId, commentId) {
    const user = currentUser();
    const posts = Forum.getPosts();
    const post = posts.find((item) => item.id === postId);
    if (!user || !post) return;
    const ref = findComment(post, commentId);
    if (!ref) return;
    if (ref.comment.authorId !== user.id) {
      Forum.toast('Solo puedes eliminar tus propios comentarios.', 'error');
      return;
    }
    const confirmed = await Forum.confirm({
      title: 'Eliminar comentario',
      message: 'Este comentario y sus respuestas se eliminarán de la conversación. Esta acción no se puede deshacer.',
      confirmText: 'Eliminar comentario',
      tone: 'danger'
    });
    if (!confirmed) return;
    const index = ref.siblings.indexOf(ref.comment);
    if (index >= 0) ref.siblings.splice(index, 1);
    if (!(await Forum.savePosts(posts))) {
      Forum.toast('No se pudo eliminar el comentario. Revisa el espacio disponible en este navegador.', 'error');
      return;
    }
    updateCommentCounters(post);
    renderRightRail();
    renderPostDetail(post.id);
    if (document.body.dataset.page === 'profile') renderProfile();
    Forum.toast('El comentario se eliminó correctamente.', 'success');
  }

  async function deletePost(postId) {
    const post = getPost(postId);
    if (!post) return;
    if (!canManagePost(post)) {
      Forum.toast('Solo puedes eliminar tus propias publicaciones.', 'error');
      return;
    }
    const confirmed = await Forum.confirm({
      title: 'Eliminar publicación',
      message: `“${post.title}” y todos sus comentarios se eliminarán definitivamente.`,
      confirmText: 'Sí, eliminar',
      tone: 'danger'
    });
    if (!confirmed) return;

    const posts = Forum.getPosts().filter((item) => item.id !== postId);
    if (!(await Forum.savePosts(posts))) {
      Forum.toast('No se pudo eliminar la publicación. Revisa el espacio disponible en este navegador.', 'error');
      return;
    }
    removeDraftsForPost(postId);
    if (state.openPostId === postId) {
      state.openPostId = null;
      closePostModal();
      updateHomeUrl();
    }
    refreshCurrentView();
    Forum.toast('La publicación se eliminó correctamente.', 'success');
  }

  async function sharePost(postId) {
    const url = new URL(`index.html?post=${encodeURIComponent(postId)}`, window.location.href).href;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
      }
      Forum.toast('Enlace copiado. Ya puedes compartirlo.', 'success', 'Publicación compartida');
    } catch (error) {
      Forum.toast('No se pudo copiar el enlace automáticamente.', 'error');
    }
  }

  /* ------------------------------------------------------------------------
     Editor de publicaciones
     ------------------------------------------------------------------------ */

  function populateCategorySelect() {
    const select = document.getElementById('post-category');
    if (!select || select.options.length > 1) return;
    select.innerHTML = `<option value="">Selecciona una categoría</option>${Forum.categories
      .map((category) => `<option value="${category.id}">${Forum.escapeHTML(category.name)}</option>`)
      .join('')}`;
  }

  function updateComposerCounters() {
    const title = document.getElementById('post-title');
    const content = document.getElementById('post-content');
    const titleCount = document.getElementById('post-title-count');
    const contentCount = document.getElementById('post-content-count');
    if (titleCount) titleCount.textContent = `${title ? title.value.length : 0}/120`;
    if (contentCount) contentCount.textContent = `${content ? content.value.length : 0}/3000`;
  }

  function setComposerError(message, fieldName = '') {
    const alert = document.getElementById('composer-error');
    if (alert) {
      alert.hidden = !message;
      alert.innerHTML = message ? `${Forum.icon('alert-circle')} <span>${Forum.escapeHTML(message)}</span>` : '';
    }
    const form = document.getElementById('post-form');
    if (form) {
      form.querySelectorAll('.is-invalid').forEach((input) => input.classList.remove('is-invalid'));
      if (fieldName) {
        const field = form.querySelector(`[name="${fieldName}"]`);
        if (field) {
          field.classList.add('is-invalid');
          field.focus();
        }
      }
    }
  }

  function clearComposerErrors() {
    setComposerError('');
  }

  /* ------------------------------------------------------------------------
     Borradores automáticos del compositor
     ------------------------------------------------------------------------ */

  function draftsStore() {
    const stored = Forum.storage.read(Forum.storageKeys.drafts, {});
    return stored && typeof stored === 'object' ? stored : {};
  }

  function writeDrafts(drafts) {
    // El autoguardado nunca debe interrumpir la escritura con avisos: si falla,
    // el compositor conserva lo escrito y se avisa al intentar publicar.
    return Forum.storage.write(Forum.storageKeys.drafts, drafts, { silent: true });
  }

  function composerTarget() {
    return document.getElementById('post-id')?.value || 'new';
  }

  function getComposerDraft(userId, target) {
    const bucket = draftsStore()[userId];
    if (!bucket || typeof bucket !== 'object') return null;
    return bucket[target] || null;
  }

  function removeComposerDraft(userId, target) {
    const drafts = draftsStore();
    if (!drafts[userId] || !drafts[userId][target]) return;
    delete drafts[userId][target];
    if (!Object.keys(drafts[userId]).length) delete drafts[userId];
    writeDrafts(drafts);
  }

  function removeDraftsForPost(postId) {
    const drafts = draftsStore();
    let changed = false;
    Object.keys(drafts).forEach((userId) => {
      const bucket = drafts[userId];
      if (!bucket || typeof bucket !== 'object' || !bucket[postId]) return;
      delete bucket[postId];
      changed = true;
      if (!Object.keys(bucket).length) delete drafts[userId];
    });
    if (changed) writeDrafts(drafts);
  }

  function composerSnapshot() {
    const form = document.getElementById('post-form');
    if (!form) return null;
    return {
      title: form.querySelector('[name="title"]')?.value || '',
      category: form.querySelector('[name="category"]')?.value || '',
      content: form.querySelector('[name="content"]')?.value || '',
      embeds: form.querySelector('[name="embeds"]')?.value || '',
      images: pendingPostImages.slice(),
      updatedAt: new Date().toISOString()
    };
  }

  function isDraftMeaningful(draft) {
    if (!draft) return false;
    return Boolean(
      String(draft.title || '').trim() ||
      String(draft.content || '').trim() ||
      String(draft.embeds || '').trim() ||
      (Array.isArray(draft.images) && draft.images.length)
    );
  }

  function setDraftNote(message, tone = 'saved', options = {}) {
    const note = document.getElementById('composer-draft');
    if (!note) return;
    const status = note.querySelector('[data-draft-status]');
    if (!message) {
      note.hidden = true;
      return;
    }
    note.hidden = false;
    note.dataset.tone = tone;
    if (status) status.textContent = message;
    const discard = note.querySelector('[data-action="discard-draft"]');
    if (discard) discard.hidden = options.discardable === false;
  }

  function pruneComposerDrafts(bucket) {
    const entries = Object.entries(bucket || {});
    if (entries.length <= 10) return;
    entries
      .sort((a, b) => String(b[1]?.updatedAt || '').localeCompare(String(a[1]?.updatedAt || '')))
      .slice(10)
      .forEach(([target]) => delete bucket[target]);
  }

  function saveComposerDraft() {
    const user = currentUser();
    const form = document.getElementById('post-form');
    if (!user || !form) return false;
    const target = composerTarget();
    const snapshot = composerSnapshot();
    if (!snapshot) return false;

    if (!isDraftMeaningful(snapshot)) {
      removeComposerDraft(user.id, target);
      setDraftNote('');
      return true;
    }

    const drafts = draftsStore();
    if (!drafts[user.id] || typeof drafts[user.id] !== 'object') drafts[user.id] = {};
    drafts[user.id][target] = snapshot;
    pruneComposerDrafts(drafts[user.id]);
    let saved = writeDrafts(drafts);

    // Si las imágenes ocupan demasiado, guardamos el texto y avisamos de que
    // las imágenes no se podrán recuperar al recargar.
    if (!saved && snapshot.images.length) {
      drafts[user.id][target] = { ...snapshot, images: [], imagesOmitted: true };
      saved = writeDrafts(drafts);
      if (saved) {
        setDraftNote('Borrador guardado sin imágenes: no hay espacio suficiente para conservarlas.', 'warning');
        return true;
      }
    }

    if (saved) {
      setDraftNote('Borrador guardado automáticamente.');
    } else {
      setDraftNote('No se pudo guardar el borrador. Revisa el espacio disponible.', 'warning');
    }
    return saved;
  }

  function scheduleComposerDraft() {
    clearTimeout(draftTimer);
    const snapshot = composerSnapshot();
    if (snapshot && isDraftMeaningful(snapshot)) {
      setDraftNote('Guardando borrador…', 'saving', { discardable: false });
    }
    draftTimer = setTimeout(saveComposerDraft, DRAFT_DEBOUNCE);
  }

  function flushComposerDraft() {
    const modal = document.getElementById('composer-modal');
    if (!modal || modal.hidden) return;
    clearTimeout(draftTimer);
    saveComposerDraft();
  }

  function restoreComposerDraft(draft) {
    const form = document.getElementById('post-form');
    if (!form || !draft) return;
    const title = form.querySelector('[name="title"]');
    const category = form.querySelector('[name="category"]');
    const content = form.querySelector('[name="content"]');
    const embeds = form.querySelector('[name="embeds"]');
    if (title) title.value = draft.title || '';
    if (content) content.value = draft.content || '';
    if (embeds) embeds.value = draft.embeds || '';
    if (category) {
      category.value = Forum.categories.some((item) => item.id === draft.category) ? draft.category : '';
    }
    pendingPostImages = Array.isArray(draft.images)
      ? draft.images.filter((src) => typeof src === 'string').slice(0, POST_MEDIA_CONFIG.maxImages)
      : [];
    renderComposerMedia();
    updateComposerCounters();
    setDraftNote(
      draft.imagesOmitted
        ? 'Borrador restaurado sin imágenes por falta de espacio. Vuelve a añadirlas antes de publicar.'
        : 'Borrador restaurado automáticamente. Puedes seguir donde lo dejaste.',
      draft.imagesOmitted ? 'warning' : 'restored'
    );
  }

  function discardComposerDraft() {
    const user = currentUser();
    if (!user) return;
    clearTimeout(draftTimer);
    const postId = composerTarget();
    removeComposerDraft(user.id, postId);
    const form = document.getElementById('post-form');
    if (!form) return;
    const post = postId !== 'new' ? getPost(postId) : null;
    form.querySelector('[name="title"]').value = post ? post.title : '';
    form.querySelector('[name="category"]').value = post ? post.category : '';
    form.querySelector('[name="content"]').value = post ? post.content : '';
    resetComposerMedia(post);
    updateComposerCounters();
    clearComposerErrors();
    setDraftNote('');
    Forum.toast('Borrador descartado.', 'success');
  }

  function renderEmbedPreview() {
    const field = document.getElementById('post-embeds');
    const host = document.querySelector('[data-embed-preview]');
    if (!field || !host) return;

    const lines = String(field.value || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (!lines.length) {
      host.hidden = true;
      host.innerHTML = '';
      return;
    }

    host.hidden = false;
    host.innerHTML = lines.slice(0, 6).map((line) => {
      const embed = buildEmbed(line);
      return embed
        ? `<span class="embed-preview-chip">${Forum.icon(embed.icon)} ${Forum.escapeHTML(embed.label)}</span>`
        : `<span class="embed-preview-chip is-invalid">${Forum.icon('alert-circle')} Enlace no compatible</span>`;
    }).join('');
  }

  function renderComposerMedia() {
    const count = document.querySelector('[data-post-media-count]');
    if (count) {
      count.textContent = `${pendingPostImages.length}/${POST_MEDIA_CONFIG.maxImages} imágenes`;
    }

    const preview = document.querySelector('[data-post-image-previews]');
    if (preview) {
      preview.hidden = !pendingPostImages.length;
      preview.innerHTML = pendingPostImages.map((src, index) => `
        <figure class="post-image-preview">
          <img src="${Forum.escapeHTML(src)}" alt="Vista previa de la imagen ${index + 1}">
          <button class="post-image-remove" type="button" data-action="remove-post-image"
            data-image-index="${index}" aria-label="Quitar imagen ${index + 1}">
            ${Forum.icon('x')}
          </button>
        </figure>
      `).join('');
    }

    renderEmbedPreview();
  }

  function updateComposerBusy() {
    const submit = document.getElementById('post-submit');
    if (submit) submit.disabled = postImagesProcessing;

    const status = document.querySelector('[data-post-media-status]');
    if (status) {
      status.hidden = !postImagesProcessing;
      status.textContent = postImagesProcessing ? 'Procesando imágenes…' : '';
    }
  }

  function resetComposerMedia(post = null) {
    composerToken += 1;
    postImagesProcessing = false;
    pendingPostImages = post ? postImages(post) : [];

    const embeds = document.getElementById('post-embeds');
    if (embeds) {
      const urls = post && Array.isArray(post.embeds) ? post.embeds : [];
      embeds.value = urls
        .filter((url) => buildEmbed(url))
        .slice(0, POST_MEDIA_CONFIG.maxEmbeds)
        .join('\n');
    }

    renderComposerMedia();
    updateComposerBusy();
  }

  function removePendingPostImage(index) {
    const position = Number(index);
    if (!Number.isInteger(position) || position < 0 || position >= pendingPostImages.length) return;
    pendingPostImages.splice(position, 1);
    renderComposerMedia();
    scheduleComposerDraft();
  }

  async function optimizePostImage(file) {
    if (!file.type || !file.type.startsWith('image/')) {
      throw new Error('Selecciona un archivo de imagen (JPG, PNG, WebP o GIF).');
    }
    if (file.size > POST_MEDIA_CONFIG.maxImageBytes) {
      throw new Error('Cada imagen debe pesar menos de 12 MB.');
    }

    const image = await fileToImage(file);
    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error('No se pudieron detectar las dimensiones de la imagen.');
    }

    const scale = Math.min(1, POST_MEDIA_CONFIG.maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    // Bajamos la calidad de forma progresiva hasta que la imagen sea ligera
    // sin perder demasiado detalle. El WebP se guarda como data URL.
    let dataUrl = '';
    for (const quality of [0.82, 0.7, 0.58]) {
      dataUrl = canvas.toDataURL('image/webp', quality);
      if (!/^data:image\/webp/i.test(dataUrl)) {
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }
      if (dataUrl.length <= 700000) break;
    }
    return dataUrl;
  }

  async function handlePostImageChange(input) {
    const files = Array.from(input.files || []);
    input.value = '';
    if (!files.length) return;

    const remaining = POST_MEDIA_CONFIG.maxImages - pendingPostImages.length;
    if (remaining <= 0) {
      Forum.toast(`Ya tienes el máximo de ${POST_MEDIA_CONFIG.maxImages} imágenes.`, 'info');
      return;
    }

    const selected = files.slice(0, remaining);
    if (files.length > remaining) {
      Forum.toast(`Solo puedes adjuntar ${POST_MEDIA_CONFIG.maxImages} imágenes por publicación.`, 'info');
    }

    const token = composerToken;
    let added = 0;
    postImagesProcessing = true;
    updateComposerBusy();

    try {
      for (const file of selected) {
        try {
          const dataUrl = await optimizePostImage(file);
          if (token !== composerToken) return;
          pendingPostImages.push(dataUrl);
          added += 1;
        } catch (error) {
          if (token !== composerToken) return;
          const message = error && error.message ? error.message : 'No se pudo procesar la imagen.';
          Forum.toast(message, 'error', 'Imagen no válida');
        }
      }
    } finally {
      if (token === composerToken) {
        postImagesProcessing = false;
        renderComposerMedia();
        updateComposerBusy();
        scheduleComposerDraft();
        if (added) {
          Forum.toast(
            added === 1
              ? 'Imagen lista para publicar.'
              : `${added} imágenes listas para publicar.`,
            'success'
          );
        }
      }
    }
  }

  function openComposer(post = null) {
    if (!Forum.requireAuth('Inicia sesión para crear una publicación.')) return;
    if (post && !canManagePost(post)) {
      Forum.toast('No tienes permiso para editar esta publicación.', 'error');
      return;
    }
    const modal = document.getElementById('composer-modal');
    const form = document.getElementById('post-form');
    if (!modal || !form) return;
    clearTimeout(draftTimer);
    populateCategorySelect();
    form.reset();
    clearComposerErrors();
    const heading = document.getElementById('composer-title');
    const submit = document.getElementById('post-submit');
    const postIdInput = document.getElementById('post-id');

    if (post) {
      postIdInput.value = post.id;
      form.querySelector('[name="title"]').value = post.title;
      form.querySelector('[name="category"]').value = post.category;
      form.querySelector('[name="content"]').value = post.content;
      if (heading) heading.textContent = 'Editar publicación';
      if (submit) submit.innerHTML = `${Forum.icon('check')} Guardar cambios`;
    } else {
      postIdInput.value = '';
      if (heading) heading.textContent = 'Nueva publicación';
      if (submit) submit.innerHTML = `${Forum.icon('send')} Publicar`;
    }
    resetComposerMedia(post);
    updateComposerCounters();

    const user = currentUser();
    const draft = user ? getComposerDraft(user.id, post ? post.id : 'new') : null;
    if (draft && isDraftMeaningful(draft)) {
      restoreComposerDraft(draft);
    } else {
      setDraftNote('');
    }

    Forum.openModal(modal);
  }

  function verifyPostPersisted(post) {
    if (!post) return false;
    const stored = Forum.getPosts().find((item) => item.id === post.id);
    if (!stored) return false;
    return (
      stored.title === post.title &&
      stored.content === post.content &&
      stored.updatedAt === post.updatedAt
    );
  }

  function reencodePostImage(dataUrl, maxSide, quality) {
    return new Promise((resolve) => {
      const image = new Image();
      image.onload = () => {
        try {
          const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
          const width = Math.max(1, Math.round(image.naturalWidth * scale));
          const height = Math.max(1, Math.round(image.naturalHeight * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const context = canvas.getContext('2d');
          context.imageSmoothingEnabled = true;
          context.imageSmoothingQuality = 'high';
          context.fillStyle = '#ffffff';
          context.fillRect(0, 0, width, height);
          context.drawImage(image, 0, 0, width, height);
          let result = canvas.toDataURL('image/webp', quality);
          if (!/^data:image\/webp/i.test(result)) {
            result = canvas.toDataURL('image/jpeg', quality);
          }
          resolve(result);
        } catch (error) {
          resolve(dataUrl);
        }
      };
      image.onerror = () => resolve(dataUrl);
      image.src = dataUrl;
    });
  }

  // Guarda la lista de publicaciones y comprueba que la escritura llegó a
  // LocalStorage. Si no cabe, reduce las imágenes y vuelve a intentarlo.
  async function persistPosts(posts, targetPost) {
    const attemptSave = async () =>
      (await Forum.savePosts(posts, { silent: true })) && verifyPostPersisted(targetPost);

    if (await attemptSave()) return true;
    if (!targetPost || !Array.isArray(targetPost.images) || !targetPost.images.length) return false;

    const attempts = [
      { maxSide: 1200, quality: 0.72 },
      { maxSide: 900, quality: 0.58 }
    ];
    for (const attempt of attempts) {
      targetPost.images = await Promise.all(
        targetPost.images.map((src) => reencodePostImage(src, attempt.maxSide, attempt.quality))
      );
      if (await attemptSave()) return true;
    }
    return false;
  }

  async function handlePostSubmit(event) {
    event.preventDefault();
    const form = event.target;
    const user = currentUser();
    if (!user) {
      Forum.requireAuth('Inicia sesión para publicar.');
      return;
    }

    const postId = document.getElementById('post-id').value;
    const title = form.querySelector('[name="title"]').value.trim();
    const category = form.querySelector('[name="category"]').value;
    const content = form.querySelector('[name="content"]').value.trim();
    const embedLines = String(form.querySelector('[name="embeds"]')?.value || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    clearComposerErrors();
    if (postImagesProcessing) {
      setComposerError('Espera a que terminen de procesarse las imágenes.');
      return;
    }
    if (title.length < 6) {
      setComposerError('El título debe tener al menos 6 caracteres.', 'title');
      return;
    }
    if (title.length > 120) {
      setComposerError('El título no puede superar los 120 caracteres.', 'title');
      return;
    }
    if (!category || !Forum.categories.some((item) => item.id === category)) {
      setComposerError('Selecciona una categoría para tu publicación.', 'category');
      return;
    }

    if (embedLines.length > POST_MEDIA_CONFIG.maxEmbeds) {
      setComposerError(`Puedes insertar como máximo ${POST_MEDIA_CONFIG.maxEmbeds} reproductores por publicación.`, 'embeds');
      return;
    }

    const embeds = [];
    for (const line of embedLines) {
      const embed = buildEmbed(line);
      if (!embed) {
        const short = line.length > 80 ? `${line.slice(0, 80)}…` : line;
        setComposerError(`No se pudo insertar «${short}». Usa enlaces de YouTube, Spotify, Apple Music, SoundCloud o Vimeo.`, 'embeds');
        return;
      }
      if (!embeds.includes(embed.source)) embeds.push(embed.source);
    }

    const hasMedia = pendingPostImages.length > 0 || embeds.length > 0;
    if (content.length < 20 && !hasMedia) {
      setComposerError('Cuéntanos un poco más: el contenido debe tener al menos 20 caracteres.', 'content');
      return;
    }
    if (content.length > 3000) {
      setComposerError('El contenido no puede superar los 3000 caracteres.', 'content');
      return;
    }

    const posts = Forum.getPosts();
    let savedPost = null;

    if (postId) {
      const post = posts.find((item) => item.id === postId);
      if (!post || !canManagePost(post)) {
        setComposerError('No tienes permiso para editar esta publicación.');
        return;
      }
      post.title = title;
      post.category = category;
      post.content = content;
      post.images = pendingPostImages.slice();
      post.embeds = embeds;
      post.updatedAt = new Date().toISOString();
      savedPost = post;
    } else {
      savedPost = {
        id: Forum.uid('post'),
        authorId: user.id,
        category,
        title,
        content,
        images: pendingPostImages.slice(),
        embeds,
        createdAt: new Date().toISOString(),
        updatedAt: null,
        likes: [],
        comments: []
      };
      posts.unshift(savedPost);
    }

    if (!(await persistPosts(posts, savedPost))) {
      setComposerError('No se pudo guardar la publicación. Revisa el espacio disponible o prueba con imágenes más ligeras.');
      return;
    }

    clearTimeout(draftTimer);
    removeComposerDraft(user.id, postId || 'new');
    setDraftNote('');

    if (postId) {
      Forum.toast('Los cambios se guardaron correctamente.', 'success', 'Publicación actualizada');
    } else {
      Forum.notifyNewPost(savedPost);
      Forum.toast('Tu publicación ya está visible en la comunidad.', 'success', 'Publicación creada');
    }

    pendingPostImages = [];
    composerToken += 1;
    Forum.closeModal(document.getElementById('composer-modal'));

    if (document.body.dataset.page === 'index' && !postId) {
      state.category = '';
      state.search = '';
      state.sort = 'newest';
      Forum.updateSearchValue('');
    }
    refreshCurrentView();

    if (savedPost && document.body.dataset.page === 'index') {
      setTimeout(() => {
        const card = document.querySelector(`[data-post-card="${savedPost.id}"]`);
        if (card) {
          card.classList.add('is-highlighted');
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => card.classList.remove('is-highlighted'), 2400);
        }
      }, 220);
    }
  }

  function refreshCurrentView() {
    if (document.body.dataset.page === 'index') {
      renderHome();
      updateHomeUrl();
    }
    if (document.body.dataset.page === 'profile') {
      state.profileUser = state.profileUser ? Forum.getUser(state.profileUser.id) : null;
      if (state.profileUser) renderProfile();
    }
    Forum.renderSidebar(state.category);
  }

  /* ------------------------------------------------------------------------
     Perfil
     ------------------------------------------------------------------------ */

  function populateAvatarColors() {
    const host = document.getElementById('avatar-color-options');
    if (!host || host.children.length) return;
    host.innerHTML = Forum.avatarColors.map((color, index) => `
      <label class="color-option" title="Color ${index + 1}">
        <input type="radio" name="avatarColor" value="${color}" ${index === 0 ? 'checked' : ''}>
        <span style="--swatch:${color}"></span>
      </label>
    `).join('');
  }

  function renderProfileNotFound() {
    const root = document.getElementById('profile-root');
    if (!root) return;
    root.innerHTML = `
      <div class="profile-not-found">
        <span class="empty-icon">${Forum.icon('user')}</span>
        <h1>No encontramos este perfil</h1>
        <p>El usuario puede haber cambiado de nombre o ya no formar parte de la comunidad.</p>
        <a class="btn btn-primary" href="index.html">Volver a la comunidad</a>
      </div>
    `;
    const rail = document.getElementById('profile-rail');
    if (rail) rail.innerHTML = '';
  }

  function getProfileTarget() {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    const username = params.get('u');
    if (id) return Forum.getUser(id);
    if (username) return Forum.getUserByUsername(username);
    return currentUser();
  }

  function profilePosts(userId) {
    return Forum.getPosts()
      .filter((post) => post.authorId === userId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  function emptyProfileState(tab, isOwn) {
    const content = {
      posts: {
        icon: 'edit-3',
        title: 'Todavía no hay publicaciones',
        text: isOwn ? 'Comparte una idea, una pregunta o algo que hayas descubierto.' : 'Este miembro aún no ha abierto una conversación.'
      },
      comments: {
        icon: 'message-circle',
        title: 'Sin comentarios todavía',
        text: isOwn ? 'Participa en una conversación y aquí aparecerá tu actividad.' : 'Este miembro aún no ha comentado en la comunidad.'
      },
      likes: {
        icon: 'heart',
        title: 'Aún no hay publicaciones guardadas',
        text: isOwn ? 'Cuando te guste una publicación, la encontrarás aquí.' : 'Este miembro todavía no ha reaccionado a ninguna publicación.'
      }
    }[tab];
    return `
      <div class="empty-state profile-empty">
        <span class="empty-icon">${Forum.icon(content.icon)}</span>
        <h2>${content.title}</h2>
        <p>${content.text}</p>
        ${isOwn && tab !== 'likes' ? `<button class="btn btn-primary" type="button" data-action="new-post">${Forum.icon('plus')} Crear publicación</button>` : ''}
        ${isOwn && tab === 'likes' ? `<a class="btn btn-ghost" href="index.html">Explorar la comunidad</a>` : ''}
      </div>
    `;
  }

  function profilePanelContent(target, isOwn) {
    if (state.profileTab === 'comments') {
      const comments = collectUserComments(target.id);
      if (!comments.length) return emptyProfileState('comments', isOwn);
      return `<div class="activity-list">
        ${comments.map((comment) => `
          <a class="activity-comment" href="index.html?post=${encodeURIComponent(comment.postId)}">
            <span class="activity-icon">${Forum.icon('message-circle')}</span>
            <span class="activity-copy">
              <span class="activity-context">${comment.parentId ? 'Respondiste en' : 'Comentaste en'} <strong>${Forum.escapeHTML(comment.postTitle)}</strong></span>
              <span class="activity-text">“${Forum.escapeHTML(comment.content)}”</span>
              <small>${Forum.timeAgo(comment.createdAt)} · ${(comment.likes || []).length} me gusta</small>
            </span>
            ${Forum.icon('chevron-right')}
          </a>
        `).join('')}
      </div>`;
    }

    let posts;
    if (state.profileTab === 'likes') {
      posts = Forum.getPosts()
        .filter((post) => (post.likes || []).includes(target.id))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      if (!posts.length) return emptyProfileState('likes', isOwn);
    } else {
      posts = profilePosts(target.id);
      if (!posts.length) return emptyProfileState('posts', isOwn);
    }
    return `<div class="profile-feed">${posts.map(postCard).join('')}</div>`;
  }

  function renderProfilePanel(target, isOwn) {
    const panel = document.getElementById('profile-panel');
    if (!panel) return;
    panel.innerHTML = profilePanelContent(target, isOwn);
    document.querySelectorAll('[data-profile-tab]').forEach((tab) => {
      const active = tab.dataset.profileTab === state.profileTab;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.setAttribute('tabindex', active ? '0' : '-1');
    });
  }

  function renderProfile() {
    const target = state.profileUser;
    const root = document.getElementById('profile-root');
    if (!target || !root) {
      renderProfileNotFound();
      return;
    }
    const isOwn = currentUser() && currentUser().id === target.id;
    const posts = profilePosts(target.id);
    const comments = collectUserComments(target.id);
    const likesReceived = posts.reduce((total, post) => total + (post.likes || []).length, 0);
    const roleBadge = target.role === 'admin'
      ? `<span class="profile-role">${Forum.icon('shield')} Administrador/a</span>`
      : '';
    const bio = target.bio
      ? Forum.escapeHTML(target.bio)
      : (isOwn ? 'Añade una breve bio para que la comunidad te conozca mejor.' : 'Este miembro todavía no ha escrito una bio.');

    const coverImage = Forum.safeImage(target.coverImage);

    document.title = `${target.name} (@${target.username}) · Conexzion Crew`;

    root.innerHTML = `
      <section class="profile-hero" style="--profile-color:${Forum.safeColor(target.avatarColor)}">
        <div class="profile-cover ${coverImage ? 'has-image' : ''}">
          ${coverImage ? `<img class="profile-cover-image" src="${Forum.escapeHTML(coverImage)}" alt="">` : ''}
          <span class="profile-orbit orbit-one" aria-hidden="true"></span>
          <span class="profile-orbit orbit-two" aria-hidden="true"></span>
          <span class="profile-cover-mark" aria-hidden="true">${Forum.logoMark('profile-logo')}</span>
          ${isOwn ? `<button class="btn btn-sm cover-edit-btn" type="button" data-action="edit-cover-image">${Forum.icon('camera')} Cambiar fondo</button>` : ''}
        </div>
        <div class="profile-main">
          <div class="profile-avatar-wrap">
            ${Forum.avatar(target, 'xl')}
            ${isOwn ? `<button class="avatar-edit-btn" type="button" data-action="edit-avatar-image" aria-label="Cambiar foto de perfil" title="Cambiar foto de perfil">${Forum.icon('camera')}</button>` : ''}
            <span class="profile-online" title="Miembro de la comunidad"></span>
          </div>
          <div class="profile-details">
            <div class="profile-title-row">
              <div>
                <div class="profile-name-row">
                  <h1>${Forum.escapeHTML(target.name)}</h1>
                  ${roleBadge}
                  ${isOwn ? '<span class="profile-you">Tú</span>' : ''}
                </div>
                <p class="profile-username">@${Forum.escapeHTML(target.username)}</p>
              </div>
              <div class="profile-actions">
                ${isOwn && target.role === 'admin'
                  ? `<a class="btn btn-soft btn-sm" href="admin.html">${Forum.icon('shield')} Administrar usuarios</a>`
                  : ''}
                ${isOwn
                  ? `<button class="btn btn-ghost btn-sm" type="button" data-action="edit-profile">${Forum.icon('edit-3')} Editar perfil</button>`
                  : ''}
                <button class="icon-btn" type="button" data-action="share-profile" aria-label="Copiar enlace del perfil" title="Compartir perfil">${Forum.icon('share-2')}</button>
              </div>
            </div>
            <p class="profile-bio">${bio}</p>
            <div class="profile-meta">
              <span>${Forum.icon('calendar')} Miembro desde ${Forum.formatDate(target.joinedAt)}</span>
              <span>${Forum.icon('mail')} ${Forum.escapeHTML(target.email)}</span>
            </div>
          </div>
        </div>
        <div class="profile-stats">
          <div class="profile-stat">
            <strong>${posts.length}</strong>
            <span>Publicaciones</span>
          </div>
          <div class="profile-stat">
            <strong>${comments.length}</strong>
            <span>Comentarios</span>
          </div>
          <div class="profile-stat">
            <strong data-stat-likes>${likesReceived}</strong>
            <span>Me gusta recibidos</span>
          </div>
        </div>
      </section>

      <div class="profile-tabs-bar">
        <div class="profile-tabs" role="tablist" aria-label="Actividad del perfil">
          <button class="profile-tab" type="button" role="tab" data-profile-tab="posts" aria-selected="false">
            ${Forum.icon('grid')} Publicaciones <span>${posts.length}</span>
          </button>
          <button class="profile-tab" type="button" role="tab" data-profile-tab="comments" aria-selected="false">
            ${Forum.icon('message-circle')} Comentarios <span>${comments.length}</span>
          </button>
          <button class="profile-tab" type="button" role="tab" data-profile-tab="likes" aria-selected="false">
            ${Forum.icon('heart')} Me gusta <span data-liked-count>${Forum.getPosts().filter((post) => (post.likes || []).includes(target.id)).length}</span>
          </button>
        </div>
      </div>

      <div id="profile-panel" class="profile-panel" role="tabpanel"></div>
    `;

    renderProfilePanel(target, isOwn);
    renderProfileRail(target, isOwn, posts);
    Forum.renderSidebar();
  }

  function renderProfileRail(target, isOwn, posts) {
    const host = document.getElementById('profile-rail');
    if (!host) return;
    const allPosts = Forum.getPosts();
    const totalComments = allPosts.reduce((total, post) => total + commentCount(post), 0);
    const categoryCounts = {};
    posts.forEach((post) => {
      categoryCounts[post.category] = (categoryCounts[post.category] || 0) + 1;
    });
    const favorite = Object.entries(categoryCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id, count]) => ({ category: Forum.getCategory(id), count }));

    host.innerHTML = `
      <section class="rail-card">
        <div class="rail-heading">
          <h2>${Forum.icon('sparkles')} Sobre ${isOwn ? 'ti' : 'este perfil'}</h2>
        </div>
        <p class="rail-text">${isOwn
          ? 'Tu actividad ayuda a que la comunidad sea más útil y cercana. Mantén tu bio actualizada para que otros sepan qué te mueve.'
          : `${Forum.escapeHTML(target.name.split(' ')[0])} forma parte de Conexzion Crew desde ${Forum.formatDate(target.joinedAt, { month: 'short' })}.`}</p>
        <div class="rail-stat-row">
          <span><strong>${allPosts.length}</strong> publicaciones</span>
          <span><strong>${Forum.getUsers().length}</strong> miembros</span>
        </div>
      </section>

      <section class="rail-card">
        <div class="rail-heading">
          <h2>${Forum.icon('trending-up')} Categorías favoritas</h2>
        </div>
        ${favorite.length
          ? `<div class="favorite-categories">
              ${favorite.map(({ category, count }) => `
                <a href="index.html?category=${category.id}" class="favorite-category">
                  <span class="category-icon" style="--cat-color:${category.color}">${Forum.icon(category.icon)}</span>
                  <span>${Forum.escapeHTML(category.name)}</span>
                  <small>${count}</small>
                </a>
              `).join('')}
            </div>`
          : `<p class="rail-muted">Aún no hay publicaciones para calcular sus categorías favoritas.</p>`}
      </section>

      <section class="rail-card rail-welcome">
        <span class="rail-welcome-icon">${Forum.icon('users')}</span>
        <h2>Construimos comunidad</h2>
        <p>${totalComments} comentarios y contando. Cada aporte hace que Conexzion Crew sea un lugar mejor.</p>
        <a class="rail-link" href="index.html">Descubrir conversaciones ${Forum.icon('chevron-right')}</a>
      </section>
    `;
  }

  function storedProfileImage(kind) {
    if (!state.profileUser) return '';
    return Forum.safeImage(kind === 'avatar' ? state.profileUser.avatarImage : state.profileUser.coverImage);
  }

  function previewProfileImage(kind) {
    const pending = pendingProfileImages[kind];
    return pending === undefined ? storedProfileImage(kind) : (pending || '');
  }

  function renderProfileImagePreviews() {
    if (!state.profileUser) return;
    const nameField = document.getElementById('profile-name');
    const colorField = document.querySelector('#profile-edit-form [name="avatarColor"]:checked');
    const avatarHost = document.getElementById('avatar-image-preview');
    if (avatarHost) {
      avatarHost.innerHTML = Forum.avatar({
        name: nameField ? nameField.value.trim() || state.profileUser.name : state.profileUser.name,
        avatarColor: colorField ? colorField.value : state.profileUser.avatarColor,
        avatarImage: previewProfileImage('avatar')
      }, 'md');
    }

    const cover = previewProfileImage('cover');
    const coverHost = document.getElementById('cover-image-preview');
    if (coverHost) {
      coverHost.innerHTML = cover
        ? `<img src="${Forum.escapeHTML(cover)}" alt="">`
        : '<span>Fondo predeterminado</span>';
    }

    const removeAvatar = document.querySelector('[data-action="remove-avatar-image"]');
    if (removeAvatar) removeAvatar.hidden = !previewProfileImage('avatar');
    const removeCover = document.querySelector('[data-action="remove-cover-image"]');
    if (removeCover) removeCover.hidden = !previewProfileImage('cover');
  }

  function setProfileFormError(message) {
    const error = document.getElementById('profile-form-error');
    if (!error) return;
    error.hidden = false;
    error.innerHTML = `${Forum.icon('alert-circle')} <span>${Forum.escapeHTML(message)}</span>`;
  }

  function fileToImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => reject(new Error('El archivo no contiene una imagen válida.'));
        image.onload = () => resolve(image);
        image.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  async function optimizeProfileImage(file, kind) {
    const config = PROFILE_IMAGE_CONFIG[kind];
    if (!config) throw new Error('Tipo de imagen no válido.');
    if (!file.type || !file.type.startsWith('image/')) {
      throw new Error('Selecciona un archivo de imagen (JPG, PNG, WebP o GIF).');
    }
    if (file.size > config.maxBytes) {
      throw new Error('La imagen supera los 12 MB. Elige una más ligera.');
    }

    const image = await fileToImage(file);
    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error('No se pudieron detectar las dimensiones de la imagen.');
    }

    // Recorte centrado al formato final para evitar deformaciones.
    const targetRatio = config.width / config.height;
    const sourceRatio = image.naturalWidth / image.naturalHeight;
    let sourceX = 0;
    let sourceY = 0;
    let sourceWidth = image.naturalWidth;
    let sourceHeight = image.naturalHeight;

    if (sourceRatio > targetRatio) {
      sourceWidth = Math.round(image.naturalHeight * targetRatio);
      sourceX = Math.round((image.naturalWidth - sourceWidth) / 2);
    } else {
      sourceHeight = Math.round(image.naturalWidth / targetRatio);
      sourceY = Math.round((image.naturalHeight - sourceHeight) / 2);
    }

    const canvas = document.createElement('canvas');
    canvas.width = config.width;
    canvas.height = config.height;
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, config.width, config.height);
    context.drawImage(
      image,
      sourceX, sourceY, sourceWidth, sourceHeight,
      0, 0, config.width, config.height
    );

    let dataUrl = canvas.toDataURL('image/webp', 0.86);
    if (!/^data:image\/webp/i.test(dataUrl)) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    }
    return dataUrl;
  }

  async function handleProfileImageChange(input) {
    const kind = input.dataset.imageUpload;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file || !PROFILE_IMAGE_CONFIG[kind]) return;

    try {
      const dataUrl = await optimizeProfileImage(file, kind);
      pendingProfileImages[kind] = dataUrl;
      const error = document.getElementById('profile-form-error');
      if (error) error.hidden = true;
      renderProfileImagePreviews();
      Forum.toast(
        kind === 'avatar' ? 'Foto de perfil lista para guardar.' : 'Imagen de fondo lista para guardar.',
        'success'
      );
    } catch (error) {
      const message = error && error.message ? error.message : 'No se pudo procesar la imagen.';
      setProfileFormError(message);
      Forum.toast(message, 'error', 'Imagen no válida');
    }
  }

  function removeProfileImage(kind) {
    pendingProfileImages[kind] = null;
    renderProfileImagePreviews();
    const error = document.getElementById('profile-form-error');
    if (error) error.hidden = true;
  }

  function openProfileEditor() {
    const user = currentUser();
    if (!user) {
      Forum.requireAuth('Inicia sesión para editar tu perfil.');
      return;
    }
    if (!state.profileUser || state.profileUser.id !== user.id) {
      Forum.toast('Solo puedes editar tu propio perfil.', 'error');
      return;
    }
    const form = document.getElementById('profile-edit-form');
    const modal = document.getElementById('profile-modal');
    if (!form || !modal) return;
    pendingProfileImages.avatar = undefined;
    pendingProfileImages.cover = undefined;
    populateAvatarColors();
    form.reset();
    form.querySelector('[name="name"]').value = user.name;
    form.querySelector('[name="bio"]').value = user.bio || '';
    form.querySelectorAll('.is-invalid').forEach((input) => input.classList.remove('is-invalid'));
    const error = document.getElementById('profile-form-error');
    if (error) error.hidden = true;
    const color = form.querySelector(`[name="avatarColor"][value="${Forum.safeColor(user.avatarColor)}"]`);
    if (color) color.checked = true;
    const count = document.getElementById('bio-count');
    if (count) count.textContent = `${(user.bio || '').length}/180`;
    renderProfileImagePreviews();
    Forum.openModal(modal);
  }

  function handleProfileSubmit(event) {
    event.preventDefault();
    const form = event.target;
    const user = currentUser();
    if (!user) return;
    const name = form.querySelector('[name="name"]').value.trim();
    const bio = form.querySelector('[name="bio"]').value.trim();
    const avatarColor = new FormData(form).get('avatarColor') || user.avatarColor;
    const error = document.getElementById('profile-form-error');

    form.querySelectorAll('.is-invalid').forEach((input) => input.classList.remove('is-invalid'));
    if (error) error.hidden = true;

    if (name.length < 2 || name.length > 40) {
      form.querySelector('[name="name"]').classList.add('is-invalid');
      form.querySelector('[name="name"]').focus();
      if (error) {
        error.hidden = false;
        error.innerHTML = `${Forum.icon('alert-circle')} <span>El nombre debe tener entre 2 y 40 caracteres.</span>`;
      }
      return;
    }
    if (bio.length > 180) {
      form.querySelector('[name="bio"]').classList.add('is-invalid');
      form.querySelector('[name="bio"]').focus();
      if (error) {
        error.hidden = false;
        error.innerHTML = `${Forum.icon('alert-circle')} <span>La bio no puede superar los 180 caracteres.</span>`;
      }
      return;
    }

    const users = Forum.getUsers();
    const stored = users.find((item) => item.id === user.id);
    if (!stored) return;
    stored.name = name;
    stored.bio = bio;
    stored.avatarColor = Forum.safeColor(avatarColor);

    if (pendingProfileImages.avatar !== undefined) {
      if (pendingProfileImages.avatar) stored.avatarImage = pendingProfileImages.avatar;
      else delete stored.avatarImage;
    }
    if (pendingProfileImages.cover !== undefined) {
      if (pendingProfileImages.cover) stored.coverImage = pendingProfileImages.cover;
      else delete stored.coverImage;
    }

    if (!Forum.saveUsers(users)) {
      setProfileFormError('No se pudieron guardar los cambios. Prueba con imágenes más ligeras o libera espacio del navegador.');
      return;
    }

    pendingProfileImages.avatar = undefined;
    pendingProfileImages.cover = undefined;
    state.profileUser = Forum.getUser(user.id);
    Forum.closeModal(document.getElementById('profile-modal'));
    renderProfile();
    document.dispatchEvent(new CustomEvent('forum:user-updated'));
    Forum.toast('Tu perfil se actualizó correctamente.', 'success', 'Perfil actualizado');
  }

  async function shareProfile() {
    const target = state.profileUser;
    if (!target) return;
    const url = new URL(`profile.html?id=${encodeURIComponent(target.id)}`, window.location.href).href;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = url;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
      }
      Forum.toast('Enlace del perfil copiado al portapapeles.', 'success');
    } catch (error) {
      Forum.toast('No se pudo copiar el enlace del perfil.', 'error');
    }
  }

  /* ------------------------------------------------------------------------
     Formularios de comentarios
     ------------------------------------------------------------------------ */

  async function handleCommentSubmit(event) {
    event.preventDefault();
    const form = event.target.closest('[data-comment-form]');
    if (!form) return;
    if (!Forum.requireAuth('Inicia sesión para comentar.')) return;
    const postId = form.dataset.postId;
    const parentId = form.dataset.parentId || '';
    const textarea = form.querySelector('textarea');
    const text = textarea.value.trim();
    if (text.length < 2) {
      Forum.toast('Escribe un comentario un poco más largo.', 'error');
      textarea.focus();
      return;
    }
    if (text.length > 1000) {
      Forum.toast('El comentario no puede superar los 1000 caracteres.', 'error');
      textarea.focus();
      return;
    }
    const ok = await addComment(postId, parentId, text);
    if (ok) {
      Forum.toast(parentId ? 'Tu respuesta se publicó.' : 'Tu comentario se publicó.', 'success');
    }
  }

  function toggleReplyForm(postId, commentId, button) {
    if (!Forum.requireAuth('Inicia sesión para responder.')) return;
    const post = getPost(postId || state.openPostId);
    if (!post) return;
    const ref = findComment(post, commentId);
    if (!ref) return;
    const article = button.closest('.comment');
    const slot = article ? article.querySelector('.reply-slot') : null;
    if (!slot) return;
    if (slot.innerHTML.trim()) {
      slot.innerHTML = '';
      return;
    }
    const user = currentUser();
    if (!user) return;
    slot.innerHTML = renderCommentForm(post, commentId);
    const textarea = slot.querySelector('textarea');
    if (textarea) {
      textarea.focus();
      textarea.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  /* ------------------------------------------------------------------------
     Eventos
     ------------------------------------------------------------------------ */

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    document.addEventListener('forum:search-change', (event) => {
      if (document.body.dataset.page !== 'index') return;
      setSearch(event.detail.value);
    });

    document.addEventListener('forum:modal-closed', (event) => {
      if (event.detail && event.detail.modal && event.detail.modal.id === 'post-modal') {
        state.openPostId = null;
        if (document.body.dataset.page === 'index') updateHomeUrl();
      }
    });

    document.addEventListener('click', (event) => {
      const categoryLink = event.target.closest('[data-category-link]');
      if (categoryLink && document.body.dataset.page === 'index') {
        event.preventDefault();
        const inModal = Boolean(event.target.closest('#post-modal'));
        if (inModal) closePostModal();
        setCategory(categoryLink.dataset.categoryLink || '');
        return;
      }

      const clearFilter = event.target.closest('[data-clear-filter]');
      if (clearFilter) {
        event.preventDefault();
        clearFilters(clearFilter.dataset.clearFilter);
        return;
      }

      const sortButton = event.target.closest('[data-sort]');
      if (sortButton) {
        setSort(sortButton.dataset.sort);
        return;
      }

      const profileTab = event.target.closest('[data-profile-tab]');
      if (profileTab) {
        event.preventDefault();
        if (!state.profileUser) return;
        state.profileTab = profileTab.dataset.profileTab;
        renderProfilePanel(state.profileUser, currentUser() && currentUser().id === state.profileUser.id);
        return;
      }

      const actionButton = event.target.closest('[data-action]');
      if (!actionButton) return;
      const action = actionButton.dataset.action;
      const postId = actionButton.dataset.postId || state.openPostId;
      const commentId = actionButton.dataset.commentId;

      switch (action) {
        case 'new-post':
          event.preventDefault();
          openComposer();
          break;
        case 'add-post-images':
          event.preventDefault();
          document.getElementById('post-images-input')?.click();
          break;
        case 'remove-post-image':
          event.preventDefault();
          removePendingPostImage(actionButton.dataset.imageIndex);
          break;
        case 'discard-draft':
          event.preventDefault();
          discardComposerDraft();
          break;
        case 'open-image':
          event.preventDefault();
          openImageLightbox(postId, actionButton.dataset.imageIndex);
          break;
        case 'open-post':
          event.preventDefault();
          openPost(postId);
          break;
        case 'edit-post': {
          event.preventDefault();
          const post = getPost(postId);
          if (post) {
            if (document.getElementById('post-modal') && !document.getElementById('post-modal').hidden) {
              closePostModal();
            }
            setTimeout(() => openComposer(post), 180);
          }
          break;
        }
        case 'delete-post':
          event.preventDefault();
          deletePost(postId);
          break;
        case 'like-post':
          event.preventDefault();
          handleLikePost(postId);
          break;
        case 'share-post':
          event.preventDefault();
          sharePost(postId);
          break;
        case 'like-comment':
          event.preventDefault();
          handleLikeComment(state.openPostId, commentId);
          break;
        case 'reply-comment':
          event.preventDefault();
          toggleReplyForm(state.openPostId, commentId, actionButton);
          break;
        case 'cancel-reply': {
          event.preventDefault();
          const slot = actionButton.closest('.reply-slot');
          if (slot) slot.innerHTML = '';
          break;
        }
        case 'delete-comment':
          event.preventDefault();
          deleteComment(state.openPostId, commentId);
          break;
        case 'focus-comment': {
          event.preventDefault();
          const form = document.querySelector('#post-detail .comment-form');
          if (form) {
            form.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const textarea = form.querySelector('textarea');
            if (textarea) setTimeout(() => textarea.focus(), 220);
          }
          break;
        }
        case 'require-auth':
          event.preventDefault();
          Forum.requireAuth();
          break;
        case 'edit-profile':
          event.preventDefault();
          openProfileEditor();
          break;
        case 'edit-avatar-image': {
          event.preventDefault();
          openProfileEditor();
          const input = document.getElementById('avatar-image-input');
          if (input) input.click();
          break;
        }
        case 'edit-cover-image': {
          event.preventDefault();
          openProfileEditor();
          const input = document.getElementById('cover-image-input');
          if (input) input.click();
          break;
        }
        case 'remove-avatar-image':
          event.preventDefault();
          removeProfileImage('avatar');
          break;
        case 'remove-cover-image':
          event.preventDefault();
          removeProfileImage('cover');
          break;
        case 'share-profile':
          event.preventDefault();
          shareProfile();
          break;
        default:
          break;
      }
    });

    document.addEventListener('submit', (event) => {
      if (event.target.matches('#post-form')) {
        handlePostSubmit(event);
        return;
      }
      if (event.target.matches('[data-comment-form]')) {
        handleCommentSubmit(event);
        return;
      }
      if (event.target.matches('#profile-edit-form')) {
        handleProfileSubmit(event);
        return;
      }
    });

    document.addEventListener('input', (event) => {
      if (event.target.matches('#post-title, #post-content')) {
        updateComposerCounters();
        const form = document.getElementById('post-form');
        if (form) form.querySelectorAll('.is-invalid').forEach((input) => input.classList.remove('is-invalid'));
        clearComposerErrors();
        scheduleComposerDraft();
      }
      if (event.target.matches('#post-embeds')) {
        renderEmbedPreview();
        event.target.classList.remove('is-invalid');
        const error = document.getElementById('composer-error');
        if (error) error.hidden = true;
        scheduleComposerDraft();
      }
      if (event.target.matches('#profile-edit-form [name="bio"]')) {
        const count = document.getElementById('bio-count');
        if (count) count.textContent = `${event.target.value.length}/180`;
      }
      if (event.target.matches('#profile-edit-form [name="name"], #profile-edit-form [name="bio"]')) {
        event.target.classList.remove('is-invalid');
        const error = document.getElementById('profile-form-error');
        if (error) error.hidden = true;
      }
      if (event.target.matches('#profile-edit-form [name="name"]')) {
        renderProfileImagePreviews();
      }
    });

    document.addEventListener('change', (event) => {
      if (event.target.matches('[data-post-image-input]')) {
        handlePostImageChange(event.target);
        return;
      }
      if (event.target.matches('#post-category')) {
        scheduleComposerDraft();
        return;
      }
      if (event.target.matches('[data-image-upload]')) {
        handleProfileImageChange(event.target);
        return;
      }
      if (event.target.matches('#profile-edit-form [name="avatarColor"]')) {
        renderProfileImagePreviews();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && document.body.classList.contains('drawer-open')) {
        Forum.setDrawer(false);
      }
    });

    window.addEventListener('pagehide', flushComposerDraft);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushComposerDraft();
    });
  }

  /* ------------------------------------------------------------------------
     Arranque
     ------------------------------------------------------------------------ */

  function initHome() {
    bindEvents();
    populateCategorySelect();
    const params = new URLSearchParams(window.location.search);
    const category = params.get('category');
    state.category = category && Forum.categories.some((item) => item.id === category) ? category : '';
    state.search = params.get('q') || '';
    state.sort = params.get('sort') === 'popular' ? 'popular' : 'newest';
    state.openPostId = params.get('post') || null;
    Forum.updateSearchValue(state.search);
    renderHome();

    // Permite abrir el compositor desde otras secciones (por ejemplo, Radio).
    if (params.get('compose') === '1') {
      setTimeout(() => openComposer(), 180);
      params.delete('compose');
      const remaining = params.toString();
      window.history.replaceState({}, '', `index.html${remaining ? `?${remaining}` : ''}`);
    }

    // Permitir enlaces directos a una conversación concreta.
    const initialPost = params.get('post');
    if (initialPost) {
      if (getPost(initialPost)) {
        setTimeout(() => openPost(initialPost), 150);
      } else {
        state.openPostId = null;
        updateHomeUrl();
        Forum.toast('El enlace apunta a una publicación que ya no existe.', 'error');
      }
    }
  }

  function initProfile() {
    bindEvents();
    populateCategorySelect();
    populateAvatarColors();
    state.profileUser = getProfileTarget();
    if (!state.profileUser) {
      renderProfileNotFound();
      return;
    }
    renderProfile();
  }

  Forum.ready.then(() => {
    const page = document.body.dataset.page;
    if (page === 'index') initHome();
    if (page === 'profile') initProfile();
  });

  function refreshPosts() {
    const page = document.body.dataset.page;
    if (page === 'index') {
      renderHome();
      if (state.openPostId) renderPostDetail(state.openPostId);
      if (typeof Forum.renderHeader === 'function') Forum.renderHeader();
    }
    if (page === 'profile') {
      if (state.profileUser) {
        state.profileUser = Forum.getUser(state.profileUser.id) || state.profileUser;
      }
      renderProfile();
      if (state.openPostId) renderPostDetail(state.openPostId);
      if (typeof Forum.renderHeader === 'function') Forum.renderHeader();
    }
  }

  // Exposición útil para depuración y para el resto de módulos.
  Forum.posts = {
    renderHome,
    renderProfile,
    openPost,
    openComposer,
    commentCount,
    getPost,
    refresh: refreshPosts
  };
  Forum.refreshPosts = refreshPosts;
})();
