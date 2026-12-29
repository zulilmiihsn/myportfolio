import { parentDoc, t, title } from './session.js';

// Photos and Design are small file trees. Entry 0 is the root and `parent` points at a folder.
export function readImage(button, parent) {
  return {
    parent,
    name: button.dataset.cap,
    image: '../' + button.dataset.src,
    alt: button.querySelector('img').alt
  };
}

export function readPortfolio() {
  const projects = [...parentDoc.querySelectorAll('#projects details')].map((item, index) => ({
    index,
    folder: item.dataset.folder || 'production',
    place: item.dataset.place,
    album: item.dataset.album,
    repo: item.querySelector('.detail a')?.hostname === 'github.com',
    name: item.querySelector('strong').textContent,
    year: item.querySelector('time').textContent,
    kind: item.querySelector('.kind').textContent,
    description: item.querySelector('.detail p').textContent,
    story: [...item.querySelectorAll('.detail p:not(.stack):not(:has(a))')]
      .slice(1)
      .map((p) => p.textContent),
    url: item.querySelector('.detail a[href^="https://"]')?.href,
    stack: item.querySelector('.stack').textContent,
    image: '../assets/' + item.dataset.preview
  }));
  const photos = [
    { name: title('photos') },
    readImage(parentDoc.querySelector('.contact .lbopen'), 0),
    {
      parent: 0,
      name: t('Jas almamater UB', 'Universitas Brawijaya blazer'),
      image: '../assets/ilmi-ub.webp',
      alt: t(
        'Ilmi menunjuk lambang Universitas Brawijaya di jasnya',
        'Ilmi pointing to the Universitas Brawijaya crest on his blazer'
      )
    }
  ];
  const design = [{ name: title('design') }];
  for (const section of parentDoc.querySelectorAll('.print')) {
    const logo = section.querySelector('.range img');
    let parent = design.findIndex((p) => p.name === logo.alt);
    // Two page sections can belong to one brand. The first one gives the folder its look.
    if (parent < 0)
      parent =
        design.push({
          parent: 0,
          name: logo.alt,
          color: parentDoc.defaultView.getComputedStyle(section).getPropertyValue('--brand').trim(),
          logo: '../' + logo.getAttribute('src')
        }) - 1;
    for (const button of section.querySelectorAll('.lbopen'))
      design.push(readImage(button, parent));
  }
  const contacts = [...parentDoc.querySelectorAll('#contacts a')]
    .slice(0, 3)
    .map((a) => ({ label: a.textContent.trim(), href: a.href }));
  const sites = projects.filter((p) => p.url).map((p) => ({ ...p, project: p.index }));
  sites.splice(1, 0, {
    name: 'Zatiaras Juice',
    url: 'https://katalog-zatiaras-juice.vercel.app/',
    image: 'media/zatiaras-juice.webp',
    description: t(
      'Katalog foto produk Zatiaras Juice. Lihat minuman yang dijual di gerai keluarga saya.',
      'The Zatiaras Juice product photo catalog, featuring the drinks sold at my family’s outlets.'
    ),
    project: projects.find((p) => p.album === 'Zatiaras Juice').index
  });
  return { projects, photos, design, contacts, sites };
}
