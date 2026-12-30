import { paintCardFaces, prepareLinkedInQR } from './card.js?v=85';
import { CARD, createBackRegions, PALETTE as PAL } from './config.js?v=85';
export function createCardArt({ state, options, software, lite, surface, tr, lifecycle, curP }) {
  const { contacts, viewport } = options;
  const [mail, li] = contacts;
  const { widthPx: CWpx, heightPx: CHpx } = CARD;
  // Keep enough source pixels for the close-up without caching eight oversized faces.
  const CK = viewport ? Math.min(2, Math.max(1, Math.ceil(viewport.pixelHeight / 600) / 2)) : 2;
  const fc = surface();
  fc.width = CWpx * CK;
  fc.height = CHpx * CK;
  const fg = fc.getContext('2d');
  const bc = surface();
  bc.width = CWpx * CK;
  bc.height = CHpx * CK;
  const bg = bc.getContext('2d');
  const backRegions = createBackRegions(contacts);
  // The LinkedIn address is the same across languages and lighting conditions.
  let linkedInQR;
  function prepareQR(qr) {
    linkedInQR = prepareLinkedInQR(qr, li.href);
  }
  const cardVariants = new Map();
  let fTex, bTex, front, back, artworkTexture;
  function connect(faces) {
    ({ fTex, bTex, front, back, artworkTexture } = faces);
  }
  // The two front prints are shared between languages. Keep one GPU texture
  // per prepared bitmap so switching back does not upload it a second time.
  const prints = new WeakMap();
  function printTexture(bitmap) {
    if (!prints.has(bitmap)) prints.set(bitmap, artworkTexture(bitmap));
    return prints.get(bitmap);
  }
  function paintCard(fg, bg, { palette, dark, tr }, backOnly = false) {
    paintCardFaces({
      fg,
      bg,
      palette,
      dark,
      cardScale: CK,
      portrait: state.portrait,
      linkedInQR,
      mail,
      linkedIn: li,
      backRegions,
      tr,
      software,
      lite,
      backOnly
    });
  }
  function drawCard(p) {
    const cached = cardVariants.get(options.lang + ':' + (state.dark ? 'dark' : 'light'));
    if (cached) {
      if (state.paint) {
        state.paint.card(cached);
        return;
      }
      // Upload the prepared faces directly, without re-rasterizing both canvases.
      front.material.map = printTexture(cached.front);
      back.material.map = printTexture(cached.back);
      return;
    }
    paintCard(fg, bg, { palette: p, dark: state.dark, tr });
    if (front) {
      front.material.map = fTex;
      back.material.map = bTex;
      fTex.needsUpdate = bTex.needsUpdate = true;
    }
    state.paint?.card({ front: fc, back: bc });
    state.paint?.invalidate(fc, bc);
  }
  async function bakeCardVariant(language, mode) {
    const key = language + ':' + mode;
    if (cardVariants.has(key)) return;
    if (lifecycle.disposed) return;
    const shared = cardVariants.get((language === 'id' ? 'en' : 'id') + ':' + mode)?.front;
    const scratch = () => {
      const canvas = surface();
      canvas.width = CWpx * CK;
      canvas.height = CHpx * CK;
      return canvas;
    };
    const face = shared ? null : scratch(),
      reverse = scratch();
    paintCard(
      face?.getContext('2d'),
      reverse.getContext('2d'),
      { palette: PAL[mode], dark: mode === 'dark', tr: (id, en) => (language === 'en' ? en : id) },
      !!shared
    );
    const bitmapOptions = software ? {} : { imageOrientation: 'flipY' };
    const bake = (canvas) => createImageBitmap(canvas, bitmapOptions).then(lifecycle.own);
    try {
      const [frontBmp, backBmp] = await Promise.all([shared || bake(face), bake(reverse)]);
      if (!lifecycle.disposed) cardVariants.set(key, { front: frontBmp, back: backBmp });
    } catch {
      // Leave canvas intact so drawCard can repaint on demand.
    }
  }
  async function prepareCardThemes() {
    await bakeCardVariant(options.lang, state.dark ? 'dark' : 'light');
    if (!lifecycle.disposed) drawCard(curP());
  }
  const remaining = ['id', 'en'].flatMap((lang) => ['light', 'dark'].map((mode) => [lang, mode]));
  let baking = false;
  async function prepareNextCard() {
    if (!remaining.length || baking || lifecycle.disposed) return false;
    while (remaining.length) {
      const [lang, mode] = remaining.shift();
      if (cardVariants.has(lang + ':' + mode)) continue;
      baking = true;
      try {
        await bakeCardVariant(lang, mode);
      } finally {
        baking = false;
      }
      break;
    }
    if (lifecycle.disposed) return false;
    if (remaining.length && cardVariants.size < 4) return true;
    if (cardVariants.size === 4) {
      remaining.length = 0;
      drawCard(curP());
      // Only release the backing canvases once all four variants are baked.
      if (front && back && front.material.map !== fTex && back.material.map !== bTex) {
        lifecycle.release(fTex);
        lifecycle.release(bTex);
      }
      fc.width = bc.width = 1;
    }
  }
  return {
    fc,
    bc,
    prepareQR,
    drawCard,
    connect,
    prepareCardThemes,
    prepareNextCard,
    cardVariants,
    printTexture,
    backRegions
  };
}
