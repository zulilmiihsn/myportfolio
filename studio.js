// The worker owns rendering and physics. The page retains native input, audio and navigation.
// The same artwork routines also run in the document for the WebGL fallback.
async function startStudio(options) {
  const { createLifecycle } = await import('./studio/lifecycle.js?v=85');
  const lifecycle = createLifecycle();
  let renderer;
  try {
    const { canvas: cv, qr } = options;
    const send =
      options.send ||
      ((type, data) => self.postMessage({ type, data }, data?.image ? [data.image] : []));
    const play = cv ? (kind) => send('audio', kind) : options.play;
    const { announce } = options;
    const english = () => (cv ? options.lang === 'en' : document.documentElement.lang === 'en');
    const tr = (id, en) => (english() ? en : id);
    const inWorker = typeof document === 'undefined';
    const loadImg = async (src, bitmapOptions) => {
      try {
        const response = await fetch(src);
        if (!response.ok) return null;
        return lifecycle.own(await createImageBitmap(await response.blob(), bitmapOptions));
      } catch {
        return null;
      }
    };
    const lite = !cv;
    const { software = false } = options;
    const surface = () => {
      if (!inWorker) return document.createElement('canvas');
      const canvas = new OffscreenCanvas(1, 1);
      // Prints are painted once and uploaded. Painting them on the CPU keeps them out of the
      // GPU queue that also has to present the page while the scene loads.
      if (!software) canvas.getContext('2d', { willReadFrequently: true });
      return canvas;
    };
    // Shares of a typical start: downloads, scene setup, then one step per prepared material.
    if (cv) send('progress', 0.25);
    // Start module downloads before creating the WebGL context, which blocks this thread.
    const engine = lite ? null : import('./assets/vendor/three.module.min.js');
    engine?.catch(() => {});
    const config = import('./studio/config.js?v=85');
    const studioModules = Promise.all([
      config,
      import('./studio/desktop-cache.js?v=85'),
      import('./studio/viewer.js?v=85'),
      import('./studio/card-art.js?v=85'),
      !cv ? import('./studio/lite.js?v=85') : import('./studio/scene.js?v=85'),
      lite || software ? null : import('./studio/pendant.js?v=85')
    ]);
    studioModules.catch(() => {});
    // Start model and texture downloads alongside the module graph so HTTP/2
    // multiplexing overlaps them; lite/software fallbacks skip the fetches.
    const loaderPre =
      lite || software
        ? null
        : import('./assets/vendor/addons/loaders/GLTFLoader.js?v=4').then(
            ({ GLTFLoader }) => new GLTFLoader()
          );
    const roundedBoxMod =
      lite || software
        ? null
        : import('./assets/vendor/addons/geometries/RoundedBoxGeometry.js?v=4');
    const roomEnvMod =
      lite || software
        ? null
        : import('./assets/vendor/addons/environments/RoomEnvironment.js?v=4');
    for (const pending of [loaderPre, roundedBoxMod, roomEnvMod]) pending?.catch(() => {});
    const { ASSET_VERSIONS } = await config;
    const fetchGlb = (name) =>
      fetch('assets/' + name + '.glb?v=' + ASSET_VERSIONS.model).then((response) => {
        if (!response.ok) throw new Error('Could not load ' + name + ' model');
        return response.arrayBuffer();
      });
    const hardwareBytes = lite || software ? null : fetchGlb('hardware');
    const pendantBytes = lite || software ? null : fetchGlb('pendant');
    const globePre =
      !lite && inWorker ? loadImg('assets/globe.webp', { imageOrientation: 'flipY' }) : null;
    const roomsPre =
      !lite && !software
        ? Promise.all(
            ['day', 'night'].map((mode) =>
              loadImg('assets/room-' + mode + '.webp?v=' + ASSET_VERSIONS.room, {
                imageOrientation: 'flipY'
              })
            )
          )
        : null;
    const portraitPre = inWorker ? loadImg('assets/ilmi-ub.webp') : null;
    const initialDeskKey =
      (options.theme === 'dark' ? 'dark' : 'light') + '-' + (options.lang === 'en' ? 'en' : 'id');
    const initialDeskPre = inWorker
      ? loadImg('ilmi/desk-' + initialDeskKey + '.webp?v=' + (options.previewRev ?? ''))
      : null;
    for (const p of [hardwareBytes, pendantBytes]) {
      p?.catch(() => {});
    }
    const context =
      software || lite
        ? null
        : cv.getContext('webgl2', { alpha: true, antialias: true }) ||
          cv.getContext('webgl2', { alpha: true, antialias: false });
    if (!lite && !software && !context) throw new Error('WebGL 2 unavailable');

    const handlers = Object.create(null);
    handlers.dispose = () => {
      if (lifecycle.disposed) return;
      try {
        lifecycle.dispose();
      } finally {
        renderer?.dispose();
        for (const key of Object.keys(handlers)) if (key !== 'dispose') delete handlers[key];
      }
    };
    function contextLost() {
      if (lifecycle.disposed) return;
      try {
        handlers.dispose();
      } finally {
        send('failed');
      }
    }
    if (context) {
      cv.addEventListener('webglcontextlost', contextLost);
      lifecycle.onDispose(() => cv.removeEventListener('webglcontextlost', contextLost));
    }
    const [
      { PALETTE: PAL, SCREEN },
      { createDesktopCache },
      { createViewer },
      { createCardArt },
      runtime,
      pendantModule
    ] = await studioModules;
    if (lifecycle.disposed) return handlers;

    const state = {
      dark: options.theme === 'dark',
      si: 0,
      viewing: false,
      inDesktop: false,
      liveMonitor: false,
      prints: []
    };
    const curP = () => (state.dark ? PAL.dark : PAL.light);
    const SW = SCREEN.width,
      SH = SCREEN.height;
    const sc = surface();
    sc.width = SW;
    sc.height = SH;

    // Both renderers share the print artwork, slide content, and contact hit areas.
    const shared = {
      state,
      options,
      english,
      inWorker,
      software,
      lite,
      send,
      tr,
      surface,
      lifecycle,
      curP,
      sc,
      play
    };
    const cache = createDesktopCache({
      ...shared,
      loadImg,
      initialDeskPre,
      initialDeskKey,
      announce
    });
    const { initialDesktop, getPreview } = cache;
    const art = createCardArt(shared);
    const viewer = createViewer({ ...shared, handlers, cache });
    state.drawSlide = viewer.drawSlide;
    const portraitReady = portraitPre || getPreview('assets/ilmi-ub.webp');

    if (!cv) {
      art.prepareQR(qr);
      [state.portrait, state.desktopImage] = await Promise.all([portraitReady, initialDesktop]);
      return runtime.enableLite({ ...shared, viewer, art, cache });
    }
    handlers.viewer = (e) => viewer.changeViewer(e.delta);

    let THREE, RB, RoomEnvironment, hardware, pendant, parts;
    // Only take the direct path if the default framebuffer actually has multisampling.
    const nativeAA = context && context.getParameter(context.SAMPLES) > 1;
    async function loadModel(bytesPromise) {
      const [gltf, bytes] = await Promise.all([loaderPre, bytesPromise]);
      return gltf.parseAsync(bytes, 'assets/');
    }
    const artworkReady = software
      ? Promise.all(
          ['light', 'dark'].map((mode) =>
            getPreview('assets/desk-parts-' + mode + '.webp?v=' + ASSET_VERSIONS.deskParts)
          )
        )
      : null;
    const font = inWorker
      ? new FontFace('Plus Jakarta Sans', 'url(assets/vendor/jakarta.woff2)', { weight: '100 900' })
      : null;
    const modules = await Promise.all([
      engine,
      roundedBoxMod,
      roomEnvMod,
      software ? null : Promise.all([loadModel(hardwareBytes), loadModel(pendantBytes)]),
      globePre || getPreview('assets/globe.webp'),
      software ? import('./desk-canvas.js?v=85') : null,
      inWorker
        ? font
            .load()
            .then((face) => self.fonts.add(face))
            .catch(() => {})
        : document.fonts.ready,
      roomsPre ||
        Promise.all(
          ['day', 'night'].map((mode) =>
            getPreview('assets/room-' + mode + '.webp?v=' + ASSET_VERSIONS.room)
          )
        ),
      artworkReady
    ]);

    if (lifecycle.disposed) return handlers;
    const artwork = modules[8];
    THREE = modules[0];
    if (cv) send('progress', 0.42);
    if (software) {
      pendant = new THREE.Group();
    } else {
      [, { RoundedBoxGeometry: RB }, { RoomEnvironment }, [hardware, { scene: pendant }]] = modules;
      lifecycle.trackScene(hardware.scene);
      lifecycle.trackScene(pendant);
      parts = pendantModule.validatePendant(pendant);
      renderer = new THREE.WebGLRenderer({ canvas: cv, context, antialias: true, alpha: true });
      // Reading each shader log blocks the first frame. Enable this when editing shaders.
      renderer.debug.checkShaderErrors = false;
    }
    if (!modules[4]) throw new Error('Globe texture unavailable');

    // A slow load can finish after the fallback appeared. Restore layout before measuring the canvas.
    return await runtime.runScene({
      ...shared,
      handlers,
      modules,
      renderer,
      hardware,
      pendant,
      parts,
      RB,
      RoomEnvironment,
      artwork,
      nativeAA,
      art,
      viewer,
      cache,
      portraitReady
    });
  } catch (error) {
    if (lifecycle.disposed) return Object.create(null);
    try {
      lifecycle.dispose();
    } finally {
      renderer?.dispose();
    }
    throw error;
  }
}
if (typeof document === 'undefined') {
  self.onmessage = async ({ data }) => {
    if (data.type !== 'start') return;
    self.onmessage = null;
    try {
      const handlers = await startStudio(data);
      self.onmessage = async ({ data }) => {
        try {
          await handlers[data.type]?.(data);
        } catch (error) {
          console.error('Studio message failed', error);
          handlers.dispose?.();
          self.onmessage = null;
          self.postMessage({ type: 'failed' });
        }
      };
    } catch (error) {
      console.error(error);
      self.postMessage({ type: 'failed' });
    }
  };
} else window.startStudio = startStudio;
