(() => {
  const $ = (i) => document.getElementById(i);
  const root = document.documentElement;
  const tb = $('theme');
  const lamp = $('lamp');
  function label() {
    const d = root.getAttribute('data-theme') === 'dark';
    tb.textContent = en() ? (d ? 'Light mode' : 'Dark mode') : d ? 'Mode terang' : 'Mode gelap';
    tb.setAttribute('aria-pressed', d);
    lamp.setAttribute('aria-pressed', d);
  }
  lamp.addEventListener('click', () => {
    tb.click();
  });
  const globe = $('globe'),
    language = $('language');
  const loadGallery = (gallery) => {
    // Stagger large print-master decodes across frames so scrolling into
    // the gallery never stacks 3 multi-megapixel WebP decodes onto one frame.
    const buttons = Array.from(gallery.querySelectorAll('button'));
    (async () => {
      for (const b of buttons) {
        const img = b.querySelector('img');
        if (img.getAttribute('src')) continue;
        const src = b.dataset.src;
        const pre = new Image();
        pre.decoding = 'async';
        pre.src = src;
        await pre.decode().catch(() => {});
        if (!img.getAttribute('src')) img.src = src;
        await new Promise(requestAnimationFrame);
      }
    })();
  };
  for (const gallery of document.querySelectorAll('.gallery')) {
    if (!('IntersectionObserver' in window)) {
      loadGallery(gallery);
      continue;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        loadGallery(gallery);
      },
      { rootMargin: '640px 0px' }
    );
    observer.observe(gallery);
  }
  const copies = Array.from(document.querySelectorAll('[data-en]'), (el) => [
    el,
    el.firstChild.data
  ]);
  const images = Array.from(document.querySelectorAll('.lbopen'), (b) => [
    b,
    b.querySelector('img').alt,
    b.dataset.cap
  ]);
  const en = () => root.lang === 'en';
  function renderLanguage() {
    for (const link of document.querySelectorAll('.cv-link'))
      link.href = 'ilmi/Zul-Ilmi-Ihsan-' + (en() ? 'EN' : 'ID') + '.pdf';
    for (const image of document.querySelectorAll('[data-image-en]')) {
      image.dataset.imageId ??= image.alt;
      image.alt = en() ? image.dataset.imageEn : image.dataset.imageId;
    }
    for (const [el, id] of copies) {
      const text = en() ? el.dataset.en : id;
      if (el.firstChild.data !== text) el.firstChild.data = text;
    }
    for (const [b, alt, cap] of images) {
      b.querySelector('img').alt = en() ? b.dataset.altEn : alt;
      b.dataset.cap = en() ? b.dataset.capEn : cap;
      b.setAttribute('aria-label', (en() ? 'Enlarge ' : 'Perbesar ') + b.dataset.cap);
      if (b.disabled) b.dataset.error = en() ? 'Image unavailable' : 'Gambar tidak tersedia';
    }
    globe.setAttribute('aria-label', en() ? 'Ganti ke Bahasa Indonesia' : 'Switch to English');
    language.textContent = en() ? 'Bahasa Indonesia' : 'English';
    language.lang = en() ? 'id' : 'en';
    $('lb').setAttribute('aria-label', en() ? 'Enlarged image' : 'Gambar besar');
    lamp.setAttribute('aria-label', en() ? 'Dark mode' : 'Mode gelap');
    $('sound').setAttribute('aria-label', en() ? 'Sound effects' : 'Efek suara');
    $('announcement').textContent = en() ? 'English' : 'Bahasa Indonesia';
    label();
  }
  function switchLanguage(direction = 0) {
    root.lang = en() ? 'id' : 'en';
    try {
      localStorage.setItem('zi-lang', root.lang);
    } catch {}
    renderLanguage();
    dispatchEvent(new CustomEvent('portfolio-language', { detail: direction }));
  }
  let swipe = null,
    dragged = false;
  globe.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    dragged = false;
    swipe = { x: e.clientX, id: e.pointerId, width: globe.clientWidth };
  });
  globe.addEventListener('pointermove', (e) => {
    if (swipe?.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x;
    if (!dragged && Math.abs(dx) < 8) return;
    if (!dragged) globe.setPointerCapture(e.pointerId);
    dragged = true;
    globe.dispatchEvent(
      new CustomEvent('rotate-globe', { detail: dx / Math.min(swipe.width, 190) })
    );
  });
  function endSwipe(e) {
    if (swipe?.id !== e.pointerId) return;
    // Touch capture transfers from the inner sphere to the button on the first drag.
    if (e.type === 'lostpointercapture' && e.target !== globe) return;
    const dx = e.clientX - swipe.x;
    swipe = null;
    if (!dragged) return;
    if (e.type === 'pointerup' && Math.abs(dx) > 12) switchLanguage(Math.sign(dx));
    else globe.dispatchEvent(new Event('reset-globe'));
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    globe.addEventListener(event, endSwipe);
  globe.addEventListener('click', (e) => {
    if (dragged && e.detail) return;
    if (e.target.dataset.lang !== root.lang) switchLanguage();
  });
  language.addEventListener('click', () => switchLanguage());
  if (en()) renderLanguage();
  else {
    label();
    for (const [button, , caption] of images)
      button.setAttribute('aria-label', 'Perbesar ' + caption);
  }
  tb.addEventListener('click', () => {
    const t = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', t);
    label();
    try {
      localStorage.setItem('zi-theme', t);
    } catch {}
    dispatchEvent(new Event('themechange'));
  });

  const lb = $('lb');
  const li = $('lbimg');
  window.openLB = (src, cap) => {
    li.src = src;
    li.alt = cap;
    $('lbcap').textContent = cap;
    if (lb.showModal) lb.showModal();
  };
  document.querySelectorAll('.lbopen').forEach((b) => {
    const image = b.querySelector('img');
    function missing() {
      image.hidden = true;
      b.dataset.error = en() ? 'Image unavailable' : 'Gambar tidak tersedia';
      b.disabled = true;
    }
    if (image.hasAttribute('src') && image.complete && !image.naturalWidth) missing();
    else image.addEventListener('error', missing, { once: true });
    b.addEventListener('click', () => {
      openLB(b.dataset.src, b.dataset.cap);
    });
  });
  $('lbclose').addEventListener('click', () => {
    lb.close();
  });
  lb.addEventListener('click', (e) => {
    if (e.target.classList.contains('lb-sc')) lb.close();
  });
})();

const root = document.documentElement,
  announce = document.getElementById('announcement');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer:coarse)').matches;
function loadImg(src) {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });
}
function loadQR() {
  return new Promise((res) => {
    if (window.qrcode) return res(window.qrcode);
    const s = document.createElement('script');
    s.src = 'assets/vendor/qrcode.js';
    s.onload = () => res(window.qrcode || null);
    s.onerror = () => res(null);
    document.head.appendChild(s);
    setTimeout(() => res(window.qrcode || null), 3500);
  });
}
// Follow the pointer only while a project title is being inspected.
function setupPreviews() {
  const floating = document.getElementById('project-preview');
  const inline = matchMedia(
    '(hover:none),(pointer:coarse),(max-width:760px),(prefers-reduced-motion:reduce)'
  );
  let current,
    frame = 0,
    x,
    y;
  function hide() {
    if (!current && !frame) return;
    current = null;
    floating.classList.remove('visible');
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function position() {
    frame = 0;
    const w = floating.offsetWidth,
      h = floating.offsetHeight;
    const left = x + 32 + w > innerWidth - 16 ? x - w - 32 : x + 32;
    const top = Math.max(12, Math.min(y - h * 0.45, innerHeight - h - 12));
    floating.style.transform = 'translate3d(' + Math.max(12, left) + 'px,' + top + 'px,0)';
  }
  floating.onload = () => {
    if (current) floating.classList.add('visible');
  };
  floating.onerror = hide;
  for (const row of document.querySelectorAll('#projects details[data-preview]:not(.feature)')) {
    const title = row.querySelector('summary'),
      src = 'assets/' + row.dataset.preview;
    const showInline = () => {
      if (!row.open || !inline.matches || row.querySelector('img')) return;
      const img = new Image();
      img.className = 'project-shot';
      img.alt = '';
      img.decoding = 'async';
      img.onerror = () => img.remove();
      img.src = src;
      row.querySelector('.detail').append(img);
    };
    title.addEventListener('pointermove', (e) => {
      if (inline.matches || e.pointerType !== 'mouse') return;
      x = e.clientX;
      y = e.clientY;
      if (current !== row) {
        hide();
        current = row;
        floating.src = src;
        if (floating.complete && floating.naturalWidth) floating.classList.add('visible');
      }
      if (!frame) frame = requestAnimationFrame(position);
    });
    title.addEventListener('pointerleave', hide);
    title.addEventListener('pointerdown', hide);
    row.addEventListener('toggle', showInline);
    inline.addEventListener('change', showInline);
  }
  addEventListener('scroll', hide, { passive: true });
  addEventListener('blur', hide);
  inline.addEventListener('change', hide);
}

const desktopURL = 'ilmi/index.html?v=61';
function setupShowcase(contacts) {
  const dialog = document.getElementById('showcase'),
    expand = document.getElementById('expand');
  const slide = dialog.querySelector('.slide'),
    canvas = slide.querySelector('canvas');
  const counter = dialog.querySelector('output'),
    close = dialog.querySelector('.close');
  const prev = dialog.querySelector('.prev'),
    next = dialog.querySelector('.next');
  const home = dialog.querySelector('.os-home'),
    loader = dialog.querySelector('.os-loading');
  let desktop,
    timeout,
    monitor,
    zoom,
    closing = false;
  let change,
    ownFullscreen = false,
    lastWheel = -Infinity,
    startX = null;
  function labels() {
    const en = root.lang === 'en';
    dialog.setAttribute('aria-label', en ? 'Fullscreen monitor' : 'Monitor layar penuh');
    expand.setAttribute('aria-label', en ? 'Open iLmi full screen' : 'Buka iLmi layar penuh');
    home.setAttribute('aria-label', en ? 'Open iLmi' : 'Buka iLmi');
    loader.textContent = en ? 'Opening iLmi…' : 'Membuka iLmi…';
    prev.setAttribute('aria-label', en ? 'Previous slide' : 'Sebelumnya');
    next.setAttribute('aria-label', en ? 'Next slide' : 'Berikutnya');
    close.setAttribute('aria-label', en ? 'Close' : 'Tutup');
  }
  labels();
  addEventListener('portfolio-language', labels);
  function showSlides() {
    if (!dialog.open) return;
    clearTimeout(timeout);
    dialog.removeAttribute('data-os');
    if (desktop) {
      desktop.hidden = true;
      desktop.inert = true;
    }
    change(0);
    close.focus();
  }
  function enterOS() {
    if (location.protocol === 'file:') {
      showSlides();
      return;
    }
    dialog.dataset.os = desktop ? 'ready' : 'loading';
    change('os');
    if (desktop) {
      desktop.hidden = false;
      desktop.inert = false;
      desktop.focus();
      return;
    }
    const live = document.getElementById('monitor-os');
    // A state-preserving move keeps the running desktop and its input focus in one document.
    if (live?.hasAttribute('data-ready') && dialog.moveBefore) {
      dialog.moveBefore(live, null);
      desktop = live;
      desktop.hidden = false;
      desktop.inert = false;
      dialog.dataset.os = 'ready';
      desktop.dispatchEvent(new Event('ilmi-layout'));
      desktop.focus();
      return;
    }
    desktop = document.createElement('iframe');
    desktop.title = 'iLmi · Zul Ilmi Ihsan';
    if (live?.dataset.app) desktop.dataset.app = live.dataset.app;
    for (const key of ['safari', 'photos', 'design', 'maps']) {
      if (live?.dataset[key] !== undefined) desktop.dataset[key] = live.dataset[key];
    }
    const project = live?.dataset.project ?? expand.dataset.project;
    if (project !== undefined) desktop.dataset.project = project;
    desktop.src = desktopURL;
    desktop.onerror = failed;
    desktop.onload = () => {
      if (!desktop?.contentDocument?.getElementById('os')) failed();
    };
    dialog.append(desktop);
    timeout = setTimeout(failed, 6000);
  }
  function failed() {
    if (dialog.dataset.os !== 'loading') return;
    desktop?.remove();
    desktop = null;
    showSlides();
  }
  function transition(reverse) {
    if (reduce || !monitor || !dialog.animate) return null;
    const { left, top, right, bottom } = monitor;
    return dialog.animate(
      [
        {
          transform:
            'translate(' +
            left +
            'px,' +
            top +
            'px) scale(' +
            (right - left) / innerWidth +
            ',' +
            (bottom - top) / innerHeight +
            ')',
          opacity: 0.15
        },
        { transform: 'none', opacity: 1 }
      ],
      {
        duration: reverse ? 260 : 380,
        direction: reverse ? 'reverse' : 'normal',
        easing: 'cubic-bezier(.22,.75,.2,1)',
        fill: reverse ? 'forwards' : 'none'
      }
    );
  }
  function leave() {
    if (!dialog.open || closing) return;
    closing = true;
    zoom?.cancel();
    zoom = transition(true);
    if (zoom) zoom.onfinish = () => dialog.close();
    else dialog.close();
  }
  addEventListener('ilmi-ready', () => {
    if (!dialog.open || dialog.dataset.os !== 'loading') return;
    clearTimeout(timeout);
    dialog.dataset.os = 'ready';
    desktop.focus();
  });
  addEventListener('ilmi-slides', showSlides);
  addEventListener('ilmi-error', failed);
  addEventListener('ilmi-exit', leave);
  function open() {
    if (dialog.open || !change) return;
    dialog.showModal();
    enterOS();
    zoom = transition(false);
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      document.documentElement
        .requestFullscreen()
        .then(() => {
          ownFullscreen = true;
          if (!dialog.open) document.exitFullscreen().catch(() => {});
        })
        .catch(() => {});
    }
  }
  const reading = slide.querySelector('.reading');
  const portrait = matchMedia('(orientation:portrait)');
  function drawReading(index) {
    const en = root.lang === 'en';
    const rows = document.querySelectorAll('#projects details');
    const prints = document.querySelectorAll('.print .lbopen');
    reading.replaceChildren();
    reading.classList.toggle('accent', index === 0 || index === 5);
    function line(tag, value) {
      const el = document.createElement(tag);
      el.textContent = value;
      reading.append(el);
    }
    if (index === 0) {
      line('small', en ? 'Portfolio 2026' : 'Portofolio 2026');
      if (portrait.matches) {
        const speaker = new Image();
        speaker.className = 'speaker';
        speaker.alt = 'Zul Ilmi Ihsan';
        speaker.onerror = () => speaker.remove();
        speaker.src = 'assets/ilmi-ub.webp';
        reading.append(speaker);
      }
      line('h2', en ? 'Hi, I’m Ilmi.' : 'Halo, saya Ilmi.');
      line('p', 'Product Engineer & Forward Deployed Engineer');
      line(
        'small',
        en ? 'I also take on graphic design projects.' : 'Saya juga mengambil proyek desain grafis.'
      );
    } else if (index === 1) {
      line('small', rows[0].querySelector('.kind').textContent + ' · 2025');
      line('h2', rows[0].querySelector('strong').textContent);
      line('p', rows[0].querySelector('.detail p').textContent);
      line('small', rows[0].querySelector('.stack').textContent);
    } else if (index === 2 || index === 3) {
      for (const item of index === 2 ? [prints[0]] : [prints[1], prints[2]]) {
        if (portrait.matches) {
          const img = new Image();
          img.alt = item.querySelector('img').alt;
          img.src = item.dataset.src;
          img.onerror = () => img.remove();
          reading.append(img);
        }
        line('p', item.dataset.cap);
      }
    } else if (index === 4) {
      line('h2', en ? 'Other projects' : 'Proyek lain');
      for (const row of [...rows].slice(1).filter((item) => item.dataset.folder !== 'personal')) {
        line('p', row.querySelector('strong').textContent);
        line('small', row.querySelector('.stack').textContent);
      }
    } else {
      line('h2', en ? 'Let’s talk.' : 'Ayo ngobrol.');
      if (portrait.matches)
        for (const contact of contacts) {
          const a = contact.cloneNode(false);
          a.textContent = contact.textContent;
          reading.append(a);
        }
    }
  }
  portrait.addEventListener('change', () => {
    if (dialog.open && !dialog.dataset.os) change(0);
  });
  function draw({ image, index, total, links }) {
    if (!dialog.open || dialog.dataset.os) {
      image.close?.();
      return;
    }
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d').drawImage(image, 0, 0);
    image.close?.();
    counter.value = index + 1 + ' / ' + total;
    slide.querySelectorAll(':scope > a').forEach((a) => {
      a.remove();
    });
    drawReading(index);
    slide.scrollTop = 0;
    if (!portrait.matches)
      for (const link of links) {
        const a = contacts[link.id].cloneNode(false);
        a.setAttribute('aria-label', contacts[link.id].textContent);
        Object.assign(a.style, {
          left: link.x + '%',
          top: link.y + '%',
          width: link.w + '%',
          height: link.h + '%'
        });
        slide.append(a);
      }
  }
  expand.onclick = open;
  home.onclick = enterOS;
  close.onclick = leave;
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    leave();
  });
  prev.onclick = () => change(-1);
  next.onclick = () => change(1);
  dialog.addEventListener('keydown', (e) => {
    if (dialog.dataset.os) return;
    if (['ArrowLeft', 'ArrowRight', 'PageDown', 'PageUp'].includes(e.key)) {
      e.preventDefault();
      change(e.key === 'ArrowLeft' || e.key === 'PageUp' ? -1 : 1);
    }
  });
  dialog.addEventListener(
    'wheel',
    (e) => {
      if (dialog.dataset.os) return;
      if (!e.deltaY || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const now = performance.now();
      if (now - lastWheel > 160) change(Math.sign(e.deltaY));
      lastWheel = now;
    },
    { passive: false }
  );
  slide.onpointerdown = (e) => {
    if (e.isPrimary) startX = e.clientX;
  };
  slide.onpointercancel = () => {
    startX = null;
  };
  slide.onpointerup = (e) => {
    if (startX !== null && Math.abs(startX - e.clientX) > 42) change(Math.sign(startX - e.clientX));
    startX = null;
  };
  document.addEventListener('fullscreenchange', () => {
    if (ownFullscreen && !document.fullscreenElement) {
      ownFullscreen = false;
      dialog.close();
    }
  });
  dialog.addEventListener('close', () => {
    clearTimeout(timeout);
    zoom?.cancel();
    closing = false;
    if (desktop?.id === 'monitor-os') {
      desktop.hidden = false;
      desktop.inert = false;
      expand.parentElement.moveBefore(desktop, expand);
      desktop.dispatchEvent(new Event('ilmi-layout'));
    } else desktop?.remove();
    desktop = null;
    dialog.removeAttribute('data-os');
    change(null);
    if (ownFullscreen && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    ownFullscreen = false;
    canvas.width = canvas.height = 1;
    slide.querySelectorAll(':scope > a').forEach((a) => {
      a.remove();
    });
    reading.replaceChildren();
  });
  function preview({ ink, index }) {
    expand.style.color = ink;
    if (index >= 0) expand.dataset.project = index;
    else delete expand.dataset.project;
  }
  return {
    open,
    draw,
    preview,
    bind(fn) {
      change = fn;
    },
    project(bounds) {
      monitor = bounds;
    },
    expand,
    dialog
  };
}

async function main() {
  setupPreviews();
  let cv = document.getElementById('gl');
  const workspace = document.getElementById('workspace');
  const projects = document.getElementById('projects');
  const sound = document.getElementById('sound'),
    AudioEngine = window.AudioContext || window.webkitAudioContext;
  const pans = { lampOn: 0.65, lampOff: 0.65, card: -0.34, click: 0.32, keyDown: 0, keyUp: 0 };
  let audio,
    enabled = true,
    lastKeySound = -Infinity;
  try {
    enabled = localStorage.getItem('zi-sound-v2') !== 'off';
  } catch {}
  sound.hidden = !AudioEngine;
  sound.setAttribute('aria-pressed', String(enabled));
  // Generate each short, damped impact once. No audio requests, and no playback before a gesture.
  const samples = new Map();
  const timbres = {
    keyDown: { duration: 0.058, hz: 185, volume: 0.16 },
    keyUp: { duration: 0.044, hz: 250, volume: 0.1 },
    click: { duration: 0.036, hz: 1360, volume: 0.045 },
    lampOn: { duration: 0.075, hz: 390, volume: 0.11 },
    lampOff: { duration: 0.075, hz: 330, volume: 0.1 },
    card: { duration: 0.235, hz: 175, volume: 0.057 }
  };
  function play(kind) {
    const now = performance.now();
    if (!enabled || !AudioEngine || document.hidden) return;
    const keyboard = kind === 'keyDown' || kind === 'keyUp';
    if (keyboard && now - lastKeySound < 18) return;
    try {
      audio ??= new AudioEngine();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      if (!samples.has(kind)) {
        const { duration, hz, volume } = timbres[kind],
          rate = audio.sampleRate;
        const buffer = audio.createBuffer(1, Math.ceil(rate * duration), rate),
          data = buffer.getChannelData(0);
        let noise = 0;
        for (let i = 0; i < data.length; i++) {
          const t = i / rate,
            u = t / duration;
          const white = Math.random() * 2 - 1;
          const color = kind === 'card' ? 0.16 : keyboard ? 0.13 : 0.38;
          noise += (white - noise) * color;
          if (kind === 'card') data[i] = volume * noise * Math.sin(Math.PI * u) ** 2;
          else if (keyboard) {
            // Filtered noise supplies the short plastic click, with a quiet
            // low body on press and a lighter spring return on release.
            const high = white - noise;
            const decay = kind === 'keyDown' ? 76 : 125;
            const click = high * Math.exp(-t * (kind === 'keyDown' ? 205 : 255));
            const body = noise * Math.exp(-t * decay);
            const resonance =
              Math.sin(2 * Math.PI * hz * t) * Math.exp(-t * (kind === 'keyDown' ? 74 : 132));
            data[i] = volume * (click * 0.48 + body * 0.29 + resonance * 0.07);
          } else if (kind === 'lampOn' || kind === 'lampOff') {
            const snap = (white - noise) * Math.exp(-t * 190);
            const body = noise * Math.exp(-t * 62);
            const resonance = Math.sin(2 * Math.PI * hz * t) * Math.exp(-t * 112);
            data[i] = volume * (snap * 0.55 + body * 0.32 + resonance * 0.09);
          } else {
            const age = t;
            const env = Math.min(1, age * 1200) * Math.exp((-age * 7) / duration);
            data[i] = volume * env * (noise + 0.42 * Math.sin(2 * Math.PI * hz * age));
          }
        }
        samples.set(kind, buffer);
      }
      const src = audio.createBufferSource();
      src.buffer = samples.get(kind);
      src.playbackRate.value = 0.96 + 0.08 * Math.random();
      const pan = pans[kind] || 0;
      if (audio.createStereoPanner && pan) {
        const panner = audio.createStereoPanner();
        panner.pan.value = pan;
        src.connect(panner).connect(audio.destination);
      } else src.connect(audio.destination);
      src.start();
      if (keyboard) lastKeySound = now;
    } catch {}
  }
  function unlockAudio() {
    if (!enabled || !AudioEngine || document.hidden) return;
    try {
      audio ??= new AudioEngine();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch {}
  }
  addEventListener('pointerdown', unlockAudio, { capture: true, passive: true });
  addEventListener('keydown', unlockAudio, { capture: true });
  sound.addEventListener('click', () => {
    enabled = !enabled;
    sound.setAttribute('aria-pressed', String(enabled));
    try {
      localStorage.setItem('zi-sound-v2', enabled ? 'on' : 'off');
    } catch {}
    if (enabled) play('click');
  });
  addEventListener('themechange', () => play(root.dataset.theme === 'dark' ? 'lampOff' : 'lampOn'));
  const contacts = Array.from(document.querySelectorAll('#contacts a')).slice(0, 3);
  const viewer = setupShowcase(contacts);
  const saveContact = () => document.getElementById('vcard').click();
  const globe = document.getElementById('globe'),
    lamp = document.getElementById('lamp');
  // A local clock is sufficient for the window light. The lamp remains manual.
  function windowLight() {
    const now = new Date(),
      hour = now.getHours() + now.getMinutes() / 60;
    const angle = ((hour - 12) * Math.PI) / 12;
    const sun = Math.cos(angle),
      warm = Math.exp(-sun * sun * 5);
    const brightness = (sun + 1) / 2;
    root.style.setProperty('--window-x', Math.round(50 + 38 * Math.sin(angle)) + '%');
    root.style.setProperty(
      '--window-light',
      'rgb(' +
        Math.round(223 + 32 * brightness + 14 * warm) +
        ' ' +
        Math.round(230 + 23 * brightness - 9 * warm) +
        ' ' +
        Math.round(242 + 6 * brightness - 46 * warm) +
        ')'
    );
    return { brightness, warm };
  }
  const options = {
    touch,
    reduce,
    theme: root.dataset.theme,
    lang: root.lang,
    sky: windowLight(),
    projectCount: projects.querySelectorAll('details').length,
    previewRev: workspace.dataset.previewRev
  };
  const studioURL = 'studio.js?v=81';
  const sceneContacts = contacts.map(({ href, textContent }) => ({ href, textContent }));
  let worker,
    handlers,
    viewport,
    loadingStudio,
    ready = false,
    fallback = false,
    stage = 0,
    screen = null,
    guard,
    sizeObserver;
  let onPage = false,
    software = false,
    display;
  const queued = [];
  const input = new AbortController(),
    signal = input.signal;
  function dispatch(msg) {
    if (onPage) handlers[msg.type]?.(msg);
    else worker.postMessage(msg);
  }
  function send(type, details = {}) {
    const msg = { type, ...details };
    if (ready) dispatch(msg);
    else if (type !== 'pointermove' || details.buttons) {
      const last = queued.at(-1);
      if (
        last?.type === type &&
        ['pointermove', 'resize', 'scroll', 'wheel', 'rotate'].includes(type)
      )
        queued.pop();
      if (queued.length < 60) queued.push(msg);
    }
  }
  function loadStudio() {
    if (loadingStudio) return loadingStudio;
    const script = document.createElement('script');
    script.src = studioURL;
    const loaded = new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = reject;
    });
    document.head.append(script);
    loadingStudio = Promise.all([loadQR(), loaded, document.fonts.ready]);
    return loadingStudio;
  }
  async function enableLite() {
    if (fallback) return;
    fallback = true;
    input.abort();
    clearTimeout(guard);
    sizeObserver?.disconnect();
    worker?.terminate();
    root.classList.remove('gl');
    root.dataset.renderer = 'lite';
    try {
      const [qr] = await loadStudio();
      await window.startStudio({
        ...options,
        theme: root.dataset.theme,
        workspace,
        announce,
        contacts,
        play,
        loadImg,
        qr,
        viewer,
        saveContact
      });
    } catch (error) {
      console.error(error);
      root.classList.add('nogl');
    }
    document.getElementById('opening')?.remove();
    window.__releaseBootScroll?.();
  }
  // A transferred canvas cannot be reclaimed. Mount the same Three.js scene on a fresh canvas.
  async function startOnPage(useCanvas = false) {
    if (fallback || (onPage && (!useCanvas || software))) return;
    onPage = true;
    software = useCanvas;
    clearTimeout(guard);
    if (worker) {
      worker.onmessage = worker.onerror = null;
      worker.terminate();
      worker = null;
    }
    if (ready) {
      options.theme = root.dataset.theme;
      options.lang = root.lang;
    }
    ready = false;
    const replacement = cv.cloneNode(false);
    cv.replaceWith(replacement);
    cv = replacement;
    try {
      const [qr] = await loadStudio();
      handlers = await window.startStudio({
        ...options,
        canvas: cv,
        contacts: sceneContacts,
        stage,
        viewport,
        qr,
        loadImg,
        software,
        send: (type, data) => receive({ data: { type, data } })
      });
    } catch (error) {
      console.warn(software ? 'Canvas tidak tersedia.' : 'WebGL halaman tidak tersedia.', error);
      if (!software) return startOnPage(true);
      enableLite();
    }
  }
  function watchStartup() {
    clearTimeout(guard);
    // Background tabs may suspend worker animation frames until the tab is visible again.
    if (!ready && !onPage && worker && !document.hidden) guard = setTimeout(startOnPage, 20000);
  }
  if (location.protocol === 'file:') return enableLite();
  const controlStyles = new WeakMap();
  let embedded,
    monitorFailed = false,
    pendingTap,
    mountTimer = 0,
    wallpaperTimer = 0,
    wasZooming = false,
    clipStrap = 0,
    clipCardRight = 0,
    clipCardTop = 933;
  function cancelMountTimer() {
    if (!mountTimer) return;
    clearTimeout(mountTimer);
    mountTimer = 0;
  }
  function scheduleWallpaper() {
    clearTimeout(wallpaperTimer);
    if (signal.aborted || document.hidden || scrollY > 0 || navigator.connection?.saveData) return;
    wallpaperTimer = setTimeout(() => {
      wallpaperTimer = 0;
      if (!signal.aborted && !document.hidden && !scrollY && !wasZooming) send('prepareWallpaper');
    }, 1800);
  }
  function setMonitorSleep(sleep) {
    if (!embedded || embedded.hasAttribute('data-sleep') === sleep) return;
    embedded.toggleAttribute('data-sleep', sleep);
    if (embedded.hasAttribute('data-live')) send('monitorCover', { active: !sleep });
    if (!sleep && embedded.hasAttribute('data-ready')) syncMonitorClip();
  }
  function syncMonitorClip(bounds = screen) {
    if (!embedded || embedded.hasAttribute('data-sleep') || !bounds) return;
    clipStrap = bounds.strap;
    clipCardRight = bounds.cardRight;
    clipCardTop = bounds.cardTop;
    setControlStyle(embedded, '--card-right', bounds.cardRight + 'px');
    setControlStyle(embedded, '--strap', bounds.strap + 'px');
    setControlStyle(embedded, '--card-top', bounds.cardTop + 'px');
  }
  function monitorTap(point) {
    if (monitorFailed || stage === 0 || scrollY > 0 || viewer.dialog.open) return;
    if (!embedded) {
      pendingTap = point;
      cancelMountTimer();
      mountMonitor();
      return;
    }
    if (!embedded.hasAttribute('data-ready')) {
      pendingTap = point;
      return;
    }
    // A press on the preview can finish just before the live desktop takes over.
    const target = embedded.contentDocument.elementFromPoint(point.x, point.y);
    target
      ?.closest('.shortcuts button,.dock button,.bar button,.about-app button,.finder-app button')
      ?.click();
  }
  function mountMonitor() {
    const frame = document.createElement('iframe');
    embedded = frame;
    frame.id = 'monitor-os';
    frame.title = 'iLmi';
    frame.inert = true;
    if (viewer.expand.dataset.project !== undefined)
      frame.dataset.project = viewer.expand.dataset.project;
    const failed = () => {
      if (frame !== embedded || frame.hasAttribute('data-ready')) return;
      clearTimeout(timer);
      frame.remove();
      embedded = null;
      monitorFailed = true;
      send('monitorFallback');
    };
    frame.addEventListener('ilmi-error', failed, { once: true });
    frame.addEventListener(
      'ilmi-ready',
      () => {
        clearTimeout(timer);
        frame.dataset.ready = '';
        frame.inert = stage === 0 || scrollY > 0;
        syncMonitorClip();
        // Keep the matching baked desktop during navigation. Hand off to
        // the interactive surface once, on the first real monitor input.
        const intent = new AbortController();
        function activate() {
          intent.abort();
          frame.dataset.live = '';
          syncMonitorClip();
          send('monitorReady');
        }
        // Warm the other theme only after the user settles into idle so GPU
        // texture uploads never collide with camera transitions.
        scheduleWallpaper();
        const listen = { capture: true, passive: true, signal: intent.signal };
        for (const type of ['pointermove', 'pointerdown', 'wheel', 'focusin', 'click']) {
          frame.contentDocument.addEventListener(type, activate, listen);
        }
        frame.addEventListener('ilmi-browse', activate, listen);
        if (pendingTap) {
          const point = pendingTap;
          pendingTap = null;
          // Let the first window reach its final coordinates before replaying a tap.
          requestAnimationFrame(() => requestAnimationFrame(() => monitorTap(point)));
        }
      },
      { once: true }
    );
    frame.addEventListener('ilmi-light', (e) => send('monitorLight', { light: e.detail }));
    frame.addEventListener('ilmi-expand', viewer.open);
    frame.addEventListener('ilmi-navigate', (e) => send('navigate', { key: e.detail }));
    frame.addEventListener('error', failed, { once: true });
    if (screen) {
      setControlStyle(frame, 'transform', screen.transform);
      setControlStyle(frame, '--strap', screen.strap + 'px');
      setControlStyle(frame, '--card-top', screen.cardTop + 'px');
      setControlStyle(frame, '--card-right', screen.cardRight + 'px');
    }
    const timer = setTimeout(failed, 12000);
    frame.src = desktopURL;
    workspace.insertBefore(frame, viewer.expand);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        cancelMountTimer();
        clearTimeout(wallpaperTimer);
        frame.remove();
        embedded = null;
      },
      { once: true }
    );
  }
  function setControlStyle(element, name, value) {
    let previous = controlStyles.get(element);
    if (!previous) {
      previous = new Map();
      controlStyles.set(element, previous);
    }
    if (previous.get(name) === value) return;
    previous.set(name, value);
    element.style.setProperty(name, value);
  }
  function project({ lamp: light, x, y, size, dx, dy, stage: view, bounds, zooming }) {
    if (stage !== view) {
      pendingTap = null;
      stage = view;
      root.dataset.view = view;
    }
    // Wait until the camera settles and the user pauses scrolling so booting
    // React inside the iframe never stalls consecutive camera transitions.
    if (view > 0 && !zooming && !scrolled && !embedded && !monitorFailed) {
      if (!mountTimer)
        mountTimer = setTimeout(() => {
          mountTimer = 0;
          if (
            stage > 0 &&
            !scrolled &&
            !wasZooming &&
            !embedded &&
            !monitorFailed &&
            !signal.aborted
          )
            mountMonitor();
        }, 80);
    } else if (mountTimer && (view === 0 || zooming || scrolled)) {
      cancelMountTimer();
    }
    screen = bounds;
    if (embedded && embedded.parentElement === workspace) {
      const live = embedded.hasAttribute('data-live');
      const sleep = bounds.bottom <= 0 || covered || (!live && (scrolled || zooming || view === 0));
      if (!sleep) {
        setControlStyle(embedded, 'transform', bounds.transform);
        // Freeze the polygon clip mask across camera zooms so Chromium keeps
        // the 1600x933 iframe on the GPU compositor instead of re-rasterizing
        // clip-path every frame. Re-sync exact bounds once settled or dragging.
        if (!zooming) {
          syncMonitorClip(bounds);
        } else if (!wasZooming) {
          const safeStrap = Math.max(clipStrap, bounds.strap + 8);
          const safeCardRight = Math.max(clipCardRight, bounds.cardRight + 12);
          const safeCardTop = Math.min(clipCardTop, bounds.cardTop - 8);
          setControlStyle(embedded, '--strap', safeStrap + 'px');
          setControlStyle(embedded, '--card-right', safeCardRight + 'px');
          setControlStyle(embedded, '--card-top', safeCardTop + 'px');
        }
      }
      setMonitorSleep(sleep);
      const inert = view === 0 || scrolled || !embedded.hasAttribute('data-ready');
      if (embedded.inert !== inert) embedded.inert = inert;
    }
    viewer.project(bounds);
    // Use the projected lamp and the card's position on the monitor. The
    // close-up brings the card towards the center of the stereo field.
    const stereo = (x) => Math.max(-0.8, Math.min(0.8, (2 * x) / viewport.width - 1));
    pans.lampOn = pans.lampOff = light.visible ? stereo(light.x) : 0.65;
    pans.card = stereo(bounds.left + (bounds.right - bounds.left) * 0.0365);
    const hideExpand = zooming || view === 0 || bounds.cornerY < 0 || bounds.cornerX > innerWidth;
    if (viewer.expand.hidden !== hideExpand) viewer.expand.hidden = hideExpand;
    if (zooming) {
      wasZooming = true;
      return;
    }
    wasZooming = false;
    if (!hideExpand) {
      const width = bounds.cornerX - bounds.left;
      const barH = (width * 43) / 1600;
      const traySlot = (width * 78) / 1600;
      setControlStyle(viewer.expand, 'left', Math.round(bounds.cornerX - traySlot) + 'px');
      setControlStyle(
        viewer.expand,
        'top',
        Math.round(width < 460 ? bounds.cornerY - 22 : bounds.cornerY + barH / 2) + 'px'
      );
      setControlStyle(
        viewer.expand,
        '--face',
        Math.round(Math.min(18, Math.max(12, (width * 25) / 1600))) + 'px'
      );
    }
    // Subpixel camera drift should not trigger full style recalculation.
    const px = (value) => Math.round(value * 2) / 2 + 'px';
    setControlStyle(lamp, '--lamp-visible', light.visible ? 'visible' : 'hidden');
    setControlStyle(lamp, '--lx', px(light.x));
    setControlStyle(lamp, '--ly', px(light.y));
    setControlStyle(lamp, '--lw', px(light.w));
    setControlStyle(lamp, '--lh', px(light.h));
    setControlStyle(globe, '--gx', px(x));
    setControlStyle(globe, '--gy', px(y));
    setControlStyle(globe, '--diameter', px(size));
    setControlStyle(globe, '--label-x', px(dx));
    setControlStyle(globe, '--label-y', px(dy));
  }
  const frames = [];
  function present() {
    let data = frames.shift();
    if (!data || fallback || !worker) return;
    // After a page stall, skip stale images so input does not stay behind.
    while (frames.length > 1) {
      data.image.close();
      worker.postMessage({ type: 'presented' });
      const next = frames.shift();
      next.controls ??= data.controls;
      data = next;
    }
    if (cv.width !== data.image.width) cv.width = data.image.width;
    if (cv.height !== data.image.height) cv.height = data.image.height;
    display.transferFromImageBitmap(data.image);
    worker.postMessage({ type: 'presented' });
    if (data.controls) project(data.controls);
    if (frames.length) requestAnimationFrame(present);
  }
  const behavior = reduce ? 'instant' : 'smooth';
  let loaded = 0;
  function receive({ data: { type, data } }) {
    if (fallback) return;
    switch (type) {
      case 'progress':
        // A replacement renderer starts over; the ink never runs backwards.
        loaded = Math.max(loaded, data);
        root.style.setProperty('--loaded', loaded);
        break;
      case 'ready':
        clearTimeout(guard);
        ready = true;
        root.style.removeProperty('--loaded');
        viewer.bind((delta) => send('viewer', { delta }));
        root.dataset.renderer = software ? 'canvas' : onPage ? 'webgl' : 'worker';
        root.dataset.view = stage;
        root.classList.add('gl');
        // Matches the #opening fade in styles.css.
        setTimeout(() => {
          document.getElementById('opening')?.remove();
          scheduleWallpaper();
        }, 600);
        window.__releaseBootScroll?.();
        announce.textContent = '';
        // Set up the audio engine during idle time so creating AudioContext
        // never blocks the first click or drag on the main thread.
        // Playback remains subject to the browser's user-gesture requirement.
        if (window.requestIdleCallback) {
          requestIdleCallback(() => {
            if (document.hidden) return;
            if (enabled && AudioEngine && !audio) {
              try {
                audio = new AudioEngine();
              } catch {}
            }
          });
        }
        for (const msg of queued) dispatch(msg);
        queued.length = 0;
        // A replacement renderer starts at the top even on a restored page.
        syncPageScroll(true);
        // Honor a scroll intent captured while 3D was booting by gliding into stage 1.
        if (window.__bootScroll) {
          window.__bootScroll = false;
          if (scrollY === 0 && stage === 0) send('navigate', { key: 'PageDown' });
        }
        break;
      case 'frame':
        frames.push(data);
        // Show the opening image at once. Afterwards, two frames that arrive
        // within one refresh take separate refreshes instead of losing one.
        if (!ready) present();
        else if (frames.length === 1) requestAnimationFrame(present);
        break;
      case 'controls':
        project(data);
        break;
      case 'cursor':
        if (cv.style.cursor !== data) cv.style.cursor = data;
        break;
      case 'audio':
        play(data);
        break;
      case 'announce':
        announce.textContent = data;
        break;
      case 'projects':
        projects.scrollIntoView({ behavior, block: 'start' });
        break;
      case 'contact':
        contacts[data]?.click();
        break;
      case 'saveContact':
        saveContact();
        break;
      case 'expand':
        viewer.open();
        break;
      case 'monitorTap':
        monitorTap(data);
        break;
      case 'preview':
        viewer.preview(data);
        break;
      case 'slide':
        viewer.draw(data);
        break;
      case 'top':
        window.scrollTo({ top: 0, behavior });
        break;
      case 'scrollBy':
        window.scrollBy(0, data);
        break;
      case 'failed':
        if (software) enableLite();
        else startOnPage(onPage);
        break;
    }
  }
  try {
    // The first ResizeObserver notification provides layout dimensions without forcing reflow.
    sizeObserver = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height || fallback) return;
      pinned = workspace.parentElement.offsetHeight - height;
      const pixels = entry.devicePixelContentBoxSize?.[0];
      // Some Chromium configurations report CSS pixels in both observer boxes.
      viewport = {
        width,
        height,
        dpr: devicePixelRatio,
        pixelWidth: Math.max(pixels?.inlineSize || 0, Math.round(width * devicePixelRatio)),
        pixelHeight: Math.max(pixels?.blockSize || 0, Math.round(height * devicePixelRatio))
      };
      if (worker || onPage) {
        send('resize', { viewport });
        syncPageScroll(true);
        return;
      }
      if (!window.Worker || !window.OffscreenCanvas?.prototype.transferToImageBitmap)
        return startOnPage();
      try {
        display = cv.getContext('bitmaprenderer');
        if (!display) return startOnPage();
        worker = new Worker(studioURL);
        worker.onerror = () => startOnPage();
        worker.onmessage = receive;
        const canvas = new OffscreenCanvas(1, 1);
        worker.postMessage(
          { ...options, type: 'start', canvas, viewport, contacts: sceneContacts },
          [canvas]
        );
        watchStartup();
      } catch {
        startOnPage();
      }
    });
    // Start observing immediately so worker + WebGL2 context boot overlaps
    // with opening image decode instead of waiting for opening.complete.
    const box =
      'devicePixelContentBoxSize' in ResizeObserverEntry.prototype
        ? 'device-pixel-content-box'
        : 'content-box';
    sizeObserver.observe(workspace, { box });
  } catch {
    return enableLite();
  }
  function refreshLight() {
    if (document.hidden) return;
    options.sky = windowLight();
    if (ready) send('sky', { sky: options.sky });
  }
  const clock = setInterval(refreshLight, 300000);
  signal.addEventListener('abort', () => clearInterval(clock), { once: true });
  document.addEventListener('visibilitychange', refreshLight, { signal });
  addEventListener('themechange', () => send('theme', { theme: root.dataset.theme }), { signal });
  addEventListener(
    'portfolio-language',
    (e) => send('language', { detail: e.detail, lang: root.lang }),
    { signal }
  );
  globe.addEventListener('rotate-globe', (e) => send('rotate', { detail: e.detail }), { signal });
  globe.addEventListener('reset-globe', () => send('reset'), { signal });
  lamp.addEventListener('click', () => send('lamp'), { signal });
  addEventListener('blur', () => send('blur'), { signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      watchStartup();
      send('visibility', { hidden: document.hidden });
    },
    { signal }
  );
  let pinned = workspace.parentElement.offsetHeight - workspace.offsetHeight;
  const tide = workspace.querySelector('.project-tide');
  let scrolled = false,
    covered = false;
  // Drive the actual page position so the curve, mist, row reveals and hit
  // targets follow the same scroll timeline. No extra translation on top.
  let stepFrame = 0,
    stepFrom = 0,
    stepTo = 0,
    stepStart = 0,
    stepY = 0,
    lastStep = 0;
  function cancelStep() {
    if (stepFrame) cancelAnimationFrame(stepFrame);
    stepFrame = 0;
  }
  // Estimate the CSS page-rise displacement for wheel compensation only.
  // The curve's time handles are close to thirds, so sampling its vertical
  // cubic directly avoids reading a computed transform during scrolling.
  function advanceStep(now) {
    stepFrame = 0;
    if (Math.abs(scrollY - stepY) > 1 || document.hidden) return;
    lastStep = now;
    const t = Math.min(1, Math.max(0, (now - stepStart) / 180));
    stepY = stepTo + (stepFrom - stepTo) * (1 - t) ** 2;
    // Finish promptly at the desk so the overlay clears its hit targets.
    window.scrollTo({ top: stepY, behavior: 'instant' });
    if (t < 1 && stepY !== stepTo) stepFrame = requestAnimationFrame(advanceStep);
  }
  function softenStep(e) {
    // Keep continuous trackpad and touch movement on the native scroll timeline.
    // For a discrete wheel notch, ease out the jump on the two flat layers only.
    const delta = e.deltaY,
      y = scrollY;
    if (
      !ready ||
      !e.cancelable ||
      e.defaultPrevented ||
      reduce ||
      touch ||
      !pinned ||
      e.deltaMode !== 0 ||
      e.deltaX ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.shiftKey ||
      !Number.isInteger(delta) ||
      Math.abs(delta) < 48 ||
      Math.abs(delta) > pinned * 0.3 ||
      y < 0
    )
      return;
    if (stepFrame && Math.abs(y - stepY) > 1) cancelStep();
    if (y > pinned) return;
    // Retarget the same effects from their current visual offset. In particular,
    // a quick reversal must not discard the unfinished part of the last notch.
    const remaining = stepFrame ? stepTo - y : 0;
    // Preserve queued distance in the same direction. On reversal, start
    // from the visible position if the old target would keep us moving away.
    const distance = (remaining + delta) * delta > 0 ? remaining + delta : delta;
    const target = Math.max(0, y + distance);
    if (target === y) return cancelStep();
    e.preventDefault();
    if (y === 0 && target > 0) workspace.classList.add('scrolled');
    stepFrom = stepY = y;
    stepTo = target;
    // Wheel input can arrive after the current animation timestamp. Advance
    // from the previous frame so another notch never inserts a zero step.
    if (!stepFrame) lastStep = performance.now() - 1000 / 60;
    stepStart = lastStep;
    if (!stepFrame) stepFrame = requestAnimationFrame(advanceStep);
  }
  function syncPageScroll(reset = false) {
    const y = Math.max(0, scrollY);
    if (reset) cancelStep();
    // The camera is fixed. Only crossing a visibility boundary changes the
    // desk's input, iframe or rendering state, even on high-rate trackpads.
    const nextCovered = pinned > 0 ? y >= pinned * 0.96 : y >= (viewport?.height || innerHeight);
    if (!reset && scrolled === y > 0 && covered === nextCovered) return;
    scrolled = y > 0;
    covered = nextCovered;
    const sleepMonitor = covered || (scrolled && embedded && !embedded.hasAttribute('data-live'));
    workspace.classList.toggle('scrolled', scrolled);
    if (embedded && embedded.parentElement === workspace) {
      const inert = stage === 0 || scrolled || !embedded.hasAttribute('data-ready');
      if (embedded.inert !== inert) embedded.inert = inert;
      if (sleepMonitor) setMonitorSleep(true);
      else if (screen && screen.bottom > 0 && (y === 0 || (pinned > 0 && y <= pinned * 0.25)))
        setMonitorSleep(false);
    }
    // CSS owns the pinned distance. It is zero when the browser or user opts out of the transition.
    send('scroll', { scrollY: y, covered });
  }
  addEventListener('scroll', () => syncPageScroll(), { passive: true, signal });
  addEventListener('pageshow', () => syncPageScroll(true), { signal });
  signal.addEventListener('abort', cancelStep, { once: true });
  for (const type of ['pointerdown', 'keydown'])
    addEventListener(type, cancelStep, { capture: true, signal });
  addEventListener('blur', cancelStep, { signal });
  function pointer(e) {
    if ((scrolled && e.type === 'pointermove' && !e.buttons) || tide.contains(e.target)) return;
    if (e.type === 'pointermove' && screen && stage > 0) {
      viewer.expand.classList.toggle(
        'reveal',
        e.clientX >= screen.left &&
          e.clientX <= screen.right &&
          e.clientY >= screen.top &&
          e.clientY <= screen.bottom
      );
    }
    if (!e.isPrimary || e.target.closest('button')) return;
    if (e.type === 'pointerdown' && e.button === 0) e.target.setPointerCapture(e.pointerId);
    const { pointerId, pointerType, button, buttons, isPrimary, clientX, clientY } = e;
    send(e.type, { pointerId, pointerType, button, buttons, isPrimary, clientX, clientY });
  }
  for (const type of [
    'pointerdown',
    'pointermove',
    'pointerup',
    'pointercancel',
    'lostpointercapture'
  ])
    workspace.addEventListener(type, pointer, { signal });
  addEventListener(
    'keydown',
    (e) => {
      if (
        scrollY > 0 ||
        e.isComposing ||
        viewer.dialog.open ||
        document.getElementById('lb').open ||
        e.target.closest('input,textarea,select,[contenteditable],.tx')
      )
        return;
      const { key, code, ctrlKey, metaKey, altKey, repeat } = e;
      if (stage === 2) send('keydown', { code, ctrlKey, metaKey, altKey, repeat });
      if (ctrlKey || altKey || metaKey) return;
      if ((key === ' ' && e.target.closest('button')) || e.target.closest('a,dialog')) return;
      // Like the wheel, these keys scroll the page until the scene can respond.
      if (!ready && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' '].includes(key)) return;
      if (
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'PageUp'].includes(key) ||
        (stage < 2 && ['ArrowDown', 'PageDown', ' '].includes(key))
      ) {
        e.preventDefault();
        clearTimeout(wallpaperTimer);
        if (
          stage > 0 &&
          embedded?.hasAttribute('data-ready') &&
          ['ArrowLeft', 'ArrowRight'].includes(key)
        ) {
          embedded.dispatchEvent(
            new CustomEvent('ilmi-browse', { detail: key === 'ArrowRight' ? 1 : -1 })
          );
        } else send('navigate', { key, repeat });
      } else if (key.toLowerCase() === 'f' && !repeat) send('navigate', { key });
    },
    { signal }
  );
  addEventListener(
    'keyup',
    (e) => {
      if (ready) send('keyup', { code: e.code });
    },
    { signal }
  );
  let wheelTime = -Infinity,
    wheelDirection = 0,
    nativeScroll = false;
  workspace.addEventListener(
    'wheel',
    (e) => {
      // Until the scene can respond, the wheel scrolls the page.
      if (!ready || e.ctrlKey || e.metaKey || !e.deltaY) return;
      if (scrollY > 0 || stepFrame) return softenStep(e);
      const { clientX, clientY, deltaY, deltaMode } = e;
      const now = performance.now(),
        direction = Math.sign(deltaY);
      if (now - wheelTime > 145 || direction !== wheelDirection) {
        nativeScroll =
          stage === 2 &&
          deltaY > 0 &&
          screen &&
          (clientX < screen.left ||
            clientX > screen.right ||
            clientY < screen.top ||
            clientY > screen.bottom);
      }
      wheelTime = now;
      wheelDirection = direction;
      if (nativeScroll) return softenStep(e);
      clearTimeout(wallpaperTimer);
      e.preventDefault();
      send('wheel', { clientX, clientY, deltaY, deltaMode, canvas: e.target === cv });
    },
    { passive: false, signal }
  );
  projects.addEventListener('wheel', softenStep, { passive: false, signal });
}
main().catch((e) => {
  console.error(e);
  root.classList.remove('gl');
  root.classList.add('nogl');
  window.__releaseBootScroll?.();
  announce.textContent = '';
});
