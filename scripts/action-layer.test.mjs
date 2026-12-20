// Free-running and unarmed fighting: pure Node checks of the real modules.
import assert from 'node:assert/strict';
import { createFreeRunSystem } from '../src/free-run-system.js';
import { createCombatSystem } from '../src/combat-system.js';

const building = (x, z, height, hx = 3, hz = 3) => ({ position: [x, height / 2, z], halfExtents: [hx, height / 2, hz] });
// facingYaw 180 -> forward is +Z.
const state = (over = {}) => ({ grounded: true, traversing: false, running: true, moving: true, facingYaw: 180, position: [0, 0, 0], ...over });
const run = (system, input, seconds) => { let last; for (let t = 0; t < seconds; t += .05) { last = system.step(.05, input) || last; if (last?.done) break; } return last; };

{ // wall-run, hang, shimmy, pull up onto the roof
  const free = createFreeRunSystem({ colliders: [building(0, 4, 4)] });
  assert.equal(free.tryJump(state()), true);
  run(free, { x: 0, y: 0 }, 1.2);
  assert.equal(free.getState().mode, 'hang');
  const before = free.step(.05, { x: 0, y: 0 }).position;
  const after = run(free, { x: 1, y: 0 }, .5).position;
  assert.ok(Math.abs(after[0] - before[0]) > .3, 'Shimmy moves along the edge.');
  assert.ok(after[0] < before[0], 'Facing +Z, stick right moves toward -X.');
  free.step(.05, { x: 0, y: 0, jump: true });
  const top = run(free, { x: 0, y: 0 }, 1.5);
  assert.equal(top.done, true);
  assert.ok(top.position[1] >= 4 && top.position[2] > 1, 'Pull-up ends standing on the roof.');
}
{ // drop from a hang
  const free = createFreeRunSystem({ colliders: [building(0, 4, 3)] });
  assert.equal(free.tryGrab(state({ grounded: false, position: [0, 1.2, .5] }), true), true);
  run(free, { x: 0, y: 0 }, .3);
  assert.equal(free.step(.05, { x: 0, y: 0, drop: true }).done, true);
  assert.equal(free.isActive(), false);
}
{ // rooftop leap across a gap, and no leap with nothing to land on
  const free = createFreeRunSystem({ colliders: [building(0, 0, 5), building(0, 11, 5)] });
  assert.equal(free.tryLeap(state({ position: [0, 5, 2.4] })), true);
  const end = run(free, { x: 0, y: 0 }, 2);
  assert.ok(end.done && end.roll && end.position[2] > 8);
  const alone = createFreeRunSystem({ colliders: [building(0, 0, 5)] });
  assert.equal(alone.tryLeap(state({ position: [0, 5, 2.4] })), false);
}
{ // hard landings roll while moving and hurt when still
  const clips = [], hurt = [];
  const free = createFreeRunSystem({ playClip: c => clips.push(c), damage: d => hurt.push(d) });
  assert.equal(free.landed(5, state()), null);
  assert.equal(free.landed(12, state()), 'roll');
  assert.equal(free.landed(12, state({ moving: false, running: false })), 'hurt');
  assert.deepEqual(clips, ['Ara_Roll']);
  assert.equal(hurt.length, 1);
}

function arena(kind = 'civilian') {
  const player = { position: [0, 0, 0], facingYaw: 180, downed: false, health: 100 };
  const foe = { position: [0, 0, 1.2], held: false, poses: [] };
  const handle = { id: 'a', kind, position: () => foe.position.slice(), setPosition: p => { foe.position = p.slice(); }, yaw: () => 180, face() {}, hold: v => { foe.held = v; }, pose: n => foe.poses.push(n) };
  const combat = createCombatSystem({
    getTargets: () => [handle],
    player: { getState: () => player, canAct: () => true, face: y => { player.facingYaw = y; }, pose() {}, dodge() {}, damage: a => { player.health -= a; return { applied: true }; }, recover() {}, regenerate() {} }
  });
  const tick = seconds => { for (let t = 0; t < seconds; t += .05) combat.update(.05); };
  return { player, foe, combat, tick };
}
{ // three-hit combo ends in a knockdown and raises the wanted level
  const { combat, tick, foe } = arena();
  for (let i = 0; i < 3; i++) { assert.equal(combat.punch(), true); tick(i === 2 ? .35 : .42); foe.position = [0, 0, 1.2]; }
  assert.equal(combat.getState().hits, 3);
  assert.equal(combat.getState().knockdowns, 1);
  assert.equal(combat.getState().wanted, 2, 'Knocking someone out is worse than one hit.');
  assert.ok(foe.poses.includes('down'));
}
{ // police fight back; blocking soaks most of it and dodging avoids it
  const open = arena('police'); open.combat.punch(); open.tick(4);
  assert.ok(open.player.health < 100, 'A provoked officer attacks.');
  const guard = arena('police'); guard.combat.punch(); guard.tick(.4); guard.combat.setBlocking(true); guard.tick(4);
  assert.ok(guard.combat.getState().blocked > 0 && guard.player.health > open.player.health);
}
{ // grab: takedown once staggered; wanted clears after escaping
  const { combat, tick, foe, player } = arena('police');
  combat.punch(); tick(.4);
  assert.equal(combat.grab(), 'takedown');
  assert.ok(combat.getState().wanted >= 3);
  foe.position = [500, 0, 500]; player.position = [0, 0, 0];
  tick(60);
  assert.equal(combat.getState().wanted, 0);
  assert.equal(foe.held, false);
}
console.log('action-layer: all assertions passed');
