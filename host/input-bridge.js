// Forwards workspace pointer, key, visibility, and control events to the studio or worker.
export function bridgeInput({
  workspace,
  viewer,
  globe,
  lamp,
  signal,
  send,
  monitor,
  scroll,
  scene,
  watchStartup
}) {
  globe.addEventListener('rotate-globe', (e) => send('rotate', { detail: e.detail }), { signal });
  globe.addEventListener('reset-globe', () => send('reset'), { signal });
  lamp.addEventListener('click', () => send('lamp'), { signal });
  addEventListener('blur', () => send('blur'), { signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      watchStartup();
      send('visibility', { hidden: document.hidden });
    },
    { signal }
  );
  const tide = workspace.querySelector('.project-tide');
  function pointer(e) {
    if ((scroll.scrolled && e.type === 'pointermove' && !e.buttons) || tide.contains(e.target))
      return;
    const { screen } = scene;
    if (e.type === 'pointermove' && screen && scene.stage > 0) {
      viewer.expand.classList.toggle(
        'reveal',
        e.clientX >= screen.left &&
          e.clientX <= screen.right &&
          e.clientY >= screen.top &&
          e.clientY <= screen.bottom
      );
    }
    if (!e.isPrimary || e.target.closest('button')) return;
    if (e.type === 'pointerdown' && e.button === 0) {
      try {
        workspace.setPointerCapture(e.pointerId);
      } catch {}
    }
    const { pointerId, pointerType, button, buttons, isPrimary, clientX, clientY } = e;
    send(e.type, { pointerId, pointerType, button, buttons, isPrimary, clientX, clientY });
  }
  for (const type of [
    'pointerdown',
    'pointermove',
    'pointerup',
    'pointercancel',
    'lostpointercapture'
  ])
    workspace.addEventListener(type, pointer, { signal });
  addEventListener(
    'keydown',
    (e) => {
      if (
        scrollY > 0 ||
        e.isComposing ||
        viewer.dialog.open ||
        document.getElementById('lb').open ||
        (e.target instanceof Element &&
          e.target.closest('input,textarea,select,[contenteditable],.tx'))
      )
        return;
      const { key, code, ctrlKey, metaKey, altKey, repeat } = e;
      if (scene.stage === 2) send('keydown', { code, ctrlKey, metaKey, altKey, repeat });
      if (ctrlKey || altKey || metaKey) return;
      if (
        e.target instanceof Element &&
        ((key === ' ' && e.target.closest('button')) || e.target.closest('a,dialog'))
      )
        return;
      // Like the wheel, these keys scroll the page until the scene can respond.
      if (!scene.ready && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' '].includes(key)) return;
      if (
        ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'PageUp'].includes(key) ||
        (scene.stage < 2 && ['ArrowDown', 'PageDown', ' '].includes(key))
      ) {
        e.preventDefault();
        monitor.cancelWallpaper();
        if (
          (key === 'ArrowLeft' || key === 'ArrowRight') &&
          monitor.browse(key === 'ArrowRight' ? 1 : -1)
        )
          return;
        send('navigate', { key, repeat });
      } else if (key.toLowerCase() === 'f' && !repeat) send('navigate', { key });
    },
    { signal }
  );
  addEventListener(
    'keyup',
    (e) => {
      if (scene.ready) send('keyup', { code: e.code });
    },
    { signal }
  );
}
