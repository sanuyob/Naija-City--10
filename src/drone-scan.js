import * as pc from 'playcanvas';

/** Fictional in-world CCTV scan: a beam from the scout drone to the real camera head, with scan rings and a holographic readout. */
export const SCAN_RANGE = 14;
export const BREAK_RANGE = 18;
export const SCAN_SECONDS = 4.5;
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function createScanSession({ cameras, hasLineOfSight = () => true, onComplete = () => {}, onMessage = () => {} }) {
  let target = null, progress = 0, phase = 'idle', hold = 0;
  const unlocked = new Set();
  const aim = camera => camera.pivot?.getPosition ? camera.pivot.getPosition().toArray() : camera.viewPosition;
  function candidate(from) {
    let best = null, bestDistance = SCAN_RANGE;
    for (const camera of cameras) {
      const d = distance(from, aim(camera));
      if (d < bestDistance && hasLineOfSight(from, aim(camera))) { best = camera; bestDistance = d; }
    }
    return best;
  }
  function start(from) {
    if (phase === 'scanning') return false;
    const found = candidate(from);
    if (!found) { onMessage('Fly the drone within sight of a CCTV camera'); return false; }
    target = found; progress = 0; phase = 'scanning';
    return true;
  }
  function update(dt, from) {
    if (!from) { target = null; phase = 'idle'; progress = 0; return; }
    if (phase === 'scanning') {
      if (distance(from, aim(target)) > BREAK_RANGE || !hasLineOfSight(from, aim(target))) {
        phase = 'broken'; hold = 1.4; onMessage('Scan link broken'); return;
      }
      progress = Math.min(1, progress + dt / SCAN_SECONDS);
      if (progress >= 1) {
        phase = 'success'; hold = 3.2;
        const first = !unlocked.has(target.id);
        unlocked.add(target.id);
        onComplete(target, first);
      }
    } else if (phase !== 'idle') {
      hold -= dt;
      if (hold <= 0) { phase = 'idle'; target = null; progress = 0; }
    }
  }
  return {
    start, update, candidate, aim,
    restore: ids => { for (const id of Array.isArray(ids) ? ids : []) unlocked.add(id); },
    getState: () => ({ phase, progress, targetId: target?.id || null, targetName: target?.name || null, unlocked: [...unlocked] }),
    getTarget: () => target
  };
}

export function createDroneScan({ app, camera, cameras, getDroneState, hasLineOfSight, onComplete, onMessage, openFeed, faceDrone = () => {} }) {
  const session = createScanSession({ cameras, hasLineOfSight, onComplete, onMessage });
  const violet = new pc.Color(.72, .38, 1), amber = new pc.Color(1, .68, .18), green = new pc.Color(.25, 1, .6), red = new pc.Color(1, .25, .2);
  let clock = 0, textClock = 0, sound = null;

  // Holographic readout: a canvas texture on a world-space plane beside the scanned camera.
  const canvas = document.createElement('canvas');
  canvas.width = 384; canvas.height = 192;
  const context = canvas.getContext('2d');
  const texture = new pc.Texture(app.graphicsDevice, { width: 384, height: 192, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR });
  texture.setSource(canvas);
  const material = new pc.StandardMaterial();
  material.useLighting = false; material.useFog = false;
  material.diffuse = new pc.Color(0, 0, 0);
  material.emissive = new pc.Color(1, 1, 1);
  material.emissiveMap = texture;
  material.opacityMap = texture; material.opacityMapChannel = 'a';
  material.blendType = pc.BLEND_NORMAL; material.depthWrite = false; material.cull = pc.CULLFACE_NONE;
  material.update();
  const panel = new pc.Entity('drone-scan-hologram');
  panel.addComponent('render', { type: 'plane', material, castShadows: false, receiveShadows: false });
  panel.enabled = false;
  app.root.addChild(panel);

  function readout(state) {
    const colour = state.phase === 'success' ? '#40ff99' : state.phase === 'broken' ? '#ff4d40' : '#ffb02e';
    context.clearRect(0, 0, 384, 192);
    context.fillStyle = 'rgba(24,8,40,.62)'; context.fillRect(0, 0, 384, 192);
    context.strokeStyle = colour; context.lineWidth = 4; context.strokeRect(4, 4, 376, 184);
    context.fillStyle = colour; context.font = '700 28px monospace';
    context.fillText(state.phase === 'success' ? 'ACCESS GRANTED' : state.phase === 'broken' ? 'LINK LOST' : 'HANDSHAKE ' + Math.round(state.progress * 100) + '%', 20, 46);
    context.fillStyle = '#e9d8ff'; context.font = '18px monospace';
    context.fillText(String(state.targetName || '').slice(0, 32), 20, 76);
    // Invented glyph stream; purely decorative.
    const glyphs = '◇◆△▽○●□■╳╱╲';
    for (let row = 0; row < 3; row++) {
      let line = '';
      for (let i = 0; i < 28; i++) line += glyphs[Math.floor(clock * 9 + i * 3 + row * 5) % glyphs.length];
      context.fillText(line, 20, 108 + row * 20);
    }
    context.fillRect(20, 166, 344 * state.progress, 10);
    texture.upload();
  }

  function ring(centre, radius, axis, spin, colour, fraction = 1) {
    const steps = 28;
    let previous = null;
    for (let i = 0; i <= steps * fraction; i++) {
      const a = i / steps * Math.PI * 2 + spin, c = Math.cos(a) * radius, s = Math.sin(a) * radius;
      const p = axis === 'y' ? new pc.Vec3(centre[0] + c, centre[1], centre[2] + s)
        : axis === 'x' ? new pc.Vec3(centre[0], centre[1] + c, centre[2] + s)
        : new pc.Vec3(centre[0] + c, centre[1] + s, centre[2]);
      if (previous && i % 4 !== 0) app.drawLine(previous, p, colour);
      previous = p;
    }
  }

  function draw(from, to, state) {
    const colour = state.phase === 'success' ? green : state.phase === 'broken' ? red : amber;
    const start = new pc.Vec3(from[0], from[1] - .05, from[2]);
    if (state.phase !== 'broken') {
      // Projection cone: strands from the drone lens fanning around the camera head.
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2 + clock * 2.4;
        app.drawLine(start, new pc.Vec3(to[0] + Math.cos(a) * .42, to[1] + Math.sin(a) * .3, to[2] + Math.sin(a) * .2), i % 2 ? violet : colour);
      }
      // Data packets travelling along the link.
      for (let i = 0; i < 6; i++) {
        const t = (clock * .9 + i / 6) % 1;
        ring([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t], .07, 'y', clock * 6, violet);
      }
    }
    ring(to, .62, 'y', clock * 2.2, colour, state.phase === 'scanning' ? Math.max(.08, state.progress) : 1);
    ring(to, .5, 'x', -clock * 3.1, violet);
    ring(to, .74, 'z', clock * 1.4, colour);
    ring([to[0], to[1] - .35 + (clock % 1) * .7, to[2]], .4, 'y', 0, violet);
  }

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'drone-scan-button';
  button.hidden = true;
  document.getElementById('rpg-interface')?.appendChild(button);
  function press() {
    const drone = getDroneState();
    if (!drone?.active) return false;
    const state = session.getState();
    if (state.phase === 'success') return openFeed(state.targetId);
    return session.start(drone.position);
  }
  button.addEventListener('pointerdown', event => { event.preventDefault(); event.stopPropagation(); press(); });
  const onKey = event => { if (event.key?.toLowerCase() === 'h' && !event.repeat) press(); };
  window.addEventListener('keydown', onKey);

  function audio(state) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!sound) {
      try {
        const ctx = new AudioContext();
        const voice = type => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; g.gain.value = 0; o.connect(g).connect(ctx.destination); o.start(); return { o, g }; };
        sound = { ctx, rotor: voice('sawtooth'), scan: voice('sine') };
      } catch { return; }
    }
    const { ctx, rotor, scan } = sound, now = ctx.currentTime;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    rotor.o.frequency.setTargetAtTime(92 + Math.sin(clock * 31) * 4, now, .05);
    rotor.g.gain.setTargetAtTime(state.flying ? .018 : 0, now, .12);
    scan.o.frequency.setTargetAtTime(420 + state.progress * 700 + Math.sin(clock * 24) * 60, now, .02);
    scan.g.gain.setTargetAtTime(state.phase === 'scanning' ? .03 : 0, now, .05);
  }

  function update(dt) {
    const drone = getDroneState();
    const flying = Boolean(drone?.active && !drone.cameraSuspended);
    clock += dt;
    session.update(dt, drone?.active ? drone.position : null);
    const state = session.getState(), target = session.getTarget();
    audio({ ...state, flying });
    panel.enabled = flying && Boolean(target);
    if (flying && target) {
      const to = session.aim(target);
      if (state.phase !== 'broken') faceDrone(to, dt);
      draw(drone.position, to, state);
      panel.setPosition(to[0], to[1] + 0.95, to[2]);
      panel.lookAt(camera.getPosition());
      panel.rotateLocal(-90, 0, 0);
      panel.rotateLocal(0, 180, 0);
      panel.setLocalScale(2.2, 1, 1.1);
      textClock += dt;
      if (textClock > .1) { textClock = 0; readout(state); }
    }
    // The pilot readout steps aside so the hologram on the camera can be seen.
    document.getElementById('rpg-interface')?.classList.toggle('drone-scanning', flying && Boolean(target));
    const near = flying && state.phase === 'idle' ? session.candidate(drone.position) : null;
    button.hidden = !(near || state.phase === 'success') || !flying;
    const label = state.phase === 'success' ? '▶ VIEW FEED' : '◎ SCAN LENS · H';
    if (button.textContent !== label) button.textContent = label;
  }
  return { update, press, getState: session.getState, restore: session.restore };
}
