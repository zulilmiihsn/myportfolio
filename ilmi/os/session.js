import { createContext, useContext } from 'react';

export const PORTRAIT = '../assets/ilmi-ub.webp';

const app = (id, en, icon, width, height) => ({ id, en, icon, width, height });

// `id` is the Indonesian label, `en` the English one.
export const apps = {
  finder: app('Finder', 'Finder', 'media/Finder.webp', 920, 640),
  about: app('Tentang saya', 'About Me', PORTRAIT, 784, 474),
  safari: app('Safari', 'Safari', 'media/Safari.webp', 960, 640),
  maps: app('Peta', 'Maps', 'media/Maps.webp', 880, 560),
  photos: app('Foto', 'Photos', 'media/Gallery.webp', 760, 570),
  design: app('Desain', 'Design', 'media/Finder.webp', 920, 600),
  notes: app('Catatan', 'Notes', 'media/Note.webp', 780, 520),
  terminal: app('Terminal', 'Terminal', 'media/Terminal.webp', 650, 410),
  preview: app('Pratinjau CV', 'Preview CV', null, 760, 660),
  contacts: app('Kontak', 'Contacts', 'media/Contacts.webp', 480, 426),
  mail: app('Mail', 'Mail', 'media/Mail.webp', 630, 440),
  settings: app('Pengaturan', 'Settings', 'media/Settings.webp', 680, 470)
};

export const ids = Object.keys(apps);
export const session = createContext(null);
export const usePortfolio = () => useContext(session);
export const name = 'Zul Ilmi Ihsan';
export const roles = ['Product Engineer', 'Forward Deployed Engineer'];
export const role = roles.join(' & ');
export const sideRole = 'Graphic Designer';
export const wallpapers = { mahakam: 'Mahakam', 'macos-tahoe': 'Tahoe', 'ios-26-halo': 'Halo' };
// A cross-origin embedder throws on access. null lets the entry point redirect cleanly.
function sameOrigin(read) {
  try {
    return read();
  } catch {
    return null;
  }
}
export const host = window.parent;
export const parentDoc = sameOrigin(() => host.document);
export const frame = sameOrigin(() => window.frameElement);
export const onMonitor = () => frame?.parentElement?.id === 'workspace';

document.documentElement.classList.toggle('embedded', onMonitor());

export const language = () => parentDoc?.documentElement.lang === 'en';
export const t = (id, en) => (language() ? en : id);
export const title = (id) => t(apps[id].id, apps[id].en);

export function subscribeTheme(update) {
  host.addEventListener('themechange', update);
  return () => host.removeEventListener('themechange', update);
}

export const isDark = () => parentDoc?.documentElement.dataset.theme === 'dark';
export const currentLanguage = () => parentDoc?.documentElement.lang ?? 'id';
