import { desktopURL } from './monitor-bridge.js?v=82';

export function setupShowcase({ contacts, root, reduce }) {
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
    monitorTransform,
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
      monitorTransform = live.style.transform;
      dialog.moveBefore(live, null);
      live.style.removeProperty('transform');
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
    const frame = desktop;
    frame.onerror = () => {
      if (desktop === frame) failed();
    };
    frame.onload = () => {
      if (desktop === frame && !frame.contentDocument?.getElementById('os')) failed();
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
  function ready() {
    if (dialog.dataset.os !== 'loading') return;
    clearTimeout(timeout);
    dialog.dataset.os = 'ready';
    desktop.focus();
  }
  // iLmi dispatches these on the parent window using its own iframe realm.
  // Match that realm so an embedded or retired desktop cannot drive this dialog.
  for (const [type, handle] of Object.entries({
    'ilmi-ready': ready,
    'ilmi-slides': showSlides,
    'ilmi-error': failed,
    'ilmi-exit': leave
  })) {
    addEventListener(type, (event) => {
      const FrameEvent = desktop?.contentDocument?.defaultView?.Event;
      if (
        dialog.open &&
        dialog.hasAttribute('data-os') &&
        FrameEvent &&
        event instanceof FrameEvent
      )
        handle();
    });
  }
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
    const parent = expand.parentElement;
    if (desktop?.id === 'monitor-os' && desktop.isConnected && parent?.moveBefore) {
      desktop.hidden = false;
      desktop.inert = false;
      desktop.style.transform = monitorTransform;
      parent.moveBefore(desktop, expand);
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
