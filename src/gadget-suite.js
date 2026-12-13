import * as pc from 'playcanvas';

const A = new pc.Vec3(), B = new pc.Vec3();
const SCAN_COLOR = new pc.Color(1, 0.72, 0.12), LOCK_COLOR = new pc.Color(1, 0.35, 0.1);
const HOLO_COLOR = new pc.Color(0.2, 0.95, 0.85), HOLO_DIM = new pc.Color(0.08, 0.42, 0.4), HOLO_OBJ = new pc.Color(1, 0.3, 0.55);
const KEY_COLOR = new pc.Color(0.62, 0.35, 1), KEY_OK = new pc.Color(0.35, 1, 0.55);

export const GADGET_RULES = Object.freeze({
  scanner: { range: 24, cone: 0.82, duration: 1.4, cooldown: 3 },
  access: { range: 12, duration: 2.4, cooldown: 5 },
  holo: { radius: 95, scale: 0.0062, maxBuildings: 160 }
});

/** Pick the best scan target in front of the player: close and near the view axis. */
export function pickScanTarget(origin, forward, candidates, { range = 24, cone = 0.82 } = {}) {
  let best = null, bestScore = Infinity;
  for (const c of candidates) {
    const dx = c.position[0] - origin[0], dz = c.position[2] - origin[2], d = Math.hypot(dx, dz);
    if (d < 0.5 || d > range) continue;
    const dot = (dx * forward[0] + dz * forward[2]) / d;
    if (dot < cone) continue;
    const score = d * (1.6 - dot);
    if (score < bestScore) { bestScore = score; best = { ...c, distance: d }; }
  }
  return best;
}

/** Map world offsets into the hologram disc (heading-up). Returns null when outside the radius. */
export function projectToHolo(dx, dz, yawRadians, radius = GADGET_RULES.holo.radius) {
  const cos = Math.cos(yawRadians), sin = Math.sin(yawRadians);
  const rx = dx * cos - dz * sin, rz = dx * sin + dz * cos;
  if (Math.hypot(rx, rz) > radius) return null;
  return [rx, rz];
}

function circle(app, center, radius, color, segments = 28, tilt = [1, 0, 0], tilt2 = [0, 0, 1], depth = false) {
  for (let i = 0; i < segments; i++) {
    const a0 = i / segments * Math.PI * 2, a1 = (i + 1) / segments * Math.PI * 2;
    A.set(center.x + (tilt[0] * Math.cos(a0) + tilt2[0] * Math.sin(a0)) * radius, center.y + (tilt[1] * Math.cos(a0) + tilt2[1] * Math.sin(a0)) * radius, center.z + (tilt[2] * Math.cos(a0) + tilt2[2] * Math.sin(a0)) * radius);
    B.set(center.x + (tilt[0] * Math.cos(a1) + tilt2[0] * Math.sin(a1)) * radius, center.y + (tilt[1] * Math.cos(a1) + tilt2[1] * Math.sin(a1)) * radius, center.z + (tilt[2] * Math.cos(a1) + tilt2[2] * Math.sin(a1)) * radius);
    app.drawLine(A, B, color, depth);
  }
}

/**
 * Three gadgets that act on the world: identification scanner (rings + readout on the real target),
 * holographic map (heading-up miniature of real roads/buildings above the hand),
 * digital access key (beam + handshake rings on the real vehicle, then door/driver sequence).
 */
export function createGadgetSuite({
  app, camera, getPlayerState, getScanTargets = () => [], getRoutes = () => [], getBuildings = () => [], getWaypoint = () => null,
  getVehicles = () => [], getAccessCandidate = () => null, onAccess = () => false, audioSystem = null, onMessage = () => {}, onScan = () => {},
  notifyCityLife = () => {}, maxBuildings = GADGET_RULES.holo.maxBuildings
} = {}) {
  const state = { scan: null, scanCooldown: 0, marks: [], holo: { open: false, k: 0 }, access: null, accessCooldown: 0, time: 0 };
  const stats = { scans: 0, scanHits: 0, accessAttempts: 0, accessGranted: 0, holoOpens: 0, holoLinesLastFrame: 0 };

  function forward() {
    const f = camera.forward; const len = Math.hypot(f.x, f.z) || 1; return [f.x / len, 0, f.z / len];
  }
  const handPosition = player => ({ x: player.position[0] + 0.28, y: player.position[1] + 1.15, z: player.position[2] });

  function useScanner() {
    if (state.scanCooldown > 0) return { ok: false, message: `ID scanner recharging · ${state.scanCooldown.toFixed(1)}s` };
    const player = getPlayerState(); stats.scans++;
    const target = pickScanTarget(player.position, forward(), getScanTargets(), GADGET_RULES.scanner);
    state.scanCooldown = GADGET_RULES.scanner.cooldown;
    audioSystem?.playGadget?.('scanner');
    state.scan = { t: 0, target, origin: player.position.slice() };
    notifyCityLife('gadget', player.position);
    if (!target) return { ok: true, message: 'ID SCANNER · nothing identifiable in range.' };
    stats.scanHits++; onScan(target);
    return { ok: true, message: `ID SCANNER · ${target.label}${target.detail ? ' · ' + target.detail : ''}` };
  }

  function useHolo() {
    state.holo.open = !state.holo.open;
    if (state.holo.open) stats.holoOpens++;
    audioSystem?.playGadget?.(state.holo.open ? 'holo-open' : 'holo-close');
    return { ok: true, message: state.holo.open ? 'HOLO MAP · projecting local streets and objectives.' : 'HOLO MAP · projector folded.' };
  }

  function useAccess() {
    if (state.access) return { ok: false, message: 'Access handshake already running.' };
    if (state.accessCooldown > 0) return { ok: false, message: `Access key recharging · ${state.accessCooldown.toFixed(1)}s` };
    const player = getPlayerState(); stats.accessAttempts++;
    const candidate = getAccessCandidate(player.position, GADGET_RULES.access.range);
    if (!candidate) { audioSystem?.playGadget?.('access-denied'); state.accessCooldown = 1.5; return { ok: false, message: 'ACCESS KEY · no compatible vehicle in range.' }; }
    state.access = { t: 0, candidate }; audioSystem?.playGadget?.('access-scan');
    return { ok: true, message: `ACCESS KEY · linking to ${candidate.label}…` };
  }

  function drawScan(dt) {
    const sc = state.scan; if (!sc) return;
    sc.t += dt;
    const player = getPlayerState(), hand = handPosition(player);
    if (!sc.target) {
      // Empty sweep: a flat expanding ring from the player's feet.
      const r = Math.min(24, sc.t / GADGET_RULES.scanner.duration * 24);
      circle(app, { x: player.position[0], y: player.position[1] + 0.05, z: player.position[2] }, r, SCAN_COLOR, 36);
      if (sc.t > GADGET_RULES.scanner.duration) state.scan = null;
      return;
    }
    const p = sc.target.position, k = Math.min(1, sc.t / GADGET_RULES.scanner.duration);
    const height = sc.target.height || 1.9, radius = sc.target.radius || 0.8;
    // 1. a ring climbs the real target, 2. a lock bracket snaps on, 3. a beam links the scanner to it.
    circle(app, { x: p[0], y: p[1] + k * height, z: p[2] }, radius, SCAN_COLOR, 24);
    circle(app, { x: p[0], y: p[1] + (1 - k) * height, z: p[2] }, radius * 0.8, SCAN_COLOR, 24);
    A.set(hand.x, hand.y, hand.z); B.set(p[0], p[1] + height * 0.55, p[2]);
    app.drawLine(A, B, k < 1 ? SCAN_COLOR : LOCK_COLOR, false);
    if (k >= 1 && !sc.locked) { sc.locked = true; audioSystem?.playGadget?.('scanner-lock'); state.marks.push({ target: sc.target, ttl: 7 }); }
    if (sc.t > GADGET_RULES.scanner.duration + 0.25) state.scan = null;
  }

  function drawMarks(dt) {
    for (let i = state.marks.length - 1; i >= 0; i--) {
      const m = state.marks[i]; m.ttl -= dt;
      if (m.ttl <= 0) { state.marks.splice(i, 1); continue; }
      const live = m.target.live?.() || m.target.position;
      const pulse = 0.8 + 0.12 * Math.sin(state.time * 6);
      const r = (m.target.radius || 0.8) * pulse, y = live[1] + (m.target.height || 1.9) + 0.35;
      // Reticle above the target: a ring and four ticks – a world marker, not a UI box.
      circle(app, { x: live[0], y, z: live[2] }, 0.22, LOCK_COLOR, 14, [1, 0, 0], [0, 0, 1], false);
      circle(app, { x: live[0], y: live[1] + 0.05, z: live[2] }, r, LOCK_COLOR, 24);
    }
  }

  function drawAccess(dt) {
    const ac = state.access; if (!ac) return;
    ac.t += dt;
    const player = getPlayerState(), hand = handPosition(player), c = ac.candidate;
    const pos = c.live?.() || c.position, k = Math.min(1, ac.t / GADGET_RULES.access.duration);
    const color = k < 1 ? KEY_COLOR : KEY_OK;
    A.set(hand.x, hand.y, hand.z); B.set(pos[0], pos[1] + (c.height || 1.4), pos[2]);
    app.drawLine(A, B, color, false);
    // Hex-ish handshake rings turn around the real car, packets slide along the beam.
    const spin = ac.t * 3;
    for (let i = 0; i < 3; i++) circle(app, { x: pos[0], y: pos[1] + 0.25 + i * 0.5 + 0.2 * Math.sin(spin + i), z: pos[2] }, (c.radius || 2.4) * (0.75 + 0.05 * i), color, 6 + i * 2);
    for (let i = 0; i < 4; i++) { const t = (ac.t * 1.4 + i / 4) % 1; A.set(hand.x + (pos[0] - hand.x) * t, hand.y + (pos[1] + 1.4 - hand.y) * t, hand.z + (pos[2] - hand.z) * t); B.set(A.x, A.y + 0.15, A.z); app.drawLine(A, B, color, false); }
    if (k >= 1 && !ac.done) {
      ac.done = true; stats.accessGranted++; audioSystem?.playGadget?.('access-granted');
      state.accessCooldown = GADGET_RULES.access.cooldown;
      const ok = onAccess(c);
      onMessage(ok ? `ACCESS KEY · ${c.label} unlocked.` : 'ACCESS KEY · handshake failed.');
    }
    if (ac.t > GADGET_RULES.access.duration + 0.5) state.access = null;
  }

  function drawHolo(dt) {
    const h = state.holo;
    h.k += ((h.open ? 1 : 0) - h.k) * Math.min(1, dt * 7);
    if (h.k < 0.02) { stats.holoLinesLastFrame = 0; return; }
    const player = getPlayerState(), f = forward();
    const yaw = Math.atan2(f[0], f[2]);          // heading-up: rotate world so camera forward is map-up
    const scale = GADGET_RULES.holo.scale * h.k;
    const centre = { x: player.position[0] + f[0] * 0.95 - f[2] * -0.0, y: player.position[1] + 1.25 + 0.03 * Math.sin(state.time * 2), z: player.position[2] + f[2] * 0.95 };
    const right = [f[2], -f[0]];                  // camera-right on the XZ plane
    const L0 = new pc.Vec3(), L1 = new pc.Vec3();
    const to3 = (rx, rz, lift, out) => out.set(centre.x + (right[0] * rx + f[0] * rz) * scale, centre.y + lift * h.k, centre.z + (right[1] * rx + f[2] * rz) * scale);
    let lines = 0;
    const line = (x0, z0, x1, z1, color, lift = 0) => { app.drawLine(to3(x0, z0, lift, L0), to3(x1, z1, lift, L1), color, false); lines++; };
    // projector base + disc rim
    circle(app, centre, GADGET_RULES.holo.radius * scale, HOLO_COLOR, 40);
    circle(app, { x: centre.x, y: centre.y - 0.08 * h.k, z: centre.z }, 0.07, HOLO_DIM, 12);
    circle(app, centre, GADGET_RULES.holo.radius * scale * 0.5, HOLO_DIM, 28);
    const R = GADGET_RULES.holo.radius;
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const toMap = (wx, wz) => { const dx = wx - player.position[0], dz = wz - player.position[2]; return [dx * cos - dz * sin, dx * sin + dz * cos]; };
    // Roads: both kerb edges of each real route, clipped to the disc.
    for (const route of getRoutes()) {
      for (const side of [-4.2, 4.2]) {
        const p0 = [route.start[0] + route.px * side, route.start[1] + route.pz * side], p1 = [route.end[0] + route.px * side, route.end[1] + route.pz * side];
        const m0 = toMap(p0[0], p0[1]), m1 = toMap(p1[0], p1[1]);
        const clip = clipSegment(m0, m1, R); if (clip) line(clip[0], clip[1], clip[2], clip[3], HOLO_COLOR);
      }
    }
    // Buildings: footprints near the player (capped for mobile).
    let drawn = 0;
    for (const b of getBuildings()) {
      if (drawn >= maxBuildings) break;
      const c = toMap(b.position[0], b.position[2]);
      if (Math.hypot(c[0], c[1]) > R) continue;
      const hx = b.halfExtents[0], hz = b.halfExtents[2], ry = (b.rotationY || 0) * Math.PI / 180;
      const corners = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z]) => toMap(b.position[0] + x * Math.cos(ry) + z * Math.sin(ry), b.position[2] - x * Math.sin(ry) + z * Math.cos(ry)));
      for (let i = 0; i < 4; i++) { const a = corners[i], d = corners[(i + 1) % 4]; if (Math.hypot(a[0], a[1]) < R && Math.hypot(d[0], d[1]) < R) line(a[0], a[1], d[0], d[1], HOLO_DIM, Math.min(0.05, b.halfExtents[1] * 0.002)); }
      drawn++;
    }
    // Vehicles as small ticks, the objective as a pulsing diamond with a vertical beam.
    for (const v of getVehicles()) { const m = toMap(v.position[0], v.position[2]); if (Math.hypot(m[0], m[1]) < R) { const c = v.emergency ? (Math.floor(state.time * 4) % 2 ? HOLO_OBJ : HOLO_COLOR) : HOLO_DIM; line(m[0] - 1.6, m[1], m[0] + 1.6, m[1], c, 0.01); } }
    const wp = getWaypoint();
    if (wp?.position) {
      let m = toMap(wp.position[0], wp.position[2]); const d = Math.hypot(m[0], m[1]);
      if (d > R) m = [m[0] / d * R, m[1] / d * R];
      const s = 3.5 + Math.sin(state.time * 5);
      line(m[0] - s, m[1], m[0], m[1] + s, HOLO_OBJ, 0.02); line(m[0], m[1] + s, m[0] + s, m[1], HOLO_OBJ, 0.02); line(m[0] + s, m[1], m[0], m[1] - s, HOLO_OBJ, 0.02); line(m[0], m[1] - s, m[0] - s, m[1], HOLO_OBJ, 0.02);
      line(m[0], m[1], m[0], m[1] + 20, HOLO_OBJ, 0.0);
    }
    // You: an arrow at the centre.
    line(0, -3, 0, 4, HOLO_OBJ, 0.02); line(0, 4, -2.5, -1, HOLO_OBJ, 0.02); line(0, 4, 2.5, -1, HOLO_OBJ, 0.02);
    stats.holoLinesLastFrame = lines;
  }

  function update(dt) {
    state.time += dt;
    state.scanCooldown = Math.max(0, state.scanCooldown - dt);
    state.accessCooldown = Math.max(0, state.accessCooldown - dt);
    drawScan(dt); drawMarks(dt); drawAccess(dt); drawHolo(dt);
  }

  return {
    update,
    handlers: { 'id-scanner': useScanner, 'holo-map': useHolo, 'access-key': useAccess },
    getState: () => ({ ...stats, scanActive: !!state.scan, marks: state.marks.length, holoOpen: state.holo.open, holoK: Number(state.holo.k.toFixed(2)), accessActive: !!state.access, scanCooldown: Number(state.scanCooldown.toFixed(1)) }),
    forceOpenHolo(on) { state.holo.open = !!on; }
  };
}

/** Liang–Barsky-ish clip of a segment against a circle (sampled; cheap and robust). */
export function clipSegment(p0, p1, radius) {
  const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
  const a = dx * dx + dz * dz; if (a < 1e-6) return null;
  const b = 2 * (p0[0] * dx + p0[1] * dz), c = p0[0] * p0[0] + p0[1] * p0[1] - radius * radius;
  const disc = b * b - 4 * a * c; if (disc <= 0) return null;
  const sq = Math.sqrt(disc);
  const t0 = Math.max(0, (-b - sq) / (2 * a)), t1 = Math.min(1, (-b + sq) / (2 * a));
  if (t0 >= t1) return null;
  return [p0[0] + dx * t0, p0[1] + dz * t0, p0[0] + dx * t1, p0[1] + dz * t1];
}
