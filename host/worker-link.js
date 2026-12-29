// Worker disposal and the canvas size measurements sent to it.
export function retireWorker(retired) {
  retired.onerror = null;
  retired.onmessage = ({ data: message }) => {
    if (message.type === 'frame') message.data.image.close();
  };
  try {
    retired.postMessage({ type: 'dispose' });
  } finally {
    // Give the worker a turn to process disposal before terminating it.
    setTimeout(() => retired.terminate(), 100);
  }
}

export function measureViewport(entry) {
  const { width, height } = entry.contentRect;
  const pixels = entry.devicePixelContentBoxSize?.[0];
  // Some Chromium configurations report CSS pixels in both observer boxes.
  return {
    width,
    height,
    dpr: devicePixelRatio,
    pixelWidth: Math.max(pixels?.inlineSize || 0, Math.round(width * devicePixelRatio)),
    pixelHeight: Math.max(pixels?.blockSize || 0, Math.round(height * devicePixelRatio))
  };
}

export function observeDevicePixels(observer, element) {
  // Start observing immediately so worker + WebGL2 context boot overlaps
  // with opening image decode instead of waiting for opening.complete.
  const box =
    'devicePixelContentBoxSize' in ResizeObserverEntry.prototype
      ? 'device-pixel-content-box'
      : 'content-box';
  observer.observe(element, { box });
}

// Draws the newest queued frame and returns its control positions.
export function presentFrame(frames, worker, canvas, display) {
  let data = frames.shift();
  if (!data) return;
  // After a page stall, skip stale images so input does not stay behind.
  while (frames.length > 1) {
    data.image.close();
    worker.postMessage({ type: 'presented' });
    const next = frames.shift();
    next.controls ??= data.controls;
    data = next;
  }
  if (canvas.width !== data.image.width) canvas.width = data.image.width;
  if (canvas.height !== data.image.height) canvas.height = data.image.height;
  display.transferFromImageBitmap(data.image);
  worker.postMessage({ type: 'presented' });
  return data.controls;
}
