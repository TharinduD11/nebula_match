/**
 * [Software Architecture: Low Coupling & High Cohesion]
 * Self-contained IIFE module managing background music & volume independently from game logic,
 * exposing only a minimal window.NebulaAudio interface.
 *
 * [Interoperability]
 * Integrates with the external YouTube IFrame Player API (https://www.youtube.com/iframe_api).
 *
 * [Event-Driven Programming]
 * Driven by DOM events (click, input, keydown, pagehide, beforeunload) and YouTube API
 * lifecycle events (onReady, onStateChange).
 */
(() => {
  'use strict';

  const YOUTUBE_VIDEO_ID = '0EXyEbIZmX4';
  const STORAGE_ENABLED_KEY = 'nebula_music_enabled';
  const STORAGE_VOLUME_KEY = 'nebula_music_volume';
  const STORAGE_POS_KEY = 'nebula_music_pos';
  const DEFAULT_VOLUME = 40;

  let player = null;
  let playerReady = false;
  let apiRequested = false;
  let musicEnabled = readSavedEnabled();
  let currentVolume = readSavedVolume();
  let toggleBtn = null;
  let popoverEl = null;
  let popoverToggleBtn = null;
  let popoverSlider = null;
  let popoverValueEl = null;
  let popoverOpen = false;
  let gestureBound = false;
  let posTimer = null;

  function isUserLoggedIn() {
    try {
      const raw = localStorage.getItem('nebula_user');
      if (!raw) return false;
      const user = JSON.parse(raw);
      return Boolean(user && user.username && user.isAuthenticated);
    } catch {
      return false;
    }
  }

  function readSavedEnabled() {
    try {
      const val = localStorage.getItem(STORAGE_ENABLED_KEY);
      if (val === 'true') return true;
      if (val === 'false') return false;
      return isUserLoggedIn();
    } catch {
      return false;
    }
  }

  function saveEnabled(enabled) {
    try {
      localStorage.setItem(STORAGE_ENABLED_KEY, enabled ? 'true' : 'false');
    } catch {
      // Ignore storage failures
    }
  }

  function readSavedVolume() {
    try {
      const raw = localStorage.getItem(STORAGE_VOLUME_KEY);
      if (raw === null) return DEFAULT_VOLUME;
      const num = Number(raw);
      if (!Number.isFinite(num)) return DEFAULT_VOLUME;
      return Math.max(0, Math.min(100, Math.round(num)));
    } catch {
      return DEFAULT_VOLUME;
    }
  }

  function saveVolume(vol) {
    try {
      localStorage.setItem(STORAGE_VOLUME_KEY, String(vol));
    } catch {
      // Ignore storage failures
    }
  }

  function readSavedPosition() {
    try {
      const raw = localStorage.getItem(STORAGE_POS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.time !== 'number' || typeof parsed.ts !== 'number') {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function getResumeSeconds() {
    const pos = readSavedPosition();
    if (!pos) return 0;
    const elapsedSec = Math.max(0, (Date.now() - pos.ts) / 1000);
    let target = pos.time + elapsedSec;
    if (pos.duration && pos.duration > 1) {
      target = target % pos.duration;
    }
    return Math.max(0, target);
  }

  function saveCurrentPosition() {
    if (!player || !playerReady || !musicEnabled) return;
    try {
      const time = typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : 0;
      const duration = typeof player.getDuration === 'function' ? player.getDuration() : 0;
      if (Number.isFinite(time) && time >= 0) {
        localStorage.setItem(
          STORAGE_POS_KEY,
          JSON.stringify({
            time,
            duration: Number.isFinite(duration) ? duration : 0,
            ts: Date.now()
          })
        );
      }
    } catch {
      // Ignore storage failures
    }
  }

  function startPositionTracking() {
    if (posTimer) return;
    posTimer = setInterval(saveCurrentPosition, 400);
  }

  function stopPositionTracking() {
    if (!posTimer) return;
    clearInterval(posTimer);
    posTimer = null;
  }

  function getMusicIconSvg(enabled) {
    if (enabled) {
      return `
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 18V5l12-2v13"></path>
          <circle cx="6" cy="18" r="3"></circle>
          <circle cx="18" cy="16" r="3"></circle>
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M9 18V5l12-2v13"></path>
        <circle cx="6" cy="18" r="3"></circle>
        <circle cx="18" cy="16" r="3"></circle>
        <line x1="2" y1="2" x2="22" y2="22"></line>
      </svg>
    `;
  }

  function updateControlsUI() {
    if (toggleBtn) {
      toggleBtn.classList.toggle('is-playing', musicEnabled);
      toggleBtn.classList.toggle('is-muted', !musicEnabled);
      toggleBtn.setAttribute('aria-expanded', popoverOpen ? 'true' : 'false');
      toggleBtn.title = 'Music & Sound Options';
      toggleBtn.setAttribute('aria-label', 'Music and Sound Options');
      toggleBtn.innerHTML = getMusicIconSvg(musicEnabled);
    }

    if (popoverToggleBtn) {
      popoverToggleBtn.classList.toggle('is-playing', musicEnabled);
      popoverToggleBtn.setAttribute('aria-pressed', musicEnabled ? 'true' : 'false');
      const labelEl = popoverToggleBtn.querySelector('.music-popover-toggle-label');
      const iconEl = popoverToggleBtn.querySelector('.music-popover-toggle-icon');
      if (labelEl) {
        labelEl.textContent = musicEnabled ? 'Music: On' : 'Music: Off';
      }
      if (iconEl) {
        iconEl.innerHTML = getMusicIconSvg(musicEnabled);
      }
    }

    if (popoverSlider) {
      popoverSlider.value = String(currentVolume);
    }
    if (popoverValueEl) {
      popoverValueEl.textContent = `${currentVolume}%`;
    }
  }

  function setPopoverOpen(open) {
    popoverOpen = Boolean(open);
    if (popoverEl) {
      popoverEl.hidden = !popoverOpen;
    }
    updateControlsUI();
  }

  function createMusicButton() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'musicToggleBtn';
    btn.className = 'hud-icon-btn music-toggle-btn';
    return btn;
  }

  function buildPopover() {
    const pop = document.createElement('div');
    pop.id = 'musicPopover';
    pop.className = 'music-popover';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Music and sound settings');
    pop.hidden = true;
    pop.innerHTML = `
      <div class="music-popover-row">
        <button type="button" class="music-popover-toggle" id="musicPopoverToggleBtn" aria-pressed="false">
          <span class="music-popover-toggle-icon" aria-hidden="true"></span>
          <span class="music-popover-toggle-label">Music: Off</span>
        </button>
      </div>
      <label class="music-popover-volume" for="musicPopoverVolumeSlider">
        <span class="music-popover-volume-head">
          <span>Volume</span>
          <span id="musicPopoverVolumeValue" class="music-popover-volume-val">40%</span>
        </span>
        <input type="range" id="musicPopoverVolumeSlider" class="music-popover-slider" min="0" max="100" value="40" aria-label="Music and sound volume">
      </label>
    `;
    return pop;
  }

  function mountHeaderMusicControl() {
    let existingBtn = document.getElementById('musicToggleBtn');
    const wrap = document.createElement('div');
    wrap.className = 'music-control-wrap';

    if (existingBtn && existingBtn.parentElement) {
      existingBtn.parentElement.insertBefore(wrap, existingBtn);
      wrap.appendChild(existingBtn);
      toggleBtn = existingBtn;
    } else {
      const soundBtn = document.getElementById('soundToggleBtn');
      const headerAuthGroup = document.getElementById('headerAuthGroup');

      if (soundBtn && soundBtn.parentElement) {
        toggleBtn = createMusicButton();
        wrap.appendChild(toggleBtn);
        soundBtn.insertAdjacentElement('afterend', wrap);
      } else if (headerAuthGroup) {
        toggleBtn = createMusicButton();
        wrap.appendChild(toggleBtn);
        headerAuthGroup.insertBefore(wrap, headerAuthGroup.firstChild);
      } else {
        return null;
      }
    }

    popoverEl = buildPopover();
    wrap.appendChild(popoverEl);

    popoverToggleBtn = popoverEl.querySelector('#musicPopoverToggleBtn');
    popoverSlider = popoverEl.querySelector('#musicPopoverVolumeSlider');
    popoverValueEl = popoverEl.querySelector('#musicPopoverVolumeValue');

    return wrap;
  }

  function ensurePlayerHost() {
    if (document.getElementById('nebulaMusicPlayer')) return;
    const host = document.createElement('div');
    host.id = 'nebulaMusicHost';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText =
      'position:fixed;width:1px;height:1px;left:-9999px;bottom:0;opacity:0.01;pointer-events:none;overflow:hidden;';

    const inner = document.createElement('div');
    inner.id = 'nebulaMusicPlayer';
    host.appendChild(inner);
    document.body.appendChild(host);
  }

  function applyVolume(vol) {
    currentVolume = Math.max(0, Math.min(100, Math.round(Number(vol) || 0)));
    saveVolume(currentVolume);
    if (player && playerReady) {
      try {
        player.setVolume(currentVolume);
      } catch {
        // Ignore
      }
    }
    updateControlsUI();
  }

  function tryPlay(seekToSaved = false) {
    if (!player || !playerReady || !musicEnabled) return;
    try {
      player.setVolume(currentVolume);
      if (seekToSaved) {
        const resumeAt = getResumeSeconds();
        if (resumeAt > 0.5 && typeof player.seekTo === 'function') {
          player.seekTo(resumeAt, true);
        }
      }
      player.playVideo();
      startPositionTracking();
    } catch {
      // Autoplay might require a user gesture
    }
  }

  function pauseMusic() {
    saveCurrentPosition();
    stopPositionTracking();
    if (!player || !playerReady) return;
    try {
      player.pauseVideo();
    } catch {
      // Ignore
    }
  }

  function setMusicEnabled(enabled) {
    musicEnabled = Boolean(enabled);
    saveEnabled(musicEnabled);
    updateControlsUI();

    if (musicEnabled) {
      loadYouTubeApi();
      tryPlay(true);
    } else {
      pauseMusic();
    }
  }

  function bindFirstGestureResume() {
    if (gestureBound) return;
    gestureBound = true;

    const resumeHandler = () => {
      if (!musicEnabled || !player || !playerReady) return;
      try {
        const state = typeof player.getPlayerState === 'function' ? player.getPlayerState() : -1;
        if (state !== window.YT?.PlayerState?.PLAYING && state !== window.YT?.PlayerState?.BUFFERING) {
          tryPlay(true);
        }
      } catch {
        tryPlay(true);
      }
      document.removeEventListener('pointerdown', resumeHandler);
      document.removeEventListener('keydown', resumeHandler);
    };

    document.addEventListener('pointerdown', resumeHandler, { passive: true });
    document.addEventListener('keydown', resumeHandler, { passive: true });
  }

  function createYouTubePlayer() {
    if (player || !window.YT || typeof window.YT.Player !== 'function') return;
    ensurePlayerHost();

    const startAt = Math.floor(getResumeSeconds());

    player = new window.YT.Player('nebulaMusicPlayer', {
      height: '1',
      width: '1',
      videoId: YOUTUBE_VIDEO_ID,
      playerVars: {
        autoplay: musicEnabled ? 1 : 0,
        controls: 0,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        loop: 1,
        modestbranding: 1,
        playsinline: 1,
        playlist: YOUTUBE_VIDEO_ID,
        rel: 0,
        start: startAt
      },
      events: {
        onReady: (event) => {
          playerReady = true;
          try {
            event.target.setVolume(currentVolume);
          } catch {
            // Ignore
          }
          if (musicEnabled) {
            tryPlay(true);
            bindFirstGestureResume();
          }
        },
        onStateChange: (event) => {
          if (event.data === window.YT.PlayerState.PLAYING) {
            startPositionTracking();
          } else if (event.data === window.YT.PlayerState.ENDED && musicEnabled) {
            try {
              localStorage.removeItem(STORAGE_POS_KEY);
            } catch {
              // Ignore
            }
            tryPlay(false);
          }
        }
      }
    });
  }

  function loadYouTubeApi() {
    if (window.YT && typeof window.YT.Player === 'function') {
      createYouTubePlayer();
      return;
    }

    if (apiRequested) return;
    apiRequested = true;

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') {
        try {
          prevReady();
        } catch {
          // Ignore
        }
      }
      createYouTubePlayer();
    };

    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    document.head.appendChild(script);
  }

  function init() {
    const wrap = mountHeaderMusicControl();
    if (!wrap) return;

    updateControlsUI();

    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setPopoverOpen(!popoverOpen);
    });

    if (popoverToggleBtn) {
      popoverToggleBtn.addEventListener('click', () => {
        setMusicEnabled(!musicEnabled);
      });
    }

    if (popoverSlider) {
      popoverSlider.addEventListener('input', (e) => {
        applyVolume(e.target.value);
      });
    }

    document.addEventListener('click', (e) => {
      if (popoverOpen && !wrap.contains(e.target)) {
        setPopoverOpen(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (popoverOpen && e.key === 'Escape') {
        setPopoverOpen(false);
      }
    });

    window.addEventListener('pagehide', saveCurrentPosition);
    window.addEventListener('beforeunload', saveCurrentPosition);

    if (musicEnabled) {
      loadYouTubeApi();
      bindFirstGestureResume();
    }
  }

  window.NebulaAudio = {
    getVolume: () => currentVolume,
    setVolume: applyVolume,
    isMusicEnabled: () => musicEnabled,
    setMusicEnabled
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
