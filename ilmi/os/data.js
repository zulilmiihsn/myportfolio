import { PORTRAIT, parentDoc, t, title } from './session.js';

// Computed once per page section. A language switch reuses it instead of forcing a style pass.
const brands = new WeakMap();
function brandColor(section) {
  if (!brands.has(section))
    brands.set(
      section,
      parentDoc.defaultView.getComputedStyle(section).getPropertyValue('--brand').trim()
    );
  return brands.get(section);
}

// A preview is named relative to assets/. This page already lives in ilmi/.
const previewPath = (file = '') =>
  file.startsWith('../ilmi/') ? file.slice('../ilmi/'.length) : '../assets/' + file;

const text = (node, selector) => node.querySelector(selector)?.textContent ?? '';

// Photos and Design are small file trees. Entry 0 is the root and `parent` points at a folder.
export function readImage(button, parent) {
  if (!button) return null;
  return {
    parent,
    name: button.dataset.cap,
    image: '../' + button.dataset.src,
    alt: button.querySelector('img')?.alt ?? ''
  };
}

export function readPortfolio() {
  const projects = [...parentDoc.querySelectorAll('#projects details')].map((item, index) => {
    const link = item.querySelector('.detail a[href^="https://"]');
    return {
      index,
      folder: item.dataset.folder || 'production',
      place: item.dataset.place,
      album: item.dataset.album,
      repo: link?.hostname === 'github.com',
      name: text(item, 'strong'),
      year: text(item, 'time'),
      kind: text(item, '.kind'),
      description: text(item, '.detail p'),
      story: [...item.querySelectorAll('.detail p:not(.stack):not(:has(a))')]
        .slice(1)
        .map((p) => p.textContent),
      url: link?.href,
      stack: text(item, '.stack'),
      image: previewPath(item.dataset.preview)
    };
  });
  const photos = [
    { name: title('photos') },
    readImage(parentDoc.querySelector('.contact .lbopen'), 0),
    {
      parent: 0,
      name: t('Jas almamater UB', 'Universitas Brawijaya blazer'),
      image: PORTRAIT,
      alt: t(
        'Ilmi menunjuk lambang Universitas Brawijaya di jasnya',
        'Ilmi pointing to the Universitas Brawijaya crest on his blazer'
      )
    }
  ].filter(Boolean);
  const design = [{ name: title('design') }];
  for (const section of parentDoc.querySelectorAll('.print')) {
    const logo = section.querySelector('.range img');
    if (!logo) continue;
    let parent = design.findIndex((p) => p.name === logo.alt);
    // Two page sections can belong to one brand. The first one gives the folder its look.
    if (parent < 0)
      parent =
        design.push({
          parent: 0,
          name: logo.alt,
          color: brandColor(section),
          logo: '../' + logo.getAttribute('src')
        }) - 1;
    for (const button of section.querySelectorAll('.lbopen'))
      design.push(readImage(button, parent));
  }
  const links = parentDoc.querySelectorAll('#contacts a');
  // Email, LinkedIn, GitHub. Readers index them, so there are always three.
  const contacts = [0, 1, 2].map((i) => ({
    label: links[i]?.textContent.trim() ?? '',
    href: links[i]?.href ?? ''
  }));
  const sites = projects.filter((p) => p.url).map((p) => ({ ...p, project: p.index }));
  sites.splice(1, 0, {
    name: 'Zatiaras Juice',
    url: 'https://katalog-zatiaras-juice.vercel.app/',
    image: 'media/zatiaras-juice.webp',
    description: t(
      'Katalog foto produk Zatiaras Juice. Lihat minuman yang dijual di gerai keluarga saya.',
      'The Zatiaras Juice product photo catalog, featuring the drinks sold at my family’s outlets.'
    ),
    project: projects.find((p) => p.album === 'Zatiaras Juice')?.index
  });
  return { projects, photos, design, contacts, sites };
}
