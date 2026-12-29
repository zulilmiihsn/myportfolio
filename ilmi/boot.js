// Loads the desktop and reports a failed load to the host page without inline script (CSP).
import('./desktop.js?v=609c72b238').catch(() => {
  const target = window.frameElement?.id === 'monitor-os' ? window.frameElement : window.parent;
  target.dispatchEvent(new Event('ilmi-error'));
});
