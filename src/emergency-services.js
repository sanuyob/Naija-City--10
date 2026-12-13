import * as pc from 'playcanvas';
import { createNpcFigure } from './npc-figure.js';
import { createEmergencyScheduler, incidentProgress, hasArrived } from './emergency-model.js';
import { mulberry32 } from './weather-model.js';

const CAR_TYPES = new Set(['saloon', 'hatchback', 'suv', 'executive', 'taxi', 'station-wagon']);

function lerp(a, b, t) { return a + (b - a) * t; }

/**
 * Event-driven emergency layer on top of the existing district traffic: real ambulance and police GLBs
 * respond with lights and siren, traffic yields, responders step out, incidents clear.
 */
export function createEmergencyServices({ app, traffic, getPlayerPosition, getHour = () => 12, getRain = () => 0, audioSystem = null, onMessage = () => {}, seed = 911, minGap = 170, maxGap = 420 } = {}) {
  const rng = mulberry32(seed);
  const scheduler = createEmergencyScheduler({ rng, minGap, maxGap });
  const runtimes = new Map();
  const stats = { dispatched: 0, arrived: 0, cleared: 0, aborted: 0, breakdowns: 0, roadworks: 0, maxYieldingVehicles: 0 };
  let sirenGain = 0;
  const coneMaterial = new pc.StandardMaterial(); coneMaterial.diffuse = new pc.Color(1, 0.4, 0.05); coneMaterial.emissive = new pc.Color(0.25, 0.08, 0); coneMaterial.update();
  const lampMaterial = new pc.StandardMaterial(); lampMaterial.diffuse = new pc.Color(1, 0.6, 0.05); lampMaterial.emissive = new pc.Color(1, 0.55, 0.05); lampMaterial.update();

  const routePoint = (route, progress, lateral) => [route.start[0] + route.ux * progress + route.px * lateral, route.start[1] + route.uz * progress + route.pz * lateral];
  const yawToward = (fx, fz, tx, tz) => Math.atan2(tx - fx, tz - fz) * 180 / Math.PI;

  function addCone(x, z) {
    const e = new pc.Entity('traffic-cone');
    e.addComponent('render', { type: 'cone', material: coneMaterial, castShadows: false });
    e.setPosition(x, 0.3, z); e.setLocalScale(0.32, 0.6, 0.32); app.root.addChild(e); return e;
  }

  function nearestRecord(filter, maxDistance, minDistance = 0) {
    const player = getPlayerPosition(); if (!player) return null;
    let best = null, bd = maxDistance;
    for (const rec of traffic.getRecords()) {
      if (!rec.modelReady || rec.playerControlled || rec.responding || rec.hold || !filter(rec)) continue;
      const p = rec.entity.getPosition();
      const d = Math.hypot(p.x - player[0], p.z - player[2]);
      if (d < bd && d >= minDistance) { bd = d; best = rec; }
    }
    return best;
  }

  function begin(inc) {
    const rt = { inc, props: [], figures: [], phase: 'dispatched', t: 0, rec: null, point: null };
    const player = getPlayerPosition();
    if (inc.type === 'medical' || inc.type === 'crime') {
      const rec = nearestRecord(r => r.type === inc.responder, 190);
      const route = rec?.route;
      const target = rec ? incidentProgress(route, rec.progress, rec.direction, 65 + rng() * 40) : null;
      if (!rec || target === null) return fail(inc);
      rt.rec = rec; rt.target = target;
      const sign = rec.direction > 0 ? 1 : -1;
      rt.curb = sign * (route.lane + 3.3);
      rt.point = routePoint(route, target, rt.curb);
      traffic.setResponse(rec, true);
      stats.dispatched++;
      const who = inc.type === 'medical' ? 'Ambulance' : 'Police unit';
      onMessage(`${who} responding with sirens.`);
      // The casualty / suspect is placed at the kerb now so the destination is a real, visible scene.
      const subject = createNpcFigure({ app, shirt: inc.type === 'medical' ? [0.7, 0.2, 0.2] : [0.15, 0.15, 0.18] });
      subject.place(rt.point[0], 0, rt.point[1], yawToward(rt.point[0], rt.point[1], ...routePoint(route, target, 0)));
      subject.setMode(inc.type === 'medical' ? 'sit' : 'handsUp'); rt.subject = subject; rt.figures.push(subject);
      if (inc.type === 'medical') {
        const onlooker = createNpcFigure({ app, shirt: [0.3, 0.5, 0.3] });
        const q = routePoint(route, target + 1.5 * sign, rt.curb + sign * 0.8); onlooker.place(q[0], 0, q[1], yawToward(q[0], q[1], rt.point[0], rt.point[1])); onlooker.setMode('startle'); rt.figures.push(onlooker);
      }
    } else if (inc.type === 'breakdown') {
      const rec = nearestRecord(r => CAR_TYPES.has(r.type), 110, 28);
      if (!rec) return fail(inc);
      rt.rec = rec; traffic.setHold(rec, true, true); stats.breakdowns++;
      const driver = createNpcFigure({ app, shirt: [0.5, 0.4, 0.15] }); driver.setVisible(false); rt.driver = driver; rt.figures.push(driver);
      rt.phase = 'on-scene'; rt.stage = 'stopping'; inc.phase = 'dispatched';
    } else if (inc.type === 'roadwork') {
      const routes = traffic.getRoutes(); if (!player || !routes.length) return fail(inc);
      let best = null, bd = Infinity;
      for (const route of routes) {
        const t = Math.max(12, Math.min(route.length - 12, (player[0] - route.start[0]) * route.ux + (player[2] - route.start[1]) * route.uz));
        const p = routePoint(route, t, 0), d = Math.hypot(p[0] - player[0], p[1] - player[2]);
        if (d < bd) { bd = d; best = { route, t }; }
      }
      if (!best || bd > 120) return fail(inc);
      const { route, t } = best, lat = route.lane + 3.0;
      for (let i = 0; i < 5; i++) { const p = routePoint(route, t - 8 + i * 4, lat); rt.props.push(addCone(p[0], p[1])); }
      const lamp = new pc.Entity('roadwork-lamp'); lamp.addComponent('render', { type: 'sphere', material: lampMaterial, castShadows: false });
      const lp = routePoint(route, t, lat); lamp.setPosition(lp[0], 1.0, lp[1]); lamp.setLocalScale(0.25, 0.25, 0.25); app.root.addChild(lamp); rt.props.push(lamp); rt.lamp = lamp;
      for (let i = 0; i < 2; i++) { const w = createNpcFigure({ app, shirt: [1, 0.55, 0.05], trousers: [0.2, 0.2, 0.3] }); const wp = routePoint(route, t - 3 + i * 5, lat + 1.2); w.place(wp[0], 0, wp[1], yawToward(wp[0], wp[1], ...routePoint(route, t, 0))); w.setMode(i ? 'talk' : 'wait'); rt.figures.push(w); }
      rt.zone = [...routePoint(route, t, 0), 16]; rt.phase = 'on-scene'; rt.stage = 'working'; inc.phase = 'on-scene'; stats.roadworks++;
      onMessage('Road maintenance ahead · traffic slowed.');
    }
    runtimes.set(inc.id, rt);
  }

  function fail(inc) { inc.phase = 'done'; stats.aborted++; scheduler.forceCooldown(25); return null; }

  function finish(rt) {
    for (const p of rt.props) p.destroy();
    for (const f of rt.figures) f.destroy();
    if (rt.rec) { traffic.setResponse(rt.rec, false); traffic.setHold(rt.rec, false); }
    stats.cleared++; rt.inc.cleared = true; rt.inc.phase = 'done'; runtimes.delete(rt.inc.id);
  }

  function updateResponder(rt, dt) {
    const rec = rt.rec, inc = rt.inc, route = rec.route, sign = rec.direction > 0 ? 1 : -1;
    const pos = rec.entity.getPosition();
    if (rt.phase === 'dispatched') {
      if (hasArrived(rec.progress, rt.target, rec.direction, 7)) {
        traffic.setHold(rec, true);
        if (rec.currentSpeed < 0.6) {
          rt.phase = 'on-scene'; rt.t = 0; inc.arrived = true; stats.arrived++;
          rt.crew = [0, 1].map(i => { const f = createNpcFigure({ app, shirt: inc.type === 'medical' ? [0.95, 0.95, 0.95] : [0.12, 0.2, 0.45] }); f.place(pos.x, 0, pos.z, 0); rt.figures.push(f); return { f, from: [pos.x + route.px * sign * 1.5, pos.z + route.pz * sign * 1.5], delay: i * 0.8 }; });
          onMessage(inc.type === 'medical' ? 'Paramedics are attending a casualty.' : 'Officers are questioning a suspect.');
        }
      }
    } else if (rt.phase === 'on-scene') {
      rt.t += dt;
      for (const [i, c] of rt.crew.entries()) {
        const k = Math.max(0, Math.min(1, (rt.t - c.delay) / 4.2));
        const tx = rt.point[0] + (i ? -0.7 : 0.7) * route.ux, tz = rt.point[1] + (i ? -0.7 : 0.7) * route.uz;
        const x = lerp(c.from[0], tx, k), z = lerp(c.from[1], tz, k);
        c.f.place(x, 0, z, yawToward(x, z, rt.point[0], rt.point[1]));
        c.f.update(dt, k < 1 ? 1.5 : 0, k < 1 ? 'walk' : (inc.type === 'medical' ? 'shelter' : 'talk'));
      }
      rt.subject?.update(dt, 0);
      if (rt.t >= inc.duration) { rt.phase = 'clearing'; rt.t = 0; inc.phase = 'clearing'; rt.subject?.setMode('wait'); }
    } else if (rt.phase === 'clearing') {
      rt.t += dt;
      const k = Math.max(0, Math.min(1, rt.t / 4));
      for (const c of rt.crew) {
        const x = lerp(rt.point[0], pos.x + route.px * sign * 1.5, k), z = lerp(rt.point[1], pos.z + route.pz * sign * 1.5, k);
        c.f.place(x, 0, z, yawToward(x, z, pos.x, pos.z)); c.f.update(dt, 1.5, 'walk'); c.f.setVisible(k < 1);
      }
      if (rt.subject && inc.type === 'medical') { const sx = lerp(rt.point[0], pos.x, k), sz = lerp(rt.point[1], pos.z, k); rt.subject.place(sx, 0, sz, yawToward(sx, sz, pos.x, pos.z)); rt.subject.update(dt, 1, 'walk'); rt.subject.setVisible(k < 1); }
      if (k >= 1 && !rt.left) { rt.left = true; traffic.setHold(rec, false); rt.leftAt = rec.progress; }
      if (rt.left && Math.abs(rec.progress - rt.leftAt) > 35) finish(rt);
    }
  }

  function updateBreakdown(rt, dt) {
    const rec = rt.rec, pos = rec.entity.getPosition(), route = rec.route, sign = rec.direction > 0 ? 1 : -1;
    rt.t += dt;
    if (rt.stage === 'stopping' && rec.currentSpeed < 0.4) {
      rt.stage = 'out'; rt.t = 0; rt.inc.phase = 'on-scene'; rt.driver.setVisible(true);
      onMessage('A vehicle has broken down ahead · hazard lights on.');
    }
    if (rt.stage === 'out') {
      const k = Math.min(1, rt.t / 1.6), side = route.px * sign;
      const x = pos.x + side * lerp(0.8, 2.3, k) - route.ux * rec.direction * lerp(0, 1.6, k), z = pos.z + route.pz * sign * lerp(0.8, 2.3, k) - route.uz * rec.direction * lerp(0, 1.6, k);
      rt.driver.place(x, 0, z, yawToward(x, z, pos.x, pos.z)); rt.driver.update(dt, k < 1 ? 1.2 : 0, k < 1 ? 'walk' : (Math.floor(rt.t / 6) % 2 ? 'startle' : 'wait'));
      if (rt.t >= rt.inc.duration) { rt.stage = 'back'; rt.t = 0; }
    } else if (rt.stage === 'back') {
      rt.driver.update(dt, 1.2, 'walk');
      if (rt.t > 1.6) { rt.driver.setVisible(false); traffic.setHold(rec, false); rt.rec.hazard = false; finish(rt); }
    }
  }

  function updateRoadwork(rt, dt) {
    rt.t += dt;
    if (rt.lamp) { const on = Math.floor(rt.t * 2) % 2 === 0; rt.lamp.enabled = on; }
    for (const [i, f] of rt.figures.entries()) f.update(dt, 0);
    if (rt.t >= rt.inc.duration) { rt.inc.cleared = true; finish(rt); }
  }

  function update(dt) {
    const hour = getHour(), rain = getRain();
    const inc = scheduler.update(dt, { hour, rain });
    if (inc) begin(inc);
    const emergency = [], zones = [];
    let nearestSiren = Infinity;
    const player = getPlayerPosition();
    for (const rt of [...runtimes.values()]) {
      if (rt.inc.type === 'medical' || rt.inc.type === 'crime') {
        updateResponder(rt, dt);
        if (rt.rec && runtimes.has(rt.inc.id)) {
          const p = rt.rec.entity.getPosition(); emergency.push([p.x, p.z, rt.rec.id]);
          if (player) nearestSiren = Math.min(nearestSiren, Math.hypot(p.x - player[0], p.z - player[2]));
        }
      } else if (rt.inc.type === 'breakdown') updateBreakdown(rt, dt);
      else if (rt.inc.type === 'roadwork') { updateRoadwork(rt, dt); if (rt.zone) zones.push(rt.zone); }
    }
    traffic.setEnvironment({ emergency, slowZones: zones });
    // Distance-based siren: clear when near, faint a few streets away, silent beyond 260 m.
    const target = nearestSiren < 260 ? Math.pow(1 - nearestSiren / 260, 1.5) : 0;
    sirenGain += (target - sirenGain) * Math.min(1, dt * 3);
    audioSystem?.setSiren?.(sirenGain, nearestSiren);
  }

  return {
    update, scheduler,
    /** Debug/gameplay hook: trigger an incident type immediately. */
    trigger(type) {
      const def = { medical: 'ambulance', crime: 'police-car', breakdown: null, roadwork: null }[type];
      if (def === undefined) return false;
      const inc = { id: 1000 + stats.dispatched + stats.aborted + runtimes.size, type, responder: def, phase: 'dispatched', age: 0, sceneTime: 0, arrived: false, cleared: false, duration: type === 'roadwork' ? 40 : 14 };
      scheduler.active().push(inc); begin(inc); return runtimes.has(inc.id);
    },
    getState: () => ({ ...stats, active: [...runtimes.values()].map(rt => ({ type: rt.inc.type, phase: rt.inc.phase, stage: rt.stage || rt.phase })), sirenGain: Number(sirenGain.toFixed(3)) }),
    destroy() { for (const rt of [...runtimes.values()]) finish(rt); }
  };
}
