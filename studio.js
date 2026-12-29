// The worker owns rendering and physics. The page retains native input, audio and navigation.
// The same artwork routines also run in the document for the WebGL fallback.
async function startStudio(options) {
  const { canvas: cv, reduce, touch, contacts, viewport, qr } = options;
  const [mail, li] = contacts;
  const send =
    options.send ||
    ((type, data) => self.postMessage({ type, data }, data?.image ? [data.image] : []));
  const play = cv ? (kind) => send('audio', kind) : options.play;
  const { workspace, announce } = options;
  const english = () => (cv ? options.lang === 'en' : document.documentElement.lang === 'en');
  const tr = (id, en) => (english() ? en : id);
  const inWorker = typeof document === 'undefined';
  const loadImg = async (src, bitmapOptions) => {
    try {
      const response = await fetch(src);
      if (!response.ok) return null;
      return await createImageBitmap(await response.blob(), bitmapOptions);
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
  const studioModules = Promise.all([
    import('./studio/config.js?v=81'),
    import('./studio/card.js?v=81'),
    import('./studio/slides.js?v=81'),
    lite ? null : import('./studio/wall.js?v=81'),
    lite ? null : import('./studio/rope.js?v=81'),
    lite ? null : import('./studio/shaders.js?v=81'),
    lite ? null : import('./studio/globe.js?v=81'),
    lite ? null : import('./studio/keyboard.js?v=81'),
    lite ? null : import('./studio/shadows.js?v=81'),
    lite ? null : import('./studio/camera.js?v=81')
  ]);
  // Start model and texture downloads alongside the module graph so HTTP/2
  // multiplexing overlaps them; lite/software fallbacks skip the fetches.
  const loaderPre =
    lite || software
      ? null
      : import('./assets/vendor/addons/loaders/GLTFLoader.js?v=4').then(
          ({ GLTFLoader }) => new GLTFLoader()
        );
  const roundedBoxMod =
    lite || software ? null : import('./assets/vendor/addons/geometries/RoundedBoxGeometry.js?v=4');
  const roomEnvMod =
    lite || software ? null : import('./assets/vendor/addons/environments/RoomEnvironment.js?v=4');
  const fetchGlb = (name) =>
    fetch('assets/' + name + '.glb?v=4').then((response) => {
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
            loadImg('assets/room-' + mode + '.webp?v=65', { imageOrientation: 'flipY' })
          )
        )
      : null;
  const portraitPre = inWorker ? loadImg('assets/ilmi-ub.webp') : null;
  const initialDeskKey =
    (options.theme === 'dark' ? 'dark' : 'light') + '-' + (options.lang === 'en' ? 'en' : 'id');
  const initialDeskPre = inWorker
    ? loadImg('ilmi/desk-' + initialDeskKey + '.webp?v=' + options.previewRev)
    : null;
  for (const p of [loaderPre, roundedBoxMod, roomEnvMod, hardwareBytes, pendantBytes]) {
    p?.catch(() => {});
  }
  const context =
    software || lite
      ? null
      : cv.getContext('webgl2', { alpha: true, antialias: true }) ||
        cv.getContext('webgl2', { alpha: true, antialias: false });
  if (!lite && !software && !context) throw new Error('WebGL 2 tidak tersedia');
  const [
    { PALETTE: PAL, CARD, BARCODE: barcode, isBarcode, createBackRegions, SCREEN, drawText },
    { prepareLinkedInQR, paintCardFaces },
    { renderPresentationSlide },
    wallMod,
    ropeMod,
    shadersMod,
    globeMod,
    keyboardMod,
    shadowsMod,
    cameraMod
  ] = await studioModules;

  // Both renderers share the print artwork, slide content, and contact hit areas.
  let dark = options.theme === 'dark';
  const curP = () => (dark ? PAL.dark : PAL.light);
  const { width: CW, height: CH, clip: CLIP, widthPx: CWpx, heightPx: CHpx } = CARD;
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
  const N_S = SCREEN.slideCount,
    screenLinks = [];
  let si = 0;
  const cardVariants = new Map();
  let renderingCardVariant = false,
    viewing = false,
    inDesktop = false,
    slideRevision = 0,
    deferredSize;
  async function publishSlide() {
    const revision = ++slideRevision;
    const links = screenLinks.map((r) => ({
      id: contacts.indexOf(r.link),
      x: (r.x0 * 100) / SW,
      y: (r.y0 * 100) / SH,
      w: ((r.x1 - r.x0) * 100) / SW,
      h: ((r.y1 - r.y0) * 100) / SH
    }));
    const image = inWorker ? await createImageBitmap(presentation) : presentation;
    if (!viewing || inDesktop || revision !== slideRevision) {
      image.close?.();
      return;
    }
    const frame = { image, index: si, total: N_S, links };
    if (lite) options.viewer.draw(frame);
    else send('slide', frame);
  }
  function changeViewer(delta) {
    viewing = delta !== null;
    inDesktop = delta === 'os';
    if (inDesktop) return;
    if (!viewing) {
      presentation = null;
      if (deferredSize) {
        const size = deferredSize;
        deferredSize = null;
        handlers.resize({ viewport: size });
      }
      si = 0;
      drawSlide(curP());
      if (!lite) requestFrame();
      return;
    }
    si = (si + delta + N_S) % N_S;
    drawSlide(curP());
  }
  // Respond immediately. A second tap opens the slide that was under the
  // pointer at the beginning of the gesture, even if the next slide has links.
  // Outside Slide mode, a single tap opens the visible desktop instead.
  function openMonitor() {
    if (lite) options.viewer.open();
    else send('expand');
  }
  const SW = SCREEN.width,
    SH = SCREEN.height;
  let renderer, THREE, RB, RoomEnvironment, hardware, pendant;
  const sc = surface();
  let presentation = null;
  sc.width = SW;
  sc.height = SH;
  // A single baked preview belongs to the monitor. Mount React only on entry.
  const desktopVariant = () => (dark ? 'dark' : 'light') + '-' + (english() ? 'en' : 'id');
  const getPreview = inWorker
    ? loadImg
    : async (url) => {
        // A decoded <img> can be evicted and decoded again in the middle of
        // Canvas rasterization. Hold the bitmap for the lifetime of its artwork.
        if (software && typeof createImageBitmap === 'function') {
          const bitmap = await loadImg(url);
          if (bitmap) return bitmap;
        }
        const image = await options.loadImg(url);
        if (image?.decode) await image.decode().catch(() => {});
        return image;
      };
  let liveMonitor = false;
  // Once iLmi owns the text, the visible wallpaper needs only two images.
  // Reuse the pending decode as well when the lamp is toggled rapidly.
  const wallpapers = new Map();
  if (initialDeskPre && !lite) {
    const initialTheme = initialDeskKey.split('-')[0];
    wallpapers.set(initialTheme, { key: initialDeskKey, decoded: initialDeskPre });
  }
  let desktopRequest = 0;
  function getDesktop(key) {
    const theme = key.split('-')[0];
    const previous = wallpapers.get(theme);
    // Until the iframe is live the printed desktop must match the language.
    // Keep one decode per theme and retire the old translation on replacement.
    if (previous && (previous.key === key || liveMonitor)) return previous.decoded;
    const decoded = getPreview('ilmi/desk-' + key + '.webp?v=' + options.previewRev);
    if (lite) return decoded;
    const entry = { key, decoded };
    wallpapers.set(theme, entry);
    previous?.decoded.then((image) => image?.close?.());
    decoded.then((image) => {
      if (!image && wallpapers.get(theme) === entry) wallpapers.delete(theme);
    });
    return decoded;
  }
  let desktopImage,
    desktopKey = desktopVariant(),
    finderImage = null,
    finderKey = '',
    project = -1;
  const initialDesktop = getDesktop(desktopKey);
  function browseProjects(delta) {
    if (viewing) return;
    const next = Math.max(-1, Math.min(options.projectCount - 1, project + delta));
    if (next === project) return;
    project = next;
    const label =
      project < 0 ? tr('Tentang saya', 'About Me') : tr('Proyek ', 'Project ') + (project + 1);
    if (lite) announce.textContent = label;
    else send('announce', label);
    if (project < 0) {
      drawSlide(curP());
      if (!lite) requestFrame();
    } else loadDesktop();
  }
  function loadDesktop() {
    const key = desktopVariant();
    // Only the left wallpaper strip is visible under the live desktop.
    // Language changes are handled by iLmi, with no second WebP decode.
    if (liveMonitor && desktopImage && desktopKey.startsWith(dark ? 'dark-' : 'light-')) return;
    // Decode before changing the visible monitor. A pending Finder image and
    // its background must reach the canvas together, including after toggles.
    function refresh() {
      if (viewing || !desktopImage || (project >= 0 && !finderImage)) return;
      drawSlide(curP());
      if (!lite) requestFrame();
    }
    if (desktopKey !== key) {
      const request = ++desktopRequest;
      desktopKey = key;
      desktopImage = null;
      getDesktop(key).then((image) => {
        if (request !== desktopRequest) return;
        desktopImage = image;
        if (image) refresh();
        else if (!viewing && !lite) {
          drawSlide(curP());
          requestFrame();
        }
      });
    }
    const next = project < 0 ? '' : key + '-' + project;
    if (finderKey === next) return;
    finderKey = next;
    finderImage?.close?.();
    finderImage = null;
    if (next)
      getPreview('ilmi/finder-' + next + '.webp?v=' + options.previewRev).then((image) => {
        if (finderKey !== next) {
          image?.close?.();
          return;
        }
        finderImage = image;
        if (!image) project = -1;
        refresh();
      });
  }
  let IMenu,
    ISpan,
    IStand,
    loadingPrints = false;
  function loadPrints() {
    if (loadingPrints) return;
    loadingPrints = true;
    const getPrint = inWorker ? loadImg : options.loadImg;
    Promise.all([
      getPrint('assets/menu-samarinda-xl.webp'),
      getPrint('assets/spanduk.webp'),
      getPrint('assets/standing.webp')
    ]).then((images) => {
      [IMenu, ISpan, IStand] = images;
      if (!viewing || inDesktop || (si !== 2 && si !== 3)) return;
      drawSlide(curP());
      if (!lite) requestFrame();
    });
  }
  function enableLite() {
    document.documentElement.classList.add('lite');
    const wrapper = document.createElement('div');
    wrapper.className = 'lite-stage';
    const display = document.createElement('button'),
      badge = document.createElement('button');
    display.className = 'display';
    display.setAttribute('aria-label', 'Karya berikutnya');
    badge.className = 'badge';
    badge.setAttribute('aria-label', 'Kontak');
    badge.setAttribute('aria-pressed', 'false');
    display.append(sc);
    badge.append(fc, bc);
    wrapper.append(display, badge);
    workspace.append(wrapper);
    options.viewer.bind(changeViewer);
    options.viewer.expand.hidden = false;
    // Keep the two controls separate for keyboard navigation.
    wrapper.append(options.viewer.expand);
    const paint = () => {
      dark = document.documentElement.dataset.theme === 'dark';
      display.setAttribute('aria-label', tr('Buka iLmi', 'Open iLmi'));
      badge.setAttribute('aria-label', tr('Kontak', 'Contact'));
      drawCard(curP());
      drawSlide(curP());
    };
    function hit(event, regions, w, h) {
      const r = event.currentTarget.getBoundingClientRect();
      const x = ((event.clientX - r.left) * w) / r.width,
        y = ((event.clientY - r.top) * h) / r.height;
      return regions.find((a) => x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1);
    }
    display.onclick = () => {
      play('click');
      openMonitor();
    };
    let lastWheel = -Infinity;
    display.onwheel = (e) => {
      if (!e.deltaY || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      if (performance.now() - lastWheel > 185) browseProjects(Math.sign(e.deltaY));
      lastWheel = performance.now();
    };
    let startX = null,
      moved = false;
    badge.onpointerdown = (e) => {
      if (!e.isPrimary) return;
      startX = e.clientX;
      moved = false;
      badge.setPointerCapture(e.pointerId);
    };
    badge.onpointermove = (e) => {
      if (startX === null) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 6) moved = true;
      if (moved) badge.style.transform = 'rotate(' + Math.max(-21, Math.min(21, -dx / 16)) + 'deg)';
    };
    badge.onlostpointercapture = () => {
      startX = null;
      badge.style.transform = '';
    };
    badge.onclick = (e) => {
      if (moved && e.detail) return;
      const flipped = badge.getAttribute('aria-pressed') === 'true';
      if (!flipped && hit(e, [barcode], CWpx, CHpx)) {
        options.saveContact();
        return;
      }
      const r = flipped && hit(e, backRegions, CWpx, CHpx);
      if (r) {
        r.link.click();
        return;
      }
      play('card');
      badge.setAttribute('aria-pressed', String(!flipped));
    };
    if (!reduce)
      badge.animate(
        [
          { transform: 'rotate(-4deg)' },
          { transform: 'rotate(2deg)' },
          { transform: 'rotate(0deg)' }
        ],
        { duration: 1250, easing: 'ease-out' }
      );
    paint();
    addEventListener('themechange', paint);
    addEventListener('portfolio-language', paint);
    announce.textContent = tr('Kartu dan monitor interaktif', 'Interactive card and monitor');
  }
  const portraitReady = portraitPre || getPreview('assets/ilmi-ub.webp');
  let portrait;
  if (!cv) {
    prepareQR(qr);
    [portrait, desktopImage] = await Promise.all([portraitReady, initialDesktop]);
    return enableLite();
  }
  const handlers = {};
  handlers.viewer = (e) => changeViewer(e.delta);
  let hidden = false,
    scrollY = 0,
    covered = false;
  let paint;
  // Only take the direct path if the default framebuffer actually has multisampling.
  const nativeAA = context && context.getParameter(context.SAMPLES) > 1;
  async function loadModel(bytesPromise) {
    const [gltf, bytes] = await Promise.all([loaderPre, bytesPromise]);
    return gltf.parseAsync(bytes, 'assets/');
  }
  const artwork = software
    ? Promise.all(
        ['light', 'dark'].map((mode) => getPreview('assets/desk-parts-' + mode + '.webp?v=20'))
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
    software ? import('./desk-canvas.js?v=81') : null,
    inWorker
      ? font
          .load()
          .then((face) => self.fonts.add(face))
          .catch(() => {})
      : document.fonts.ready,
    roomsPre ||
      Promise.all(['day', 'night'].map((mode) => getPreview('assets/room-' + mode + '.webp?v=65')))
  ]);
  THREE = modules[0];
  if (cv) send('progress', 0.42);
  if (software) {
    pendant = new THREE.Group();
  } else {
    [, { RoundedBoxGeometry: RB }, { RoomEnvironment }, [hardware, { scene: pendant }]] = modules;
    renderer = new THREE.WebGLRenderer({ canvas: cv, context, antialias: true, alpha: true });
    // Reading each shader log blocks the first frame. Enable this when editing shaders.
    renderer.debug.checkShaderErrors = false;
  }
  if (!modules[4]) throw new Error('Globe texture unavailable');
  // A slow load can finish after the fallback appeared. Restore layout before measuring the canvas.
  const V = THREE.Vector3;
  if (renderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
  }
  const maxAniso = renderer ? renderer.capabilities.getMaxAnisotropy() : 1;
  const aniso = Math.min(4, maxAniso);
  const mkTex = (c) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
  };
  // Dynamic canvas uploads can stall on sRGB conversion and mipmap generation.
  // Keep their bytes intact and decode the sampled colors in the shader instead.
  function artworkTexture(canvas) {
    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 1;
    return texture;
  }
  const detailMap = shadersMod.createDetailMap(THREE, 0.64);
  const printedMap = shadersMod.createPrintedMap(THREE, 0.64);
  const strapMap = shadersMod.createPrintedMap(THREE, 1.0);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.34, 36);
  // Keep the globe aligned with its hit area using the same camera and renderer as the desk.
  const { mount, meridian, earth, legend, plates, globeRadius, rimRadius } =
    globeMod.createGlobeSystem({
      THREE,
      renderer,
      scene,
      surface,
      mkTex,
      detailMap,
      atlasImage: modules[4],
      initialLang: options.lang,
      aniso
    });
  const longitude = () => (-(90 + (english() ? 0 : 117)) * Math.PI) / 180;
  const latitude = () => (english() ? 0.7 : 0.07);
  let startYaw = longitude(),
    endYaw = startYaw,
    startTilt = latitude(),
    spinStart = -Infinity,
    grabYaw = null;
  earth.rotation.y = startYaw;
  earth.rotation.x = startTilt;
  function turnGlobe(direction = 0) {
    startYaw = earth.rotation.y;
    startTilt = earth.rotation.x;
    const tau = 2 * Math.PI;
    endYaw = longitude() + tau * Math.round((startYaw - longitude()) / tau);
    if (direction * (endYaw - startYaw) < 0) endYaw += direction * tau;
    grabYaw = null;
    spinStart = performance.now();
    requestFrame();
  }
  handlers.rotate = (e) => {
    if (reduce || lite) return;
    grabYaw ??= earth.rotation.y;
    earth.rotation.y = grabYaw + THREE.MathUtils.clamp(e.detail, -1, 1) * 1.9;
    requestFrame();
  };
  handlers.reset = () => turnGlobe();
  handlers.language = (e) => {
    options.lang = e.lang;
    legend.material.map = plates[options.lang];
    turnGlobe(e.detail);
    if (!lite) {
      drawCard(curP());
      if (!liveMonitor || viewing) refreshMonitor();
    }
  };

  const hemi = new THREE.HemisphereLight(0xffffff, 0xdfe2e8, 1);
  scene.add(hemi);
  if (renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer),
      room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
  }
  const sun = new THREE.DirectionalLight(0xffffff, 2.3);
  sun.position.set(-4.4, 5.4, 3.1);
  sun.target.position.set(0, 0.6, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -2.2,
    right: 2.4,
    top: 2.2,
    bottom: -1.6,
    near: 0.5,
    far: 14
  });
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.004;
  sun.shadow.intensity = 0.35;
  sun.shadow.radius = 6;
  scene.add(sun, sun.target);

  // Keep the shade, its light pools and the hit target in one coordinate system.
  const lampHome = new V(2.14, 1.64, -1.54);
  const lampScale = 0.44,
    lampDiameter = 0.86 * lampScale,
    cordLength = 1.28;
  // Anchor the plaster and its soft, indirect light to the back of the desk.
  // The two light maps are painted once and blended as the pendant dims.
  const paintWall = (lit) => wallMod.paintFallbackWall({ surface, lit, software, lampHome });
  // A single projection shared by WebGL and Canvas. Keep the plaster fallback
  // for both themes if either photograph cannot be decoded.
  const roomImages = modules[7];
  const furnished = roomImages.every((image) => image?.width && image.height);
  if (!furnished) for (const image of roomImages) image?.close?.();
  const roomFrame = { x: 0, top: 4, z: furnished ? -2.6 : -0.9, width: 8, height: 4 };
  // Soft focus and the lower wall/floor seam fade are baked into the room WebPs.
  const [wallDay, wallNight] = furnished ? roomImages : [paintWall(true), paintWall(false)];
  const wallMix = { value: 0 };
  const wallRegion = new THREE.Vector4();
  if (renderer) {
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(48, 32),
      shadersMod.createWallMaterial({
        THREE,
        wallDay,
        wallNight,
        wallMix,
        wallRegion,
        furnished,
        nativeAA,
        artworkTexture
      })
    );
    wall.position.z = roomFrame.z;
    wall.renderOrder = 3;
    scene.add(wall);
  }

  /* Desk surface */
  const deskEnv = { value: 0.44 };
  const deskM = shadersMod.createDeskMaterial(THREE, deskEnv);
  if (renderer) {
    const top = new THREE.PlaneGeometry(16, 12, 80, 96);
    const points = top.attributes.position,
      falloff = new THREE.BufferAttribute(new Float32Array(points.count * 3), 3);
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i),
        z = 6 - points.getY(i);
      const shade =
        (1 - 0.68 * Math.exp(-z * 4.8)) * (0.59 + 0.47 * Math.exp(-((x + 1.65) ** 2) / 2.5));
      falloff.setXYZ(i, shade, shade, shade);
    }
    top.setAttribute('color', falloff);
    const desk = new THREE.Mesh(top, deskM);
    desk.rotation.x = -Math.PI / 2;
    desk.position.z = 5.1;
    scene.add(desk);
    desk.receiveShadow = true;
    earth.castShadow = true;
  }
  // A rough finish scatters the reflected display. Rebuild its low-resolution
  // image only when the slide changes, with no second camera or render pass.
  function createPanel(canvas) {
    if (canvas.width !== SW) canvas.width = SW;
    if (canvas.height !== SH) canvas.height = SH;
    const reflection = surface();
    reflection.width = 160;
    reflection.height = 96;
    return { slide: artworkTexture(canvas), reflection: mkTex(reflection) };
  }
  const initialPanel = createPanel(sc);
  // The live desktop can swap both maps without repainting 1600 x 933 pixels.
  // Allocate a second panel only when another theme is actually prepared.
  const panels = new Map([[dark, initialPanel]]);
  const satinLight = new THREE.Mesh(
    new THREE.PlaneGeometry(2.12, 1.35),
    new THREE.MeshBasicMaterial({
      map: initialPanel.reflection,
      transparent: true,
      depthWrite: false,
      toneMapped: false
    })
  );
  satinLight.rotation.x = -Math.PI / 2;
  satinLight.position.set(0.16, 0.0006, 0.72);
  scene.add(satinLight);
  function reflectSlide(panel) {
    // Translated text has the same color and placement in the diffuse reflection.
    if (panel.hasDesktop === !!panel.desktop && panel.project === project) return;
    panel.hasDesktop = !!panel.desktop;
    panel.project = project;
    const g = panel.reflection.image.getContext('2d');
    g.clearRect(0, 0, 160, 96);
    g.save();
    g.translate(0, 96);
    g.scale(1, -1);
    g.filter = 'blur(5px)';
    g.drawImage(panel.slide.image, 5, 0, 150, 96);
    g.restore();
    g.save();
    g.globalCompositeOperation = 'destination-in';
    g.translate(80, 35);
    g.scale(1, 0.78);
    const fade = g.createRadialGradient(0, 0, 8, 0, 0, 80);
    fade.addColorStop(0, '#fff');
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fade;
    g.fillRect(-80, -50, 160, 140);
    g.restore();
    panel.reflection.needsUpdate = true;
  }
  // Suspend the Blender pendant over the right side of the desk. Its local origin is the shade.
  const diffuser = pendant.getObjectByName('Opal_diffuser'),
    reflector = pendant.getObjectByName('Reflector');
  pendant.position.copy(lampHome);
  pendant.scale.setScalar(lampScale);
  if (renderer) {
    const cord = pendant.getObjectByName('Cable');
    cord.scale.x = cord.scale.z = 1.72;
    const shell = pendant.getObjectByName('Spun_metal_outer_dome');
    shell.material.roughness = 0.43;
    shell.material.metalness = 0.54;
  }
  scene.add(pendant);
  const lampLight = new THREE.PointLight(0xffd596, 1, 2.7, 2);
  scene.add(lampLight);
  const bloom = surface();
  bloom.width = bloom.height = 256;
  const halo = bloom.getContext('2d'),
    pool = halo.createRadialGradient(128, 128, 0, 128, 128, 128);
  pool.addColorStop(0, 'rgba(255,227,175,.65)');
  pool.addColorStop(0.31, 'rgba(255,216,150,.22)');
  pool.addColorStop(1, 'rgba(255,205,136,0)');
  halo.fillStyle = pool;
  halo.fillRect(0, 0, 256, 256);
  const spill = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: mkTex(bloom),
      transparent: true,
      depthWrite: false,
      toneMapped: false
    })
  );
  spill.scale.set(0.88, 0.81, 1);
  scene.add(spill);
  function positionLight() {
    lampLight.position
      .set(0, -0.3 * lampScale, 0)
      .applyQuaternion(pendant.quaternion)
      .add(pendant.position);
    spill.position.copy(lampLight.position);
    spill.position.y -= 0.06;
    spill.position.z -= 0.09;
  }
  positionLight();
  let swing = 0,
    velocity = 0;
  handlers.lamp = () => {
    if (lite || reduce) return;
    velocity = Math.min(0.46, velocity + 0.38);
    requestFrame();
  };
  function placePendant() {
    pendant.rotation.z = swing;
    pendant.position.set(
      lampHome.x + Math.sin(swing) * cordLength,
      lampHome.y + (1 - Math.cos(swing)) * cordLength,
      lampHome.z
    );
    positionLight();
  }
  function moveLamp(dt) {
    if (!swing && !velocity) return false;
    // Integrate in small steps even on the first frame after a long pause.
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      velocity += (-swing * 87 - 8.2 * velocity) * h;
      swing += velocity * h;
    }
    if (Math.abs(swing) + Math.abs(velocity) * 0.1 < 0.0005) {
      swing = 0;
      velocity = 0;
    }
    placePendant();
    return swing !== 0 || velocity !== 0;
  }

  /* monitor */
  const MX = 0.16,
    MY = 1.06,
    MW = 2,
    MH = 1.22,
    MD = 0.07,
    mL = MX - MW / 2,
    mR = MX + MW / 2,
    mT = MY + MH / 2,
    mB = MY - MH / 2,
    mF = MD / 2;
  // Soft reflections and fine machining lines on the metal parts, baked once.
  // The Blender export already uses scene coordinates. Only the clasp moves with the tag.
  const kb = hardware?.scene.getObjectByName('Board');
  const clip = software ? new THREE.Group() : hardware.scene.getObjectByName('Clasp');
  const housing = hardware?.scene.getObjectByName('Desk');
  const mouse = software ? new THREE.Group() : hardware.scene.getObjectByName('Mouse');
  if (!software && (!kb || !clip || !housing || !mouse))
    throw new Error('Model meja tidak lengkap');
  mouse.position.set(1.19, 0, 0.86);
  // Project a soft studio reflection across the column and base in model space.
  const satin = surface();
  satin.width = 512;
  satin.height = 128;
  const satinCtx = satin.getContext('2d'),
    ramp = satinCtx.createLinearGradient(0, 0, 512, 12);
  for (const [u, value] of [
    [0, '#9499a2'],
    [0.3, '#e9e9e7'],
    [0.43, '#c6c7ca'],
    [0.52, '#ffffff'],
    [0.63, '#c7c8c9'],
    [1, '#afb0b2']
  ])
    ramp.addColorStop(u, value);
  satinCtx.fillStyle = ramp;
  satinCtx.fillRect(0, 0, 512, 128);
  const satinMap = mkTex(satin);
  hardware?.scene.traverse((o) => {
    if (!o.isMesh) return;
    if (o.parent === mouse && o.material.name === 'Touch glass') o.material.roughness = 0.19;
    if (o.parent === housing && o.material.name === 'Aluminium') {
      const positions = o.geometry.attributes.position,
        uv = new THREE.BufferAttribute(new Float32Array(positions.count * 2), 2);
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i) - MX,
          y = positions.getY(i);
        uv.setXY(i, 0.5 + x / (y < 0.031 ? 0.82 : 0.48), y);
      }
      o.geometry.setAttribute('uv', uv);
      o.material = o.material.clone();
      o.material.map = satinMap;
    }
    // The mouse carries its own soft footprint, so pointer motion can reuse the room shadow map.
    o.castShadow = o.parent !== mouse;
    o.receiveShadow = o.parent === kb;
  });
  scene.add(software ? mouse : hardware.scene);
  // Avoid an 18 MB texture upload the first time the camera moves to the monitor.
  // Size the slide from its largest projected width, in physical pixels.
  // Grow in steps so small resize events never reallocate a live texture.
  function fitSlideTexture() {
    // The Canvas desktop sources are already 1600px wide. Upscaling only
    // increases the cost of drawing the same pixels back down to the monitor.
    // The desktop images are 1600px on both rendering paths. Only the
    // fullscreen vector slides can gain detail from a larger drawing surface.
    if (!presentation) presentation = surface();
    const width = Math.min(viewport?.pixelWidth || SW, ((viewport?.pixelHeight || SH) * SW) / SH);
    const scale = Math.max(1, Math.min(2, Math.ceil((width / SW) * 4) / 4));
    if (presentation.width < SW * scale) {
      presentation.width = SW * scale;
      presentation.height = Math.round(SH * scale);
    }
  }
  // The display stays almost parallel to the camera. Use its full glyph detail
  // instead of letting anisotropic filtering select an extra-soft mip level.
  // The close-up shows the lower left corner of the display. Keep cropped slide text out of it.
  // Only the camera, reflection and Canvas cache depend on the close-up.
  // All camera positions use the same desktop, separate from fullscreen slides.
  const wallpaper = { value: 1 };
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.92, 1.12),
    shadersMod.createScreenMaterial(THREE, initialPanel.slide)
  );
  screen.position.set(MX, MY, mF + 0.0012);
  scene.add(screen);
  // Write depth before shading the metal and glass behind the active display.
  screen.renderOrder = -1;
  const glow = new THREE.PointLight(0xffffff, 0, 2.8, 2);
  glow.position.set(MX, MY - 0.2, 0.6);
  scene.add(glow);
  const projectLights = [0xffbaca, 0xb6d4ef, 0xf8ce9e];
  let monitorTint;
  function updateMonitorLight(p) {
    glow.color.set(monitorTint ?? p.c);
    glow.intensity = monitorTint ? (dark ? 0.56 : 0.19) : dark ? 0.32 : 0.08;
  }
  handlers.monitorLight = ({ light }) => {
    monitorTint = projectLights[light];
    updateMonitorLight(curP());
    requestFrame();
  };
  // Only the lanyard and clasp cast onto the display. Restrict the shadow
  // shader to their side of the panel while the desktop is in front.
  const screenShade = new THREE.Mesh(
    screen.geometry,
    new THREE.ShadowMaterial({ opacity: 0.24, depthWrite: false })
  );
  screenShade.position.set(MX, MY, mF + 0.003);
  screenShade.renderOrder = 2;
  screenShade.receiveShadow = true;
  scene.add(screenShade);
  let monitorActive = false;
  handlers.monitorReady = () => {
    liveMonitor = true;
    monitorActive = true;
    controlsDirty = true;
  };
  handlers.monitorCover = (e) => {
    monitorActive = !!e.active;
    if (renderer && !monitorActive) {
      screen.material.uniforms.coveredFrom.value = 1;
      screenShade.scale.x = 1;
      screenShade.position.x = MX;
    }
    controlsDirty = true;
    requestFrame();
  };
  let wantWallpaper = false;
  handlers.prepareWallpaper = () => {
    // An idle page can still have a busy rendering worker. Input takes priority;
    // defer until the current animation settles instead of dropping the preload.
    if (hidden || viewing || project >= 0 || scrollY > 0) return;
    if (pending || waitingForDisplay) {
      wantWallpaper = true;
      return;
    }
    wantWallpaper = false;
    const mode = dark ? 'light' : 'dark';
    const language = options.lang;
    getDesktop(mode + '-' + language).then((image) => {
      if (
        !image ||
        hidden ||
        viewing ||
        project >= 0 ||
        scrollY > 0 ||
        mode === options.theme ||
        language !== options.lang
      )
        return;
      if (pending || waitingForDisplay) {
        wantWallpaper = true;
        return;
      }
      const panel = preparePanel(mode === 'dark', image, null);
      if (renderer) {
        renderer.initTexture(panel.slide);
        renderer.initTexture(panel.reflection);
      }
    });
    if (renderer) {
      renderer.initTexture(straps[mode]);
      const other = cardVariants.get(language + ':' + mode);
      if (other) {
        renderer.initTexture(printTexture(other.front));
        renderer.initTexture(printTexture(other.back));
      }
    }
  };
  /* Keyboard */
  const { activeKeys, pressKey, releaseKey, releaseKeys, moveKeys } =
    keyboardMod.createKeyboardSystem({
      THREE,
      RoundedBoxGeometry: RB,
      renderer,
      software,
      scene,
      surface,
      mkTex,
      detailMap,
      maxAniso,
      monitorX: MX,
      reduce,
      play,
      requestFrame
    });
  handlers.keydown = (e) => pressKey(e, stage === 2 && scrollY === 0);
  handlers.keyup = releaseKey;
  handlers.blur = releaseKeys;
  cv.addEventListener('webglcontextlost', releaseKeys);

  /* Desk contact shadows */
  const { footprint, mouseShadow, penumbra, cardShadow } = shadowsMod.createDeskShadows({
    THREE,
    renderer,
    nativeAA,
    surface,
    mkTex,
    globePos: mount.position,
    monitorX: MX,
    mouse,
    scene
  });
  const lowerEdge = new V();
  let clickUntil = 0;
  function moveMouse(now, dt) {
    if (stage !== 2 && cur.par <= 0.25) return false;
    const x = Math.max(1.1, 1.19 + (reduce ? 0 : tx * 0.29)),
      z = 0.86 + (reduce ? 0 : ty * 0.36);
    const pitch = now < clickUntil ? -0.04 : 0;
    const pos = mouse.position;
    if (pos.x === x && pos.z === z && mouse.rotation.x === pitch) return pitch !== 0;
    pos.x = THREE.MathUtils.damp(pos.x, x, 22, dt);
    pos.z = THREE.MathUtils.damp(pos.z, z, 22, dt);
    if (Math.abs(pos.x - x) + Math.abs(pos.z - z) < 0.0003) {
      pos.x = x;
      pos.z = z;
    }
    mouse.rotation.y = (1.19 - pos.x) * 0.72;
    mouse.rotation.x = pitch;
    mouseShadow.rotation.x = -Math.PI / 2 - pitch;
    return true;
  }

  /* nametag */
  const fTex = artworkTexture(fc),
    bTex = artworkTexture(bc);
  // The two front prints are shared between languages. Keep one GPU texture
  // per prepared bitmap so switching back does not upload it a second time.
  const prints = new WeakMap();
  function printTexture(bitmap) {
    if (!prints.has(bitmap)) prints.set(bitmap, artworkTexture(bitmap));
    return prints.get(bitmap);
  }
  const cardG = new THREE.Group();
  scene.add(cardG);
  cardG.add(clip);
  // One rounded outline for the laminated core and both prints, including during a flip.
  const outline = new THREE.Shape();
  {
    const sh = outline,
      w = CW,
      h = CH,
      r = 0.0165,
      x = -w / 2,
      y = -h / 2;
    sh.moveTo(x + r, y);
    sh.lineTo(x + w - r, y);
    sh.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
    sh.lineTo(x + w, y + h - r);
    sh.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    sh.lineTo(x + r, y + h);
    sh.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    sh.lineTo(x, y + r);
    sh.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  }
  // Canvas draws the laminated rim in the print itself. Keep its rounded hit
  // area, with a single side wall for picking the edge during a flip.
  const core = new THREE.ExtrudeGeometry(outline, {
    depth: 0.0048,
    bevelEnabled: !!renderer,
    bevelThickness: 0.0014,
    bevelSize: 0.0012,
    bevelSegments: 4,
    curveSegments: 20
  });
  core.translate(0, 0, -0.0024);
  const cardBody = new THREE.Mesh(
    core,
    new THREE.MeshStandardMaterial({ color: 0xdadce0, roughness: 0.32 })
  );
  cardBody.position.y = -CLIP - CH / 2;
  cardBody.castShadow = true;
  cardG.add(cardBody);
  const faceGeo = new THREE.ShapeGeometry(outline, 20),
    ps = faceGeo.attributes.position,
    uv = faceGeo.attributes.uv;
  for (let i = 0; i < ps.count; i++) uv.setXY(i, ps.getX(i) / CW + 0.5, ps.getY(i) / CH + 0.5);
  // Standard material shares the textured shader with the rest of the scene
  // and avoids double-PMREM clearcoat cost across the close-up card face.
  const laminate = { color: 0xf6f7f8, roughness: 0.38, envMapIntensity: 0.52 };
  const front = new THREE.Mesh(faceGeo, new THREE.MeshStandardMaterial({ ...laminate, map: fTex }));
  front.position.set(0, -CLIP - CH / 2, 0.0039);
  cardG.add(front);
  const back = new THREE.Mesh(faceGeo, new THREE.MeshStandardMaterial({ ...laminate, map: bTex }));
  back.position.set(0, -CLIP - CH / 2, -0.0039);
  back.rotation.y = Math.PI;
  cardG.add(back);
  front.material.onBeforeCompile = back.material.onBeforeCompile = printedMap;
  front.material.customProgramCacheKey = back.material.customProgramCacheKey = () => 'printed';

  function paintCard(p, backOnly = false) {
    paintCardFaces({
      fg,
      bg,
      palette: p,
      dark,
      cardScale: CK,
      portrait,
      linkedInQR,
      mail,
      linkedIn: li,
      backRegions,
      tr,
      software,
      lite,
      backOnly
    });
    if (renderer) {
      fTex.needsUpdate = true;
      bTex.needsUpdate = true;
    }
    if (!lite) paint?.invalidate(fc, bc);
  }
  function drawCard(p) {
    const cached = renderingCardVariant
      ? null
      : cardVariants.get(options.lang + ':' + (dark ? 'dark' : 'light'));
    if (cached) {
      if (paint) {
        paint.card(cached);
        return;
      }
      // Upload the prepared faces directly, without re-rasterizing both canvases.
      front.material.map = printTexture(cached.front);
      back.material.map = printTexture(cached.back);
      return;
    }
    paintCard(p);
  }
  async function bakeCardVariant(language, mode) {
    const key = language + ':' + mode;
    if (cardVariants.has(key)) return;
    const savedTheme = options.theme,
      savedLang = options.lang;
    renderingCardVariant = true;
    try {
      options.lang = language;
      dark = mode === 'dark';
      const otherLang = language === 'id' ? 'en' : 'id';
      const shared = cardVariants.get(otherLang + ':' + mode)?.front;
      paintCard(curP(), !!shared);
      const bitmapOptions = renderer ? { imageOrientation: 'flipY' } : {};
      const [frontBmp, backBmp] = await Promise.all([
        shared || createImageBitmap(fc, bitmapOptions),
        createImageBitmap(bc, bitmapOptions)
      ]);
      cardVariants.set(key, { front: frontBmp, back: backBmp });
    } catch {
      // Leave canvas intact so drawCard can repaint on demand.
    } finally {
      options.lang = savedLang;
      dark = savedTheme === 'dark';
      renderingCardVariant = false;
    }
  }
  async function prepareCardThemes(activeOnly = false) {
    const activeLang = options.lang;
    const activeMode = dark ? 'dark' : 'light';
    await bakeCardVariant(activeLang, activeMode);
    if (!activeOnly) {
      for (const language of ['id', 'en']) {
        for (const mode of ['light', 'dark']) {
          await bakeCardVariant(language, mode);
        }
      }
    }
    drawCard(curP());
    if (cardVariants.size === 4) {
      // Only release the backing canvases once all four variants are baked.
      fc.width = bc.width = 1;
    }
  }

  /* Monitor slides and live desktop */
  function refreshMonitor() {
    // Keep the last desktop on screen while its next theme/language decodes.
    if (!viewing && desktopKey !== desktopVariant()) loadDesktop();
    else drawSlide(curP());
  }
  function drawDesktop(canvas, desktop, finder) {
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = !lite && software ? 'low' : 'high';
    if (desktop) {
      g.drawImage(desktop, 0, 0, SW, SH);
      // Same window bounds as the profile in ilmi/export.mjs.
      if (finder) g.drawImage(finder, 300, 147, 1064, 545);
    } else {
      const p = curP();
      g.fillStyle = dark ? '#2b2827' : '#f3eee7';
      g.fillRect(0, 0, SW, SH);
      drawText(g, 'Zul Ilmi Ihsan', 300, 445, 138, 750, p.fg);
      drawText(g, tr('Buka iLmi', 'Open iLmi'), 300, 555, 50, 600, p.fg2);
    }
  }
  function preparePanel(night, desktop, finder) {
    let panel = panels.get(night);
    if (!panel) {
      panel = createPanel(surface());
      panels.set(night, panel);
    }
    if (desktop && panel.desktop === desktop && panel.finder === finder) return panel;
    panel.desktop = desktop;
    panel.finder = finder;
    drawDesktop(panel.slide.image, desktop, finder);
    reflectSlide(panel);
    paint?.prepareMonitor(panel.slide.image);
    panel.slide.needsUpdate = true;
    return panel;
  }
  function showDesktop(p) {
    loadDesktop();
    const preview = {
      ink: desktopImage ? p.fg : p.ink,
      index: desktopImage && finderImage ? project : -1
    };
    if (lite) {
      drawDesktop(sc, desktopImage, finderImage);
      options.viewer.preview(preview);
      return;
    }
    send('preview', preview);
    const panel = preparePanel(dark, desktopImage, finderImage);
    screen.material.uniforms.slide.value = panel.slide;
    satinLight.material.map = panel.reflection;
    paint?.monitorChanged();
    updateMonitorLight(p);
  }
  function drawSlide(p) {
    if (inDesktop) return;
    screenLinks.length = 0;
    if (!viewing) return showDesktop(p);
    if (si > 0 && si <= 3) loadPrints();
    fitSlideTexture();
    renderPresentationSlide({
      canvas: presentation,
      index: si,
      palette: p,
      portrait,
      prints: [IMenu, ISpan, IStand],
      contacts,
      english: english(),
      tr,
      screenLinks
    });
    publishSlide();
  }

  /* Lanyard strap: Verlet physics and ribbon geometry */
  const N = 26,
    RL = 1.05,
    SEG = RL / N,
    A = new V(mL + 0.11, mT + 0.012, mF + 0.022);
  const P = [],
    Q = [];
  for (let i = 0; i <= N; i++) {
    const p = new V(A.x, A.y - i * SEG, A.z + 0.022);
    P.push(p);
    Q.push(p.clone());
  }
  const G = -30,
    DT = 1 / 60,
    tmp = new V();
  let drag = false;
  const dragT = new V();
  // Walk across the front and back in opposite directions so both prints read the same way.
  // Canvas needs the two edges and center line only. Keep the same longitudinal curve.
  const RM = 96,
    across = software ? 2 : 8;
  const {
    geometry: rGeo,
    positions: rPos,
    uvs: rUv,
    stride
  } = ropeMod.createRopeGeometry(THREE, RM, across);
  const weaveTile = ropeMod.createWeaveTile(surface);
  const strapM = new THREE.MeshStandardMaterial({ roughness: 0.86 });
  strapM.onBeforeCompile = strapMap;
  strapM.customProgramCacheKey = () => 'printed';
  const strap = new THREE.Mesh(rGeo, strapM);
  strap.castShadow = true;
  strap.frustumCulled = false;
  scene.add(strap);
  const drawStrap = (palette) =>
    ropeMod.createStrapTexture({
      surface,
      weaveTile,
      artworkTexture,
      palette,
      anisotropy: Math.min(8, maxAniso),
      RepeatWrapping: THREE.RepeatWrapping
    });
  const straps = { light: drawStrap(PAL.light), dark: drawStrap(PAL.dark) };
  const HW = 0.042,
    ZV = new V(0, 0, 1),
    XV = new V(1, 0, 0),
    tg = new V(),
    wv = new V(),
    pt = new V();
  const curve = new THREE.CatmullRomCurve3();
  const clipAxis = new V(),
    fabricNormal = new V(),
    fabricPoint = new V();
  // The clip drives a damped chain of angular springs. The top fold absorbs the turn.
  const sections = 12,
    turns = new Float64Array(sections + 1),
    speeds = new Float64Array(sections);
  let twisting = false;
  const stepTwist = (dt, angle) =>
    ropeMod.stepTwistChain({
      turns,
      speeds,
      sections,
      dt,
      angle,
      reduce,
      lerp: THREE.MathUtils.lerp
    });
  const strapNormals = () => ropeMod.updateStrapNormals(THREE, rGeo, rPos);
  function updStrap(pts, angle) {
    const c = curve;
    c.points = pts;
    c.updateArcLengths();
    const Lt = c.getLength();
    clipAxis.copy(XV).negate().applyQuaternion(cardG.quaternion);
    for (let i = 0; i <= RM; i++) {
      const t = i / RM,
        remaining = (1 - t) * Lt;
      const u = c.getUtoTmapping(t);
      c.getPoint(u, pt);
      c.getTangent(u, tg);
      wv.crossVectors(tg, ZV);
      if (wv.lengthSq() < 1e-3) wv.copy(XV).negate();
      wv.normalize();
      // The tangent points down. Twist the free end and seat its edges inside the rotating clip.
      // Confine the twist below the monitor rim. The lower strap turns as one with the clip.
      // Spread the turn over the upper two thirds at nearly constant twist per unit length.
      // Ease only the ends so the middle does not bunch up.
      const span = THREE.MathUtils.clamp((t - 0.17) / 0.56, 0, 1);
      const edge = Math.min(span, 1 - span),
        ramp = 0.15;
      const progress = (edge < ramp ? (edge * edge) / (2 * ramp) : edge - ramp / 2) / (1 - ramp);
      const twist = span < 0.5 ? progress : 1 - progress;
      const grip = 1 - THREE.MathUtils.smoothstep(remaining, 0, SEG);
      let roll = 0;
      if (twist > 0) {
        const u = sections * THREE.MathUtils.smoothstep(t, 0.17, 0.88),
          j = Math.floor(u);
        const rotation =
          j === sections ? angle : THREE.MathUtils.lerp(turns[j], turns[j + 1], u - j);
        roll = rotation * twist;
        wv.applyAxisAngle(tg, -roll);
        wv.lerp(clipAxis, grip).normalize();
      }
      // Cup the webbing through the upper fold, preserving its arc length as it turns edge-on.
      const halfWidth = HW - 0.006 * grip;
      const bend = 1.08 * Math.sin(roll) * Math.sin(Math.PI * twist);
      const radius = Math.abs(bend) > 0.0001 ? halfWidth / bend : 0;
      fabricNormal.crossVectors(wv, tg).normalize();
      if (twist > 0 && pt.y > mB) pt.z = Math.max(pt.z, mF + 0.006 + halfWidth * Math.abs(wv.z));
      for (let j = 0; j <= across; j++) {
        const s = (2 * j) / across - 1,
          theta = s * bend;
        const lateral = radius ? radius * Math.sin(theta) : halfWidth * s;
        const depth = radius ? radius * (1 - Math.cos(theta)) : 0;
        fabricPoint.copy(pt).addScaledVector(wv, lateral).addScaledVector(fabricNormal, depth);
        const frontIndex = i * stride + j,
          backIndex = i * stride + stride - 1 - j;
        const thickness = 0.0018;
        fabricPoint.addScaledVector(fabricNormal, thickness).toArray(rPos, frontIndex * 3);
        fabricPoint.addScaledVector(fabricNormal, -2 * thickness).toArray(rPos, backIndex * 3);
      }
    }
    // Only picking reads the sphere, and the raycaster rebuilds it on demand.
    rGeo.boundingSphere = null;
    if (renderer) {
      rGeo.attributes.position.needsUpdate = true;
      strapNormals();
    }
  }
  const pre = [
    new V(A.x, mT - 0.07, -mF - 0.012),
    new V(A.x, mT + 0.016, -mF + 0.01),
    new V(A.x, mT + 0.018, mF - 0.01)
  ];
  const monitorBounds = { left: mL, right: mR, bottom: mB, top: mT, front: mF };
  const stepRope = () =>
    ropeMod.stepVerletRope({
      points: P,
      previous: Q,
      count: N,
      anchor: A,
      drag,
      dragTarget: dragT,
      segmentLength: SEG,
      gravity: G,
      dt: DT,
      monitorBounds,
      cardDrop: CLIP + CH,
      tmp
    });
  const up = new V(0, -1, 0),
    dir = new V(),
    qT = new THREE.Quaternion(),
    qF = new THREE.Quaternion(),
    Y = new V(0, 1, 0);
  let flip = 0,
    flipT = 0,
    flipFrom = 0,
    flipStart = 0;

  /* Theme and lighting */

  let daylight = dark ? 0 : 1;
  const skyColor = new THREE.Color(),
    noon = new THREE.Color(0xfffcf5),
    sunset = new THREE.Color(0xffcc94);
  const tones = [
    [deskM.color, 0x414550, 0xbcb9b4],
    ...(software
      ? []
      : [
          [diffuser.material.emissive, 0x161a1e, 0xffedca],
          [diffuser.material.color, 0x76787e, 0xfff4dc],
          [reflector.material.emissive, 0x0c0f14, 0xffc17a]
        ]),
    [sun.color, 0xbcc9e0, 0xfffaf3],
    [hemi.groundColor, 0x383d48, 0xd2d4d8]
  ].map(([color, night, day]) => [color, new THREE.Color(night), new THREE.Color(day)]);
  function lightRoom() {
    const { brightness, warm } = options.sky;
    wallMix.value = furnished ? daylight : daylight * (0.84 + 0.16 * brightness);
    if (software) return;
    for (const [color, night, day] of tones) color.lerpColors(night, day, daylight);
    skyColor
      .set(0xc4d5f4)
      .lerp(noon, brightness)
      .lerp(sunset, warm * 0.75);
    sun.color.lerp(skyColor, 0.38 + 0.55 * daylight);
    hemi.color.copy(skyColor);
    screenShade.material.opacity = (0.08 + 0.36 * daylight) * (nativeAA ? 0.55 : 1);
    screen.material.uniforms.daylight.value = daylight;
    lampLight.intensity = 3.25 * daylight;
    if (diffuser) diffuser.material.emissiveIntensity = 0.25 + 2.75 * daylight;
    spill.material.opacity = 0.49 * daylight;
    spill.visible = daylight > 0;
    hemi.intensity = (0.27 + 0.33 * daylight) * (0.82 + 0.18 * brightness);
    sun.intensity = (0.58 + 1.23 * daylight) * (0.8 + 0.2 * brightness);
    scene.environmentIntensity = 0.29 + 0.15 * daylight + 0.03 * brightness;
    deskEnv.value = scene.environmentIntensity;
    sun.shadow.intensity = 0.24 + 0.13 * daylight;
    mouseShadow.material.opacity = (0.81 + 0.19 * daylight) * (nativeAA ? 0.78 : 1);
  }
  function updateLighting(dt) {
    const target = dark ? 0 : 1;
    if (daylight !== target) {
      daylight = reduce ? target : THREE.MathUtils.damp(daylight, target, 10, dt);
      if (Math.abs(target - daylight) < 0.002) daylight = target;
      lightRoom();
    }
    // Keep the directional key light fixed while the lamp fades. Its shadow map
    // only changes when the card, strap or pressed keys actually change shape.
    return daylight !== target;
  }
  lightRoom();
  handlers.sky = (e) => {
    options.sky = e.sky;
    lightRoom();
    paint?.invalidate();
    requestFrame();
  };
  function applyAll() {
    dark = options.theme === 'dark';
    const p = curP();
    strapM.map = dark ? straps.dark : straps.light;
    drawCard(p);
    refreshMonitor();
    scene.fog.color.set(dark ? 0x252931 : 0xeaecee);
    requestFrame();
  }
  let pending = false,
    sleeping = false,
    quiet = 0,
    readyToRender = false,
    idleTimer = 0;
  let inFlight = 0,
    waitingForDisplay = false;
  handlers.presented = () => {
    inFlight--;
    if (waitingForDisplay) {
      waitingForDisplay = false;
      requestFrame();
    }
  };
  function requestFrame() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = 0;
    }
    // Don't queue full-size bitmaps behind a blocked page. The next frame
    // uses the latest camera and pointer state after a display slot opens.
    // The third slot covers the frame being drawn while two await display.
    if (inFlight >= 3) {
      waitingForDisplay = true;
      return;
    }
    if (
      readyToRender &&
      !pending &&
      !hidden &&
      !viewing &&
      !lite &&
      (!started || (!covered && scrollY < viewport.height))
    ) {
      pending = true;
      requestAnimationFrame(frame);
    }
  }
  function wakeRope() {
    sleeping = false;
    quiet = 0;
    requestFrame();
  }
  let stirred = false;
  function drift() {
    idleTimer = 0;
    stirred = true;
    if (
      hidden ||
      scrollY > 0 ||
      viewing ||
      down ||
      drag ||
      grabYaw !== null ||
      !sleeping ||
      twisting ||
      reduce
    )
      return;
    // Give the existing Verlet chain a small lateral impulse, strongest at the tag.
    const breeze = (Math.random() < 0.5 ? -1 : 1) * (0.00075 + 0.00055 * Math.random());
    for (let i = 1; i <= N; i++) Q[i].x -= (breeze * i) / N;
    wakeRope();
  }
  handlers.theme = (e) => {
    options.theme = e.theme;
    applyAll();
  };
  handlers.visibility = (e) => {
    hidden = e.hidden;
    last = null;
    releaseKeys();
    requestFrame();
  };
  handlers.scroll = (e) => {
    const previous = scrollY,
      wasCovered = covered;
    scrollY = e.scrollY;
    covered = !!e.covered;
    if (
      (wasCovered && !covered) ||
      (previous >= viewport.height && scrollY < viewport.height) ||
      (previous > 0 && scrollY === 0)
    )
      requestFrame();
  };
  cv.addEventListener(
    'webglcontextlost',
    () => {
      readyToRender = false;
      send('failed');
    },
    { once: true }
  );
  function flipCard() {
    play('card');
    flipFrom = flip;
    flipT = flipT ? 0 : Math.PI;
    flipStart = performance.now();
    send(
      'announce',
      flipT
        ? tr('Kontak di belakang kartu.', 'Contact details on the back.')
        : tr('Bagian depan kartu.', 'Front of the card.')
    );
    requestFrame();
  }

  /* Camera stages: 0 nametag, 1 monitor, 2 full desk */
  const cur = { x: 0, y: 0, d: 5, e: 0, par: 1, cover: 0, orbit: 0 },
    tgt = {},
    from = {},
    KEYS = Object.keys(cur);
  let elapsed = 0,
    duration = 0,
    cameraTime = 0;
  let stage = 0,
    ox = 0,
    oy = 0,
    tx = 0,
    ty = 0;
  const look = new V();
  const stageT = (s) => cameraMod.computeStagePose(THREE, viewport, s);
  function setTgt(ms) {
    Object.assign(from, cur);
    Object.assign(tgt, stageT(stage));
    duration = reduce ? 0 : ms;
    elapsed = 0;
    cameraTime = performance.now();
    requestFrame();
  }
  // Retain this offscreen resolve only for devices that decline native MSAA.
  const motion = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace });
  const still = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace });
  const resolveCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const resolveQuad = shadersMod.createResolveQuad(THREE, motion.texture);
  if (software) {
    const { createDeskPainter } = modules[5];
    paint = createDeskPainter({
      cv,
      cam,
      V,
      artwork: await artwork,
      screen,
      wallpaper,
      mount,
      earth,
      legend,
      pendant,
      lampHome,
      lampDiameter,
      bloom,
      wallDay,
      wallNight,
      wallMix,
      roomFrame,
      cardShadow,
      penumbra,
      cardG,
      fc,
      bc,
      front,
      back,
      CW,
      CH,
      mouse,
      footprint,
      stride,
      RM,
      across,
      rPos,
      rUv,
      strapM,
      activeKeys,
      satinLight,
      options
    });
  }
  const cardNormal = new V(),
    toEye = new V();
  function renderDesk(highRes, cardChanged, stationary, now) {
    if (paint) return paint(daylight, highRes, cardChanged, stationary, now);
    // WebGL culls back faces after binding their textures. Skip the hidden
    // print before submission, keeping the solid edge and its shadow intact.
    cardNormal.set(0, 0, 1).applyQuaternion(cardG.quaternion);
    const side = toEye.subVectors(cam.position, cardG.position).dot(cardNormal);
    front.visible = side > front.position.z;
    back.visible = side < back.position.z;
    if (nativeAA) return renderer.render(scene, cam);
    const target = highRes ? still : motion;
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    resolveQuad.material.uniforms.image.value = target.texture;
    resolveQuad.material.uniforms.moving.value = !highRes;
    renderer.render(resolveQuad, resolveCam);
  }
  let supersample = false;
  // Ignore isolated stalls and time between gestures. Limit only moving frames on slower GPUs.
  // Keep the native resolution cap stable during interaction to prevent visible jumps.
  function layout() {
    const w = viewport.width,
      h = viewport.height;
    // Use native density up to the pixel budget of the integrated GPU.
    const compact = touch || w < 620;
    const { pixelWidth, pixelHeight } = viewport;
    const budget = compact ? 3200000 : 4200000;
    const scale = Math.min(1, Math.sqrt(budget / (pixelWidth * pixelHeight)));
    // Allocate once. Resizing the WebGL canvas at the start of every scroll stalls the GPU.
    // Pass physical sizes directly. Three.js floors fractional CSS dimensions times DPR.
    if (renderer)
      renderer.setDrawingBufferSize(
        Math.round(pixelWidth * scale),
        Math.round(pixelHeight * scale),
        1
      );
    else {
      const factor =
        compact && viewport.dpr < 2
          ? Math.min(2 / viewport.dpr, Math.sqrt(budget / (pixelWidth * pixelHeight)))
          : scale;
      const width = Math.round(pixelWidth * factor),
        height = Math.round(pixelHeight * factor);
      paint.resize(width, height);
      // Match the largest settled projection. Keep headroom for the slight
      // perspective skew, and leave fullscreen at its own native resolution.
      // Keep the original desktop pixels for the card close-up and reuse
      // the painter's mip levels for smaller projections.
    }
    if (renderer && !nativeAA) {
      supersample =
        cv.width / w < 1.65 &&
        Math.max(cv.width, cv.height) * 2 <= renderer.capabilities.maxTextureSize &&
        cv.width * cv.height <= 2200000;
      motion.setSize(cv.width, cv.height);
      still.setSize(supersample ? cv.width * 2 : 1, supersample ? cv.height * 2 : 1);
    }
    // Preserve the wide shot's framing on tall screens. Move the line of
    // sight down across the desk instead of rushing into the display.
    // The page surface handles the transition at every aspect ratio.
    if (furnished)
      wallMod.updateRoomFrame({ roomFrame, wallDay, wide: stageT(2), width: w, height: h });
    // A compact screen needs the shade above the bezel rather than beside it.
    const reach = THREE.MathUtils.smoothstep(w / h, 0.95, 1.8);
    const drop = THREE.MathUtils.smoothstep(w / h, 1.38, 1.8);
    // Hang the pendant from the room ceiling. Keep it high on desktop and
    // give tall layouts extra cable so it reads as an architectural light.
    lampHome.set(1.17 + 0.97 * reach, 2.15 - 0.18 * drop + Math.max(0, 1 - w / h) * 0.42, -1.54);
    placePendant();
    wallRegion.set(
      roomFrame.x - roomFrame.width / 2,
      roomFrame.top - roomFrame.height,
      1 / roomFrame.width,
      1 / roomFrame.height
    );
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    setTgt(0);
  }
  layout();
  handlers.resize = (e) => {
    // Keep the last desk frame intact behind the fullscreen transition.
    if (viewing) {
      deferredSize = e.viewport;
      return;
    }
    if (Object.keys(e.viewport).every((key) => e.viewport[key] === viewport[key])) return;
    Object.assign(viewport, e.viewport);
    controlsDirty = true;
    layout();
  };
  Object.assign(cur, stageT(options.stage || 0));
  stage = options.stage || 0;
  setTgt(0);

  /* Pointer and keyboard interactions */
  const ray = new THREE.Raycaster(),
    ndc = new THREE.Vector2(),
    plane = new THREE.Plane(),
    hit = new V(),
    off = new V();
  let down = null;
  function setRay(x, y) {
    ndc.set((x / viewport.width) * 2 - 1, 1 - (y / viewport.height) * 2);
    ray.setFromCamera(ndc, cam);
  }
  // The entire keyboard opens the project list. Test one box instead of every bevel.
  const keyboardHit = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.068, 0.5));
  keyboardHit.position.set(MX, 0.034, 0.86);
  keyboardHit.updateMatrixWorld();
  const targets = [front, back, cardBody, ...clip.children, strap, screen, keyboardHit];
  function what(x, y) {
    setRay(x, y);
    const h = ray.intersectObjects(targets, false)[0];
    if (!h) return null;
    if (h.object === screen) return { k: 'screen', x: h.uv.x * SW, y: (1 - h.uv.y) * SH };
    if (h.object === keyboardHit) return { k: 'projects' };
    if (h.object === strap) return null;
    if (
      h.object === front &&
      flip === 0 &&
      stage === 0 &&
      isBarcode(h.uv.x * CWpx, (1 - h.uv.y) * CHpx)
    )
      return { k: 'card', save: true };
    if (h.object === back && flip === Math.PI) {
      const bx = h.uv.x * CWpx,
        by = (1 - h.uv.y) * CHpx;
      const r = backRegions.find((r) => bx >= r.x0 && bx <= r.x1 && by >= r.y0 && by <= r.y1);
      if (r) return { k: 'card', link: r.link };
    }
    return { k: 'card' };
  }
  function showProjects() {
    send('projects');
  }
  function scrollAt(w, delta) {
    if (w?.k === 'screen' && wallpaper.value < 1) browseProjects(delta);
    else if (stage === 2 && delta > 0) showProjects();
    else goStage(stage + delta);
  }
  handlers.pointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    const w = what(e.clientX, e.clientY);
    if (e.pointerType === 'mouse' && !reduce && stage === 2) {
      clickUntil = performance.now() + 145;
      requestFrame();
    }
    down = { x: e.clientX, y: e.clientY, id: e.pointerId, w, moved: false };
    if (w?.k === 'card') {
      plane.set(new V(0, 0, 1), -P[N].z);
      ray.ray.intersectPlane(plane, hit);
      off.subVectors(P[N], hit);
    }
  };
  let hoverPoint = null,
    cursorPending = false;
  function updateCursor() {
    cursorPending = false;
    if (!hoverPoint || down) return;
    const w = what(hoverPoint.clientX, hoverPoint.clientY);
    hoverPoint = null;
    send('cursor', !w ? '' : w.k === 'card' && !w.link && !w.save ? 'grab' : 'pointer');
  }
  handlers.pointermove = (e) => {
    if (!e.isPrimary) return;
    if (down) {
      const dx = e.clientX - down.x,
        dy = e.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) > 7) {
        down.moved = true;
        if (down.w?.k === 'card') {
          drag = true;
          dragT.copy(P[N]);
          wakeRope();
          send('cursor', 'grabbing');
        }
      }
      if (drag) {
        setRay(e.clientX, e.clientY);
        if (ray.ray.intersectPlane(plane, hit)) {
          dragT.copy(hit).add(off);
          tmp.subVectors(dragT, A).clampLength(0, RL * 0.995);
          dragT.copy(A).add(tmp);
        }
      } else if (
        scrollY <= 0 &&
        e.pointerType !== 'mouse' &&
        !down.sw &&
        Math.abs(dy) > 48 &&
        Math.abs(dy) > Math.abs(dx) * 1.25
      ) {
        down.sw = true;
        scrollAt(down.w, dy < 0 ? 1 : -1);
      }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    if (scrollY > 0) return;
    if (!reduce && (!software || stage === 2)) {
      tx = e.clientX / viewport.width - 0.5;
      ty = e.clientY / viewport.height - 0.5;
      requestFrame();
    }
    hoverPoint = e;
    if (!cursorPending) {
      cursorPending = true;
      requestAnimationFrame(updateCursor);
    }
  };
  function releasePointer(e) {
    if (!down || e.pointerId !== down.id) return;
    const d = down;
    down = null;
    hoverPoint = null;
    send('cursor', '');
    if (drag) {
      // Verlet stores velocity as the position difference. Drop the stale pre-drag sample.
      Q[N].copy(P[N]);
      drag = false;
      wakeRope();
    }
    if (e.type !== 'pointerup' || d.moved || d.sw) return;
    if (!d.w) {
      if (stage === 2 && e.pointerType === 'mouse') play('click');
      return;
    }
    const w = d.w;
    if (w.save) {
      play('click');
      send('saveContact');
      return;
    }
    if (w.k !== 'card' || stage !== 0 || w.link) play(w.k === 'projects' ? 'keyDown' : 'click');
    if (w.link) {
      send('contact', contacts.indexOf(w.link));
      return;
    }
    if (w.k === 'projects') {
      showProjects();
      return;
    }
    if (scrollY > 0) send('top');
    if (w.k === 'card') {
      if (stage !== 0) goStage(0);
      else flipCard();
      return;
    }
    if (stage === 0) goStage(1);
    else if (options.monitorFallback) openMonitor();
    else send('monitorTap', { x: w.x, y: w.y });
  }
  handlers.pointerup = handlers.pointercancel = handlers.lostpointercapture = releasePointer;
  handlers.monitorFallback = () => {
    options.monitorFallback = true;
  };
  handlers.navigate = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      if (stage === 0) goStage(1);
      else browseProjects(e.key === 'ArrowRight' ? 1 : -1);
      return;
    }
    if (e.key.toLowerCase() === 'f' && stage === 0 && !e.repeat) {
      flipCard();
      return;
    }
    if (stage < 2 && (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ')) {
      goStage(stage + 1);
    }
    if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      goStage(stage - 1);
    }
  };

  /* Stage transitions */
  function goStage(s) {
    s = Math.max(0, Math.min(2, s));
    if (s === stage) return;
    stage = s;
    controlsDirty = true;
    setTgt(500);
  }
  let wt = -Infinity,
    wacc = 0,
    dirY = 0,
    consumed = false,
    wheelTarget = null;
  handlers.wheel = (e) => {
    if (scrollY > 0 || drag) return;
    const now = performance.now(),
      sign = Math.sign(e.deltaY);
    // Keep the trackpad's momentum on its initial target while the camera moves.
    if (now - wt > 145 || sign !== dirY) {
      wacc = 0;
      consumed = false;
      wheelTarget = e.canvas ? what(e.clientX, e.clientY) : null;
    }
    wt = now;
    dirY = sign;
    // Keep the last 3D frame intact while CSS slides the text over it.
    // The transition now blends that frame into the page background without moving the camera.
    // Ignore only the tail of the gesture that opened the page, not a fresh reading scroll.
    if (!consumed && stage === 2 && sign > 0 && wheelTarget?.k !== 'screen') {
      send('scrollBy', e.deltaY);
      return;
    }
    if (consumed) return;
    wacc += Math.abs(e.deltaY) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewport.height : 1);
    if (wacc >= 36) {
      consumed = true;
      scrollAt(wheelTarget, sign);
    }
  };
  let started = false,
    controlsDirty = true;

  let acc = 0,
    last = null;
  const pts = P.map((p) => p.clone()),
    path = [...pre, ...pts];
  const projectControls = cameraMod.createControlProjector({
    THREE,
    cam,
    cv,
    viewport,
    software,
    renderer,
    nativeAA,
    resolveQuad,
    lampHome,
    lampDiameter,
    mount,
    meridian,
    legend,
    globeRadius,
    rimRadius,
    screen,
    monitorX: MX,
    monitorY: MY,
    cardGroup: cardG,
    strapPoints: pts,
    strapHalfWidth: HW
  });
  function frame(now) {
    pending = false;
    if (hidden || viewing || lite || !readyToRender) {
      last = null;
      return;
    }
    // Time asleep is not simulation time. Start a fresh gesture with one
    // physics step instead of jumping through up to four steps at once.
    const dt = last === null ? DT : Math.min(0.067, Math.max(0, (now - last) / 1000));
    last = now;
    const moving = !sleeping;
    if (moving) {
      acc += dt;
      while (acc >= DT) {
        stepRope();
        acc -= DT;
        let energy = 0;
        for (let i = 1; i <= N; i++) energy += P[i].distanceToSquared(Q[i]);
        quiet = !drag && energy < 1e-7 ? quiet + 1 : 0;
        if (quiet >= 10) {
          sleeping = true;
          acc = 0;
          break;
        }
      }
    }
    const spin =
      reduce || grabYaw !== null ? 1 : THREE.MathUtils.smootherstep(now - spinStart, 0, 560);
    if (grabYaw === null) {
      earth.rotation.y = THREE.MathUtils.lerp(startYaw, endYaw, spin);
      earth.rotation.x = THREE.MathUtils.lerp(startTilt, latitude(), spin);
    }
    // Long browser stalls must not skip the entire dolly in one frame.
    if (elapsed < duration && now > cameraTime) {
      elapsed = Math.min(duration, elapsed + Math.min(50, now - cameraTime));
      cameraTime = now;
    }
    const t = duration ? elapsed / duration : 1;
    // The projected size is proportional to 1/d. Ease that size so both
    // directions cover the same screen distance at the same pace.
    const progress = t * t * (3 - 2 * t);
    const ease = (progress * from.d) / ((1 - progress) * tgt.d + progress * from.d);
    for (const k of KEYS) cur[k] = THREE.MathUtils.lerp(from[k], tgt[k], ease);
    scene.fog.near = cur.d + 1.2;
    scene.fog.far = cur.d + 7;
    wallpaper.value = THREE.MathUtils.smoothstep(cur.cover, 0.32, 0.9);
    satinLight.material.opacity = (0.165 - 0.08 * daylight) * (1 - wallpaper.value);
    satinLight.visible = satinLight.material.opacity > 0.001;
    satinLight.position.x = MX - (cur.orbit + ox) * 0.18;
    // Keep the Canvas camera still between zooms so pointer tracking only
    // repaints the physical mouse. WebGL continues to orbit the desk.
    const parallax = reduce || software ? 0 : cur.par;
    const nx = tx * 0.44 * parallax,
      ny = -ty * 0.22 * parallax;
    ox = THREE.MathUtils.damp(ox, nx, 16, dt);
    oy = THREE.MathUtils.damp(oy, ny, 16, dt);
    const cardChanged = moving || flip !== flipT || twisting;
    if (cardChanged) {
      const turn = reduce ? 1 : THREE.MathUtils.smootherstep(now - flipStart, 0, 480);
      flip = turn === 1 ? flipT : THREE.MathUtils.lerp(flipFrom, flipT, turn);
      if (twisting || turn < 1 || turns[sections] !== flip) twisting = stepTwist(dt, flip);
      // Clear the bezel without transferring the bend of the strap to the card's rotation.
      // Physics uses fixed steps. Blend the last two so display timing jitter
      // cannot freeze the strap for one frame and double its step in the next.
      const blend = sleeping ? 1 : acc / DT;
      for (let i = 0; i <= N; i++) pts[i].lerpVectors(Q[i], P[i], blend);
      dir.subVectors(pts[N], pts[N - 4]).normalize();
      const clearance = Math.max(0, mF + 0.009 + CW * 0.5 * Math.abs(Math.sin(flip)) - pts[N].z);
      for (let i = 0; i <= N; i++) pts[i].z += clearance * (i / N) ** 2;
      cardG.position.copy(pts[N]);
      qT.setFromUnitVectors(up, dir);
      qF.setFromAxisAngle(Y, flip);
      cardG.quaternion.copy(qT).multiply(qF);
      lowerEdge
        .set(0, -CLIP - CH, 0)
        .applyQuaternion(cardG.quaternion)
        .add(cardG.position);
      const lift = Math.max(0, lowerEdge.y);
      cardShadow.position.set(lowerEdge.x + 0.21 * lift, 0.0015, lowerEdge.z - 0.15 * lift);
      cardShadow.scale.set(0.19 + CW * Math.abs(Math.cos(flip)) + lift, 0.14 + lift * 1.5, 1);
      cardShadow.material.opacity = 0.5 / (1 + lift * 6);
      cardShadow.visible = lift < 0.55;
      updStrap(path, flip);
      if (renderer) renderer.shadowMap.needsUpdate = true;
    }
    look.set(cur.x, cur.y, 0);
    cam.position.set(cur.x + cur.orbit + ox, cur.y + cur.e + oy, cur.d);
    cam.lookAt(look);
    const swinging = moveLamp(dt),
      dimming = updateLighting(dt);
    const typing = moveKeys(now, dt),
      tracking = moveMouse(now, dt);
    // The small shade swing stays inside the stationary click target.
    const controlsMoving = t < 1 || Math.abs(nx - ox) + Math.abs(ny - oy) > 1e-4;
    let controls;
    if (controlsDirty || controlsMoving || (liveMonitor && cardChanged)) {
      mount.updateMatrixWorld();
      controls = projectControls(t < 1, stage);
      if (renderer && monitorActive) {
        const edge = Math.min(1, Math.max(0.16, (controls.bounds.cardRight + 10) / SW));
        screen.material.uniforms.coveredFrom.value = edge;
        screenShade.scale.x = edge;
        screenShade.position.x = MX - 0.96 * (1 - edge);
      }
    }
    controlsDirty = controlsMoving;
    // Resolve a single higher-resolution frame when interaction and physics settle.
    const animating =
      swinging ||
      dimming ||
      typing ||
      tracking ||
      spin < 1 ||
      t < 1 ||
      !sleeping ||
      flip !== flipT ||
      twisting ||
      Math.abs(nx - ox) + Math.abs(ny - oy) > 1e-4;
    // Do not drop to motion resolution for a tiny pointer movement.
    // Stop the parallax below the subpixel threshold before resolving the final frame.
    // Only zoom and room-wide lighting changes need a moving-frame pixel budget.
    // Canvas already separates the diffuse light from full-resolution detail.
    // Keep its buffers allocated throughout a stationary light change.
    const highRes = software ? t === 1 : supersample && !animating && grabYaw === null;
    // Resolve clipped antialiased edges once when the interaction settles.
    const cardSettled = cardChanged && !animating && grabYaw === null;
    if (paint && cardSettled) paint.invalidate();
    renderDesk(highRes, cardChanged && !cardSettled, t === 1 && !drag, now);
    // Commit the rendered bezel and its DOM projection as a single frame.
    if (inWorker) {
      inFlight++;
      send('frame', { image: cv.transferToImageBitmap(), controls });
    } else if (controls) send('controls', controls);
    if (!started) {
      started = true;
      send('ready');
    }
    if (!animating) last = null;
    if (animating) requestFrame();
    else {
      if (wantWallpaper) setTimeout(() => handlers.prepareWallpaper(), 120);
      if (!reduce && !viewing && scrollY === 0 && !down && grabYaw === null)
        // The badge first stirs soon after the opening still has faded.
        idleTimer = setTimeout(drift, stirred ? 11000 + Math.random() * 10000 : 1100);
    }
  }
  // The browser compiles page and scene shaders on the same few threads, and the driver
  // finishes each one on its first draw. Doing all of that at once leaves the page unable
  // to draw or scroll for seconds. Prepare three materials at a time and draw each new program in its own frame.
  async function warmUp() {
    const layer = 31,
      meshes = new Map(),
      drawn = new Set();
    cam.layers.set(layer);
    scene.traverse((o) => {
      if (o.isLight) o.layers.enable(layer);
      if (o.isMesh && !meshes.has(o.material)) meshes.set(o.material, o);
    });
    const queue = [...meshes.values()];
    const total = queue.length;
    let prepared = 0;
    const lane = async () => {
      for (let mesh; (mesh = queue.pop()); ) {
        const { visible, frustumCulled } = mesh;
        if (!nativeAA) renderer.setRenderTarget(motion);
        const compiled = renderer.compileAsync(mesh, cam, scene);
        renderer.setRenderTarget(null);
        await compiled;
        send('progress', 0.46 + 0.48 * (++prepared / total));
        const program = renderer.properties.get(mesh.material).currentProgram;
        if (drawn.has(program)) continue;
        drawn.add(program);
        await new Promise(requestAnimationFrame);
        mesh.visible = true;
        mesh.frustumCulled = false;
        mesh.layers.enable(layer);
        if (!nativeAA) renderer.setRenderTarget(motion);
        renderer.render(scene, cam);
        renderer.setRenderTarget(null);
        mesh.visible = visible;
        mesh.frustumCulled = frustumCulled;
        mesh.layers.disable(layer);
      }
    };
    await Promise.all([lane(), lane(), lane()]);
    cam.layers.set(0);
  }
  // Compile with the final shader features while the CPU prepares the prints.
  // Changing the artwork later only changes sampler contents.
  strapM.map = dark ? straps.dark : straps.light;
  // Compile against the same color space as the two offscreen render targets.
  let programs;
  if (renderer) {
    // A white texel leaves plain materials unchanged and lets them share the
    // programs of the textured ones. Fewer large shaders compile on a first visit.
    const dot = surface();
    dot.width = dot.height = 1;
    const ink = dot.getContext('2d');
    ink.fillStyle = '#fff';
    ink.fillRect(0, 0, 1, 1);
    const white = mkTex(dot);
    scene.traverse(({ material }) => {
      if (!material?.isMeshStandardMaterial || material.map) return;
      material.map = white;
      material.onBeforeCompile = detailMap;
    });
    // compileAsync() skips the shadow pass. Match its fog-free, linear target here
    // so that shader does not compile during the first frame.
    const depth = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      side: THREE.BackSide,
      map: strapM.map
    });
    renderer.setRenderTarget(new THREE.WebGLRenderTarget(1, 1));
    renderer.compile(new THREE.Mesh(core, depth), cam, scene);
  }
  scene.fog = new THREE.Fog(0xeaecee, cur.d + 1.2, cur.d + 7);
  if (renderer) {
    renderer.setRenderTarget(null);
    if (!nativeAA) renderer.setRenderTarget(motion);
    renderer.setRenderTarget(null);
    programs = warmUp();
  }
  // The QR encoder is only needed when painting the back. Let GPU compilation
  // and asset loading get underway before this synchronous worker import.
  if (inWorker) {
    try {
      importScripts('assets/vendor/qrcode.js');
    } catch {}
  }
  prepareQR(inWorker ? self.qrcode : qr);
  [portrait, desktopImage] = await Promise.all([portraitReady, initialDesktop]);
  await prepareCardThemes(true);
  applyAll();
  await programs;
  // Let the strap settle first, so the badge appears exactly where the opening still shows it.
  for (let i = 0; i < 240; i++) stepRope();
  readyToRender = true;
  requestFrame();
  // Bake the remaining three card language/theme variants lazily after first frame.
  setTimeout(() => {
    if (!hidden && cardVariants.size < 4) prepareCardThemes(false);
  }, 1200);
  return handlers;
}
if (typeof document === 'undefined') {
  self.onmessage = async ({ data }) => {
    if (data.type !== 'start') return;
    self.onmessage = null;
    try {
      const handlers = await startStudio(data);
      self.onmessage = ({ data }) => handlers[data.type]?.(data);
    } catch (error) {
      console.error(error);
      self.postMessage({ type: 'failed' });
    }
  };
}
