export function createMonitor({
  state,
  THREE,
  scene,
  renderer,
  software,
  hardware,
  MONITOR,
  SW,
  SH,
  sc,
  surface,
  mkTex,
  artworkTexture,
  shadersMod,
  handlers,
  curP,
  requestFrame,
  options,
  getDesktop,
  cardVariants,
  printTexture,
  drawDesktop,
  lifecycle,
  input,
  cam
}) {
  /* monitor */
  const { x: MX, y: MY, width: MW, height: MH, depth: MD } = MONITOR;
  const mL = MX - MW / 2,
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
  if (!software && (!kb || !clip || !housing || !mouse)) throw new Error('Incomplete desk model');
  mouse.position.set(1.19, 0, 0.86);
  if (renderer) {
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
  }
  scene.add(software ? mouse : hardware.scene);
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
  const panels = new Map([[state.dark, initialPanel]]);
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
    if (panel.hasDesktop === !!panel.desktop && panel.project === state.project) return;
    panel.hasDesktop = !!panel.desktop;
    panel.project = state.project;
    const g = panel.reflection.image.getContext('2d');
    g.clearRect(0, 0, 160, 96);
    g.save();
    g.translate(0, 96);
    g.scale(1, -1);
    if ('filter' in g) {
      g.filter = 'blur(5px)';
      g.drawImage(panel.slide.image, 5, 0, 150, 96);
    } else {
      g.globalAlpha = 0.24;
      for (let offset = -4; offset <= 4; offset += 2)
        g.drawImage(panel.slide.image, 5 + offset, offset / 2, 150, 96);
    }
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
  // The display stays almost parallel to the camera. Use its full glyph detail
  // instead of letting anisotropic filtering select an extra-soft mip level.
  // The close-up shows the lower left corner of the display. Keep cropped slide text out of it.
  // Only the camera, reflection and Canvas cache depend on the close-up.
  // All camera positions use the same desktop, separate from fullscreen slides.
  const wallpaper = { value: 1 };
  let screen,
    screenShade,
    glow,
    currentPanel = initialPanel;
  if (renderer) {
    screen = new THREE.Mesh(
      new THREE.PlaneGeometry(MONITOR.displayWidth, MONITOR.displayHeight),
      shadersMod.createScreenMaterial(THREE, initialPanel.slide)
    );
    screen.position.set(MX, MY, mF + 0.0012);
    scene.add(screen);
    // Write depth before shading the metal and glass behind the active display.
    screen.renderOrder = -1;
    glow = new THREE.PointLight(0xffffff, 0, 2.8, 2);
    glow.position.set(MX, MY - 0.2, 0.6);
    scene.add(glow);
    // Only the lanyard and clasp cast onto the display. Restrict the shadow
    // shader to their side of the panel while the desktop is in front.
    screenShade = new THREE.Mesh(
      screen.geometry,
      new THREE.ShadowMaterial({ opacity: 0.24, depthWrite: false })
    );
    screenShade.position.set(MX, MY, mF + 0.003);
    screenShade.renderOrder = 2;
    screenShade.receiveShadow = true;
    scene.add(screenShade);
  } else {
    screen = new THREE.Object3D();
    screen.position.set(MX, MY, mF + 0.0012);
    scene.add(screen);
  }
  const display = {
    get image() {
      return currentPanel.slide.image;
    },
    get projectionScale() {
      return cam.projectionMatrix.elements[5];
    }
  };
  const projectLights = [0xffbaca, 0xb6d4ef, 0xf8ce9e];
  let monitorTint;
  function updateMonitorLight(p) {
    if (!glow) return;
    glow.color.set(monitorTint ?? p.c);
    glow.intensity = monitorTint ? (state.dark ? 0.56 : 0.19) : state.dark ? 0.32 : 0.08;
  }
  handlers.monitorLight = ({ light }) => {
    monitorTint = projectLights[light];
    updateMonitorLight(curP());
    requestFrame();
  };
  let monitorActive = false;
  handlers.monitorReady = () => {
    state.liveMonitor = true;
    monitorActive = true;
    input.controlsDirty = true;
  };
  handlers.monitorCover = (e) => {
    monitorActive = !!e.active;
    if (renderer && !monitorActive) {
      screen.material.uniforms.coveredFrom.value = 1;
      screenShade.scale.x = 1;
      screenShade.position.x = MX;
    }
    input.controlsDirty = true;
    requestFrame();
  };

  handlers.prepareWallpaper = () => {
    if (lifecycle.disposed) return;
    // An idle page can still have a busy rendering worker. Input takes priority;
    // defer until the current animation settles instead of dropping the preload.
    if (input.hidden || state.viewing || state.project >= 0 || input.scrollY > 0) return;
    if (input.pending || input.waitingForDisplay) {
      input.wantWallpaper = true;
      return;
    }
    input.wantWallpaper = false;
    const mode = state.dark ? 'light' : 'dark';
    const language = options.lang;
    getDesktop(mode + '-' + language).then((image) => {
      if (
        lifecycle.disposed ||
        !image ||
        input.hidden ||
        state.viewing ||
        state.project >= 0 ||
        input.scrollY > 0 ||
        mode === options.theme ||
        language !== options.lang
      )
        return;
      if (input.pending || input.waitingForDisplay) {
        input.wantWallpaper = true;
        return;
      }
      const panel = preparePanel(mode === 'dark', image, null);
      if (renderer) {
        renderer.initTexture(panel.slide);
        renderer.initTexture(panel.reflection);
      }
    });
    if (renderer) {
      renderer.initTexture(state.straps[mode]);
      const other = cardVariants.get(language + ':' + mode);
      if (other) {
        renderer.initTexture(printTexture(other.front));
        renderer.initTexture(printTexture(other.back));
      }
    }
  };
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
    state.paint?.prepareMonitor(panel.slide.image);
    panel.slide.needsUpdate = true;
    return panel;
  }
  state.showPanel = (p) => {
    const panel = preparePanel(state.dark, state.desktopImage, state.finderImage);
    currentPanel = panel;
    if (renderer) screen.material.uniforms.slide.value = panel.slide;
    satinLight.material.map = panel.reflection;
    state.paint?.monitorChanged();
    updateMonitorLight(p);
  };
  return {
    MX,
    MY,
    mL,
    mR,
    mT,
    mB,
    mF,
    mouse,
    clip,
    screen,
    screenShade,
    display,
    wallpaper,
    satinLight,
    get active() {
      return monitorActive;
    }
  };
}
