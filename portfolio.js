import { setupAudio } from './host/audio.js?v=85';
import { startRenderer } from './host/renderer-host.js?v=85';
import { setupShowcase } from './host/showcase.js?v=85';
import { setupPreviews, setupUI } from './host/ui.js?v=85';

async function main() {
  const root = document.documentElement;
  const workspace = document.getElementById('workspace');
  const projects = document.getElementById('projects');
  const announce = document.getElementById('announcement');
  const contacts = Array.from(document.querySelectorAll('#contacts a')).slice(0, 3);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = matchMedia('(pointer:coarse)').matches;
  if (root.lang === 'en') announce.textContent = 'Loading';

  try {
    setupUI();
    setupPreviews();
    const audio = setupAudio(root);
    const viewer = setupShowcase({ contacts, root, reduce });
    await startRenderer({
      root,
      workspace,
      projects,
      announce,
      contacts,
      reduce,
      touch,
      audio,
      viewer
    });
  } catch (error) {
    console.error(error);
    root.classList.remove('gl');
    root.classList.add('nogl');
    document.getElementById('opening')?.remove();
    window.__releaseBootScroll?.();
    announce.textContent = '';
  }
}

main();
