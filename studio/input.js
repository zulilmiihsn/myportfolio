import { CARD, isBarcode, KEYBOARD, MONITOR, SCREEN } from './config.js?v=82';
export function bindInput({
  THREE,
  handlers,
  options,
  cam,
  badge,
  monitor,
  lanyard,
  backRegions,
  send,
  play,
  openMonitor,
  browseProjects,
  flipCard,
  requestFrame,
  wakeRope,
  setTgt,
  input,
  lifecycle,
  keyboard
}) {
  const { contacts, software, viewport, reduce } = options;
  const { front, back, cardBody } = badge;
  const { wallpaper, clip, screen, MX } = monitor;
  const { tmp, strap, P, Q, N, RL, A, dragT, ZV } = lanyard;
  const { pressKey, releaseKey, releaseKeys } = keyboard;
  const { width: SW, height: SH } = SCREEN;
  const { widthPx: CWpx, heightPx: CHpx } = CARD;
  const V = THREE.Vector3;
  handlers.keydown = (e) => pressKey(e, input.stage === 2 && input.scrollY === 0);
  handlers.keyup = releaseKey;
  handlers.blur = releaseKeys;
  const ray = new THREE.Raycaster(),
    ndc = new THREE.Vector2(),
    plane = new THREE.Plane(),
    hit = new V(),
    off = new V();

  function setRay(x, y) {
    ndc.set((x / Math.max(1, viewport.width)) * 2 - 1, 1 - (y / Math.max(1, viewport.height)) * 2);
    ray.setFromCamera(ndc, cam);
  }
  // The entire keyboard opens the project list. Test one box instead of every bevel.
  const keyboardHit = new THREE.Mesh(
    new THREE.BoxGeometry(KEYBOARD.width, KEYBOARD.height, KEYBOARD.depth)
  );
  keyboardHit.position.set(MX, KEYBOARD.height / 2, KEYBOARD.z);
  keyboardHit.updateMatrixWorld();
  lifecycle.trackScene(keyboardHit);
  const screenHit = screen.isMesh
    ? screen
    : new THREE.Mesh(new THREE.PlaneGeometry(MONITOR.displayWidth, MONITOR.displayHeight));
  if (!screen.isMesh) {
    screenHit.position.copy(screen.position);
    screenHit.updateMatrixWorld();
    lifecycle.trackScene(screenHit);
  }
  const targets = [
    front,
    back,
    cardBody,
    ...(clip.isMesh ? [clip] : clip.children),
    strap,
    screenHit,
    keyboardHit
  ];
  function what(x, y) {
    setRay(x, y);
    const h = ray.intersectObjects(targets, false)[0];
    if (!h) return null;
    if (h.object === screenHit) return { k: 'screen', x: h.uv.x * SW, y: (1 - h.uv.y) * SH };
    if (h.object === keyboardHit) return { k: 'projects' };
    if (h.object === strap) return null;
    if (
      h.object === front &&
      input.flip === 0 &&
      input.stage === 0 &&
      isBarcode(h.uv.x * CWpx, (1 - h.uv.y) * CHpx)
    )
      return { k: 'card', save: true };
    if (h.object === back && input.flip === Math.PI) {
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
    else if (input.stage === 2 && delta > 0) showProjects();
    else goStage(input.stage + delta);
  }
  handlers.pointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    const w = what(e.clientX, e.clientY);
    if (e.pointerType === 'mouse' && !reduce && input.stage === 2) {
      input.clickUntil = performance.now() + 145;
      requestFrame();
    }
    input.down = { x: e.clientX, y: e.clientY, id: e.pointerId, w, moved: false };
    if (w?.k === 'card') {
      plane.set(ZV, -P[N].z);
      ray.ray.intersectPlane(plane, hit);
      off.subVectors(P[N], hit);
    }
  };
  let hoverPoint = null,
    cursorPending = false;
  function updateCursor() {
    cursorPending = false;
    if (!hoverPoint || input.down) return;
    const w = what(hoverPoint.clientX, hoverPoint.clientY);
    hoverPoint = null;
    send('cursor', !w ? '' : w.k === 'card' && !w.link && !w.save ? 'grab' : 'pointer');
  }
  handlers.pointermove = (e) => {
    if (!e.isPrimary) return;
    if (input.down) {
      const dx = e.clientX - input.down.x,
        dy = e.clientY - input.down.y;
      if (!input.down.moved && Math.hypot(dx, dy) > 7) {
        input.down.moved = true;
        if (input.down.w?.k === 'card') {
          input.drag = true;
          dragT.copy(P[N]);
          wakeRope();
          send('cursor', 'grabbing');
        }
      }
      if (input.drag) {
        setRay(e.clientX, e.clientY);
        if (ray.ray.intersectPlane(plane, hit)) {
          dragT.copy(hit).add(off);
          tmp.subVectors(dragT, A).clampLength(0, RL * 0.995);
          dragT.copy(A).add(tmp);
        }
      } else if (
        input.scrollY <= 0 &&
        e.pointerType !== 'mouse' &&
        !input.down.sw &&
        Math.abs(dy) > 48 &&
        Math.abs(dy) > Math.abs(dx) * 1.25
      ) {
        input.down.sw = true;
        scrollAt(input.down.w, dy < 0 ? 1 : -1);
      }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    if (input.scrollY > 0) return;
    if (!reduce && (!software || input.stage === 2)) {
      input.tx = e.clientX / Math.max(1, viewport.width) - 0.5;
      input.ty = e.clientY / Math.max(1, viewport.height) - 0.5;
      requestFrame();
    }
    hoverPoint = e;
    if (!cursorPending) {
      cursorPending = true;
      lifecycle.schedule(updateCursor);
    }
  };
  function releasePointer(e) {
    if (!input.down || e.pointerId !== input.down.id) return;
    const d = input.down;
    input.down = null;
    hoverPoint = null;
    send('cursor', '');
    if (input.drag) {
      // Verlet stores velocity as the position difference. Drop the stale pre-drag sample.
      Q[N].copy(P[N]);
      if (reduce && input.drag) for (let i = 1; i <= N; i++) Q[i].copy(P[i]);
      input.drag = false;
      wakeRope();
    }
    if (e.type !== 'pointerup' || d.moved || d.sw) return;
    if (!d.w) {
      if (input.stage === 2 && e.pointerType === 'mouse') play('click');
      return;
    }
    const w = d.w;
    if (w.save) {
      play('click');
      send('saveContact');
      return;
    }
    if (w.k !== 'card' || input.stage !== 0 || w.link)
      play(w.k === 'projects' ? 'keyDown' : 'click');
    if (w.link) {
      send('contact', contacts.indexOf(w.link));
      return;
    }
    if (w.k === 'projects') {
      showProjects();
      return;
    }
    if (input.scrollY > 0) send('top');
    if (w.k === 'card') {
      if (input.stage !== 0) goStage(0);
      else flipCard();
      return;
    }
    if (input.stage === 0) goStage(1);
    else if (options.monitorFallback) openMonitor();
    else send('monitorTap', { x: w.x, y: w.y });
  }
  handlers.pointerup = handlers.pointercancel = handlers.lostpointercapture = releasePointer;
  handlers.monitorFallback = () => {
    options.monitorFallback = true;
  };
  handlers.navigate = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      if (input.stage === 0) goStage(1);
      else browseProjects(e.key === 'ArrowRight' ? 1 : -1);
      return;
    }
    if (e.key.toLowerCase() === 'f' && input.stage === 0 && !e.repeat) {
      flipCard();
      return;
    }
    if (input.stage < 2 && (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ')) {
      goStage(input.stage + 1);
    }
    if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      goStage(input.stage - 1);
    }
  };

  /* Stage transitions */
  function goStage(s) {
    s = Math.max(0, Math.min(2, s));
    if (s === input.stage) return;
    input.stage = s;
    input.controlsDirty = true;
    setTgt(500);
  }
  let wt = -Infinity,
    wacc = 0,
    dirY = 0,
    consumed = false,
    wheelTarget = null;
  handlers.wheel = (e) => {
    if (input.scrollY > 0 || input.drag) return;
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
    if (!consumed && input.stage === 2 && sign > 0 && wheelTarget?.k !== 'screen') {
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
}
