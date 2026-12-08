(() => {
'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const siteUrl = 'https://repsolptz-stack.github.io/anna-starness2.0/';
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reduced = motionQuery.matches;

const audios = $$('audio');
const cards = $$('.audio-card');
const playButtons = $$('.play-btn');
const visualizers = new Map();

let activeId = 'track1';
let activeTitle = 'Безупречная любовь';
let audioContext = null;
let waveRaf = null;
let recSeconds = 0;
let recTimer = null;
let toastEl = null;
let toastTimer = null;
let menuOpen = false;
let stickyState = {
  heroVisible: true,
  musicVisible: false,
  subscribeVisible: false,
  footerVisible: false
};

function trackEvent(name, params = {}) {
  try {
    if (typeof window.ym === 'function') {
      window.ym(window.YANDEX_METRIKA_ID, 'reachGoal', name, params);
    }
  } catch (_) {}

  try {
    if (typeof window.gtag === 'function') {
      window.gtag('event', name, params);
    }
  } catch (_) {}
}

function formatTime(value) {
  if (!Number.isFinite(value) || value < 0) return '0:00';
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function formatAriaTime(current, duration) {
  const c = Math.max(0, Math.floor(current || 0));
  const d = Math.max(0, Math.floor(duration || 0));
  const cm = Math.floor(c / 60);
  const cs = c % 60;
  const dm = Math.floor(d / 60);
  const ds = d % 60;

  const currentText = cm > 0 ? `${cm} минута ${cs} секунд` : `${cs} секунд`;
  const durationText = dm > 0 ? `${dm} минут ${ds} секунд` : `${ds} секунд`;

  return `${currentText} из ${durationText}`;
}

function showToast(message) {
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    toastEl.setAttribute('aria-atomic', 'true');
    document.body.append(toastEl);
  }

  toastEl.textContent = message;
  toastEl.classList.add('show');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
  }, 4200);
}

function updateRec() {
  const el = $('#timecode');
  if (!el) return;

  const h = String(Math.floor(recSeconds / 3600)).padStart(2, '0');
  const m = String(Math.floor((recSeconds % 3600) / 60)).padStart(2, '0');
  const s = String(recSeconds % 60)).padStart(2, '0');

  el.textContent = `${h}:${m}:${s}`;
}

function syncRec() {
  const playing = audios.some(audio => !audio.paused && !audio.ended);
  const recDot = $('#rec-dot');

  document.body.classList.toggle('audio-playing', playing);
  recDot?.classList.toggle('is-on', playing);

  if (playing && !recTimer) {
    recTimer = setInterval(() => {
      recSeconds += 1;
      updateRec();
    }, 1000);
  }

  if (!playing && recTimer) {
    clearInterval(recTimer);
    recTimer = null;
  }
}

function setVolume(audio, value) {
  const item = visualizers.get(audio);

  if (item?.gain) {
    item.gain.gain.value = value;
  } else {
    audio.volume = value;
  }
}

function resetTrackUI(audio) {
  const card = audio.closest('.audio-card');
  const id = audio.id.replace('audio-', '');
  const button = $(`[data-play="${id}"]`);

  card?.classList.remove('is-playing');
  button?.classList.remove('is-playing');

  if (button) {
    button.setAttribute('aria-label', `Воспроизвести ${card?.dataset.title || 'трек'}`);
  }

  syncRec();
}

function setTrackUI(audio) {
  const card = audio.closest('.audio-card');
  const id = audio.id.replace('audio-', '');
  const button = $(`[data-play="${id}"]`);

  card?.classList.add('is-playing');
  button?.classList.add('is-playing');

  if (button) {
    button.setAttribute('aria-label', `Поставить на паузу ${card?.dataset.title || 'трек'}`);
  }

  syncRec();
}

function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;

  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: activeTitle,
      artist: 'ANNA STARNESS',
      album: 'Anna Starness',
      artwork: [{ src: './images/hero.jpg', sizes: '512x512', type: 'image/jpeg' }]
    });
  } catch (_) {}
}

function makeVisualizer(audio, card) {
  const heading = $('.track-heading', card);
  if (!heading) return;

  const wave = document.createElement('div');
  wave.className = 'track-waveform';
  wave.setAttribute('aria-hidden', 'true');

  const count = window.innerWidth <= 767 ? 12 : 20;

  for (let i = 0; i < count; i += 1) {
    wave.append(document.createElement('span'));
  }

  heading.append(wave);

  visualizers.set(audio, {
    audio,
    bars: Array.from(wave.children),
    analyser: null,
    gain: null,
    data: null,
    failed: false,
    phase: Math.random() * 6
  });
}

function connectVisualizer(audio) {
  const item = visualizers.get(audio);
  if (!item || item.analyser || item.failed || reduced) return;

  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) {
      item.failed = true;
      return;
    }

    audioContext ||= new AudioCtor();

    const source = audioContext.createMediaElementSource(audio);
    const gain = audioContext.createGain();
    const analyser = audioContext.createAnalyser();

    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;

    source.connect(gain);
    gain.connect(analyser);
    analyser.connect(audioContext.destination);

    item.gain = gain;
    item.analyser = analyser;
    item.data = new Uint8Array(analyser.frequencyBinCount);
  } catch (_) {
    item.failed = true;
  }
}

function drawWaves() {
  if (reduced || document.hidden) {
    waveRaf = null;
    return;
  }

  let hasPlaying = false;

  visualizers.forEach(item => {
    if (item.audio.paused || item.audio.ended) return;

    hasPlaying = true;

    if (item.analyser && item.data && audioContext?.state === 'running') {
      item.analyser.getByteFrequencyData(item.data);

      item.bars.forEach((bar, index) => {
        const p = index / Math.max(1, item.bars.length - 1);
        const bin = Math.min(item.data.length - 1, Math.floor(1 + Math.pow(p, 1.6) * (item.data.length - 2)));
        const v = (item.data[bin] * 0.7 + item.data[Math.min(bin + 1, item.data.length - 1)] * 0.3) / 255;
        const level = Math.max(0.09, Math.min(1, Math.pow(v, 0.8)));

        bar.style.setProperty('--wave-level', level);
        bar.style.setProperty('--wave-opacity', 0.4 + level * 0.6);
      });
    } else {
      const t = performance.now() / 1000;

      item.bars.forEach((bar, index) => {
        const level = 0.12 + Math.abs(Math.sin(t * 3 + index * 0.48 + item.phase)) * 0.65;
        bar.style.setProperty('--wave-level', Math.min(1, level));
        bar.style.setProperty('--wave-opacity', 0.45 + Math.min(1, level) * 0.55);
      });
    }
  });

  waveRaf = hasPlaying ? requestAnimationFrame(drawWaves) : null;
}

function startWaves() {
  if (!reduced && !document.hidden && !waveRaf) {
    waveRaf = requestAnimationFrame(drawWaves);
  }
}

async function fade(audio, target, duration = 320) {
  if (reduced) {
    setVolume(audio, target);
    return;
  }

  const item = visualizers.get(audio);
  const from = item?.gain ? item.gain.gain.value : audio.volume;
  const start = performance.now();

  return new Promise(resolve => {
    function frame(now) {
      const p = Math.min(1, (now - start) / duration);
      const eased = p * p * (3 - 2 * p);
      const value = Math.max(0, Math.min(1, from + (target - from) * eased));

      setVolume(audio, value);

      if (p < 1) {
        requestAnimationFrame(frame);
      } else {
        resolve();
      }
    }

    requestAnimationFrame(frame);
  });
}

async function toggleTrack(id) {
  const audio = $(`#audio-${id}`);
  const card = audio?.closest('.audio-card');

  if (!audio || !card) return;

  if (!audio.paused) {
    await fade(audio, 0, 220);
    audio.pause();
    setVolume(audio, 1);
    resetTrackUI(audio);
    return;
  }

  audios.forEach(other => {
    if (other !== audio && !other.paused) {
      other.pause();
      other.currentTime = other.currentTime;
      setVolume(other, 1);
      resetTrackUI(other);
    }
  });

  connectVisualizer(audio);

  if (audioContext?.state === 'suspended') {
    try {
      await audioContext.resume();
    } catch (_) {}
  }

  setVolume(audio, 0);

  try {
    await audio.play();

    activeId = id;
    activeTitle = card.dataset.title || 'ANNA STARNESS';

    setTrackUI(audio);
    updateMediaSession();
    startWaves();

    await fade(audio, 1, 420);

    trackEvent('track_play', {
      track_id: id,
      track_title: activeTitle
    });
  } catch (error) {
    resetTrackUI(audio);
    setVolume(audio, 1);
    showToast('Трек не запустился. Попробуйте ещё раз или откройте BandLink.');
    console.error(error);
  }
}

function updateProgress(audio, card) {
  const progress = $('.progress-container', card);
  const bar = $('.progress-bar', card);
  const current = $('.current-time', card);
  const duration = $('.duration', card);

  const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
  const now = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  const pct = dur > 0 ? now / dur * 100 : 0;

  if (bar) bar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  if (current) current.textContent = formatTime(now);
  if (duration) duration.textContent = formatTime(dur);

  if (progress) {
    progress.setAttribute('aria-valuemax', String(Math.floor(dur)));
    progress.setAttribute('aria-valuenow', String(Math.floor(now)));
    progress.setAttribute('aria-valuetext', formatAriaTime(now, dur));
  }
}

function seekAudio(audio, card, clientX) {
  const progress = $('.progress-container', card);
  if (!progress || !Number.isFinite(audio.duration) || audio.duration <= 0) return;

  const rect = progress.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));

  audio.currentTime = ratio * audio.duration;
  updateProgress(audio, card);
}

function initAudio() {
  cards.forEach(card => {
    const id = card.dataset.track;
    const title = card.dataset.title || 'трек';
    const audio = $(`#audio-${id}`);
    const button = $(`[data-play="${id}"]`, card);
    const progress = $('.progress-container', card);
    const download = $('.download-btn', card);

    if (!audio || !button || !progress) return;

    makeVisualizer(audio, card);

    const sentProgress = new Set();

    button.addEventListener('click', () => toggleTrack(id));

    download?.addEventListener('click', () => {
      trackEvent('track_download', { track_id: id, track_title: title });
    });

    audio.addEventListener('play', () => setTrackUI(audio));
    audio.addEventListener('pause', () => resetTrackUI(audio));
    audio.addEventListener('ended', () => {
      resetTrackUI(audio);
      audio.currentTime = 0;
      sentProgress.clear();
      updateProgress(audio, card);
      trackEvent('track_complete', { track_id: id, track_title: title });
    });

    audio.addEventListener('error', () => {
      showToast('Файл трека не загрузился. Откройте музыку через BandLink.');
    });

    audio.addEventListener('loadedmetadata', () => updateProgress(audio, card));

    audio.addEventListener('timeupdate', () => {
      updateProgress(audio, card);

      if (audio.duration > 0) {
        const pct = audio.currentTime / audio.duration * 100;

        [25, 50, 90].forEach(mark => {
          if (pct >= mark && !sentProgress.has(mark)) {
            sentProgress.add(mark);
            trackEvent(`track_${mark}`, {
              track_id: id,
              track_title: title,
              progress_percent: mark
            });
          }
        });
      }
    });

    progress.addEventListener('click', event => {
      seekAudio(audio, card, event.clientX);
    });

    let dragging = false;

    progress.addEventListener('pointerdown', event => {
      dragging = true;
      progress.setPointerCapture?.(event.pointerId);
      seekAudio(audio, card, event.clientX);
    });

    progress.addEventListener('pointermove', event => {
      if (dragging) seekAudio(audio, card, event.clientX);
    });

    progress.addEventListener('pointerup', () => {
      dragging = false;
    });

    progress.addEventListener('pointercancel', () => {
      dragging = false;
    });

    progress.addEventListener('keydown', event => {
      if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;

      let next = audio.currentTime;

      if (event.key === 'ArrowRight') next += 5;
      else if (event.key === 'ArrowLeft') next -= 5;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = audio.duration;
      else return;

      event.preventDefault();
      audio.currentTime = Math.max(0, Math.min(audio.duration, next));
      updateProgress(audio, card);
    });
  });
}

function initThemes() {
  const themeButtons = $$('[data-theme]');
  const allowed = ['ether', 'fire', 'ocean', 'void'];

  function applyTheme(theme) {
    document.body.classList.remove(...allowed.map(item => `theme-${item}`));

    themeButtons.forEach(button => {
      button.classList.remove('is-active');
      button.setAttribute('aria-pressed', 'false');
    });

    if (!theme) {
      localStorage.removeItem('anna-starness-theme');
      trackEvent('mood_change', { theme: 'default' });
      return;
    }

    document.body.classList.add(`theme-${theme}`);

    const current = $(`[data-theme="${theme}"]`);
    current?.classList.add('is-active');
    current?.setAttribute('aria-pressed', 'true');

    localStorage.setItem('anna-starness-theme', theme);
    trackEvent('mood_change', { theme });
  }

  const saved = localStorage.getItem('anna-starness-theme');
  if (allowed.includes(saved)) applyTheme(saved);

  themeButtons.forEach(button => {
    button.addEventListener('click', () => {
      const theme = button.dataset.theme;
      const active = button.classList.contains('is-active');

      applyTheme(active ? null : theme);
    });
  });
}

function initReveal() {
  const items = $$('.reveal');

  if (reduced || !('IntersectionObserver' in window)) {
    items.forEach(item => item.classList.add('active'));
    return;
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('active');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.08 });

  items.forEach(item => observer.observe(item));
}

function initMenu() {
  const toggle = $('#menu-toggle');
  const menu = $('#mobile-menu');

  if (!toggle || !menu) return;

  const links = $$('a', menu);

  function openMenu() {
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Закрыть меню');
    document.body.classList.add('menu-open');
    menuOpen = true;
    updateStickyCTA();

    requestAnimationFrame(() => {
      links[0]?.focus();
    });
  }

  function closeMenu(returnFocus = true) {
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Открыть меню');
    document.body.classList.remove('menu-open');
    menuOpen = false;
    updateStickyCTA();

    if (returnFocus) toggle.focus();
  }

  toggle.addEventListener('click', () => {
    if (menu.hidden) openMenu();
    else closeMenu();
  });

  links.forEach(link => {
    link.addEventListener('click', () => closeMenu(false));
  });

  menu.addEventListener('click', event => {
    if (event.target === menu) closeMenu();
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) closeMenu();
  });
}

function updateStickyCTA() {
  const sticky = $('#sticky-cta');
  if (!sticky) return;

  const visible =
    !stickyState.heroVisible &&
    !stickyState.musicVisible &&
    !stickyState.subscribeVisible &&
    !stickyState.footerVisible &&
    !menuOpen;

  sticky.classList.toggle('is-visible', visible);
  sticky.setAttribute('aria-hidden', visible ? 'false' : 'true');
}

function initStickyCTA() {
  const sticky = $('#sticky-cta');
  const hero = $('.hero');
  const music = $('#music');
  const subscribe = $('#subscribe');
  const footer = $('.site-footer');

  if (!sticky) return;

  if (!('IntersectionObserver' in window)) {
    window.addEventListener('scroll', () => {
      stickyState.heroVisible = window.scrollY < window.innerHeight * 0.7;
      updateStickyCTA();
    }, { passive: true });
    return;
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.target === hero) stickyState.heroVisible = entry.isIntersecting;
      if (entry.target === music) stickyState.musicVisible = entry.isIntersecting;
      if (entry.target === subscribe) stickyState.subscribeVisible = entry.isIntersecting;
      if (entry.target === footer) stickyState.footerVisible = entry.isIntersecting;
    });

    updateStickyCTA();
  }, { threshold: 0.08 });

  [hero, music, subscribe, footer].forEach(section => {
    if (section) observer.observe(section);
  });
}

function initScrollProgress() {
  const bar = $('#top-progress');
  if (!bar) return;

  let pending = false;

  window.addEventListener('scroll', () => {
    if (pending) return;

    pending = true;

    requestAnimationFrame(() => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? window.scrollY / max * 100 : 0;
      bar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      pending = false;
    });
  }, { passive: true });
}

function initHeroParallax() {
  const heroBg = $('.hero-bg');
  const hero = $('.hero');

  if (!heroBg || !hero || reduced) return;

  window.addEventListener('scroll', () => {
    if (reduced) return;

    const bottom = hero.getBoundingClientRect().bottom;
    if (bottom <= 0) return;

    heroBg.style.transform = `translateY(${window.scrollY * 0.18}px)`;
  }, { passive: true });
}

function initLinksAnalytics() {
  $$('a[href*="band.link"]').forEach(link => {
    link.addEventListener('click', () => trackEvent('bandlink_click'));
  });

  $$('a[href*="vk.ru"]').forEach(link => {
    link.addEventListener('click', () => trackEvent('vk_click'));
  });

  $$('a[href^="mailto:"]').forEach(link => {
    link.addEventListener('click', () => trackEvent('email_click'));
  });
}

async function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Не удалось загрузить ${src}`));
    image.src = src;
  });
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.arcTo(x + width, y, x + width, y + radius, radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
  ctx.lineTo(x + radius, y + height);
  ctx.arcTo(x, y + height, x, y + height - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function initStory() {
  const button = $('#story-btn');
  if (!button) return;

  button.addEventListener('click', async () => {
    const oldText = button.textContent;

    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = 'Готовим сторис…';

    try {
      if (document.fonts?.ready) await document.fonts.ready;

      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas недоступен');

      ctx.fillStyle = '#090909';
      ctx.fillRect(0, 0, 1080, 1920);

      let image;

      try {
        image = await loadImage('./images/hero.webp');
      } catch (_) {
        image = await loadImage('./images/hero.jpg');
      }

      const scale = Math.max(1080 / image.width, 1920 / image.height);
      const width = image.width * scale;
      const height = image.height * scale;

      ctx.drawImage(image, (1080 - width) / 2, (1920 - height) / 2, width, height);

      ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--ambient').trim() || 'rgba(138,28,36,.2)';
      ctx.fillRect(0, 0, 1080, 1920);

      const gradient = ctx.createLinearGradient(0, 0, 0, 1920);
      gradient.addColorStop(0, 'rgba(0,0,0,.22)');
      gradient.addColorStop(1, 'rgba(0,0,0,.84)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 1080, 1920);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#f5f5f5';
      ctx.font = 'italic 100px "Playfair Display"';
      ctx.fillText('ANNA', 540, 850);
      ctx.fillText('Starness', 540, 970);

      ctx.font = '500 42px Inter';
      ctx.fillText(activeTitle.toUpperCase(), 540, 1190, 940);

      ctx.font = 'italic 34px "Playfair Display"';
      ctx.fillStyle = '#ffffffbb';
      ctx.fillText('Песни о том, что скрыто за кадром', 540, 1270, 900);

      const accent = getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#8a1c24';

      ctx.save();
      ctx.shadowColor = accent;
      ctx.shadowBlur = 30;
      ctx.fillStyle = accent;
      roundRect(ctx, 225, 1400, 630, 100, 50);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.font = '500 32px Inter';
      ctx.fillText('ОТКРЫТЬ САЙТ  ↗', 540, 1450, 560);

      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) throw new Error('Не удалось создать изображение');

      const file = new File([blob], 'anna-starness-story.jpg', { type: 'image/jpeg' });

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'ANNA STARNESS',
          text: `Слушай «${activeTitle}» — ANNA STARNESS`,
          url: siteUrl
        });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');

        link.href = url;
        link.download = 'anna-starness-story.jpg';
        link.click();

        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }

      trackEvent('story_save', {
        track_id: activeId,
        track_title: activeTitle
      });

      showToast('Файл для сторис готов. Его можно сохранить или отправить.');
    } catch (error) {
      if (error?.name !== 'AbortError') {
        console.error(error);
        showToast('Не удалось создать сторис. Проверьте доступность изображения hero.');
      }
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.textContent = oldText;
    }
  });
}

function initMediaSession() {
  if (!('mediaSession' in navigator)) return;

  try {
    navigator.mediaSession.setActionHandler('play', () => toggleTrack(activeId));
    navigator.mediaSession.setActionHandler('pause', () => {
      const audio = $(`#audio-${activeId}`);
      if (audio && !audio.paused) toggleTrack(activeId);
    });
  } catch (_) {}
}

function initLifecycle() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && waveRaf) {
      cancelAnimationFrame(waveRaf);
      waveRaf = null;
    }

    if (!document.hidden && audios.some(audio => !audio.paused && !audio.ended)) {
      startWaves();
    }
  });

  motionQuery.addEventListener?.('change', event => {
    reduced = event.matches;

    if (reduced && waveRaf) {
      cancelAnimationFrame(waveRaf);
      waveRaf = null;
    }

    if (reduced) {
      $$('.reveal').forEach(item => item.classList.add('active'));
    }
  });
}

function init() {
  initMenu();
  initAudio();
  initThemes();
  initReveal();
  initStickyCTA();
  initScrollProgress();
  initHeroParallax();
  initLinksAnalytics();
  initStory();
  initMediaSession();
  initLifecycle();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}

})();