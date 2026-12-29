export function compileStudio({
  THREE,
  cam,
  scene,
  renderer,
  nativeAA,
  motion,
  send,
  surface,
  mkTex,
  detailMap,
  strapM,
  core,
  lifecycle
}) {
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
        if (lifecycle.disposed) return;
        send('progress', 0.46 + 0.48 * (++prepared / total));
        const program = renderer.properties.get(mesh.material).currentProgram;
        if (program && drawn.has(program)) continue;
        if (program) drawn.add(program);
        await new Promise((resolve) => lifecycle.schedule(resolve, resolve));
        if (lifecycle.disposed) return;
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
  // Compile against the same color space as the two offscreen render targets.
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
  const target = new THREE.WebGLRenderTarget(1, 1);
  try {
    renderer.setRenderTarget(target);
    renderer.compile(new THREE.Mesh(core, depth), cam, scene);
  } finally {
    renderer.setRenderTarget(null);
    target.dispose();
    depth.dispose();
  }
  return warmUp();
}
