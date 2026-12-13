import assert from 'node:assert/strict';
import { solvePose } from '../src/npc-figure.js';
import { populationFactor, roleWeights, pickRole, chooseActivity, reactionFor, activityDuration, makeLifeRng } from '../src/city-life-model.js';
import { createEmergencyScheduler, pickIncidentType, incidentProgress, hasArrived } from '../src/emergency-model.js';
import { createMissionModel, MISSION_TEMPLATES, GIVERS } from '../src/mission-model.js';
import { ambienceMix, nightness } from '../src/ambience-model.js';
import { pickScanTarget, projectToHolo, clipSegment } from '../src/gadget-suite.js';
import { migrateSave } from '../src/save-system.js';

// --- poses
assert.ok(Math.abs(solvePose('walk', Math.PI / 2, 1.5, 0).legL) > 20, 'walking swings legs');
assert.equal(solvePose('walk', 1, 0, 0).legL === 0 || Math.abs(solvePose('walk', 1, 0, 0).legL) < 1e-9, true, 'standing still has no leg swing');
assert.ok(solvePose('sit').legL < -60 && solvePose('sit').crouch > 0.3);
assert.ok(solvePose('handsUp', 0, 0, 0).armL < -120);

// --- city life
assert.ok(populationFactor(3) < 0.15 && populationFactor(8) > 0.85 && populationFactor(17.5) > 0.85, 'rush hours busy, 3am empty');
assert.equal(roleWeights(23).vendor, 0, 'vendors are not out at 11pm');
assert.ok(roleWeights(7).student > roleWeights(11).student);
const rng = makeLifeRng(1); const roles = new Set(); for (let i = 0; i < 200; i++) roles.add(pickRole(9, rng));
assert.ok(roles.size >= 4, 'varied roles');
let shelter = { worker: 0, elder: 0 };
for (const role of ['worker', 'elder']) { const r = makeLifeRng(3); for (let i = 0; i < 300; i++) if (chooseActivity({ role, hour: 12, rain: 0.9, rng: r }) === 'shelter') shelter[role]++; }
assert.ok(shelter.elder > shelter.worker * 1.5, 'commuters push on in rain, others shelter');
const dry = makeLifeRng(5); let none = 0; for (let i = 0; i < 200; i++) if (chooseActivity({ role: 'shopper', hour: 12, rain: 0, rng: dry }) === 'shelter') none++;
assert.equal(none, 0, 'nobody shelters in dry weather');
assert.equal(reactionFor({ event: 'horn', distance: 10, personality: 'nervous' }), 'startle');
assert.equal(reactionFor({ event: 'horn', distance: 10, personality: 'curious' }), 'look');
assert.equal(reactionFor({ event: 'horn', distance: 80, personality: 'nervous' }), 'ignore');
assert.equal(reactionFor({ event: 'vehicle-close', distance: 2 }), 'step-back');
assert.notEqual(reactionFor({ event: 'collision', distance: 10, personality: 'calm' }), reactionFor({ event: 'collision', distance: 10, personality: 'bold' }), 'personalities differ');
assert.ok(activityDuration('shelter', () => 0.5) > activityDuration('startle', () => 0.5));

// --- emergency
const r2 = makeLifeRng(9);
assert.equal(pickIncidentType(3, 0, r2) !== 'roadwork', true, 'no roadworks at 3am');
let rw = 0; for (let i = 0; i < 200; i++) if (pickIncidentType(10, 0.9, makeLifeRng(i)) === 'roadwork') rw++;
assert.equal(rw, 0, 'roadworks postponed in heavy rain');
const sched = createEmergencyScheduler({ rng: makeLifeRng(2), minGap: 100, maxGap: 200 });
let spawned = 0, maxActive = 0;
for (let t = 0; t < 3600; t += 1) { const inc = sched.update(1, { hour: 12 }); if (inc) { spawned++; inc.arrived = true; inc.cleared = inc.phase === 'clearing'; } maxActive = Math.max(maxActive, sched.active().length); for (const a of sched.active()) if (a.phase === 'clearing') a.cleared = true; }
assert.ok(spawned >= 8 && spawned <= 40, 'incidents are occasional, not constant: ' + spawned + ' in an hour');
assert.ok(maxActive <= 1, 'one incident at a time');
const route = { length: 156 };
assert.equal(incidentProgress(route, 20, 1, 85), 105); assert.equal(incidentProgress(route, 120, 1, 85), null); assert.equal(incidentProgress(route, 120, -1, 85), 35);
assert.ok(hasArrived(98, 105, 1, 7) && !hasArrived(60, 105, 1, 7) && hasArrived(40, 35, -1, 7));
assert.equal(createEmergencyScheduler({ rng: makeLifeRng(2), minGap: 1, maxGap: 2 }).update(100, { playerBusy: true }), null, 'no incidents while player is busy');

// --- missions
const m = createMissionModel();
assert.equal(m.available('inspector').id, 'surveillance-1', 'investigation needs surveillance first');
assert.equal(m.accept('investigation-1'), true, 'accept does not check requires; availability does');
m.abandon();
assert.ok(m.accept('delivery-yaba-1'));
assert.equal(m.accept('vehicle-1'), false, 'one mission at a time');
assert.equal(m.event('arrive', { position: GIVERS.dispatch.position }), null, 'arrive does not complete an interact step');
assert.deepEqual(m.event('interact', { target: 'dispatch' }), { stepAdvanced: true });
assert.equal(m.event('arrive', { position: [0, 0, 0] }), null, 'too far');
const done = m.event('arrive', { position: [5.8, 0, -43] });
assert.equal(done.completed.reward, 900); assert.equal(m.getActive(), null); assert.deepEqual(m.getCompleted(), ['delivery-yaba-1']);
assert.equal(m.accept('delivery-yaba-1'), false, 'cannot repeat');
assert.ok(m.accept('vehicle-1')); assert.ok(m.event('drive', { meters: 70 }).progressed); assert.ok(m.event('drive', { meters: 60 }).completed);
assert.ok(m.accept('surveillance-1')); assert.ok(m.event('camera-unlock').completed);
assert.equal(m.available('inspector').id, 'investigation-1', 'unlocked after surveillance');
m.accept('investigation-1');
assert.equal(m.event('scan', { kind: 'person', role: 'worker' }), null, 'wrong step/target ignored');
assert.ok(m.event('scan', { kind: 'vehicle', type: 'taxi' }).stepAdvanced);
assert.equal(m.event('scan', { kind: 'person', role: 'worker' }), null, 'needs a courier');
assert.ok(m.event('scan', { kind: 'person', role: 'courier' }).completed);
// save / restore
const m2 = createMissionModel(); m2.accept('delivery-yaba-2'); m2.event('interact', { target: 'mechanic' });
const saved = migrateSave({ missions: m2.serialize() }).missions;
const m3 = createMissionModel(); m3.restore(saved);
assert.deepEqual(m3.getActive(), { id: 'delivery-yaba-2', step: 1, count: 0, meters: 0 });
const m4 = createMissionModel(); m4.restore({ active: 'nonsense', completed: ['nope', 'vehicle-1'] }); assert.equal(m4.getActive(), null); assert.deepEqual(m4.getCompleted(), ['vehicle-1']);
for (const t of Object.values(MISSION_TEMPLATES)) assert.ok(GIVERS[t.giver], 'giver exists for ' + t.id);

// --- ambience
assert.ok(nightness(23) === 1 && nightness(12) === 0 && nightness(18.5) === 0.5);
const day = ambienceMix({ district: 'yaba', hour: 12, vehicles: 8, walkers: 10 }), night = ambienceMix({ district: 'yaba', hour: 23, vehicles: 2, walkers: 1 });
assert.ok(day.traffic > night.traffic && day.crowd > night.crowd && day.market > night.market, 'busier by day');
assert.ok(night.insects > day.insects && night.generator > day.generator, 'insects and generators at night');
assert.ok(ambienceMix({ district: 'ekiti', hour: 7 }).birds > ambienceMix({ district: 'ikeja', hour: 7 }).birds, 'birds stronger in Ekiti');
assert.ok(ambienceMix({ hour: 12, rain: 1, walkers: 10 }).crowd < ambienceMix({ hour: 12, rain: 0, walkers: 10 }).crowd, 'rain quiets crowds');
assert.ok(ambienceMix({ hour: 12, vehicles: 8, indoors: true }).traffic < ambienceMix({ hour: 12, vehicles: 8 }).traffic);
assert.ok(ambienceMix({ district: 'ikeja', hour: 12, vehicles: 8 }).traffic > ambienceMix({ district: 'ekiti', hour: 12, vehicles: 8 }).traffic, 'district character');

// --- gadgets
const cands = [{ id: 'a', position: [0, 0, 10] }, { id: 'b', position: [0, 0, 20] }, { id: 'c', position: [10, 0, 0] }, { id: 'd', position: [0, 0, -5] }, { id: 'e', position: [0, 0, 40] }];
assert.equal(pickScanTarget([0, 0, 0], [0, 0, 1], cands).id, 'a', 'nearest in front');
assert.equal(pickScanTarget([0, 0, 0], [1, 0, 0], cands).id, 'c');
assert.equal(pickScanTarget([0, 0, 0], [0, 0, -1], cands).id, 'd');
assert.equal(pickScanTarget([0, 0, 0], [0, 0, 1], [cands[4]]), null, 'out of range');
assert.equal(projectToHolo(200, 0, 0), null);
const p = projectToHolo(0, 50, 0); assert.ok(Math.abs(p[1] - 50) < 1e-9);
const q = projectToHolo(0, 50, Math.PI / 2); assert.ok(Math.abs(q[0] + 50) < 1e-9 || Math.abs(q[0] - 50) < 1e-9);
assert.equal(clipSegment([-200, 0], [-100, 0], 95), null);
const c = clipSegment([-200, 0], [200, 0], 95); assert.ok(Math.abs(c[0] + 95) < 1e-6 && Math.abs(c[2] - 95) < 1e-6);
console.log('city-systems: ok');
