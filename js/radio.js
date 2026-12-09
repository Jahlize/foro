/* ==========================================================================
   CONEXZON CREW · Radio
   radio.js — reproductor de señales en directo y preferencias de escucha
   ========================================================================== */

(function () {
  'use strict';

  const Forum = window.Forum;
  if (!Forum) return;

  const STORAGE_KEY = 'nexo.radio.v1';

  // Señal oficial de Conexzion Crew y emisoras públicas independientes.
  // El audio se reproduce directamente desde sus servidores; no se descarga
  // ni se almacena ningún contenido.
  const STATIONS = [
    {
      id: 'conexzion',
      name: 'Radio Conexzion Crew',
      tagline: 'La señal oficial de la comunidad: música y voces las 24 horas.',
      genre: 'Comunidad',
      bitrate: '128 kbps MP3',
      url: 'https://conexzion.net/cxz/stream',
      color: '#6558e8',
      icon: 'radio'
    },
    {
      id: 'main',
      name: 'Radio Paradise',
      tagline: 'La mezcla ecléctica original de Radio Paradise.',
      genre: 'Eclectic',
      bitrate: '128 kbps AAC',
      url: 'https://stream.radioparadise.com/aac-128',
      color: '#0ea5e9',
      icon: 'music'
    },
    {
      id: 'mellow',
      name: 'Paradise · Mellow Mix',
      tagline: 'Acústico, chillout y voces para bajar el ritmo.',
      genre: 'Mellow',
      bitrate: '128 kbps AAC',
      url: 'https://stream.radioparadise.com/mellow-128',
      color: '#14b8a6',
      icon: 'headphones'
    },
    {
      id: 'rock',
      name: 'Paradise · Rock Mix',
      tagline: 'Guitarras, clásicos y descubrimientos con más energía.',
      genre: 'Rock',
      bitrate: '128 kbps AAC',
      url: 'https://stream.radioparadise.com/rock-128',
      color: '#ef5a6f',
      icon: 'flame'
    },
    {
      id: 'fip',
      name: 'FIP',
      tagline: 'Jazz, soul, electrónica y hallazgos sin etiquetas.',
      genre: 'Jazz & soul',
      bitrate: '128 kbps MP3',
      url: 'https://icecast.radiofrance.fr/fip-midfi.mp3',
      color: '#f59e0b',
      icon: 'sparkles'
    }
  ];

  const state = {
    stationId: STATIONS[0].id,
    volume: 0.8,
    lastVolume: 0.8,
    muted: false,
    playing: false,
    loading: false,
    loadedId: null,
    error: ''
  };

  let audio = null;
  let eventsBound = false;

  function stationById(id) {
    return STATIONS.find((station) => station.id === id) || STATIONS[0];
  }

  function currentStation() {
    return stationById(state.stationId);
  }

  function readPreferences() {
    const prefs = Forum.storage.read(STORAGE_KEY, null);
    if (!prefs || typeof prefs !== 'object') return;

    if (STATIONS.some((station) => station.id === prefs.stationId)) {
      state.stationId = prefs.stationId;
    }
    if (Number.isFinite(prefs.volume)) {
      state.volume = Math.min(1, Math.max(0, prefs.volume));
      if (state.volume > 0) state.lastVolume = state.volume;
    }
    state.muted = Boolean(prefs.muted);
  }

  function savePreferences() {
    Forum.storage.write(STORAGE_KEY, {
      stationId: state.stationId,
      volume: state.volume,
      muted: state.muted
    });
  }

  function stationCardMarkup(station) {
    return `
      <button class="radio-station-card" type="button" data-radio-station="${station.id}" aria-pressed="false">
        <span class="radio-station-art" style="--station-color:${station.color}" aria-hidden="true">
          ${Forum.icon(station.icon)}
        </span>
        <span class="radio-station-copy">
          <strong>${Forum.escapeHTML(station.name)}</strong>
          <small>${Forum.escapeHTML(station.genre)} · ${Forum.escapeHTML(station.bitrate)}</small>
          <span>${Forum.escapeHTML(station.tagline)}</span>
        </span>
        <span class="radio-station-state" aria-hidden="true">
          <span data-radio-station-icon></span>
        </span>
      </button>
    `;
  }

  function renderStations() {
    const host = document.getElementById('radio-station-grid');
    if (!host) return;
    host.innerHTML = STATIONS.map(stationCardMarkup).join('');

    // Mantiene sincronizados los contadores visibles con la lista real.
    document.querySelectorAll('[data-radio-station-total]').forEach((element) => {
      element.textContent = String(STATIONS.length);
    });
    const totalLabel = STATIONS.length === 1
      ? '1 emisora en directo'
      : `${STATIONS.length} emisoras en directo`;
    document.querySelectorAll('[data-radio-station-total-label]').forEach((element) => {
      element.textContent = totalLabel;
    });
  }

  function renderRail() {
    const host = document.getElementById('radio-rail');
    if (!host) return;
    const station = currentStation();

    host.innerHTML = `
      <section class="rail-card radio-rail-now">
        <div class="rail-heading">
          <h2>En el aire</h2>
          <span class="live-pill"><span></span> En vivo</span>
        </div>
        <div class="radio-rail-station">
          <span class="radio-rail-art" data-radio-art style="--station-color:${station.color}" aria-hidden="true">
            ${Forum.icon(station.icon)}
          </span>
          <div>
            <strong data-radio-name>${Forum.escapeHTML(station.name)}</strong>
            <small data-radio-genre>${Forum.escapeHTML(station.genre)}</small>
          </div>
        </div>
        <p class="rail-text" data-radio-tagline>${Forum.escapeHTML(station.tagline)}</p>
        <button class="btn btn-primary" type="button" data-radio-toggle data-radio-label-play="Escuchar radio" data-radio-label-pause="Pausar radio">
          <span data-radio-play-icon></span>
          <span data-radio-toggle-label>Escuchar radio</span>
        </button>
      </section>

      <section class="rail-card">
        <div class="rail-heading">
          <h2>Señales</h2>
          <span>${STATIONS.length}</span>
        </div>
        <div class="radio-rail-list">
          ${STATIONS.map((item) => `
            <button class="radio-rail-item" type="button" data-radio-station="${item.id}" aria-pressed="false">
              <span class="radio-rail-dot" style="--station-color:${item.color}" aria-hidden="true"></span>
              <span>${Forum.escapeHTML(item.name)}</span>
              <span class="radio-rail-state" aria-hidden="true" data-radio-station-icon></span>
            </button>
          `).join('')}
        </div>
      </section>

      <section class="rail-card">
        <div class="rail-heading">
          <h2>Comunidad</h2>
          <span>Explora</span>
        </div>
        <p class="rail-text">La música también abre conversaciones. Cuéntale a la comunidad qué te acompaña mientras trabajas, estudias o descansas.</p>
        <a class="rail-link" href="index.html?category=entretenimiento">Entretenimiento ${Forum.icon('chevron-right')}</a>
        <a class="rail-link" href="index.html?category=eventos">Eventos de la comunidad ${Forum.icon('chevron-right')}</a>
      </section>
    `;
  }

  function ensureAudio() {
    if (audio) return audio;

    audio = document.getElementById('radio-audio');
    if (!audio) {
      audio = new Audio();
      audio.preload = 'none';
      document.body.appendChild(audio);
    }

    audio.volume = state.volume;
    audio.muted = state.muted;

    audio.addEventListener('playing', () => {
      state.playing = true;
      state.loading = false;
      state.error = '';
      updateUI();
    });

    audio.addEventListener('pause', () => {
      state.playing = false;
      state.loading = false;
      updateUI();
    });

    audio.addEventListener('waiting', () => {
      if (!state.loadedId) return;
      state.loading = true;
      updateUI();
    });

    audio.addEventListener('canplay', () => {
      if (!state.loading) return;
      state.loading = false;
      updateUI();
    });

    audio.addEventListener('error', () => {
      if (!state.loadedId) return;
      state.playing = false;
      state.loading = false;
      state.error = 'No se pudo conectar con esta señal. Prueba con otra emisora.';
      updateUI();
      Forum.toast(
        `No se pudo conectar con ${currentStation().name}. Prueba otra señal.`,
        'error',
        'Radio sin conexión'
      );
    });

    return audio;
  }

  function updateStatus() {
    const status = document.querySelector('[data-radio-status]');
    if (!status) return;

    let message = 'Listo para sintonizar.';
    if (state.error) message = state.error;
    else if (state.loading) message = 'Conectando con la señal…';
    else if (state.playing) message = 'En directo · Disfruta la música.';
    else if (state.loadedId) message = 'Radio en pausa · Pulsa play para volver.';

    status.textContent = message;
    status.classList.toggle('is-error', Boolean(state.error));
  }

  function updateMediaSession(station) {
    if (!('mediaSession' in navigator) || typeof window.MediaMetadata !== 'function') return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: station.name,
        artist: 'Radio Conexzion',
        album: 'En directo',
        artwork: [{
          src: new URL('assets/logo.png', window.location.href).href,
          sizes: '240x240',
          type: 'image/png'
        }]
      });
      navigator.mediaSession.setActionHandler('play', playRadio);
      navigator.mediaSession.setActionHandler('pause', pauseRadio);
    } catch (error) {
      // La API de sesión multimedia es opcional.
    }
  }

  function updateUI() {
    const station = currentStation();

    document.querySelectorAll('[data-radio-name]').forEach((element) => {
      element.textContent = station.name;
    });
    document.querySelectorAll('[data-radio-tagline]').forEach((element) => {
      element.textContent = station.tagline;
    });
    document.querySelectorAll('[data-radio-genre]').forEach((element) => {
      element.textContent = station.genre;
    });
    document.querySelectorAll('[data-radio-bitrate]').forEach((element) => {
      element.textContent = station.bitrate;
    });
    document.querySelectorAll('[data-radio-art]').forEach((element) => {
      element.style.setProperty('--station-color', station.color);
    });

    const playIcon = state.playing ? 'pause' : 'play';
    document.querySelectorAll('[data-radio-play-icon]').forEach((element) => {
      element.innerHTML = Forum.icon(playIcon);
    });
    document.querySelectorAll('[data-radio-toggle]').forEach((button) => {
      button.setAttribute('aria-pressed', String(state.playing));
      button.setAttribute('aria-label', state.playing ? 'Pausar radio' : 'Reproducir radio');
    });
    document.querySelectorAll('[data-radio-toggle-label]').forEach((element) => {
      element.textContent = state.playing
        ? (element.dataset.radioLabelPause || 'Pausar')
        : (element.dataset.radioLabelPlay || 'Escuchar');
    });

    document.querySelectorAll('[data-radio-station]').forEach((card) => {
      const active = card.dataset.radioStation === station.id;
      card.classList.toggle('is-active', active);
      card.setAttribute('aria-pressed', String(active));
      const iconHost = card.querySelector('[data-radio-station-icon]');
      if (iconHost) iconHost.innerHTML = Forum.icon(active && state.playing ? 'pause' : 'play');
    });

    const volumePercent = Math.round(state.volume * 100);
    document.querySelectorAll('[data-radio-volume]').forEach((input) => {
      input.value = String(volumePercent);
      input.style.setProperty('--radio-volume', String(volumePercent));
    });
    document.querySelectorAll('[data-radio-volume-label]').forEach((element) => {
      element.textContent = state.muted ? 'Silencio' : `${volumePercent}%`;
    });
    document.querySelectorAll('[data-radio-volume-icon]').forEach((element) => {
      element.innerHTML = Forum.icon(state.muted || state.volume === 0 ? 'volume-off' : 'volume');
    });
    document.querySelectorAll('[data-radio-mute]').forEach((button) => {
      button.setAttribute('aria-pressed', String(state.muted));
      button.setAttribute('aria-label', state.muted ? 'Activar sonido' : 'Silenciar radio');
    });

    const player = document.querySelector('.radio-player-card');
    if (player) player.classList.toggle('is-playing', state.playing);
    document.body.classList.toggle('is-radio-playing', state.playing);

    updateStatus();
    updateMediaSession(station);
  }

  function playRadio() {
    const player = ensureAudio();
    const station = currentStation();

    if (state.loadedId !== station.id) {
      state.loadedId = station.id;
      player.src = station.url;
      player.load();
    }

    state.error = '';
    state.loading = true;
    updateUI();

    const attempt = player.play();
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(() => {
        state.playing = false;
        state.loading = false;
        state.error = 'Tu navegador no permitió iniciar el audio. Pulsa de nuevo para escuchar.';
        updateUI();
      });
    }
  }

  function pauseRadio() {
    if (audio) audio.pause();
    state.playing = false;
    state.loading = false;
    updateUI();
  }

  function toggleRadio() {
    if (state.playing || state.loading) pauseRadio();
    else playRadio();
  }

  function switchStation(id) {
    if (!STATIONS.some((station) => station.id === id)) return;
    if (id === state.stationId) {
      toggleRadio();
      return;
    }

    state.stationId = id;
    state.loadedId = null;
    state.playing = false;
    state.loading = false;
    state.error = '';
    if (audio) audio.pause();
    savePreferences();
    updateUI();
    playRadio();
  }

  function applyVolume(percent, persist) {
    const value = Math.min(100, Math.max(0, Number(percent) || 0));
    state.volume = value / 100;
    if (state.volume > 0) {
      state.lastVolume = state.volume;
      state.muted = false;
    }

    const player = ensureAudio();
    player.volume = state.volume;
    player.muted = state.muted;
    updateUI();
    if (persist) savePreferences();
  }

  function toggleMute() {
    state.muted = !state.muted;
    if (!state.muted && state.volume === 0) {
      state.volume = state.lastVolume || 0.7;
      state.lastVolume = state.volume;
    }

    const player = ensureAudio();
    player.volume = state.volume;
    player.muted = state.muted;
    updateUI();
    savePreferences();
  }

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    document.addEventListener('click', (event) => {
      const toggle = event.target.closest('[data-radio-toggle]');
      if (toggle) {
        event.preventDefault();
        toggleRadio();
        return;
      }

      const stationButton = event.target.closest('[data-radio-station]');
      if (stationButton) {
        event.preventDefault();
        switchStation(stationButton.dataset.radioStation);
        return;
      }

      const muteButton = event.target.closest('[data-radio-mute]');
      if (muteButton) {
        event.preventDefault();
        toggleMute();
      }
    });

    document.addEventListener('input', (event) => {
      if (event.target.matches('[data-radio-volume]')) {
        applyVolume(event.target.value, false);
      }
    });

    document.addEventListener('change', (event) => {
      if (event.target.matches('[data-radio-volume]')) {
        applyVolume(event.target.value, true);
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === ' ' && event.target.matches('.radio-station-card, .radio-rail-item')) {
        event.preventDefault();
        switchStation(event.target.dataset.radioStation);
      }
    });
  }

  function initRadio() {
    readPreferences();
    ensureAudio();
    renderStations();
    renderRail();
    bindEvents();
    updateUI();
  }

  Forum.ready.then(initRadio);

  // Expuesto para depuración y para futuras integraciones.
  Forum.radio = {
    stations: STATIONS,
    play: playRadio,
    pause: pauseRadio,
    toggle: toggleRadio,
    switchStation
  };
})();
