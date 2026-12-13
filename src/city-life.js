import { createNpcFigure } from './npc-figure.js';
import { ROLES, populationFactor, pickRole, chooseActivity, activityDuration, reactionFor, PERSONALITIES, makeLifeRng } from './city-life-model.js';

const SIDEWALK = 6.2;       // metres from the road centre-line
const SPAWN_MIN = 22, SPAWN_MAX = 85, DESPAWN = 130, ANIMATE = 70;
const SKINS = [[0.28, 0.17, 0.1], [0.38, 0.23, 0.14], [0.2, 0.12, 0.08], [0.47, 0.3, 0.2]];

function closestPointOnBox(b, x, z) {
  const hx = b.halfExtents[0], hz = b.halfExtents[2];
  const dx = x - b.position[0], dz = z - b.position[2];
  const cx = Math.max(-hx, Math.min(hx, dx)), cz = Math.max(-hz, Math.min(hz, dz));
  let nx = dx - cx, nz = dz - cz, len = Math.hypot(nx, nz);
  if (len < 1e-4) { nx = dx >= 0 ? 1 : -1; nz = 0; len = 1; }       // inside: push out along x
  return [b.position[0] + cx + nx / len * 0.9, b.position[2] + cz + nz / len * 0.9, -nx / len, -nz / len];
}

/**
 * Ambient pedestrians with roles, daily rhythm, rain shelter and reactions.
 * Distance LOD: far walkers are not animated and are recycled beyond DESPAWN.
 */
export function createCityLife({ app, getRoutes = () => [], getBuildings = () => [], getPlayerPosition, getHour = () => 12, getRain = () => 0, budget = 14, seed = 4242, parent = app.root } = {}) {
  const rng = makeLifeRng(seed);
  const walkers = [];
  const pool = [];
  const stats = { boarded: 0, alighted: 0, spawned: 0, recycled: 0, sheltered: 0, reactions: 0, chats: 0, waited: 0, stepBacks: 0 };
  let routes = [], routeTimer = 0, spawnTimer = 0, lastRain = 0, enabled = true, maxBudget = budget;

  function routeDistance(route, x, z) {
    const t = Math.max(0, Math.min(route.length, (x - route.start[0]) * route.ux + (z - route.start[1]) * route.uz));
    return { t, d: Math.hypot(route.start[0] + route.ux * t - x, route.start[1] + route.uz * t - z) };
  }

  function acquireFigure(role) {
    const cfg = ROLES[role];
    const shirt = cfg.shirts[Math.floor(rng() * cfg.shirts.length)];
    const skin = SKINS[Math.floor(rng() * SKINS.length)];
    const figure = pool.pop() || createNpcFigure({ app, parent, skin, shirt, height: 1.62 + rng() * 0.26 });
    return figure;
  }

  function spawn(player) {
    if (!routes.length) return false;
    const hour = getHour();
    for (let attempt = 0; attempt < 6; attempt++) {
      const route = routes[Math.floor(rng() * routes.length)];
      const { t, d } = routeDistance(route, player[0], player[2]);
      if (d > SPAWN_MAX) continue;
      const progress = Math.max(0, Math.min(route.length, t + (rng() - 0.5) * 120));
      const lateral = (rng() < 0.5 ? -1 : 1) * SIDEWALK;
      const x = route.start[0] + route.ux * progress + route.px * lateral, z = route.start[1] + route.uz * progress + route.pz * lateral;
      const dist = Math.hypot(x - player[0], z - player[2]);
      if (dist < SPAWN_MIN || dist > SPAWN_MAX) continue;
      const role = pickRole(hour, rng), cfg = ROLES[role];
      const figure = acquireFigure(role);
      figure.setVisible(true);
      const speed = cfg.speed[0] + (cfg.speed[1] - cfg.speed[0]) * rng();
      walkers.push({
        figure, route, dir: rng() < 0.5 ? 1 : -1, progress, nominal: lateral, lateral, speed, cur: speed, role,
        personality: PERSONALITIES[Math.floor(rng() * PERSONALITIES.length)], activity: 'walk', timer: activityDuration('walk', rng),
        x, z, yaw: 0, free: null, stopAt: rng() < 0.5 ? route.length * 0.3 : route.length * 0.7, reaction: null, reactionTimer: 0, mode: 'walk'
      });
      stats.spawned++;
      return true;
    }
    return false;
  }

  function release(index) {
    const w = walkers[index];
    w.figure.setVisible(false); pool.push(w.figure);
    walkers.splice(index, 1); stats.recycled++;
  }

  function beginActivity(w, activity, player) {
    w.activity = activity; w.timer = activityDuration(activity, rng);
    if (activity === 'shelter') {
      let best = null, bestD = 48;
      for (const b of getBuildings()) {
        const d = Math.hypot(b.position[0] - w.x, b.position[2] - w.z) - Math.max(b.halfExtents[0], b.halfExtents[2]);
        if (d < bestD) { bestD = d; best = b; }
      }
      if (best) { const p = closestPointOnBox(best, w.x, w.z); w.free = { tx: p[0], tz: p[1], face: Math.atan2(p[2], p[3]) * 180 / Math.PI, arrived: false }; stats.sheltered++; }
      else w.activity = 'walk';
    }
    if (activity === 'chat') stats.chats++;
    if (activity === 'wait-stop') stats.waited++;
  }

  function react(w, event, distance) {
    const r = reactionFor({ event, distance, personality: w.personality, rng });
    if (r === 'ignore') return;
    stats.reactions++;
    w.reaction = r; w.reactionTimer = r === 'flee' ? 3.5 : 1.4;
    if (r === 'step-back') { stats.stepBacks++; w.lateral += Math.sign(w.nominal || 1) * 0.9; }
  }

  function resumeRoute(w) {
    // Re-project onto the nearest route and ease the lateral offset back to the pavement.
    let best = null, bd = Infinity;
    for (const route of routes) { const { t, d } = routeDistance(route, w.x, w.z); if (d < bd) { bd = d; best = { route, t }; } }
    if (!best) return;
    w.route = best.route; w.progress = best.t;
    w.lateral = (w.x - (w.route.start[0] + w.route.ux * w.progress)) * w.route.px + (w.z - (w.route.start[1] + w.route.uz * w.progress)) * w.route.pz;
    w.nominal = (w.lateral >= 0 ? 1 : -1) * SIDEWALK; w.free = null;
  }

  function update(dt, { vehicles = [] } = {}) {
    if (!enabled) return;
    const player = getPlayerPosition();
    if (!player) return;
    const hour = getHour(), rain = getRain();
    routeTimer -= dt;
    if (routeTimer <= 0) { routeTimer = 2.5; routes = getRoutes(); }
    const target = Math.round(maxBudget * populationFactor(hour));
    spawnTimer -= dt;
    if (spawnTimer <= 0 && walkers.length < target) { spawnTimer = 0.5; spawn(player); }
    if (Math.abs(rain - lastRain) > 0.3 && rain > lastRain) {
      for (const w of walkers) if (w.activity === 'walk' && rng() < 0.7) { beginActivity(w, chooseActivity({ role: w.role, hour, rain, rng }), player); }
      for (const w of walkers) { const d = Math.hypot(w.x - player[0], w.z - player[2]); if (d < 40) react(w, 'weather-change', d); }
    }
    lastRain = rain;

    for (let i = walkers.length - 1; i >= 0; i--) {
      const w = walkers[i];
      const dx = w.x - player[0], dz = w.z - player[2], dist = Math.hypot(dx, dz);
      if (dist > DESPAWN || (walkers.length > target + 2 && dist > 50 && rng() < dt * 0.4)) { release(i); continue; }
      const near = dist < ANIMATE;
      // Decision point
      w.timer -= dt;
      if (w.timer <= 0 && !w.reaction) {
        if (w.activity === 'shelter') { if (rain < 0.12) { resumeRoute(w); w.activity = 'walk'; w.timer = activityDuration('walk', rng); } else w.timer = 6; }
        else {
          const nearStop = Math.abs(w.progress - w.stopAt) < 4;
          const next = chooseActivity({ role: w.role, hour, rain, rng, nearStop, nearShop: nearStop });
          beginActivity(w, next, player);
        }
      }
      // Reactions to vehicles close by
      for (const v of vehicles) {
        const vd = Math.hypot(v.position[0] - w.x, v.position[2] - w.z);
        if (vd < 3.4 && !w.reaction) { react(w, 'vehicle-close', vd); break; }
      }
      if (!w.reaction && dist < 2.6 && rng() < dt * 0.5) react(w, 'player-near', dist);

      let speed = 0, mode = 'wait';
      if (w.reaction) {
        w.reactionTimer -= dt;
        if (w.reaction === 'flee') { speed = w.speed * 1.8; mode = 'walk'; w.progress += w.dir * speed * dt; }
        else if (w.reaction === 'look' || w.reaction === 'startle') { mode = 'startle'; w.yaw = Math.atan2(-dx, -dz) * 180 / Math.PI; }
        else mode = 'wait';
        if (w.reactionTimer <= 0) w.reaction = null;
      } else if ((w.activity === 'shelter' || w.activity === 'board') && w.free) {
        const tx = w.free.tx - w.x, tz = w.free.tz - w.z, td = Math.hypot(tx, tz);
        if (td > 0.35 && !w.free.arrived) { speed = w.speed * 1.35; w.x += tx / td * speed * dt; w.z += tz / td * speed * dt; w.yaw = Math.atan2(tx, tz) * 180 / Math.PI; mode = 'walk'; }
        else if (w.activity === 'board') { w.free.arrived = true; release(i); stats.boarded++; continue; }
        else { w.free.arrived = true; mode = 'shelter'; w.yaw = w.free.face; }
      } else if (w.activity === 'walk') {
        const hurry = rain > 0.35 ? 1.25 : 1;
        speed = w.speed * hurry; mode = 'walk';
        w.progress += w.dir * speed * dt;
        if (w.progress < 0 || w.progress > w.route.length) { w.dir *= -1; w.progress = Math.max(0, Math.min(w.route.length, w.progress)); w.nominal *= -1; }
      } else if (w.activity === 'chat') {
        mode = 'talk';
        let other = null, od = 4;
        for (const o of walkers) if (o !== w && o.activity === 'chat') { const d = Math.hypot(o.x - w.x, o.z - w.z); if (d < od) { od = d; other = o; } }
        if (other) w.yaw = Math.atan2(other.x - w.x, other.z - w.z) * 180 / Math.PI;
      } else mode = 'wait';
      w.cur = speed;
      if (!w.free || (w.activity !== 'shelter' && w.activity !== 'board')) {
        w.lateral += (w.nominal - w.lateral) * Math.min(1, dt * 1.5);
        w.x = w.route.start[0] + w.route.ux * w.progress + w.route.px * w.lateral;
        w.z = w.route.start[1] + w.route.uz * w.progress + w.route.pz * w.lateral;
        if (mode === 'walk') w.yaw = Math.atan2(w.route.ux * w.dir, w.route.uz * w.dir) * 180 / Math.PI;
      }
      w.mode = mode;
      if (near) { w.figure.setVisible(true); w.figure.place(w.x, 0, w.z, w.yaw); w.figure.update(dt, speed, mode); }
      else w.figure.setVisible(false);
    }
  }

  /** Gameplay events: horn, collision, gadget use. */
  function notify(event, position) {
    for (const w of walkers) {
      const d = Math.hypot(w.x - position[0], w.z - position[2]);
      if (d < 45) react(w, event, d);
    }
  }

  /** Waiting passengers within radius walk to a bus door and board (they leave the pool). */
  function boardNearby(x, z, radius = 14, limit = 4) {
    let n = 0;
    for (const w of walkers) {
      if (n >= limit) break;
      if (w.activity === 'wait-stop' && Math.hypot(w.x - x, w.z - z) < radius) { w.activity = 'board'; w.reaction = null; w.free = { tx: x, tz: z, arrived: false, face: 0 }; w.timer = 99; n++; }
    }
    return n;
  }
  /** Passengers stepping off a bus join the street as walkers. */
  function alight(x, z, count = 2) {
    let n = 0;
    for (let i = 0; i < count; i++) {
      if (!routes.length) break;
      let best = null, bd = Infinity;
      for (const route of routes) { const { t, d } = routeDistance(route, x, z); if (d < bd) { bd = d; best = { route, t }; } }
      if (!best) break;
      const role = pickRole(getHour(), rng), cfg = ROLES[role], figure = acquireFigure(role);
      figure.setVisible(true);
      const lateral = (((x - best.route.start[0]) * best.route.px + (z - best.route.start[1]) * best.route.pz) >= 0 ? 1 : -1) * SIDEWALK;
      walkers.push({ figure, route: best.route, dir: rng() < 0.5 ? 1 : -1, progress: best.t + (rng() - 0.5) * 3, nominal: lateral, lateral: lateral * 0.5, speed: cfg.speed[0], cur: 0, role, personality: PERSONALITIES[Math.floor(rng() * 4)], activity: 'walk', timer: 8, x, z, yaw: 0, free: null, stopAt: best.route.length * 0.5, reaction: null, reactionTimer: 0, mode: 'walk' });
      stats.alighted++; n++;
    }
    return n;
  }
  /** A person (e.g. an evicted driver) joins city life at a world position and walks away. */
  function adopt(x, z, { shirt = [0.5, 0.4, 0.2] } = {}) { return alight(x, z, 1); }

  return {
    update, notify, boardNearby, alight, adopt,
    setEnabled(on) { enabled = !!on; for (const w of walkers) w.figure.setVisible(enabled); },
    setBudget(n) { maxBudget = Math.max(0, Math.floor(n)); },
    getWalkers: () => walkers,
    getState() {
      const activities = {}, roles = {};
      for (const w of walkers) { activities[w.activity] = (activities[w.activity] || 0) + 1; roles[w.role] = (roles[w.role] || 0) + 1; }
      return { count: walkers.length, pooled: pool.length, budget: maxBudget, target: Math.round(maxBudget * populationFactor(getHour())), activities, roles, ...stats };
    },
    destroy() { for (const w of walkers) w.figure.destroy(); for (const f of pool) f.destroy(); walkers.length = 0; pool.length = 0; }
  };
}
