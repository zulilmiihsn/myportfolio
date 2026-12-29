export function createLifecycle() {
  const images = new Set(),
    resources = new Set(),
    frames = new Map(),
    cleanups = [];
  let disposed = false;
  function own(image) {
    if (!image?.close) return image;
    if (disposed) {
      image.close();
      return null;
    }
    images.add(image);
    return image;
  }
  function close(image) {
    if (images.delete(image)) image.close();
  }
  function track(resource) {
    resources.add(resource);
    return resource;
  }
  function trackScene(scene) {
    scene.traverse((node) => {
      if (node.geometry) track(node.geometry);
      if (node.shadow) track(node.shadow);
      if (!node.material) return;
      for (const material of [node.material].flat()) {
        track(material);
        for (const value of Object.values(material)) if (value?.isTexture) track(value);
        for (const uniform of Object.values(material.uniforms ?? {}))
          if (uniform.value?.isTexture && !uniform.value.isRenderTargetTexture)
            track(uniform.value);
      }
    });
  }
  function schedule(callback, cancel) {
    if (disposed) {
      cancel?.();
      return;
    }
    const id = requestAnimationFrame((time) => {
      frames.delete(id);
      if (!disposed) callback(time);
    });
    frames.set(id, cancel);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const [id, cancel] of frames) {
      cancelAnimationFrame(id);
      cancel?.();
    }
    frames.clear();
    for (const cleanup of cleanups.reverse()) cleanup();
    for (const resource of resources) resource.dispose();
    resources.clear();
    for (const image of images) close(image);
  }
  return {
    release(resource) {
      if (resources.delete(resource)) resource.dispose();
    },
    own,
    close,
    track,
    trackScene,
    schedule,
    dispose,
    onDispose(fn) {
      cleanups.push(fn);
    },
    get disposed() {
      return disposed;
    }
  };
}
