/** Pure incident scheduler + lifecycle for city events. Event-driven: long gaps, one at a time. */
export const INCIDENT_TYPES = Object.freeze({
  medical:  { responder: 'ambulance',  onScene: [24, 38], weight: 3, minHour: 0,  maxHour: 24 },
  crime:    { responder: 'police-car', onScene: [20, 34], weight: 2, minHour: 0,  maxHour: 24 },
  breakdown:{ responder: null,         onScene: [45, 80], weight: 3, minHour: 5,  maxHour: 23 },
  roadwork: { responder: null,         onScene: [180, 300], weight: 1.5, minHour: 7, maxHour: 17 }
});

export function pickIncidentType(hour, rain, rng) {
  const entries = Object.entries(INCIDENT_TYPES).filter(([, d]) => hour >= d.minHour && hour < d.maxHour);
  // Wet roads cause more breakdowns/medical calls; roadworks are postponed in heavy rain.
  const weighted = entries.map(([name, d]) => [name, d.weight * (name === 'roadwork' && rain > 0.4 ? 0 : 1) * ((name === 'breakdown' || name === 'medical') && rain > 0.4 ? 1.6 : 1)]);
  const total = weighted.reduce((a, [, w]) => a + w, 0);
  if (total <= 0) return null;
  let roll = rng() * total;
  for (const [name, w] of weighted) { roll -= w; if (roll <= 0) return name; }
  return weighted[0][0];
}

export function createEmergencyScheduler({ rng = Math.random, minGap = 170, maxGap = 420, maxActive = 1 } = {}) {
  let cooldown = minGap * 0.4 + rng() * 60;
  const active = [];
  let nextId = 1;
  const log = [];
  function update(dt, { hour = 12, rain = 0, playerBusy = false } = {}) {
    for (let i = active.length - 1; i >= 0; i--) {
      const inc = active[i];
      inc.age += dt;
      if (inc.phase === 'dispatched' && inc.arrived) { inc.phase = 'on-scene'; inc.sceneTime = 0; }
      if (inc.phase === 'on-scene') { inc.sceneTime += dt; if (inc.sceneTime >= inc.duration) inc.phase = 'clearing'; }
      if (inc.phase === 'clearing' && inc.cleared) { inc.phase = 'done'; }
      if (inc.phase === 'done' || inc.age > 900) { active.splice(i, 1); log.push({ id: inc.id, type: inc.type, age: inc.age }); }
    }
    cooldown -= dt;
    if (cooldown > 0 || active.length >= maxActive || playerBusy) return null;
    const type = pickIncidentType(hour, rain, rng);
    cooldown = minGap + rng() * (maxGap - minGap);
    if (!type) return null;
    const def = INCIDENT_TYPES[type];
    const inc = { id: nextId++, type, responder: def.responder, phase: 'dispatched', age: 0, sceneTime: 0, arrived: false, cleared: false, duration: def.onScene[0] + rng() * (def.onScene[1] - def.onScene[0]) };
    active.push(inc);
    return inc;
  }
  return { update, active: () => active, log: () => log, forceCooldown(v) { cooldown = v; } };
}

/** Where an incident sits on a route ahead of a vehicle, or null if it would run off the end. */
export function incidentProgress(route, progress, direction, ahead = 85) {
  const target = progress + direction * ahead;
  if (target < 12 || target > route.length - 12) return null;
  return target;
}

export function hasArrived(progress, target, direction, tolerance = 3) {
  return (target - progress) * direction <= tolerance;
}
