import { BARCODE as barcode, CARD } from './config.js?v=84';
export function enableLite({ state, options, sc, tr, curP, play, viewer, art, cache, lifecycle }) {
  const { workspace, reduce, announce } = options;
  const { changeViewer, drawSlide, openMonitor } = viewer;
  const { drawCard, fc, bc, backRegions } = art;
  const { browseProjects } = cache;
  const { widthPx: CWpx, heightPx: CHpx } = CARD;
  document.documentElement.classList.add('lite');
  const wrapper = document.createElement('div');
  wrapper.className = 'lite-stage';
  const display = document.createElement('button'),
    badge = document.createElement('button');
  display.className = 'display';
  badge.className = 'badge';
  badge.setAttribute('aria-pressed', 'false');
  display.append(sc);
  badge.append(fc, bc);
  wrapper.append(display, badge);
  workspace.append(wrapper);
  options.viewer.bind(changeViewer);
  options.viewer.expand.hidden = false;
  // Keep the two controls separate for keyboard navigation.
  const expand = options.viewer.expand;
  const parent = expand.parentNode,
    next = expand.nextSibling;
  wrapper.append(expand);
  const paint = () => {
    state.dark = document.documentElement.dataset.theme === 'dark';
    display.setAttribute('aria-label', tr('Buka iLmi', 'Open iLmi'));
    badge.setAttribute('aria-label', tr('Kontak', 'Contact'));
    drawCard(curP());
    drawSlide(curP());
  };
  function hit(event, regions, w, h) {
    const r = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - r.left) * w) / r.width,
      y = ((event.clientY - r.top) * h) / r.height;
    return regions.find((a) => x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1);
  }
  display.onclick = () => {
    play('click');
    openMonitor();
  };
  let lastWheel = -Infinity;
  display.onwheel = (e) => {
    if (!e.deltaY || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (performance.now() - lastWheel > 185) browseProjects(Math.sign(e.deltaY));
    lastWheel = performance.now();
  };
  let startX = null,
    moved = false;
  badge.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    startX = e.clientX;
    moved = false;
    badge.setPointerCapture(e.pointerId);
  };
  badge.onpointermove = (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 6) moved = true;
    if (moved) badge.style.transform = 'rotate(' + Math.max(-21, Math.min(21, -dx / 16)) + 'deg)';
  };
  badge.onlostpointercapture = () => {
    startX = null;
    badge.style.transform = '';
  };
  badge.onclick = (e) => {
    if (moved && e.detail) return;
    const flipped = badge.getAttribute('aria-pressed') === 'true';
    if (!flipped && hit(e, [barcode], CWpx, CHpx)) {
      options.saveContact();
      return;
    }
    const r = flipped && hit(e, backRegions, CWpx, CHpx);
    if (r) {
      r.link.click();
      return;
    }
    play('card');
    badge.setAttribute('aria-pressed', String(!flipped));
  };
  if (!reduce)
    badge.animate(
      [
        { transform: 'rotate(-4deg)' },
        { transform: 'rotate(2deg)' },
        { transform: 'rotate(0deg)' }
      ],
      { duration: 1250, easing: 'ease-out' }
    );
  paint();
  addEventListener('themechange', paint);
  addEventListener('portfolio-language', paint);
  announce.textContent = tr('Kartu dan monitor interaktif', 'Interactive card and monitor');
  lifecycle.onDispose(() => {
    removeEventListener('themechange', paint);
    removeEventListener('portfolio-language', paint);
    if (parent) parent.insertBefore(expand, next);
    expand.hidden = true;
    wrapper.remove();
    document.documentElement.classList.remove('lite');
  });
  return { dispose: lifecycle.dispose };
}
