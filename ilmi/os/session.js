import { createContext, useContext } from 'react';

export const apps = {
  finder: ['Finder', 'Finder', 'media/Finder.webp', 920, 640],
  about: ['Tentang saya', 'About Me', '../assets/ilmi-ub.webp', 784, 474],
  safari: ['Safari', 'Safari', 'media/Safari.webp', 960, 640],
  maps: ['Peta', 'Maps', 'media/Maps.webp', 880, 560],
  photos: ['Foto', 'Photos', 'media/Gallery.webp', 760, 570],
  design: ['Desain', 'Design', 'media/Finder.webp', 920, 600],
  notes: ['Catatan', 'Notes', 'media/Note.webp', 780, 520],
  terminal: ['Terminal', 'Terminal', 'media/Terminal.webp', 650, 410],
  preview: ['Pratinjau CV', 'Preview CV', null, 760, 660],
  contacts: ['Kontak', 'Contacts', 'media/Contacts.webp', 480, 426],
  mail: ['Mail', 'Mail', 'media/Mail.webp', 630, 440],
  settings: ['Pengaturan', 'Settings', 'media/Settings.webp', 680, 470]
};

export const ids = Object.keys(apps);
export const session = createContext(null);
export const usePortfolio = () => useContext(session);
export const name = 'Zul Ilmi Ihsan';
export const roles = ['Product Engineer', 'Forward Deployed Engineer'];
export const role = roles.join(' & ');
export const sideRole = 'Graphic Designer';
export const wallpapers = { mahakam: 'Mahakam', 'macos-tahoe': 'Tahoe', 'ios-26-halo': 'Halo' };
export const host = window.parent;
export const parentDoc = host.document;
export const frame = window.frameElement;
export const onMonitor = () => frame?.parentElement?.id === 'workspace';

document.documentElement.classList.toggle('embedded', onMonitor());

export const language = () => parentDoc.documentElement.lang === 'en';
export const t = (id, en) => (language() ? en : id);
export const title = (id) => t(...apps[id]);

export function subscribeTheme(update) {
  host.addEventListener('themechange', update);
  return () => host.removeEventListener('themechange', update);
}

export const isDark = () => parentDoc.documentElement.dataset.theme === 'dark';
export const currentLanguage = () => parentDoc.documentElement.lang;
