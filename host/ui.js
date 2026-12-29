export function setupUI() {
  const $ = (i) => document.getElementById(i);
  const root = document.documentElement;
  const tb = $('theme');
  const lamp = $('lamp');
  function label() {
    const d = root.getAttribute('data-theme') === 'dark';
    tb.textContent = en() ? 'Dark mode' : 'Mode gelap';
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
        img.src = b.dataset.src;
        await img.decode().catch(() => {});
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
  const copies = Array.from(document.querySelectorAll('[data-en]'), (el) => {
    const node = Array.from(el.childNodes).find((child) => child instanceof Text);
    return { el, node, original: node?.data ?? '' };
  });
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
    for (const copy of copies) {
      const { el, original } = copy;
      const value = en() ? el.dataset.en : original;
      copy.node ??= el.insertBefore(document.createTextNode(''), el.firstChild);
      if (copy.node.data !== value) copy.node.data = value;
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
    label();
  }
  function switchLanguage(direction = 0) {
    root.lang = en() ? 'id' : 'en';
    try {
      localStorage.setItem('zi-lang', root.lang);
    } catch {}
    renderLanguage();
    $('announcement').textContent = en() ? 'English' : 'Bahasa Indonesia';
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
    if (!dragged) {
      try {
        globe.setPointerCapture(e.pointerId);
      } catch {}
    }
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
  const caption = $('lbcap');
  li.onerror = () => {
    li.hidden = true;
    caption.textContent = en() ? 'Image unavailable' : 'Gambar tidak tersedia';
  };
  function openLB(src, cap, alt) {
    li.alt = alt;
    li.hidden = false;
    caption.textContent = cap;
    li.src = src;
    if (lb.showModal) lb.showModal();
  }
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
      openLB(b.dataset.src, b.dataset.cap, image.alt);
    });
  });
  $('lbclose').addEventListener('click', () => {
    lb.close();
  });
  lb.addEventListener('click', (e) => {
    if (e.target.classList.contains('lb-sc')) lb.close();
  });
}

// Follow the pointer only while a project title is being inspected.
export function setupPreviews() {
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
  const updateInline = [];
  for (const row of document.querySelectorAll('#projects details[data-preview]:not(.feature)')) {
    const title = row.querySelector('summary'),
      preview = row.dataset.preview;
    // iLmi's project data also supports this legacy marker for its own assets.
    const src = preview.startsWith('../ilmi/') ? preview.slice(3) : 'assets/' + preview;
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
    updateInline.push(showInline);
  }
  addEventListener('scroll', hide, { passive: true });
  addEventListener('blur', hide);
  inline.addEventListener('change', () => {
    hide();
    for (const update of updateInline) update();
  });
}
