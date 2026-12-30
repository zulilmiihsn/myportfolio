import { useEffect, useRef } from 'react';
import { frame } from './session.js';
import { store } from './windows.js';

// The desktop window manager handles mouse drags. A touch uses the same window coordinates.
export function dragHeader(e, embedded) {
  if (e.pointerType === 'mouse' || !e.isPrimary || !(e.target instanceof Element)) return;
  const header = e.target.closest('.window-header');
  const panel = header?.closest('.fixed');
  if (!panel || e.target.closest('button,a')) return;
  // Window renders no id. Its z-index is unique, so it identifies the touched panel.
  const win = store.getState().windows.find((w) => String(w.zIndex) === panel.style.zIndex);
  if (!win || win.isMaximized) return;
  store.getState().focusWindow(win.id);
  // Capture throws if the pointer is already gone; the drag then simply never moves.
  try {
    header.setPointerCapture(e.pointerId);
  } catch {}
  // The monitor bezel insets the desk; full screen only reserves the menu bar and Dock.
  const [left, top, bottom] = embedded ? [104, 43, 110] : [0, 32, 96];
  let raf = 0;
  let next;
  const flush = () => {
    raf = 0;
    store.getState().updateWindow(win.id, next);
  };
  const move = (event) => {
    if (event.pointerId !== e.pointerId) return;
    next = {
      x: Math.max(left, Math.min(innerWidth - win.width, win.x + event.clientX - e.clientX)),
      y: Math.max(top, Math.min(innerHeight - bottom, win.y + event.clientY - e.clientY))
    };
    raf ||= requestAnimationFrame(flush);
  };
  header.addEventListener('pointermove', move);
  header.addEventListener(
    'lostpointercapture',
    () => {
      header.removeEventListener('pointermove', move);
      // Keep the last position when the finger lifts before the next frame.
      if (raf) {
        cancelAnimationFrame(raf);
        flush();
      }
    },
    { once: true }
  );
}

// On the desk, a wheel step, swipe or arrow key moves between About and the projects in Finder.
export function useMonitorInput({ embedded, mobile, app, index, count, paused, open }) {
  const scrollGesture = useRef({ last: -Infinity });
  // Touch dragging works on the desk and on the full-screen desktop.
  useEffect(() => {
    if (mobile) return;
    const press = (e) => dragHeader(e, embedded);
    window.addEventListener('pointerdown', press);
    return () => window.removeEventListener('pointerdown', press);
  }, [mobile, embedded]);
  useEffect(() => {
    if (!embedded) return;
    frame.dataset.app = app || 'about';
    frame.dispatchEvent(
      new CustomEvent('ilmi-light', {
        detail: app === 'finder' ? index : -1
      })
    );
    if (app === 'finder') frame.dataset.project = String(index);
    else delete frame.dataset.project;
    function browse(delta) {
      // Only About and Finder page through projects. Any other app keeps its own arrow keys.
      if (app && app !== 'about' && app !== 'finder') return;
      const current = app === 'finder' ? index : -1;
      const next = Math.min(count - 1, Math.max(-1, current + delta));
      if (next === current) return;
      if (next < 0) open('about');
      else open('finder', next);
    }
    function step(event) {
      if (!paused) browse(event.detail);
    }
    function wheel(e) {
      if (e.ctrlKey || e.metaKey || !e.deltaY || paused || !(e.target instanceof Element)) return;
      const scroll = e.target.closest('.scroll');
      if (scroll && scroll.scrollHeight > scroll.clientHeight + 1) return;
      e.preventDefault();
      if (e.target.closest('.window-content') && !e.target.closest('.about-app,.finder-app'))
        return;
      const g = scrollGesture.current,
        sign = Math.sign(e.deltaY),
        now = performance.now();
      if (now - g.last > 145 || sign !== g.sign) {
        g.total = 0;
        g.consumed = false;
      }
      g.last = now;
      g.sign = sign;
      g.total +=
        Math.abs(e.deltaY) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      if (!g.consumed && g.total >= 36) {
        g.consumed = true;
        browse(sign);
      }
    }
    let startY;
    function touchStart(e) {
      startY =
        e.touches.length === 1 &&
        !paused &&
        e.target instanceof Element &&
        e.target.closest('.about-app,.finder-app')
          ? e.touches[0].clientY
          : null;
    }
    function touchEnd(e) {
      if (startY == null) return;
      const distance = startY - e.changedTouches[0].clientY;
      if (Math.abs(distance) > 75) browse(Math.sign(distance));
      startY = null;
    }
    frame.addEventListener('ilmi-browse', step);
    window.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('touchstart', touchStart, { passive: true });
    window.addEventListener('touchend', touchEnd);
    return () => {
      frame.removeEventListener('ilmi-browse', step);
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('touchstart', touchStart);
      window.removeEventListener('touchend', touchEnd);
    };
  }, [app, index, count, paused, embedded, open]);
}
