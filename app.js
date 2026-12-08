(() => {
'use strict';

document.documentElement.classList.add('js');
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

const audios = $$('audio');
const cards = $$('.audio-card');
const buttons = $$('.play-btn');

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const siteUrl = 'https://repsolptz-stack.github.io/anna-starness2.0/';

let activeTitle = 'Безупречная любовь';
let activeId = 'track1';
let transitionBusy = false;
let audioContext = null;
let raf = null;
let recSeconds = 0;
let recTimer = null;

const visualizers = new Map();

function setVolume(audio, value) {
  const item = visualizers.get(audio);
  if (item && item.gain) {
    item.gain.gain.value = value;
  } else {
    audio.volume = value;
  }
}

/* TOAST */
let toastEl = null;
let toastTimer = null;

function showToast(message) {
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
    toastEl.setAttribute('role', 'status');
    document.body.append(toastEl);
  }

  toastEl.textContent = message;
  toastEl.classList.add('show');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 4200);
}

/* MEDIA SESSION */
function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;

  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: activeTitle,
      artist: 'ANNA STARNESS',
      album: 'Anna Starness',
      artwork: [
        { src: './images/hero.jpg', sizes: '512x512', type: 'image/jpeg' }
      ]
    });
  } catch (_) {}
}

if ('mediaSession' in navigator) {
  try {
    navigator.mediaSession.setActionHandler('play', () => toggleTrack(activeId));
    navigator.mediaSession.setActionHandler('pause', () => {
      const audio = $(`#audio-${activeId}`);
      if (audio && !audio.paused) toggleTrack(activeId);
    });
  } catch (_) {}
}

const formatTime = n =>
  Number.isFinite(n)
    ? `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`
    : '0:00';

function updateRec() {
  const h = String(Math.floor(recSeconds / 3600)).padStart(2, '0');
  const m = String(Math.floor(recSeconds % 3600 / 60)).padStart(2, '0');
  const s = String(recSeconds % 60).padStart(2, '0');

  $('#timecode').textContent = `${h}:${m}:${s}`;
}

function syncRec() {
  const playing = audios.some(a => !a.paused && !a.ended);

  document.body.classList.toggle('audio-playing', playing);
  $('#rec-dot').classList.toggle('is-on', playing);

  if (playing && !recTimer) {
    recTimer = setInterval(() => {
      recSeconds++;
      updateRec();
    }, 1000);
  }

  if (!playing && recTimer) {
    clearInterval(recTimer);
    recTimer = null;
  }
}

function resetUI(audio) {
  const card = audio.closest('.audio-card');
  const btn = $(`[data-play="${audio.id.replace('audio-', '')}"]`);

  card?.classList.remove('is-playing');
  btn?.classList.remove('is-playing');

  if (btn) {
    btn.setAttribute(
      'aria-label',
      `Воспроизвести ${card?.dataset.title || ''}`
    );
  }
}

function setPlayingUI(audio) {
  const card = audio.closest('.audio-card');
  const btn = $(`[data-play="${audio.id.replace('audio-', '')}"]`);

  card?.classList.add('is-playing');
  btn?.classList.add('is-playing');

  if (btn) {
    btn.setAttribute(
      'aria-label',
      `Пауза: ${card?.dataset.title || ''}`
    );
  }

  syncRec();
  startWaves();
}

/* AUDIO VISUALIZER */
function makeVisualizer(audio, card) {
  const wave = document.createElement('div');

  wave.className = 'track-waveform';
  wave.setAttribute('aria-hidden', 'true');

  for (let i = 0; i < 20; i++) {
    wave.append(document.createElement('span'));
  }

  $('.track-heading', card).append(wave);

  const item = {
    audio,
    bars: [...wave.children],
    analyser: null,
    gain: null,
    data: null,
    phase: Math.random() * 6
  };

  visualizers.set(audio, item);
  return item;
}

function connectVisualizer(audio, item) {
  if (item.analyser || item.failed) return;

  try {
    const AC = window.AudioContext || window.webkitAudioContext;

    if (!AC) {
      item.failed = true;
      return;
    }

    audioContext ||= new AC();

    const source = audioContext.createMediaElementSource(audio);
    const gain = audioContext.createGain();
    const analyser = audioContext.createAnalyser();

    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = .82;

    source.connect(gain);
    gain.connect(analyser);
    analyser.connect(audioContext.destination);

    item.analyser = analyser;
    item.gain = gain;
    item.data = new Uint8Array(analyser.frequencyBinCount);

  } catch (e) {
    item.failed = true;
    console.info('Waveform fallback:', e);
  }
}

function drawWaves() {
  let playing = false;

  visualizers.forEach(item => {
    if (item.audio.paused || item.audio.ended) return;

    playing = true;

    if (item.analyser && item.data && audioContext?.state === 'running') {
      item.analyser.getByteFrequencyData(item.data);

      item.bars.forEach((bar, i) => {
        const p = i / (item.bars.length - 1);

        const bin = Math.min(
          item.data.length - 1,
          Math.floor(1 + Math.pow(p, 1.6) * (item.data.length - 2))
        );

        const v = (
          item.data[bin] * .7 +
          item.data[Math.min(bin + 1, item.data.length - 1)] * .3
        ) / 255;

        const level = Math.max(.09, Math.min(1, Math.pow(v, .8)));

        bar.style.setProperty('--wave-level', level);
        bar.style.setProperty('--wave-opacity', .4 + level * .6);
      });

    } else {
      const t = performance.now() / 1000;

      item.bars.forEach((bar, i) => {
        const level =
          .12 +
          Math.abs(Math.sin(t * 3 + i * .48 + item.phase)) * .65 +
          Math.abs(Math.sin(t * 1.8 - i * .3)) * .2;

        bar.style.setProperty('--wave-level', Math.min(1, level));
        bar.style.setProperty('--wave-opacity', .45 + Math.min(1, level) * .55);
      });
    }
  });

  if (playing) {
    raf = requestAnimationFrame(drawWaves);
  } else {
    raf = null;
  }
}

function startWaves() {
  if (!raf) {
    raf = requestAnimationFrame(drawWaves);
  }
}

/* AUDIO FADE — через GainNode (работает на iOS), fallback на volume */
const fadeJobs = new WeakMap();

function fade(audio, target, duration = 420) {
  const previous = fadeJobs.get(audio);

  if (previous) {
    cancelAnimationFrame(previous.raf);
    previous.finish();
  }

  const item = visualizers.get(audio);
  const useGain = item && item.gain;

  return new Promise(resolve => {
    const job = {
      raf: 0,
      finish: () => {
        if (fadeJobs.get(audio) === job) {
          fadeJobs.delete(audio);
        }
        resolve();
      }
    };

    fadeJobs.set(audio, job);

    const from = useGain ? item.gain.gain.value : audio.volume;
    const start = performance.now();
    const ms = reduced ? 0 : Math.max(0, duration);

    function frame(now) {
      if (fadeJobs.get(audio) !== job) return;

      const p = ms === 0 ? 1 : Math.min(1, (now - start) / ms);
      const ease = p * p * (3 - 2 * p);

      const value = Math.max(0, Math.min(1, from + (target - from) * ease));
      if (useGain) {
        item.gain.gain.value = value;
      } else {
        audio.volume = value;
      }

      if (p < 1) {
        job.raf = requestAnimationFrame(frame);
      } else {
        job.finish();
      }
    }

    job.raf = requestAnimationFrame(frame);
  });
}

/* TRACK SWITCHING */
async function toggleTrack(id) {
  if (transitionBusy) return;

  const audio = $(`#audio-${id}`);
  const card = audio?.closest('.audio-card');

  if (!audio || !card) return;

  transitionBusy = true;
  buttons.forEach(b => b.disabled = true);

  try {
    if (!audio.paused) {
      await fade(audio, 0, 720);
      audio.pause();
      setVolume(audio, 1);
      return;
    }

    const item = visualizers.get(audio);

    connectVisualizer(audio, item);

    const resumePromise =
      audioContext?.state === 'suspended'
        ? audioContext.resume().catch(error => {
            console.info('AudioContext resume:', error);
          })
        : Promise.resolve();

    setVolume(audio, 0);

    const playPromise = audio.play();

    await Promise.resolve(playPromise);
    await resumePromise;

    const others = audios.filter(a => a !== audio && !a.paused);

    others.forEach(other => {
      other.closest('.audio-card')?.classList.add('track-exit');
    });

    card.classList.remove('track-enter');
    void card.offsetWidth;

    if (!reduced) {
      card.classList.add('track-enter');
    }

    activeTitle = card.dataset.title || 'ANNA STARNESS';
    activeId = id;
    updateMediaSession();

    await Promise.all([
      fade(audio, 1, 800),
      ...others.map(other => fade(other, 0, 800))
    ]);

    others.forEach(other => {
      other.pause();
      setVolume(other, 1);
      resetUI(other);
      other.closest('.audio-card')?.classList.remove('track-exit');
    });

  } catch (error) {
    try {
      audio.pause();
    } catch (_) {}

    setVolume(audio, 1);
    resetUI(audio);
    syncRec();

    console.error('Ошибка воспроизведения:', error);

    showToast(
      'Трек не запустился. Попробуйте ещё раз или послушайте на band.link.'
    );

  } finally {
    buttons.forEach(b => b.disabled = false);
    transitionBusy = false;
    syncRec();
  }
}

/* PLAYER EVENTS */
buttons.forEach(btn => {
  const id = btn.dataset.play;
  const audio = $(`#audio-${id}`);
  const card = btn.closest('.audio-card');

  if (!audio || !card) return;

  makeVisualizer(audio, card);

  btn.addEventListener('click', () => toggleTrack(id));

  /* Файл трека не загрузился — сообщаем, а не молчим */
  audio.addEventListener('error', () => {
    showToast('Файл трека не загрузился. Слушайте на band.link 🎧');
  });

  const progress = $('.progress-container', card);
  const bar = $('.progress-bar', card);
  const current = $('.current-time', card);
  const duration = $('.duration', card);

  audio.addEventListener('play', () => {
    setPlayingUI(audio);
  });

  audio.addEventListener('pause', () => {
    resetUI(audio);
    syncRec();

    if (
      !audios.some(a => !a.paused && !a.ended) &&
      raf
    ) {
      cancelAnimationFrame(raf);
      raf = null;
    }
  });

  audio.addEventListener('ended', () => {
    resetUI(audio);

    if (bar) bar.style.width = '0%';
    if (current) current.textContent = '0:00';

    syncRec();
  });

  audio.addEventListener('loadedmetadata', () => {
    if (duration) {
      duration.textContent = formatTime(audio.duration);
    }
  });

  audio.addEventListener('timeupdate', () => {
    const pct = audio.duration > 0
      ? audio.currentTime / audio.duration * 100
      : 0;

    if (bar) bar.style.width = pct + '%';
    if (current) current.textContent = formatTime(audio.currentTime);

    if (progress) {
      progress.setAttribute(
        'aria-valuenow',
        String(Math.round(pct))
      );
    }
  });

  function seek(clientX) {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;

    const r = progress.getBoundingClientRect();

    audio.currentTime =
      Math.max(0, Math.min(1, (clientX - r.left) / r.width)) *
      audio.duration;
  }

  progress.addEventListener('click', e => {
    seek(e.clientX);
  });

  /* DRAG-ПЕРЕМОТКА: палец/мышь тянут полосу, live-предпросмотр */
  let dragging = false;

  progress.addEventListener('pointerdown', e => {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;

    dragging = true;
    progress.setPointerCapture(e.pointerId);

    /* Отключаем сглаживание на время перетаскивания */
    if (bar) bar.style.transition = 'none';

    seek(e.clientX);
  });

  progress.addEventListener('pointermove', e => {
    if (dragging) seek(e.clientX);
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    if (bar) bar.style.transition = '';
  };

  progress.addEventListener('pointerup', endDrag);
  progress.addEventListener('pointercancel', endDrag);

  progress.addEventListener('keydown', e => {
    if (!Number.isFinite(audio.duration)) return;

    let t = audio.currentTime;

    if (e.key === 'ArrowRight') t += 5;
    else if (e.key === 'ArrowLeft') t -= 5;
    else if (e.key === 'Home') t = 0;
    else if (e.key === 'End') t = audio.duration;
    else return;

    e.preventDefault();

    audio.currentTime = Math.max(
      0,
      Math.min(audio.duration, t)
    );
  });
});

/* MOOD SWITCH — с сохранением выбора */
function applyTheme(theme) {
  document.body.classList.remove('theme-ether', 'theme-fire', 'theme-ocean', 'theme-void');
  $$('[data-theme]').forEach(b => {
    b.classList.remove('ether-active', 'fire-active', 'ocean-active', 'void-active');
    b.setAttribute('aria-pressed', 'false');
  });
  document.body.classList.add(`theme-${theme}`);
  const btn = $('[data-theme="' + theme + '"]');
  btn?.classList.add(`${theme}-active`);
  btn?.setAttribute('aria-pressed', 'true');
}

const savedTheme = localStorage.getItem('anna-starness-theme');
if (savedTheme && ['ether', 'fire', 'ocean', 'void'].includes(savedTheme)) {
  applyTheme(savedTheme);
}

$$('[data-theme]').forEach(btn => {
  btn.addEventListener('click', () => {
    const theme = btn.dataset.theme;
    applyTheme(theme);
    localStorage.setItem('anna-starness-theme', theme);
  });
});

/* REVEAL ANIMATIONS — единственная система анимации прокрутки */
$$('.reveal').forEach(el => {
  if (reduced || !('IntersectionObserver' in window)) {
    el.classList.add('active');
    return;
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('active');
        observer.unobserve(e.target);
      }
    });
  }, { threshold: .08 });

  observer.observe(el);
});

/* STICKY CTA */
const sticky = $('#sticky-cta');
const hero = $('header');

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    entries.forEach(e => {
      sticky.classList.toggle(
        'is-visible',
        !e.isIntersecting
      );
    });
  }, { threshold: .08 });

  observer.observe(hero);
}

/* TOP PROGRESS */
let scrollPending = false;

window.addEventListener('scroll', () => {
  if (scrollPending) return;

  scrollPending = true;

  requestAnimationFrame(() => {
    const max =
      document.documentElement.scrollHeight - innerHeight;

    const p = max > 0 ? scrollY / max * 100 : 0;

    $('#top-progress').style.width =
      Math.max(0, Math.min(100, p)) + '%';

    scrollPending = false;
  });

}, { passive: true });

/* HERO PARALLAX */
const heroBg = $('.hero-bg');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (heroBg && !reducedMotion) {
  window.addEventListener('scroll', () => {
    const hero = $('header');
    if (!hero) return;
    const heroBottom = hero.getBoundingClientRect().bottom;
    if (heroBottom <= 0) return;
    heroBg.style.transform = `translateY(${window.scrollY * 0.3}px)`;
  }, { passive: true });
}

/* STORY GENERATOR */
$('#story-btn').addEventListener('click', async () => {
  const btn = $('#story-btn');
  const old = btn.textContent;

  btn.disabled = true;
  btn.textContent = 'Готовим сторис…';

  try {
    await document.fonts.ready;

    const c = document.createElement('canvas');
    c.width = 1080;
    c.height = 1920;

    const x = c.getContext('2d');

    if (!x) {
      throw new Error('Canvas context unavailable');
    }

    x.fillStyle = '#090909';
    x.fillRect(0, 0, 1080, 1920);

    const loadImage = src => new Promise((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';

      image.onload = () => resolve(image);
      image.onerror = () => reject(
        new Error(`Не удалось загрузить ${src}`)
      );

      image.src = src;
    });

    let img;

    try {
      img = await loadImage('./images/hero.webp');
    } catch (_) {
      img = await loadImage('./images/hero.jpg');
    }

    const scale = Math.max(
      1080 / img.width,
      1920 / img.height
    );

    const w = img.width * scale;
    const h = img.height * scale;

    x.drawImage(
      img,
      (1080 - w) / 2,
      (1920 - h) / 2,
      w,
      h
    );

    x.fillStyle =
      getComputedStyle(document.body)
        .getPropertyValue('--ambient').trim() ||
      'rgba(138,28,36,.2)';

    x.fillRect(0, 0, 1080, 1920);

    const g = x.createLinearGradient(0, 0, 0, 1920);

    g.addColorStop(0, 'rgba(0,0,0,.25)');
    g.addColorStop(1, 'rgba(0,0,0,.82)');

    x.fillStyle = g;
    x.fillRect(0, 0, 1080, 1920);

    x.textAlign = 'center';
    x.fillStyle = '#f5f5f5';

    x.font = 'italic 100px "Playfair Display"';
    x.fillText('ANNA', 540, 850);
    x.fillText('Starness', 540, 970);

    x.font = '500 42px Inter';
    x.fillText(activeTitle.toUpperCase(), 540, 1190);

    x.font = 'italic 34px "Playfair Display"';
    x.fillStyle = '#ffffffbb';
    x.fillText(
      'Песни о том, что скрыто за кадром',
      540,
      1270
    );

    const accent =
      getComputedStyle(document.body)
        .getPropertyValue('--accent')
        .trim() || '#8a1c24';

    const pill = {
      left: 225,
      top: 1400,
      width: 630,
      height: 100,
      radius: 50
    };

    x.beginPath();

    x.moveTo(pill.left + pill.radius, pill.top);

    x.lineTo(
      pill.left + pill.width - pill.radius,
      pill.top
    );

    x.arcTo(
      pill.left + pill.width,
      pill.top,
      pill.left + pill.width,
      pill.top + pill.radius,
      pill.radius
    );

    x.lineTo(
      pill.left + pill.width,
      pill.top + pill.height - pill.radius
    );

    x.arcTo(
      pill.left + pill.width,
      pill.top + pill.height,
      pill.left + pill.width - pill.radius,
      pill.top + pill.height,
      pill.radius
    );

    x.lineTo(pill.left + pill.radius, pill.top + pill.height);

    x.arcTo(
      pill.left,
      pill.top + pill.height,
      pill.left,
      pill.top + pill.height - pill.radius,
      pill.radius
    );

    x.lineTo(pill.left, pill.top + pill.radius);

    x.arcTo(
      pill.left,
      pill.top,
      pill.left + pill.radius,
      pill.top,
      pill.radius
    );

    x.closePath();

    x.save();

    x.shadowColor = accent;
    x.shadowBlur = 30;
    x.fillStyle = accent;
    x.fill();

    x.shadowBlur = 0;
    x.strokeStyle = 'rgba(255,255,255,.35)';
    x.lineWidth = 2;
    x.stroke();

    x.restore();

    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#fff';
    x.font = '500 32px Inter';

    x.fillText(
      'ОТКРЫТЬ САЙТ  ↗',
      540,
      1450,
      560
    );

    x.textBaseline = 'alphabetic';

    const blob = await new Promise(resolve => {
      c.toBlob(resolve, 'image/jpeg', .92);
    });

    if (!blob) {
      throw new Error('Canvas export failed');
    }

    const file = new File(
      [blob],
      'anna-starness-story.jpg',
      { type: 'image/jpeg' }
    );

    if (
      navigator.share &&
      navigator.canShare?.({ files: [file] })
    ) {
      await navigator.share({
        files: [file],
        title: 'ANNA STARNESS',
        text: `Слушай «${activeTitle}» — ANNA STARNESS\n${siteUrl}`,
        url: siteUrl
      });

    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');

      a.href = url;
      a.download = 'anna-starness-story.jpg';

      a.click();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    }

  } catch (e) {
    if (e?.name !== 'AbortError') {
      console.error(e);

      showToast(
        'Не удалось создать сторис. Проверьте доступность images/hero.jpg.'
      );
    }

  } finally {
    btn.disabled = false;
    btn.textContent = old;
  }

});

})();