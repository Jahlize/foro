/* ==========================================================================
   CONEXZION CREW · Comunidad
   admin.js — administración de usuarios (solo rol Administrador/a)
   --------------------------------------------------------------------------
   Permite consultar la lista de cuentas y editar nombre, usuario, correo,
   contraseña, biografía y rol. La cuenta principal de la demo está protegida
   porque app.js restablece sus credenciales en cada arranque.
   ========================================================================== */

(function () {
  'use strict';

  const Forum = window.Forum;
  if (!Forum) return;

  const state = {
    search: '',
    role: 'all'
  };

  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

  function currentUser() {
    return Forum.getCurrentUser();
  }

  function isAdmin(user) {
    return Boolean(user && user.role === 'admin');
  }

  function primaryAdminId() {
    return Forum.primaryAdminId || 'user-sanko';
  }

  function postCounts() {
    const counts = new Map();
    Forum.getPosts().forEach((post) => {
      counts.set(post.authorId, (counts.get(post.authorId) || 0) + 1);
    });
    return counts;
  }

  function matchingUsers() {
    const query = state.search.trim().toLowerCase();
    return Forum.getUsers()
      .filter((user) => state.role === 'all' || user.role === state.role)
      .filter((user) => {
        if (!query) return true;
        return [user.name, user.username, user.email]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query));
      })
      .sort((a, b) => {
        const me = currentUser();
        if (me) {
          if (a.id === me.id && b.id !== me.id) return -1;
          if (b.id === me.id && a.id !== me.id) return 1;
        }
        if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
        return String(a.name).localeCompare(String(b.name), 'es');
      });
  }

  /* ------------------------------------------------------------------------
     Acceso
     ------------------------------------------------------------------------ */

  function renderGate(kind) {
    const root = document.getElementById('admin-root');
    const rail = document.getElementById('admin-rail');
    if (!root) return;

    const guest = kind === 'guest';
    root.innerHTML = `
      <section class="admin-gate">
        <span class="admin-gate-icon" aria-hidden="true">${Forum.icon(guest ? 'lock' : 'shield')}</span>
        <p class="eyebrow">${guest ? 'Área privada' : 'Acceso restringido'}</p>
        <h1>${guest ? 'Inicia sesión para administrar' : 'Solo el administrador puede entrar aquí'}</h1>
        <p>${guest
          ? 'Este panel permite editar las cuentas de la comunidad. Necesitas una sesión con rol Administrador/a.'
          : 'Tu cuenta no tiene permisos para gestionar usuarios. Si crees que es un error, contacta con la administración.'}</p>
        <div class="admin-gate-actions">
          ${guest
            ? `<a class="btn btn-primary" href="login.html?redirect=${encodeURIComponent('admin.html')}">${Forum.icon('user')} Iniciar sesión</a>`
            : `<a class="btn btn-primary" href="index.html">${Forum.icon('home')} Volver al foro</a>`}
          <a class="btn btn-ghost" href="profile.html">Mi perfil</a>
        </div>
      </section>
    `;

    if (rail) {
      rail.innerHTML = `
        <div class="rail-card">
          <div class="rail-heading"><h2>${Forum.icon('shield')} Gestión de usuarios</h2></div>
          <p class="rail-text">Este panel está reservado a las cuentas con rol Administrador/a. Desde aquí se pueden cambiar correos, contraseñas y roles.</p>
        </div>
      `;
    }
  }

  /* ------------------------------------------------------------------------
     Lista de usuarios
     ------------------------------------------------------------------------ */

  function userRow(user, posts, me) {
    const protectedUser = user.id === primaryAdminId();
    const isMe = Boolean(me && me.id === user.id);
    return `
      <article class="admin-user-row" data-role="${Forum.escapeHTML(user.role || 'member')}">
        <div class="admin-user-identity">
          ${Forum.avatar(user, 'md')}
          <div class="admin-user-copy">
            <div class="admin-user-name-row">
              <strong>${Forum.escapeHTML(user.name)}</strong>
              ${user.role === 'admin' ? `<span class="profile-role">${Forum.icon('shield')} Admin</span>` : ''}
              ${isMe ? '<span class="profile-you">Tú</span>' : ''}
            </div>
            <span class="admin-user-handle">@${Forum.escapeHTML(user.username)}</span>
            <span class="admin-user-joined">${Forum.icon('calendar')} Miembro desde ${Forum.formatDate(user.joinedAt, { month: 'short' })}</span>
          </div>
        </div>
        <div class="admin-user-field">
          <span>Correo electrónico</span>
          <strong title="${Forum.escapeHTML(user.email)}">${Forum.escapeHTML(user.email)}</strong>
        </div>
        <div class="admin-user-field admin-user-posts">
          <span>Publicaciones</span>
          <strong>${posts}</strong>
        </div>
        <div class="admin-user-actions">
          ${protectedUser ? `<span class="admin-lock-badge">${Forum.icon('lock')} Protegida</span>` : ''}
          <button class="btn btn-soft btn-sm" type="button" data-action="edit-user"
            data-user-id="${Forum.escapeHTML(user.id)}" aria-label="Editar a ${Forum.escapeHTML(user.name)}">
            ${Forum.icon('edit-3')} Editar
          </button>
        </div>
      </article>
    `;
  }

  function renderUserList() {
    const host = document.getElementById('admin-user-list');
    const count = document.querySelector('[data-admin-count]');
    if (!host) return;

    const me = currentUser();
    const users = matchingUsers();
    const counts = postCounts();

    if (count) {
      count.textContent = `${users.length} ${users.length === 1 ? 'cuenta' : 'cuentas'}`;
    }

    host.innerHTML = users.length
      ? users.map((user) => userRow(user, counts.get(user.id) || 0, me)).join('')
      : `<div class="admin-empty">${Forum.icon('users')}<p>No hay cuentas que coincidan con la búsqueda.</p></div>`;
  }

  function renderRail(users) {
    const rail = document.getElementById('admin-rail');
    if (!rail) return;
    const admins = users.filter((user) => user.role === 'admin').length;
    const protectedUser = Forum.getUser(primaryAdminId());
    rail.innerHTML = `
      <div class="rail-card">
        <div class="rail-heading">
          <h2>${Forum.icon('shield')} Resumen de acceso</h2>
          <span>En vivo</span>
        </div>
        <div class="admin-rail-stats">
          <div><strong>${users.length}</strong><span>Cuentas</span></div>
          <div><strong>${admins}</strong><span>Admins</span></div>
        </div>
        <p class="rail-text">Solo las cuentas con rol Administrador/a pueden abrir este panel y guardar cambios.</p>
      </div>
      ${protectedUser ? `
        <div class="rail-card">
          <div class="rail-heading"><h2>${Forum.icon('lock')} Cuenta protegida</h2></div>
          <p class="rail-text"><strong>@${Forum.escapeHTML(protectedUser.username)}</strong> mantiene las credenciales de la demo. Su correo, usuario, contraseña y rol se restablecen al recargar; la biografía sí se puede editar.</p>
        </div>
      ` : ''}
      <div class="rail-card">
        <div class="rail-heading"><h2>${Forum.icon('info')} Buenas prácticas</h2></div>
        <ul class="admin-rail-list">
          <li>Usa contraseñas largas con letras y números.</li>
          <li>Concede el rol de administrador solo cuando sea necesario.</li>
          <li>Revisa que el correo no esté ya asociado a otra cuenta.</li>
        </ul>
      </div>
    `;
  }

  function renderAdmin() {
    const me = currentUser();
    if (!me) {
      renderGate('guest');
      return;
    }
    if (!isAdmin(me)) {
      renderGate('denied');
      return;
    }

    const root = document.getElementById('admin-root');
    if (!root) return;

    const users = Forum.getUsers();
    const posts = Forum.getPosts();
    const admins = users.filter((user) => user.role === 'admin').length;

    root.innerHTML = `
      <section class="admin-hero">
        <div class="admin-hero-copy">
          <span class="eyebrow"><span class="live-dot"></span> Panel de administración</span>
          <h1>Gestiona la <span>comunidad.</span></h1>
          <p>Edita nombres, usuarios, correos, contraseñas y roles. Los cambios se guardan en este navegador y se aplican al instante en el resto de la app.</p>
        </div>
        <div class="admin-stats" aria-label="Resumen de la comunidad">
          <div class="admin-stat"><strong>${users.length}</strong><span>Cuentas</span></div>
          <div class="admin-stat"><strong>${admins}</strong><span>Administradores</span></div>
          <div class="admin-stat"><strong>${posts.length}</strong><span>Publicaciones</span></div>
        </div>
      </section>

      <section class="admin-panel" aria-labelledby="admin-list-title">
        <div class="admin-panel-head">
          <div>
            <p class="eyebrow">Cuentas registradas</p>
            <h2 id="admin-list-title">Usuarios de Conexzion Crew</h2>
          </div>
          <span class="admin-count" data-admin-count>${users.length} cuentas</span>
        </div>

        <div class="admin-toolbar">
          <label class="admin-search" for="admin-search">
            <span class="sr-only">Buscar usuarios</span>
            ${Forum.icon('search')}
            <input class="input" id="admin-search" type="search" value="${Forum.escapeHTML(state.search)}"
              placeholder="Buscar por nombre, usuario o correo" autocomplete="off">
          </label>
          <div class="admin-role-filter">
            <label class="sr-only" for="admin-role-filter">Filtrar por rol</label>
            <div class="select-wrap">
              <select class="input" id="admin-role-filter">
                <option value="all" ${state.role === 'all' ? 'selected' : ''}>Todos los roles</option>
                <option value="admin" ${state.role === 'admin' ? 'selected' : ''}>Administradores</option>
                <option value="member" ${state.role === 'member' ? 'selected' : ''}>Miembros</option>
              </select>
            </div>
          </div>
        </div>

        <div class="admin-user-list" id="admin-user-list"></div>
      </section>
    `;

    renderUserList();
    renderRail(users);
  }

  /* ------------------------------------------------------------------------
     Edición de una cuenta
     ------------------------------------------------------------------------ */

  function fieldError(form, name, message) {
    const input = form.querySelector(`[name="${name}"]`);
    const error = form.querySelector(`[data-error-for="${name}"]`);
    if (input) {
      input.classList.toggle('is-invalid', Boolean(message));
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
    }
    if (error) {
      error.textContent = message || '';
      error.hidden = !message;
    }
  }

  function clearFormState(form) {
    form.querySelectorAll('.field-error').forEach((error) => {
      error.textContent = '';
      error.hidden = true;
    });
    form.querySelectorAll('.is-invalid').forEach((input) => input.classList.remove('is-invalid'));
    const alert = document.getElementById('admin-user-error');
    if (alert) {
      alert.hidden = true;
      alert.innerHTML = '';
    }
  }

  function showFormError(message) {
    const alert = document.getElementById('admin-user-error');
    if (!alert) {
      Forum.toast(message, 'error');
      return;
    }
    alert.className = 'form-alert';
    alert.innerHTML = `${Forum.icon('alert-circle')} <span>${Forum.escapeHTML(message)}</span>`;
    alert.hidden = false;
  }

  function updateBioCount() {
    const bio = document.getElementById('admin-user-bio');
    const count = document.querySelector('[data-admin-bio-count]');
    if (bio && count) count.textContent = `${bio.value.length}/180`;
  }

  function setFieldDisabled(form, name, disabled) {
    const field = form.querySelector(`[name="${name}"]`);
    if (!field) return;
    field.disabled = disabled;
  }

  function openUserEditor(userId) {
    const me = currentUser();
    if (!isAdmin(me)) {
      Forum.toast('Solo el administrador puede editar usuarios.', 'error');
      return;
    }

    const user = Forum.getUser(userId);
    const modal = document.getElementById('admin-user-modal');
    const form = document.getElementById('admin-user-form');
    if (!user || !modal || !form) {
      Forum.toast('No encontramos esa cuenta.', 'error');
      return;
    }

    const protectedUser = user.id === primaryAdminId();
    const isMe = me.id === user.id;

    form.reset();
    clearFormState(form);
    form.querySelector('[name="userId"]').value = user.id;
    form.querySelector('[name="name"]').value = user.name || '';
    form.querySelector('[name="username"]').value = user.username || '';
    form.querySelector('[name="email"]').value = user.email || '';
    form.querySelector('[name="role"]').value = user.role === 'admin' ? 'admin' : 'member';
    form.querySelector('[name="bio"]').value = user.bio || '';

    // La cuenta principal se restablece en cada arranque desde app.js.
    ['name', 'username', 'email', 'password', 'confirm'].forEach((name) => {
      setFieldDisabled(form, name, protectedUser);
    });
    // Nadie puede cambiarse el rol a sí mismo para no perder el acceso.
    setFieldDisabled(form, 'role', protectedUser || isMe);

    const note = form.querySelector('[data-protected-note]');
    if (note) note.hidden = !protectedUser;

    const roleHint = form.querySelector('[data-role-hint]');
    if (roleHint) {
      roleHint.textContent = protectedUser
        ? 'El rol de la cuenta principal está protegido.'
        : (isMe
          ? 'No puedes cambiar tu propio rol.'
          : 'Los administradores pueden gestionar a todos los usuarios.');
    }

    const title = document.getElementById('admin-user-modal-title');
    if (title) title.textContent = `Editar a ${user.name}`;

    updateBioCount();
    Forum.openModal(modal);
    setTimeout(() => {
      const focusTarget = protectedUser
        ? form.querySelector('[name="bio"]')
        : form.querySelector('[name="name"]');
      if (focusTarget) focusTarget.focus();
    }, 120);
  }

  function handleSubmit(event) {
    event.preventDefault();
    const form = event.target;
    const me = currentUser();
    clearFormState(form);

    if (!isAdmin(me)) {
      showFormError('Solo el administrador puede guardar cambios de usuarios.');
      return;
    }

    const users = Forum.getUsers();
    const userId = form.querySelector('[name="userId"]').value;
    const target = users.find((user) => user.id === userId);
    if (!target) {
      showFormError('La cuenta ya no existe. Recarga la página.');
      return;
    }

    const protectedUser = target.id === primaryAdminId();
    const isMe = me.id === target.id;
    const bio = form.querySelector('[name="bio"]').value.trim();
    let valid = true;

    if (bio.length > 180) {
      fieldError(form, 'bio', 'La biografía no puede superar los 180 caracteres.');
      valid = false;
    }

    let values = null;
    if (!protectedUser) {
      values = {
        name: form.querySelector('[name="name"]').value.trim(),
        username: form.querySelector('[name="username"]').value.trim().toLowerCase(),
        email: form.querySelector('[name="email"]').value.trim().toLowerCase(),
        role: isMe ? target.role : form.querySelector('[name="role"]').value,
        password: form.querySelector('[name="password"]').value,
        confirm: form.querySelector('[name="confirm"]').value
      };

      if (values.name.length < 2 || values.name.length > 40) {
        fieldError(form, 'name', 'El nombre debe tener entre 2 y 40 caracteres.');
        valid = false;
      }
      if (!USERNAME_PATTERN.test(values.username)) {
        fieldError(form, 'username', 'Usa entre 3 y 20 letras, números o guiones bajos.');
        valid = false;
      }
      if (!EMAIL_PATTERN.test(values.email)) {
        fieldError(form, 'email', 'Escribe un correo electrónico válido.');
        valid = false;
      }
      if (values.role !== 'admin' && values.role !== 'member') {
        fieldError(form, 'role', 'Selecciona un rol válido.');
        valid = false;
      }
      if (users.some((user) => user.id !== target.id && String(user.email || '').toLowerCase() === values.email)) {
        fieldError(form, 'email', 'Ya existe otra cuenta con este correo.');
        valid = false;
      }
      if (users.some((user) => user.id !== target.id && String(user.username || '').toLowerCase() === values.username)) {
        fieldError(form, 'username', 'Este nombre de usuario ya está en uso.');
        valid = false;
      }

      if (values.password) {
        const issues = [];
        if (values.password.length < 8) issues.push('al menos 8 caracteres');
        if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(values.password)) issues.push('una letra');
        if (!/\d/.test(values.password)) issues.push('un número');
        if (issues.length) {
          fieldError(form, 'password', `La contraseña necesita ${issues.join(', ')}.`);
          valid = false;
        }
        if (values.confirm !== values.password) {
          fieldError(form, 'confirm', 'Las contraseñas no coinciden.');
          valid = false;
        }
      }
    }

    if (!valid) {
      form.querySelector('.is-invalid')?.focus();
      return;
    }

    if (!protectedUser && values) {
      target.name = values.name;
      target.username = values.username;
      target.email = values.email;
      target.role = values.role;
      if (values.password) Object.assign(target, Forum.passwordRecord(values.password));
    }
    target.bio = bio;

    if (!Forum.saveUsers(users)) {
      showFormError('No se pudieron guardar los cambios. Revisa el espacio disponible del navegador.');
      return;
    }

    if (isMe) Forum.refreshHeader();
    Forum.closeModal(document.getElementById('admin-user-modal'));
    Forum.toast(
      protectedUser ? 'La biografía se actualizó correctamente.' : `La cuenta de ${target.name} se actualizó correctamente.`,
      'success',
      'Usuario actualizado'
    );
    renderAdmin();
  }

  /* ------------------------------------------------------------------------
     Eventos y arranque
     ------------------------------------------------------------------------ */

  function bindEvents() {
    document.addEventListener('click', (event) => {
      const edit = event.target.closest('[data-action="edit-user"]');
      if (edit) {
        event.preventDefault();
        openUserEditor(edit.dataset.userId);
      }
    });

    document.addEventListener('input', (event) => {
      if (event.target.matches('#admin-search')) {
        state.search = event.target.value;
        renderUserList();
      }
      if (event.target.matches('#admin-user-bio')) {
        updateBioCount();
        fieldError(document.getElementById('admin-user-form'), 'bio', '');
      }
      if (event.target.matches('#admin-user-password, #admin-user-confirm')) {
        fieldError(document.getElementById('admin-user-form'), event.target.name, '');
      }
      if (event.target.matches('#admin-user-form [name="name"], #admin-user-form [name="username"], #admin-user-form [name="email"]')) {
        fieldError(document.getElementById('admin-user-form'), event.target.name, '');
      }
    });

    document.addEventListener('change', (event) => {
      if (event.target.matches('#admin-role-filter')) {
        state.role = event.target.value;
        renderUserList();
      }
      if (event.target.matches('#admin-user-role')) {
        fieldError(document.getElementById('admin-user-form'), 'role', '');
      }
    });

    document.addEventListener('submit', (event) => {
      if (event.target.matches('#admin-user-form')) handleSubmit(event);
    });
  }

  function initAdmin() {
    bindEvents();
    renderAdmin();
  }

  Forum.ready.then(() => {
    if (document.body.dataset.page !== 'admin') return;
    initAdmin();
  });

  // Utilidades expuestas para pruebas y depuración.
  Forum.admin = {
    renderAdmin,
    openUserEditor
  };
})();
