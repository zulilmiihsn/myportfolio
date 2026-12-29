export function createLighting({
  THREE,
  scene,
  renderer,
  RoomEnvironment,
  options,
  reduce,
  software,
  deskM,
  deskEnv,
  wallMix,
  furnished,
  mouseShadow,
  screenShade,
  screen,
  nativeAA,
  pendantLight,
  handlers,
  requestFrame,
  lifecycle,
  state
}) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0xdfe2e8, 1);
  scene.add(hemi);
  if (renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer),
      room = new RoomEnvironment();
    try {
      scene.environment = lifecycle.track(lifecycle.track(pmrem.fromScene(room, 0.04)).texture);
    } finally {
      room.dispose();
      pmrem.dispose();
    }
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

  const { diffuser, reflector, lampLight, spill } = pendantLight;

  let daylight = state.dark ? 0 : 1;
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
    const target = state.dark ? 0 : 1;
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
    state.paint?.invalidate();
    requestFrame();
  };
  return {
    updateLighting,
    get daylight() {
      return daylight;
    }
  };
}
