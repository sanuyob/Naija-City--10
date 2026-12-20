import * as pc from 'playcanvas';

/** The player rigs have no punch clips, so strikes and guard aim the real arm and leg bones after the animation pass. */
export function createHeroFightPoses({ app, root }) {
  // Bone names differ between rigs (LeftArm on one, UpperArm_L on another).
  const ALIASES = {
    Arm: ['arm', 'upperarm'], ForeArm: ['forearm', 'lowerarm'], Hand: ['hand'],
    UpLeg: ['upleg', 'thigh'], Leg: ['leg', 'calf', 'shin'], Foot: ['foot']
  };
  const nodes = new Map();
  const visit = node => {
    const key = String(node.name || '').toLowerCase().replace(/^mixamorig:?/, '').replace(/[^a-z0-9]/g, '');
    if (!nodes.has(key)) nodes.set(key, node);
    (node.children || []).forEach(visit);
  };
  if (root) visit(root);
  const find = (side, part) => {
    const word = side.toLowerCase(), letter = word[0];
    for (const alias of ALIASES[part]) {
      const node = nodes.get(word + alias) || nodes.get(alias + letter) || nodes.get(letter + alias) || nodes.get(alias + word);
      if (node) return node;
    }
    return null;
  };
  const bones = {};
  for (const side of ['Left', 'Right']) for (const part of Object.keys(ALIASES)) {
    const node = find(side, part);
    if (node) bones[side + part] = node;
  }
  let active = null, t = 0, duration = 0;
  const from = new pc.Vec3(), to = new pc.Vec3(), delta = new pc.Quat(), result = new pc.Quat(), blendQ = new pc.Quat();

  function aim(name, childName, direction, weight) {
    const joint = bones[name], child = bones[childName];
    if (!joint || !child) return;
    from.sub2(child.getPosition(), joint.getPosition()).normalize();
    to.set(direction[0], direction[1], direction[2]).normalize();
    delta.setFromDirections(from, to);
    blendQ.slerp(pc.Quat.IDENTITY, delta, weight);
    result.mul2(blendQ, joint.getRotation());
    joint.setRotation(result);
  }
  function apply() {
    if (!active || !root?.parent) return;
    const yaw = root.parent.getEulerAngles && root.parent.forward;
    if (!yaw) return;
    // The player entity's -Z is forward.
    const f = [yaw.x, 0, yaw.z], r = [root.parent.right.x, 0, root.parent.right.z];
    const mix = (a, b, c) => [f[0] * a + r[0] * c, b, f[2] * a + r[2] * c];
    const progress = Number.isFinite(duration) ? Math.min(1, t / duration) : .5;
    const w = Number.isFinite(duration) ? Math.sin(Math.PI * Math.min(1, progress * 1.15)) : 1;
    const guard = side => {
      const s = side === 'Left' ? -1 : 1;
      aim(side + 'Arm', side + 'ForeArm', mix(.55, -.7, .2 * s), 1);
      aim(side + 'ForeArm', side + 'Hand', mix(.25, .95, -.3 * s), 1);
    };
    const extend = side => {
      const s = side === 'Left' ? -1 : 1;
      aim(side + 'Arm', side + 'ForeArm', mix(1, -.03, .05 * s), w);
      aim(side + 'ForeArm', side + 'Hand', mix(1, .03, -.12 * s), w);
    };
    if (active === 'block') { guard('Left'); guard('Right'); }
    else if (active === 'jab') { guard('Right'); extend('Left'); }
    else if (active === 'cross') { guard('Left'); extend('Right'); }
    else if (active === 'kick') {
      guard('Left'); guard('Right');
      aim('RightUpLeg', 'RightLeg', mix(1, -.12, .08), w);
      aim('RightLeg', 'RightFoot', mix(1, -.05, 0), w);
    } else if (active === 'grab') { extend('Left'); extend('Right'); }
  }
  const onRender = () => apply();
  app.on('framerender', onRender);
  return {
    set(name, seconds = 0) { active = name; t = 0; duration = seconds; },
    update(dt) { if (!active) return; t += dt; if (Number.isFinite(duration) && t >= duration) active = null; },
    getState: () => ({ active, boneCount: Object.keys(bones).length }),
    destroy: () => app.off('framerender', onRender)
  };
}
