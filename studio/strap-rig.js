import { createBadge } from './badge.js?v=83';
import { CARD, PALETTE as PAL } from './config.js?v=83';
import * as ropeMod from './rope.js?v=83';
export function createStrapRig({
  THREE,
  scene,
  renderer,
  monitor,
  art,
  software,
  surface,
  strapMap,
  artworkTexture,
  printedMap,
  maxAniso,
  reduce,
  input,
  cardShadow,
  play,
  send,
  tr,
  requestFrame
}) {
  const V = THREE.Vector3;
  const { clip, mL, mR, mB, mF, mT } = monitor;
  const { fc, bc } = art;
  let sleeping = false,
    quiet = 0,
    twisting = false,
    acc = 0;
  const { width: CW, height: CH, clip: CLIP } = CARD;
  const lowerEdge = new V();
  const badge = createBadge({
    renderer,
    THREE,
    scene,
    clip,
    fc,
    bc,
    CW,
    CH,
    CLIP,
    artworkTexture,
    printedMap,
    art
  });
  const { cardG } = badge;
  const lanyard = ropeMod.createLanyard({
    THREE,
    V,
    mL,
    mR,
    mB,
    mF,
    mT,
    software,
    renderer,
    surface,
    strapMap,
    scene,
    artworkTexture,
    maxAniso,
    PAL,
    reduce,
    cardG,
    CLIP,
    CH,
    input
  });
  const { N, P, Q, DT, sections, turns, stepTwist, updStrap, pre, stepRope } = lanyard;
  const up = new V(0, -1, 0),
    dir = new V(),
    qT = new THREE.Quaternion(),
    qF = new THREE.Quaternion(),
    Y = new V(0, 1, 0);
  let flipT = 0,
    flipFrom = 0,
    flipStart = 0;
  function wakeRope() {
    sleeping = false;
    quiet = 0;
    requestFrame();
  }
  function flipCard() {
    play('card');
    flipFrom = input.flip;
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
  const pts = P.map((p) => p.clone()),
    path = [...pre, ...pts];

  function update(now, dt) {
    const moving = !sleeping;
    if (moving) {
      acc += dt;
      while (acc >= DT) {
        stepRope();
        acc -= DT;
        let energy = 0;
        for (let i = 1; i <= N; i++) energy += P[i].distanceToSquared(Q[i]);
        quiet = !input.drag && energy < 1e-7 ? quiet + 1 : 0;
        if (quiet >= 10) {
          sleeping = true;
          acc = 0;
          break;
        }
      }
    }
    const cardChanged = moving || input.flip !== flipT || twisting;
    if (cardChanged) {
      const turn = reduce ? 1 : THREE.MathUtils.smootherstep(now - flipStart, 0, 480);
      input.flip = turn === 1 ? flipT : THREE.MathUtils.lerp(flipFrom, flipT, turn);
      if (twisting || turn < 1 || turns[sections] !== input.flip)
        twisting = stepTwist(dt, input.flip);
      // Clear the bezel without transferring the bend of the strap to the card's rotation.
      // Physics uses fixed steps. Blend the last two so display timing jitter
      // cannot freeze the strap for one frame and double its step in the next.
      const blend = sleeping ? 1 : acc / DT;
      for (let i = 0; i <= N; i++) pts[i].lerpVectors(Q[i], P[i], blend);
      dir.subVectors(pts[N], pts[N - 4]).normalize();
      const clearance = Math.max(
        0,
        mF + 0.009 + CW * 0.5 * Math.abs(Math.sin(input.flip)) - pts[N].z
      );
      for (let i = 0; i <= N; i++) pts[i].z += clearance * (i / N) ** 2;
      cardG.position.copy(pts[N]);
      qT.setFromUnitVectors(up, dir);
      qF.setFromAxisAngle(Y, input.flip);
      cardG.quaternion.copy(qT).multiply(qF);
      lowerEdge
        .set(0, -CLIP - CH, 0)
        .applyQuaternion(cardG.quaternion)
        .add(cardG.position);
      const lift = Math.max(0, lowerEdge.y);
      cardShadow.position.set(lowerEdge.x + 0.21 * lift, 0.0015, lowerEdge.z - 0.15 * lift);
      cardShadow.scale.set(0.19 + CW * Math.abs(Math.cos(input.flip)) + lift, 0.14 + lift * 1.5, 1);
      cardShadow.material.opacity = 0.5 / (1 + lift * 6);
      cardShadow.visible = lift < 0.55;
      updStrap(path, input.flip);
      if (renderer) renderer.shadowMap.needsUpdate = true;
    }

    return cardChanged;
  }
  return {
    badge,
    lanyard,
    pts,
    DT,
    stepRope,
    wakeRope,
    flipCard,
    update,
    get moving() {
      return !sleeping || input.flip !== flipT || twisting;
    },
    drift() {
      // Give the existing Verlet chain a small lateral impulse, strongest at the tag.
      const breeze = (Math.random() < 0.5 ? -1 : 1) * (0.00075 + 0.00055 * Math.random());
      for (let i = 1; i <= N; i++) Q[i].x -= (breeze * i) / N;
      wakeRope();
    }
  };
}
