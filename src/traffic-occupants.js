import { createNpcFigure } from './npc-figure.js';
import { DISTRICT_VEHICLE_PROFILES } from './district-vehicle-traffic.js';

const SEATED_RADIUS = 48;
const CARLIKE = p => p && (p.car || p.van || p.bus || p.truck || p.tricycle);

/**
 * Visible drivers, bus-stop boarding and the NPC takeover (eviction) sequence.
 * Figures live in the world (not parented to the car) so the traffic clone logic is untouched.
 */
export function createTrafficOccupants({ app, traffic, cityLife = null, getPlayerPosition, maxSeated = 8, onMessage = () => {}, onHorn = () => {} } = {}) {
  const seated = new Map();   // record.id -> { figure, record }
  const evictions = [];
  const busStops = new Map(); // record.id -> { stage, t, stopIndex }
  const stats = { seated: 0, evictions: 0, evictionsCompleted: 0, boardings: 0, alightings: 0 };
  const DRIVER_COLORS = [[0.3, 0.3, 0.35], [0.5, 0.2, 0.15], [0.2, 0.4, 0.3], [0.7, 0.7, 0.65], [0.35, 0.35, 0.6]];

  function seatPose(rec) {
    const p = rec.entity.getPosition(), yaw = rec.entity.getEulerAngles().y * Math.PI / 180;
    const prof = DISTRICT_VEHICLE_PROFILES[rec.type];
    const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
    const side = prof.motorcycle ? 0 : Math.min(0.55, prof.width * 0.24);
    const fwd = prof.bus ? prof.length * 0.3 : prof.tricycle ? prof.length * 0.12 : prof.motorcycle ? -0.05 : 0.35;
    return { x: p.x + lx * side + fx * fwd, y: prof.motorcycle ? 0.3 : 0.12 + (prof.bus ? 0.65 : prof.van || prof.truck ? 0.45 : 0), z: p.z + lz * side + fz * fwd, yaw: rec.entity.getEulerAngles().y, lx, lz, fx, fz, prof };
  }

  function ensureSeated(rec) {
    if (seated.has(rec.id) || seated.size >= maxSeated) return;
    const idx = Math.abs([...rec.id].reduce((a, c) => a + c.charCodeAt(0), 0)) % DRIVER_COLORS.length;
    const figure = createNpcFigure({ app, shirt: DRIVER_COLORS[idx] });
    seated.set(rec.id, { figure, record: rec });
    stats.seated = seated.size;
  }

  function hasDriver(rec) { return !!rec && seated.has(rec.id) && !evictions.some(e => e.record === rec); }

  /**
   * Visible takeover: the driver reacts, the car holds, the driver steps out of the driver's side and walks to the kerb,
   * then joins city life. Returns the total time before the player may get in.
   */
  function evict(rec, { viaGadget = false } = {}) {
    if (!rec) return 0;
    ensureSeated(rec);
    const entry = seated.get(rec.id);
    if (!entry) return 0;
    traffic.setHold(rec, true);
    const react = viaGadget ? 0.5 : 0.9, exit = 1.5, walk = 2.2;
    evictions.push({ record: rec, figure: entry.figure, t: 0, react, exit, walk, viaGadget, honked: false });
    seated.delete(rec.id); stats.evictions++; stats.seated = seated.size;
    onMessage(viaGadget ? 'The driver is startled as the car unlocks, then climbs out.' : 'The driver reacts and climbs out.');
    return react + exit + 0.4;
  }

  function updateEvictions(dt) {
    for (let i = evictions.length - 1; i >= 0; i--) {
      const e = evictions[i], rec = e.record, p = seatPose(rec);
      e.t += dt;
      const f = e.figure;
      if (e.t < e.react) { f.place(p.x, p.y, p.z, p.yaw); f.update(dt, 0, e.viaGadget ? 'startle' : 'handsUp'); }
      else if (e.t < e.react + e.exit) {
        const k = (e.t - e.react) / e.exit, sx = p.lx * lerp(0, 1.35, k), sz = p.lz * lerp(0, 1.35, k);
        f.place(p.x + sx, p.y * (1 - k), p.z + sz, p.yaw + 90 * k); f.update(dt, 0.8, k < 0.35 ? 'sit' : 'walk');
      } else {
        const k = Math.min(1, (e.t - e.react - e.exit) / e.walk);
        const ox = p.x + p.lx * 1.35, oz = p.z + p.lz * 1.35;
        const x = ox + p.lx * 5.5 * k - p.fx * 3.5 * k, z = oz + p.lz * 5.5 * k - p.fz * 3.5 * k;
        f.place(x, 0, z, Math.atan2(p.lx * 5.5 - p.fx * 3.5, p.lz * 5.5 - p.fz * 3.5) * 180 / Math.PI); f.update(dt, 1.8, 'walk');
        if (k >= 1) { cityLife?.adopt?.(x, z); f.destroy(); evictions.splice(i, 1); stats.evictionsCompleted++; }
      }
    }
  }
  const lerp = (a, b, t) => a + (b - a) * t;

  function updateBusStops(dt) {
    for (const rec of traffic.getRecords()) {
      const prof = DISTRICT_VEHICLE_PROFILES[rec.type];
      if (!prof?.bus || !rec.modelReady || rec.playerControlled || rec.responding) continue;
      let st = busStops.get(rec.id);
      const player = getPlayerPosition();
      const p = rec.entity.getPosition();
      if (!player || Math.hypot(p.x - player[0], p.z - player[2]) > 120) { if (st && st.stage === 'dwell') traffic.setHold(rec, false); busStops.delete(rec.id); continue; }
      if (!st) { st = { stage: 'drive', t: 0, served: -1 }; busStops.set(rec.id, st); }
      const stops = [rec.route.length * 0.3, rec.route.length * 0.7];
      if (st.stage === 'drive') {
        const idx = stops.findIndex((s, i) => i !== st.served && Math.abs(s - rec.progress) < 6 && (s - rec.progress) * rec.direction >= -1);
        if (idx >= 0 && !rec.hold) { st.stage = 'braking'; st.stopIndex = idx; traffic.setHold(rec, true); }
      } else if (st.stage === 'braking') {
        if (rec.currentSpeed < 0.4) { st.stage = 'dwell'; st.t = 0; stats.boardings += cityLife?.boardNearby?.(p.x, p.z, 16, 4) || 0; stats.alightings += cityLife?.alight?.(p.x + rec.route.px * 4, p.z + rec.route.pz * 4, 1 + (stops.length % 2)) || 0; }
      } else if (st.stage === 'dwell') {
        st.t += dt;
        if (st.t > 7) { traffic.setHold(rec, false); st.served = st.stopIndex; st.stage = 'leaving'; st.t = 0; }
      } else if (st.stage === 'leaving') {
        st.t += dt; if (st.t > 12) { st.stage = 'drive'; st.served = -1; }
      }
    }
  }

  let scan = 0;
  function update(dt) {
    const player = getPlayerPosition();
    scan -= dt;
    if (player && scan <= 0) {
      scan = 0.6;
      const near = new Set();
      for (const rec of traffic.getRecords()) {
        if (!rec.modelReady || rec.playerControlled || !CARLIKE(DISTRICT_VEHICLE_PROFILES[rec.type])) continue;
        const p = rec.entity.getPosition();
        if (Math.hypot(p.x - player[0], p.z - player[2]) < SEATED_RADIUS && rec.entity.enabled) { near.add(rec.id); ensureSeated(rec); }
      }
      for (const [id, entry] of [...seated]) if (!near.has(id)) { entry.figure.destroy(); seated.delete(id); }
      stats.seated = seated.size;
    }
    for (const { figure, record } of seated.values()) {
      if (!record.entity.enabled || record.playerControlled) { figure.setVisible(false); continue; }
      const p = seatPose(record);
      figure.setVisible(true); figure.place(p.x, p.y, p.z, p.yaw); figure.update(dt, 0, 'sit');
    }
    updateEvictions(dt);
    updateBusStops(dt);
  }

  return {
    update, evict, hasDriver,
    getState: () => ({ ...stats, evicting: evictions.length, busesTracked: busStops.size }),
    destroy() { for (const s of seated.values()) s.figure.destroy(); for (const e of evictions) e.figure.destroy(); seated.clear(); evictions.length = 0; }
  };
}
