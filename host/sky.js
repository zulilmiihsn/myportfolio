// A local clock is sufficient for the window light. The lamp remains manual.
export function windowLight(root) {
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

export function watchLight(root, signal, onLight) {
  function refresh() {
    if (!document.hidden) onLight(windowLight(root));
  }
  const clock = setInterval(refresh, 300000);
  signal.addEventListener('abort', () => clearInterval(clock), { once: true });
  document.addEventListener('visibilitychange', refresh, { signal });
}
