/** Pure mission logic: templates, step matching, progress, save/restore. No rendering. */
export const MISSION_TEMPLATES = Object.freeze({
  'delivery-yaba-1': { id: 'delivery-yaba-1', kind: 'delivery', title: 'Parcel run', giver: 'dispatch', reward: 900,
    steps: [{ type: 'interact', target: 'dispatch', text: 'Collect the parcel from Tunde the dispatch rider' }, { type: 'arrive', point: [5.8, 0, -44], radius: 3.5, text: 'Deliver the parcel to the repair shop' }] },
  'delivery-yaba-2': { id: 'delivery-yaba-2', kind: 'delivery', title: 'Return the spare part', giver: 'mechanic', reward: 800,
    steps: [{ type: 'interact', target: 'mechanic', text: 'Pick up the spare part from Mr Kunle' }, { type: 'arrive', point: [-5.8, 0, -9], radius: 3.5, text: 'Take it to the shop owner' }] },
  'surveillance-1': { id: 'surveillance-1', kind: 'surveillance', title: 'Eyes on the street', giver: 'inspector', reward: 1200,
    steps: [{ type: 'camera-unlock', count: 1, text: 'Deploy the drone and complete a scan on a CCTV camera' }] },
  'investigation-1': { id: 'investigation-1', kind: 'investigation', title: 'Who dropped the parcel?', giver: 'inspector', reward: 1500, requires: ['surveillance-1'],
    steps: [{ type: 'scan', match: { kind: 'vehicle' }, count: 1, text: 'Identify a vehicle with the ID scanner' }, { type: 'scan', match: { kind: 'person', role: 'courier' }, count: 1, text: 'Identify a courier with the ID scanner' }] },
  'vehicle-1': { id: 'vehicle-1', kind: 'vehicle', title: 'Test drive', giver: 'mechanic', reward: 700,
    steps: [{ type: 'drive', distance: 120, text: 'Drive any car at least 120 m' }] },
  'discovery-1': { id: 'discovery-1', kind: 'discovery', title: 'Know your streets', giver: 'vendor', reward: 600,
    steps: [{ type: 'arrive', point: [-5.8, 0, -17], radius: 4, text: 'Visit the Yaba food stalls' }, { type: 'arrive', point: [5.8, 0, -25], radius: 4, text: 'Walk to the shopping frontage' }] }
});

export const GIVERS = Object.freeze({
  dispatch:  { id: 'dispatch',  name: 'Tunde · dispatch rider', position: [5.8, 0, -12] },
  mechanic:  { id: 'mechanic',  name: 'Mr Kunle · mechanic', position: [5.8, 0, -36] },
  inspector: { id: 'inspector', name: 'Inspector Bello', position: [-5.8, 0, -28] },
  vendor:    { id: 'vendor',    name: 'Mama Ngozi · suya stand', position: [-5.8, 0, -33] }
});

export function createMissionModel({ templates = MISSION_TEMPLATES } = {}) {
  let active = null;           // { id, step, count, meters }
  const completed = [];
  const log = [];

  const template = id => templates[id] || null;
  const available = giverId => Object.values(templates).find(t => t.giver === giverId && !completed.includes(t.id) && (t.requires || []).every(r => completed.includes(r))) || null;

  function accept(id) {
    const t = template(id);
    if (!t || active || completed.includes(id)) return false;
    active = { id, step: 0, count: 0, meters: 0 }; log.push({ type: 'accepted', id });
    return true;
  }

  function advance() {
    const t = template(active.id);
    active.step++; active.count = 0; active.meters = 0;
    if (active.step >= t.steps.length) {
      completed.push(active.id); log.push({ type: 'completed', id: active.id });
      const done = { id: active.id, reward: t.reward, title: t.title }; active = null; return { completed: done };
    }
    return { stepAdvanced: true };
  }

  /**
   * Feed a world event. Types: interact{target}, arrive{position}, camera-unlock{}, scan{kind,type,role}, drive{meters}.
   * Returns { completed?, stepAdvanced?, progressed? } or null.
   */
  function event(type, payload = {}) {
    if (!active) return null;
    const step = template(active.id).steps[active.step];
    if (!step || step.type !== type) return null;
    if (type === 'interact') return payload.target === step.target ? advance() : null;
    if (type === 'arrive') {
      const p = payload.position, q = step.point;
      return p && Math.hypot(p[0] - q[0], p[2] - q[2]) <= step.radius ? advance() : null;
    }
    if (type === 'camera-unlock') { active.count++; return active.count >= step.count ? advance() : { progressed: true }; }
    if (type === 'scan') {
      const m = step.match || {};
      if (Object.entries(m).some(([k, v]) => payload[k] !== v)) return null;
      active.count++; return active.count >= step.count ? advance() : { progressed: true };
    }
    if (type === 'drive') { active.meters += Math.max(0, Number(payload.meters) || 0); return active.meters >= step.distance ? advance() : { progressed: true }; }
    return null;
  }

  function currentStep() { return active ? template(active.id).steps[active.step] : null; }
  function objective() {
    const s = currentStep(); if (!s) return null;
    const progress = s.type === 'drive' ? ` (${Math.floor(active.meters)}/${s.distance} m)` : s.count > 1 ? ` (${active.count}/${s.count})` : '';
    return { text: s.text + progress, point: s.type === 'arrive' ? s.point : s.type === 'interact' ? GIVERS[s.target]?.position : null, title: template(active.id).title };
  }

  return {
    accept, event, available, objective, currentStep, template,
    abandon() { const id = active?.id; active = null; return id || null; },
    getActive: () => (active ? { ...active } : null),
    getCompleted: () => completed.slice(),
    getLog: () => log.slice(),
    serialize() { return { active: active?.id || null, completed: completed.slice(), progress: active ? { [active.id]: active.step * 10000 + Math.min(9999, active.count + Math.floor(active.meters)) } : {} }; },
    restore(saved = {}) {
      completed.length = 0;
      for (const id of Array.isArray(saved.completed) ? saved.completed : []) if (templates[id]) completed.push(id);
      active = null;
      if (saved.active && templates[saved.active] && !completed.includes(saved.active)) {
        const raw = Number(saved.progress?.[saved.active]) || 0, step = Math.floor(raw / 10000), rest = raw % 10000;
        const t = templates[saved.active];
        if (step < t.steps.length) active = { id: saved.active, step, count: t.steps[step].type === 'drive' ? 0 : rest, meters: t.steps[step].type === 'drive' ? rest : 0 };
      }
    }
  };
}
