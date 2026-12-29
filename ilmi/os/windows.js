import { useWindowsStore } from '@/stores/windows';
import { detectDevice } from '@/utils/deviceDetection';
import { apps, onMonitor, title } from './session.js';

export const store = useWindowsStore;

export const compact = () =>
  !onMonitor() &&
  // detectDevice() also reports iPad-width screens as iOS. Those keep the desktop.
  ((detectDevice().platform === 'ios' && innerWidth < 768) ||
    innerWidth < 740 ||
    innerHeight < 480);

export function windowBounds(id, order) {
  const embedded = onMonitor();
  const mainPanel = embedded && (id === 'about' || id === 'finder');
  if (embedded && id === 'design') return { width: 1200, height: 706, x: 236, y: 76 };
  const width = embedded
    ? Math.min(1064, Math.round(apps[id].width * 1.55))
    : Math.min(apps[id].width, innerWidth - 40);
  const height = embedded ? (mainPanel ? 545 : 636) : Math.min(apps[id].height, innerHeight - 148);
  const shift = mainPanel ? 0 : (order % 4) * 18;
  return {
    width,
    height,
    x: embedded
      ? 300 + (1064 - width) / 2 + shift
      : Math.min(innerWidth - width - 16, Math.round((innerWidth - width) / 2) + shift),
    y: embedded
      ? mainPanel
        ? 147
        : 87 + shift
      : Math.min(
          innerHeight - height - 98,
          Math.max(36, Math.round((innerHeight - height - 62) / 2) + shift)
        )
  };
}

export function launch(id) {
  const state = store.getState();
  const existing = state.windows.find((w) => w.appId === id);
  if (existing) {
    if (existing.isMinimized) state.updateWindow(existing.id, { isMinimized: false });
    state.focusWindow(existing.id);
    return;
  }
  const icon = document.querySelector('[data-app-id="' + id + '"]');
  const source = icon?.getBoundingClientRect();
  state.openWindow({
    appId: id,
    title: title(id),
    ...windowBounds(id, state.windows.length),
    isMaximized: false,
    isMinimized: false,
    originRect: source
      ? { x: source.x, y: source.y, width: source.width, height: source.height }
      : undefined
  });
}

export function fitWindows(reset = false) {
  // One store update, so every window moves in the same render.
  store.setState((state) => ({
    windows: state.windows.map((w, i) => {
      if (reset && !w.isMaximized) return { ...w, ...windowBounds(w.appId, i) };
      const width = Math.min(w.width, innerWidth - 32),
        height = Math.min(w.height, innerHeight - 132);
      return {
        ...w,
        width,
        height,
        x: Math.max(0, Math.min(w.x, innerWidth - width)),
        y: Math.max(28, Math.min(w.y, innerHeight - height - 92))
      };
    })
  }));
}
