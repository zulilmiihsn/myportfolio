// Loads the assets the on-page renderers need.

export function loadImg(src) {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });
}
export function loadQR() {
  return new Promise((res) => {
    if (window.qrcode) return res(window.qrcode);
    const s = document.createElement('script');
    s.src = 'assets/vendor/qrcode.js';
    const finish = (value) => {
      clearTimeout(timer);
      s.onload = s.onerror = null;
      res(value);
    };
    const timer = setTimeout(() => finish(window.qrcode || null), 3500);
    s.onload = () => finish(window.qrcode || null);
    s.onerror = () => finish(null);
    document.head.appendChild(s);
  });
}

let loadingStudio;
// A failed script load is forgotten so the next caller can retry.
export function loadStudio(studioURL) {
  if (loadingStudio) return loadingStudio;
  const script = document.createElement('script');
  script.src = studioURL;
  const loaded = new Promise((resolve, reject) => {
    script.onload = resolve;
    script.onerror = reject;
  });
  const scriptReady = loaded.catch((error) => {
    script.remove();
    loadingStudio = null;
    throw error;
  });
  document.head.append(script);
  const fonts = new Promise((resolve) => {
    const timeout = setTimeout(resolve, 2500);
    document.fonts.ready.then(resolve, resolve).finally(() => clearTimeout(timeout));
  });
  loadingStudio = Promise.all([loadQR(), scriptReady, fonts]);
  return loadingStudio;
}
