import * as pc from 'playcanvas';
import { createNpcFigure } from './npc-figure.js';
import { createMissionModel, GIVERS, MISSION_TEMPLATES } from './mission-model.js';

const BEAM = new pc.Color(1, 0.8, 0.2), A = new pc.Vec3(), B = new pc.Vec3();

/**
 * Missions tied to real world objects: givers are standing NPCs with a light column, objectives become the
 * GPS waypoint, rewards go through the existing city economy, and progress is saved.
 */
export function createMissionSystem({
  app, interactionSystem, cityEconomy = null, getPlayerPosition, isDriving = () => false, getVehiclePosition = () => null,
  setWaypoint = () => {}, onMessage = () => {}, audioSystem = null, saved = null, onChange = () => {}
} = {}) {
  const model = createMissionModel();
  if (saved) model.restore(saved);
  const givers = new Map(), unregister = [];
  let time = 0, lastVehicle = null, arriveTimer = 0, runCounter = 0;
  const stats = { accepted: 0, completed: 0, vendorSales: 0 };

  function refreshWaypoint() {
    const o = model.objective();
    setWaypoint(o?.point ? { name: o.title + ' · ' + o.text, position: o.point.slice() } : null);
    onChange(model.serialize());
  }

  function complete(done) {
    stats.completed++;
    const result = cityEconomy?.awardActivity?.(`mission-${done.id}-${++runCounter}`, done.reward);
    audioSystem?.playGadget?.('access-granted');
    onMessage(`Mission complete · ${done.title} · ₦${done.reward.toLocaleString()}${result?.success ? '' : ''}`);
    refreshWaypoint();
  }

  function feed(type, payload) {
    const r = model.event(type, payload);
    if (!r) return null;
    if (r.completed) complete(r.completed);
    else if (r.stepAdvanced) { onMessage('Objective updated · ' + model.objective().text); refreshWaypoint(); }
    else if (r.progressed) { onMessage(model.objective().text); onChange(model.serialize()); }
    return r;
  }

  function talk(giverId) {
    const g = GIVERS[giverId];
    const active = model.getActive();
    if (active) {
      const step = model.currentStep();
      if (step?.type === 'interact' && step.target === giverId) { feed('interact', { target: giverId }); return `${g.name}: Here you go. Be careful out there.`; }
      return `${g.name}: Finish your current job first · ${model.objective().text}`;
    }
    const offer = model.available(giverId);
    if (!offer) return `${g.name}: Nothing for you right now. Come back later.`;
    model.accept(offer.id); stats.accepted++;
    refreshWaypoint();
    return `${g.name}: ${offer.title} · ${model.objective().text}`;
  }

  function buyFromVendor() {
    if (!cityEconomy) return 'The vendor smiles but has nothing to sell yet.';
    const r = cityEconomy.purchase('suya-skewer', 300);
    if (r.success) stats.vendorSales++;
    audioSystem?.play?.('utilityPing');
    return r.message;
  }

  for (const g of Object.values(GIVERS)) {
    const figure = createNpcFigure({ app, shirt: g.id === 'inspector' ? [0.1, 0.2, 0.4] : g.id === 'dispatch' ? [0.9, 0.5, 0.1] : g.id === 'vendor' ? [0.25, 0.55, 0.3] : [0.4, 0.4, 0.45] });
    figure.place(g.position[0], 0, g.position[2], g.position[0] < 0 ? 90 : -90);
    givers.set(g.id, { ...g, figure });
    unregister.push(interactionSystem.register({
      id: 'mission-giver-' + g.id, name: g.name, position: [g.position[0], 0.9, g.position[2]], range: 3.2,
      prompt: () => `TALK · ${g.name}`, onInteract: () => talk(g.id)
    }));
    if (g.id === 'vendor') unregister.push(interactionSystem.register({
      id: 'vendor-suya', name: 'Buy suya · ₦300', position: [g.position[0] + 0.8, 0.9, g.position[2] + 0.8], range: 3.2,
      prompt: () => 'BUY SUYA · ₦300', onInteract: buyFromVendor
    }));
  }

  let lastPos = null;
  function update(dt) {
    time += dt;
    const player = getPlayerPosition();
    for (const g of givers.values()) {
      g.figure.update(dt, 0, g.id === 'vendor' ? 'talk' : 'wait');
      // Light column over a giver who has something to offer / is part of the active step.
      const active = model.getActive(), step = model.currentStep();
      const wants = active ? step?.type === 'interact' && step.target === g.id : !!model.available(g.id);
      if (wants) { const pulse = 4 + Math.sin(time * 3); A.set(g.position[0], 2.2, g.position[2]); B.set(g.position[0], 2.2 + pulse, g.position[2]); app.drawLine(A, B, BEAM, false); }
    }
    if (!player) return;
    arriveTimer -= dt;
    if (arriveTimer <= 0) { arriveTimer = 0.4; feed('arrive', { position: player }); }
    // Driving distance counts only while in a vehicle.
    const v = isDriving() ? getVehiclePosition() : null;
    if (v) { if (lastVehicle) { const m = Math.hypot(v[0] - lastVehicle[0], v[2] - lastVehicle[2]); if (m < 20) feed('drive', { meters: m }); } lastVehicle = v.slice(); } else lastVehicle = null;
  }

  refreshWaypoint();
  return {
    update, feed, model, talk,
    getState: () => ({ ...stats, active: model.getActive(), completed: model.getCompleted(), objective: model.objective() }),
    serialize: () => model.serialize(),
    destroy() { for (const u of unregister) u(); for (const g of givers.values()) g.figure.destroy(); }
  };
}
export { MISSION_TEMPLATES };
