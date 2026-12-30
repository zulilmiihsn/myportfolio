// Loads the desktop and reports a failed load to the host page without inline script (CSP).
import('./desktop.js?v=72c46d7acf').catch(() => {
  const target = window.frameElement?.id === 'monitor-os' ? window.frameElement : window.parent;
  target.dispatchEvent(new Event('ilmi-error'));
});
