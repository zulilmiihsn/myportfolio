import { useEffect, useRef } from 'react';
import { frame } from './session.js';
import { store } from './windows.js';

// The desktop window manager handles mouse drags. A touch uses the same window coordinates.
export function dragHeader(e) {
  if (e.pointerType === 'mouse' || !e.isPrimary || e.target.closest('button,a')) return;
  const header = e.target.closest('.window-header');
  if (!header) return;
  const panel = header.closest('.fixed');
  const win = store.getState().windows.find((w) => w.isFocused);
  if (
    !win ||
    win.isMaximized ||
    panel.querySelector('.window-content').classList.contains('pointer-events-none')
  )
    return;
  header.setPointerCapture(e.pointerId);
  const move = (event) => {
    if (event.pointerId !== e.pointerId) return;
    const x = Math.max(104, Math.min(innerWidth - win.width, win.x + event.clientX - e.clientX));
    const y = Math.max(43, Math.min(innerHeight - 110, win.y + event.clientY - e.clientY));
    store.getState().updateWindow(win.id, { x, y });
  };
  header.addEventListener('pointermove', move);
  header.addEventListener(
    'lostpointercapture',
    () => header.removeEventListener('pointermove', move),
    { once: true }
  );
}

// On the desk, a wheel step, swipe or arrow key moves between About and the projects in Finder.
export function useMonitorInput({ embedded, app, index, count, paused, open }) {
  const scrollGesture = useRef({ last: -Infinity });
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
      if (e.ctrlKey || e.metaKey || !e.deltaY || paused) return;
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
        e.touches.length === 1 && !paused && e.target.closest('.about-app,.finder-app')
          ? e.touches[0].clientY
          : null;
    }
    function touchEnd(e) {
      if (startY == null) return;
      const distance = startY - e.changedTouches[0].clientY;
      if (Math.abs(distance) > 75) browse(Math.sign(distance));
      startY = null;
    }
    window.addEventListener('pointerdown', dragHeader);
    frame.addEventListener('ilmi-browse', step);
    window.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('touchstart', touchStart, { passive: true });
    window.addEventListener('touchend', touchEnd);
    return () => {
      frame.removeEventListener('ilmi-browse', step);
      window.removeEventListener('pointerdown', dragHeader);
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('touchstart', touchStart);
      window.removeEventListener('touchend', touchEnd);
    };
  }, [app, index, paused, embedded]);
}
