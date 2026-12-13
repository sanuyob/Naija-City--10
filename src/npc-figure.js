import * as pc from 'playcanvas';

const materialCache = new WeakMap();
function material(app, rgb) {
  let map = materialCache.get(app);
  if (!map) { map = new Map(); materialCache.set(app, map); }
  const key = rgb.map(v => Math.round(v * 20)).join('-');
  if (!map.has(key)) {
    const m = new pc.StandardMaterial();
    m.name = 'NpcFigure_' + key; m.diffuse = new pc.Color(rgb[0], rgb[1], rgb[2]); m.gloss = 0.25; m.update();
    map.set(key, m);
  }
  return map.get(key);
}

/** Pure pose solver (degrees). Shared by walking pedestrians, seated drivers, evicted drivers. */
export function solvePose(mode, phase = 0, speed = 1, t = 0) {
  const swing = Math.min(1, speed / 1.6);
  const s = Math.sin(phase);
  const pose = { armL: 0, armR: 0, legL: 0, legR: 0, lean: 0, bob: 0, head: 0, armLZ: 0, armRZ: 0, crouch: 0 };
  if (mode === 'walk') {
    pose.legL = s * 32 * swing; pose.legR = -s * 32 * swing;
    pose.armL = -s * 26 * swing; pose.armR = s * 26 * swing;
    pose.bob = Math.abs(Math.cos(phase)) * 0.035 * swing; pose.lean = 4 * swing;
  } else if (mode === 'sit') {
    pose.legL = -88; pose.legR = -88; pose.armL = -55; pose.armR = -55; pose.crouch = 0.42;
  } else if (mode === 'handsUp') {
    pose.armL = -150 + Math.sin(t * 9) * 4; pose.armR = -150 - Math.sin(t * 9) * 4; pose.armLZ = 18; pose.armRZ = -18; pose.lean = -6;
  } else if (mode === 'wait') {
    pose.armL = Math.sin(t * 1.3) * 3; pose.armR = -Math.sin(t * 1.1) * 3; pose.bob = Math.sin(t * 1.6) * 0.006; pose.head = Math.sin(t * 0.5) * 18;
  } else if (mode === 'talk') {
    pose.armR = -35 + Math.sin(t * 4.2) * 22; pose.armL = 6; pose.head = Math.sin(t * 1.7) * 10; pose.bob = Math.sin(t * 2.2) * 0.008;
  } else if (mode === 'startle') {
    pose.armL = -95; pose.armR = -80; pose.lean = -12; pose.legL = 14; pose.legR = -10;
  } else if (mode === 'shelter') {
    pose.armL = -45; pose.armR = -45; pose.lean = 6; pose.head = -8; pose.bob = Math.sin(t * 3) * 0.004;
  }
  return pose;
}

/** Simple articulated figure (rigid primitives, no skinning) for background city life. */
export function createNpcFigure({ app, parent = app.root, skin = [0.35, 0.2, 0.12], shirt = [0.2, 0.3, 0.5], trousers = [0.15, 0.16, 0.2], height = 1.74 } = {}) {
  const scale = height / 1.74;
  const root = new pc.Entity('npc-figure');
  const body = new pc.Entity('body'); root.addChild(body);
  const part = (name, type, mat, pos, sc, host = body) => {
    const e = new pc.Entity(name);
    e.addComponent('render', { type, material: material(app, mat), castShadows: false, receiveShadows: false });
    e.setLocalPosition(...pos); e.setLocalScale(...sc); host.addChild(e); return e;
  };
  part('torso', 'box', shirt, [0, 1.17, 0], [0.42, 0.56, 0.24]);
  const head = part('head', 'sphere', skin, [0, 1.62, 0], [0.22, 0.25, 0.23]);
  const pivot = (name, x, y, host = body) => { const p = new pc.Entity(name); p.setLocalPosition(x, y, 0); host.addChild(p); return p; };
  const armLP = pivot('armL', -0.27, 1.4), armRP = pivot('armR', 0.27, 1.4);
  const legLP = pivot('legL', -0.1, 0.9), legRP = pivot('legR', 0.1, 0.9);
  part('armL-mesh', 'box', shirt, [0, -0.25, 0], [0.11, 0.52, 0.11], armLP);
  part('armR-mesh', 'box', shirt, [0, -0.25, 0], [0.11, 0.52, 0.11], armRP);
  part('legL-mesh', 'box', trousers, [0, -0.43, 0], [0.16, 0.86, 0.16], legLP);
  part('legR-mesh', 'box', trousers, [0, -0.43, 0], [0.16, 0.86, 0.16], legRP);
  root.setLocalScale(scale, scale, scale);
  parent.addChild(root);
  let phase = 0, time = 0, mode = 'idle';
  return {
    root,
    get mode() { return mode; },
    setMode(next) { mode = next; },
    place(x, y, z, yawDegrees) { root.setPosition(x, y, z); root.setEulerAngles(0, yawDegrees, 0); },
    update(dt, speed = 0, forceMode = null) {
      time += dt; phase += dt * (3 + speed * 3.2);
      const m = forceMode || mode || (speed > 0.15 ? 'walk' : 'wait');
      const p = solvePose(m === 'idle' ? (speed > 0.15 ? 'walk' : 'wait') : m, phase, speed, time);
      armLP.setLocalEulerAngles(p.armL, 0, p.armLZ); armRP.setLocalEulerAngles(p.armR, 0, p.armRZ);
      legLP.setLocalEulerAngles(p.legL, 0, 0); legRP.setLocalEulerAngles(p.legR, 0, 0);
      body.setLocalPosition(0, p.bob - p.crouch, 0); body.setLocalEulerAngles(p.lean, 0, 0);
      head.setLocalEulerAngles(0, p.head, 0);
      return p;
    },
    setVisible(on) { root.enabled = on; },
    destroy() { root.destroy(); }
  };
}
