/** Free-running on real building boxes: ledge grab, shimmy, pull-up, wall-run, rooftop leap, landing roll. */
const HANG_DROP = 1.95;      // feet below the roof edge while hanging
const STAND_OFF = 0.42;      // capsule distance from the wall face
const ROLL_FALL_SPEED = 9;   // m/s downward before a landing counts as hard
const rad = d => d * Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export function toBox(proxy) {
  const [x, y, z] = proxy.position, [hx, hy, hz] = proxy.halfExtents;
  const r = rad(Number(proxy.rotationY) || 0);
  return { x, z, hx, hz, top: y + hy, bottom: y - hy, cos: Math.cos(r), sin: Math.sin(r), radius: Math.hypot(hx, hz) };
}
const toLocal = (b, x, z) => [(x - b.x) * b.cos - (z - b.z) * b.sin, (x - b.x) * b.sin + (z - b.z) * b.cos];
const toWorld = (b, lx, lz) => [b.x + lx * b.cos + lz * b.sin, b.z - lx * b.sin + lz * b.cos];
const inside = (b, x, z, pad = 0) => { const [lx, lz] = toLocal(b, x, z); return Math.abs(lx) <= b.hx + pad && Math.abs(lz) <= b.hz + pad; };

export function createFreeRunSystem({ colliders = [], onEffect = () => {}, onMessage = () => {}, playClip = () => {}, damage = () => {} } = {}) {
  const boxes = colliders.filter(c => c?.position && c?.halfExtents).map(toBox).filter(b => b.top > 1.2);
  let move = null, cooldown = 0;
  const stats = { grabs: 0, pullUps: 0, wallRuns: 0, leaps: 0, rolls: 0, hardLandings: 0 };
  const nearby = (x, z, reach) => boxes.filter(b => Math.hypot(b.x - x, b.z - z) <= b.radius + reach);

  /** Nearest wall face in front of the player, within `reach` metres. */
  function findWall(position, yaw, reach) {
    const [x, y, z] = position, fx = -Math.sin(rad(yaw)), fz = -Math.cos(rad(yaw));
    const list = nearby(x, z, reach + 1);
    for (let d = .1; d <= reach; d += .1) {
      for (const b of list) {
        if (b.top <= y + .6 || b.bottom > y + 1.8 || !inside(b, x + fx * d, z + fz * d)) continue;
        if (inside(b, x, z)) continue;
        const [lx, lz] = toLocal(b, x, z);
        const axis = Math.abs(lx) - b.hx > Math.abs(lz) - b.hz ? 'x' : 'z';
        const sign = Math.sign(axis === 'x' ? lx : lz) || 1;
        const along = axis === 'x' ? clamp(lz, -b.hz + .3, b.hz - .3) : clamp(lx, -b.hx + .3, b.hx - .3);
        return { box: b, axis, sign, along };
      }
    }
    return null;
  }
  function facePoint(wall, along, offset, y) {
    const b = wall.box;
    const [x, z] = wall.axis === 'x' ? toWorld(b, wall.sign * (b.hx + offset), along) : toWorld(b, along, wall.sign * (b.hz + offset));
    return [x, y, z];
  }
  function wallYaw(wall) {
    const [x, , z] = facePoint(wall, wall.along, 1, 0), [x2, , z2] = facePoint(wall, wall.along, 0, 0);
    return Math.atan2(-(x2 - x), -(z2 - z)) * 180 / Math.PI;
  }
  function hang(wall, from) {
    const to = facePoint(wall, wall.along, STAND_OFF, wall.box.top - HANG_DROP);
    move = { type: 'hang', wall, from, to, t: 0, yaw: wallYaw(wall) };
    stats.grabs++;
    onEffect('parkour', to);
  }

  /** Jump pressed on the ground: wall-run up a tall face, or leap to another roof. */
  function tryJump(state) {
    if (move || !state.grounded || state.traversing || !state.running) return false;
    if (tryLeap(state)) return true;
    const wall = findWall(state.position, state.facingYaw, 1.5);
    if (!wall) return false;
    const rise = wall.box.top - state.position[1];
    if (rise < 2.2) return false;
    const reachable = rise <= 5.4;
    const start = state.position.slice();
    const end = facePoint(wall, wall.along, STAND_OFF, reachable ? wall.box.top - HANG_DROP : start[1] + 2.1);
    move = { type: 'wall-run', wall, from: start, to: end, t: 0, duration: .35 + (end[1] - start[1]) * .14, reachable, yaw: wallYaw(wall) };
    stats.wallRuns++;
    onEffect('parkour', start);
    return true;
  }

  function tryLeap(state) {
    if (move || !state.grounded || !state.running || state.position[1] < 1.5) return false;
    const [x, y, z] = state.position, fx = -Math.sin(rad(state.facingYaw)), fz = -Math.cos(rad(state.facingYaw));
    const list = nearby(x, z, 11);
    const roof = list.find(b => Math.abs(b.top - y) < .6 && inside(b, x, z, .15));
    if (!roof || inside(roof, x + fx * 1.2, z + fz * 1.2)) return false;
    for (let d = 2; d <= 9; d += .25) {
      const px = x + fx * d, pz = z + fz * d;
      const target = list.find(b => b !== roof && b.top <= y + 1.1 && b.top >= y - 6 && inside(b, px, pz, -.1));
      if (!target) continue;
      const land = [x + fx * (d + .7), target.top + .04, z + fz * (d + .7)];
      if (!inside(target, land[0], land[2])) { land[0] = px; land[2] = pz; }
      // A taller block between the two roofs stops the leap.
      if (list.some(b => b !== roof && b !== target && b.top > Math.max(y, target.top) + .9 && inside(b, x + fx * d * .5, z + fz * d * .5))) return false;
      move = { type: 'leap', from: [x, y, z], to: land, t: 0, duration: clamp(d / 7.5, .5, 1.15), yaw: state.facingYaw };
      stats.leaps++;
      onEffect('jump', move.from);
      return true;
    }
    return false;
  }

  /** Airborne and pushing toward a wall whose edge is within arm's reach: grab it. */
  function tryGrab(state, pushing) {
    if (move || cooldown > 0 || state.grounded || state.traversing || !pushing) return false;
    const wall = findWall(state.position, state.facingYaw, .75);
    if (!wall) return false;
    const rise = wall.box.top - state.position[1];
    if (rise < 1.1 || rise > 2.4) return false;
    hang(wall, state.position.slice());
    return true;
  }

  /** Advances the active move. input: {x, y (negative = forward), jump, drop} */
  function step(dt, input = {}) {
    if (!move) return null;
    const m = move;
    m.t += dt;
    if (m.type === 'wall-run') {
      const p = Math.min(1, m.t / m.duration);
      const position = lerp(m.from, m.to, smooth(p));
      if (p >= 1) {
        if (m.reachable) hang(m.wall, position);
        else { move = null; cooldown = .8; return { position, yaw: m.yaw, clip: 'Ara_WallHop', done: true }; }
      }
      return { position, yaw: m.yaw, clip: 'Ara_WallRun' };
    }
    if (m.type === 'hang') {
      if (m.t < .18) return { position: lerp(m.from, m.to, smooth(m.t / .18)), yaw: m.yaw, clip: 'Ara_LedgeHang' };
      if (input.drop || input.y > .7) {
        move = null; cooldown = .6;
        return { position: m.to.slice(), yaw: m.yaw, clip: 'Ara_WallHop', done: true };
      }
      if (m.t > .32 && (input.jump || input.y < -.7)) {
        const b = m.wall.box;
        const top = facePoint(m.wall, m.wall.along, -.6, b.top + .04);
        move = { type: 'pull-up', from: m.to.slice(), to: top, t: 0, duration: .82, yaw: m.yaw };
        stats.pullUps++;
        return { position: m.to.slice(), yaw: m.yaw, clip: 'Ara_LedgePullUp' };
      }
      let clip = 'Ara_LedgeHang';
      if (Math.abs(input.x) > .35) {
        const rightX = Math.cos(rad(m.yaw)), rightZ = -Math.sin(rad(m.yaw));
        const probe = facePoint(m.wall, m.wall.along + .1, STAND_OFF, 0), base = facePoint(m.wall, m.wall.along, STAND_OFF, 0);
        const direction = Math.sign((probe[0] - base[0]) * rightX + (probe[2] - base[2]) * rightZ) || 1;
        const limit = (m.wall.axis === 'x' ? m.wall.box.hz : m.wall.box.hx) - .3;
        m.wall.along = clamp(m.wall.along + direction * Math.sign(input.x) * 1.15 * dt, -limit, limit);
        m.to = facePoint(m.wall, m.wall.along, STAND_OFF, m.wall.box.top - HANG_DROP);
        clip = 'Ara_LedgeShimmyLeft';
      }
      return { position: m.to.slice(), yaw: m.yaw, clip };
    }
    const p = Math.min(1, m.t / m.duration);
    let position;
    if (m.type === 'pull-up') {
      // Rise first, then step inward, so the body does not pass through the edge.
      const up = smooth(clamp(p / .65, 0, 1)), over = smooth(clamp((p - .55) / .45, 0, 1));
      position = [m.from[0] + (m.to[0] - m.from[0]) * over, m.from[1] + (m.to[1] - m.from[1]) * up, m.from[2] + (m.to[2] - m.from[2]) * over];
    } else {
      position = lerp(m.from, m.to, p);
      position[1] += Math.sin(Math.PI * p) * 1.25;
    }
    const clip = m.type === 'pull-up' ? 'Ara_LedgePullUp' : 'Ara_WallHop';
    if (p >= 1) {
      move = null; cooldown = .25;
      return { position: m.to.slice(), yaw: m.yaw, clip, done: true, grounded: true, roll: m.type === 'leap' };
    }
    return { position, yaw: m.yaw, clip };
  }

  function landed(fallSpeed, state) {
    if (fallSpeed < ROLL_FALL_SPEED) return null;
    stats.hardLandings++;
    if (state.moving || state.running) {
      stats.rolls++;
      playClip('Ara_Roll', .75);
      return 'roll';
    }
    damage(Math.round((fallSpeed - ROLL_FALL_SPEED) * 5 + 4));
    onMessage('Hard landing · keep moving to roll out of a fall');
    return 'hurt';
  }

  return {
    tryJump, tryLeap, tryGrab, step, landed,
    update: dt => { cooldown = Math.max(0, cooldown - dt); },
    cancel: () => { move = null; cooldown = .6; },
    isActive: () => Boolean(move),
    getState: () => ({ ...stats, mode: move?.type || null, buildingCount: boxes.length })
  };
}
