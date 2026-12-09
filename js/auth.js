/* ==========================================================================
   CONEXZON CREW · Comunidad
   auth.js — registro, inicio de sesión y protección de páginas
   ========================================================================== */

(function () {
  'use strict';

  const Forum = window.Forum;
  if (!Forum) return;

  const Auth = {};
  Forum.Auth = Auth;

  /* ------------------------------------------------------------------------
     Utilidades de formularios
     ------------------------------------------------------------------------ */

  function setButtonLoading(button, loading, loadingText = 'Procesando...') {
    if (!button) return;
    if (loading) {
      button.dataset.originalHtml = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `<span class="spinner" aria-hidden="true"></span> ${Forum.escapeHTML(loadingText)}`;
    } else {
      button.disabled = false;
      if (button.dataset.originalHtml) {
        button.innerHTML = button.dataset.originalHtml;
        delete button.dataset.originalHtml;
      }
    }
  }

  function fieldError(form, name, message) {
    const input = form.querySelector(`[name="${name}"]`);
    const error = form.querySelector(`[data-error-for="${name}"]`);
    if (input) {
      input.classList.toggle('is-invalid', Boolean(message));
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
      if (message) {
        input.setAttribute('aria-describedby', error ? error.id : '');
      }
    }
    if (error) {
      error.textContent = message || '';
      error.hidden = !message;
    }
  }

  function clearErrors(form) {
    form.querySelectorAll('.field-error').forEach((error) => {
      error.textContent = '';
      error.hidden = true;
    });
    form.querySelectorAll('.is-invalid').forEach((input) => {
      input.classList.remove('is-invalid');
      input.removeAttribute('aria-invalid');
    });
    const alert = form.querySelector('[data-form-alert]');
    if (alert) {
      alert.hidden = true;
      alert.textContent = '';
    }
  }

  function showFormAlert(form, message, type = 'error') {
    const alert = form.querySelector('[data-form-alert]');
    if (!alert) {
      Forum.toast(message, type);
      return;
    }
    alert.className = `form-alert form-alert-${type}`;
    alert.innerHTML = `${Forum.icon(type === 'error' ? 'alert-circle' : 'check-circle')} <span>${Forum.escapeHTML(message)}</span>`;
    alert.hidden = false;
    alert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
  }

  function passwordIssues(password) {
    const issues = [];
    if (password.length < 8) issues.push('al menos 8 caracteres');
    if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(password)) issues.push('una letra');
    if (!/\d/.test(password)) issues.push('un número');
    return issues;
  }

  function passwordStrength(password) {
    let score = 0;
    if (password.length >= 8) score += 1;
    if (password.length >= 12) score += 1;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;
    return Math.min(score, 5);
  }

  function updatePasswordStrength(input) {
    const wrapper = document.querySelector('[data-strength-meter]');
    if (!wrapper) return;
    const value = input.value;
    const score = value ? passwordStrength(value) : 0;
    const segments = wrapper.querySelectorAll('.strength-segment');
    const label = wrapper.querySelector('[data-strength-label]');
    const labels = ['', 'Muy débil', 'Débil', 'Aceptable', 'Buena', 'Excelente'];
    const tones = ['', 'danger', 'danger', 'warning', 'good', 'great'];
    wrapper.dataset.level = value ? tones[score] : 'empty';
    segments.forEach((segment, index) => {
      segment.classList.toggle('is-filled', index < score);
    });
    if (label) {
      label.textContent = value ? labels[score] : 'Usa 8 caracteres o más';
    }
  }

  function sanitizeRedirect() {
    const params = new URLSearchParams(window.location.search);
    return Forum.safeRedirect(params.get('redirect'), 'index.html');
  }

  /* ------------------------------------------------------------------------
     Login
     ------------------------------------------------------------------------ */

  function initLogin() {
    const form = document.getElementById('login-form');
    if (!form) return;

    const demoButton = document.querySelector('[data-fill-demo]');
    if (demoButton) {
      demoButton.addEventListener('click', () => {
        const identifier = form.querySelector('[name="identifier"]');
        const password = form.querySelector('[name="password"]');
        identifier.value = 'demo@conexzion.local';
        password.value = 'Demo1234!';
        fieldError(form, 'identifier', '');
        fieldError(form, 'password', '');
        Forum.toast('Credenciales de demostración completadas.', 'info', 'Cuenta demo');
        password.focus();
      });
    }

    form.addEventListener('input', (event) => {
      if (event.target.name) {
        fieldError(form, event.target.name, '');
      }
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      clearErrors(form);
      const identifier = form.querySelector('[name="identifier"]').value.trim();
      const password = form.querySelector('[name="password"]').value;
      let valid = true;

      if (!identifier) {
        fieldError(form, 'identifier', 'Escribe tu correo o nombre de usuario.');
        valid = false;
      }
      if (!password) {
        fieldError(form, 'password', 'Escribe tu contraseña.');
        valid = false;
      }
      if (!valid) return;

      const users = Forum.getUsers();
      const normalized = identifier.toLowerCase();
      const user = users.find(
        (item) => item.email.toLowerCase() === normalized || item.username.toLowerCase() === normalized
      );

      if (!user || !Forum.verifyPassword(password, user)) {
        showFormAlert(form, 'El correo, usuario o la contraseña no son correctos. Inténtalo de nuevo.');
        return;
      }

      const submit = form.querySelector('[type="submit"]');
      setButtonLoading(submit, true, 'Entrando...');
      const rememberField = form.querySelector('[name="remember"]');
      Forum.setSession(user.id, rememberField ? rememberField.checked : true);
      Forum.setFlash(`Hola de nuevo, ${user.name.split(' ')[0]}. Qué bueno verte por aquí.`, 'success', 'Sesión iniciada');
      window.location.href = sanitizeRedirect();
    });
  }

  /* ------------------------------------------------------------------------
     Registro
     ------------------------------------------------------------------------ */

  function initRegister() {
    const form = document.getElementById('register-form');
    if (!form) return;

    const passwordInput = form.querySelector('[name="password"]');
    if (passwordInput) {
      passwordInput.addEventListener('input', () => updatePasswordStrength(passwordInput));
    }

    form.addEventListener('input', (event) => {
      if (event.target.name) {
        fieldError(form, event.target.name, '');
      }
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      clearErrors(form);

      const values = {
        name: form.querySelector('[name="name"]').value.trim(),
        username: form.querySelector('[name="username"]').value.trim().toLowerCase(),
        email: form.querySelector('[name="email"]').value.trim().toLowerCase(),
        password: form.querySelector('[name="password"]').value,
        confirm: form.querySelector('[name="confirm"]').value,
        terms: form.querySelector('[name="terms"]').checked
      };

      let valid = true;

      if (values.name.length < 2 || values.name.length > 40) {
        fieldError(form, 'name', 'Tu nombre debe tener entre 2 y 40 caracteres.');
        valid = false;
      }
      if (!/^[a-z0-9_]{3,20}$/.test(values.username)) {
        fieldError(form, 'username', 'Usa entre 3 y 20 letras, números o guiones bajos.');
        valid = false;
      }
      if (!isValidEmail(values.email)) {
        fieldError(form, 'email', 'Escribe un correo electrónico válido.');
        valid = false;
      }
      const issues = passwordIssues(values.password);
      if (issues.length) {
        fieldError(form, 'password', `La contraseña necesita ${issues.join(', ')}.`);
        valid = false;
      }
      if (values.confirm !== values.password) {
        fieldError(form, 'confirm', 'Las contraseñas no coinciden.');
        valid = false;
      }
      if (!values.terms) {
        fieldError(form, 'terms', 'Debes aceptar las normas de la comunidad.');
        valid = false;
      }

      if (!valid) return;

      const users = Forum.getUsers();
      if (users.some((user) => user.email.toLowerCase() === values.email)) {
        fieldError(form, 'email', 'Ya existe una cuenta con este correo.');
        valid = false;
      }
      if (users.some((user) => user.username.toLowerCase() === values.username)) {
        fieldError(form, 'username', 'Este nombre de usuario ya está en uso.');
        valid = false;
      }
      if (!valid) return;

      const colors = Forum.avatarColors;
      const newUser = {
        id: Forum.uid('user'),
        name: values.name,
        username: values.username,
        email: values.email,
        ...Forum.passwordRecord(values.password),
        bio: '',
        avatarColor: colors[users.length % colors.length],
        joinedAt: new Date().toISOString(),
        role: 'member'
      };

      users.push(newUser);
      if (!Forum.saveUsers(users)) {
        showFormAlert(form, 'No se pudo guardar la cuenta. Revisa el almacenamiento del navegador.');
        return;
      }

      Forum.createNotification({
        userId: newUser.id,
        type: 'welcome',
        message: 'Tu cuenta está lista. Explora las categorías y preséntate en la comunidad.'
      });

      const submit = form.querySelector('[type="submit"]');
      setButtonLoading(submit, true, 'Creando cuenta...');
      Forum.setSession(newUser.id);
      Forum.setFlash(
        'Tu cuenta se creó correctamente. Ya puedes publicar, comentar y reaccionar.',
        'success',
        `Bienvenido/a, ${newUser.name.split(' ')[0]}`
      );
      window.location.href = sanitizeRedirect();
    });
  }

  /* ------------------------------------------------------------------------
     Contraseñas visibles y protección de perfil
     ------------------------------------------------------------------------ */

  function initPasswordToggles() {
    document.querySelectorAll('[data-toggle-password]').forEach((button) => {
      button.addEventListener('click', () => {
        const target = document.getElementById(button.dataset.togglePassword);
        if (!target) return;
        const visible = target.type === 'text';
        target.type = visible ? 'password' : 'text';
        button.innerHTML = Forum.icon(visible ? 'eye' : 'eye-off');
        button.setAttribute('aria-label', visible ? 'Mostrar contraseña' : 'Ocultar contraseña');
        button.setAttribute('aria-pressed', String(!visible));
      });
    });
  }

  function initProfileGuard() {
    if (document.body.dataset.page !== 'profile') return;
    const params = new URLSearchParams(window.location.search);
    const hasTarget = params.has('id') || params.has('u');
    if (!Forum.getCurrentUser() && !hasTarget) {
      Forum.setFlash('Inicia sesión para ver tu perfil y gestionar tu actividad.', 'info', 'Necesitas una cuenta');
      const redirect = encodeURIComponent('profile.html');
      window.location.replace(`login.html?redirect=${redirect}`);
    }
  }

  /* ------------------------------------------------------------------------
     Cierre de sesión y arranque
     ------------------------------------------------------------------------ */

  Auth.logout = function logout() {
    const user = Forum.getCurrentUser();
    Forum.clearSession();
    Forum.setFlash(
      user ? `Hasta pronto, ${user.name.split(' ')[0]}. Tu sesión se cerró correctamente.` : 'Tu sesión se cerró correctamente.',
      'info',
      'Sesión cerrada'
    );
    window.location.href = 'index.html';
  };

  Forum.ready.then(() => {
    const page = document.body.dataset.page;
    initPasswordToggles();
    if (page === 'login') initLogin();
    if (page === 'register') initRegister();
    if (page === 'profile') initProfileGuard();
  });
})();
