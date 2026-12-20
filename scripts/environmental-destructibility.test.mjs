import assert from 'node:assert/strict';
import {
  createEnvironmentalDestructibility,
  ENVIRONMENT_DESTRUCTIBILITY_LIMITS
} from '../src/environmental-destructibility.js';

const system = createEnvironmentalDestructibility();
assert.deepEqual(system.registerProp({
  id: 'bench-01', materialFamily: 'wood', environmentClass: 'street-furniture'
}), { eligible: true, state: 'intact' });
assert.deepEqual(system.registerProp({
  id: 'moving-prop', materialFamily: 'wood', environmentClass: 'street-furniture', staticGeometry: false
}), { eligible: false, reason: 'not-approved-environmental-scenery' });
assert.deepEqual(system.registerProp({
  id: 'player-actor', materialFamily: 'wood', environmentClass: 'street-furniture', actorType: 'player'
}), { eligible: false, reason: 'not-approved-environmental-scenery' });
assert.deepEqual(system.registerProp({
  id: 'asphalt-road', materialFamily: 'asphalt', environmentClass: 'street-furniture'
}), { eligible: false, reason: 'not-approved-environmental-scenery' });

assert.equal(system.addWear('bench-01', 1, { visible: false, distance: 2 }).changed, false);
assert.equal(system.addWear('bench-01', 1, { visible: true, distance: 60 }).changed, false);
assert.equal(system.addWear('bench-01', 1, { visible: true, distance: 4 }).state, 'intact');
assert.equal(system.addWear('bench-01', 0.2, { visible: true, distance: 4 }).state, 'damaged');
assert.equal(system.getState().damaged, 1, 'wear triggers the registered visual damaged state');

assert.equal(system.breakProp('bench-01', { cause: 'weapon-impact', distance: 4 }).reason, 'cause-not-approved');
assert.equal(system.breakProp('bench-01', { cause: 'nova-pulse', distance: 4 }).reason, 'cause-not-approved');
assert.equal(system.breakProp('bench-01', { cause: 'vehicle-impact', visible: false, distance: 4 }).reason, 'outside-effect-range');
assert.equal(system.breakProp('bench-01', { cause: 'weather-wear', distance: 56 }).reason, 'outside-effect-range');
const breakState = system.breakProp('bench-01', { cause: 'vehicle-impact', visible: true, distance: 4, lod: 'high' });
assert.equal(breakState.changed, true);
assert.equal(breakState.state, 'broken');
assert.equal(breakState.visualState, 'splintered');
assert.equal(breakState.fragments.length, 6);
assert.equal(system.getState().activeBodies, 6);
assert.equal(system.restoreProp('bench-01'), true);
assert.equal(system.getState().intact, 1);
assert.equal(system.getState().activeBodies, 0, 'restoration releases the prop debris leases');
assert.equal(system.restoreProp('bench-01'), true);

const capped = createEnvironmentalDestructibility({ maxActiveEffects: 1 });
capped.registerProp({ id: 'wood-a', materialFamily: 'wood', environmentClass: 'street-furniture' });
capped.registerProp({ id: 'wood-b', materialFamily: 'wood', environmentClass: 'street-furniture' });
const first = capped.breakProp('wood-a', { cause: 'world-state', distance: 3, lod: 'high' });
const second = capped.breakProp('wood-b', { cause: 'vehicle-impact', distance: 3, lod: 'high' });
assert.equal(first.fragments.length, 6);
assert.equal(second.changed, true, 'world transition still occurs when effects are capped');
assert.equal(second.fragments.length, 0, 'effect cap suppresses additional transient bodies');
assert.equal(capped.getState().activeEffects, 1);
assert.equal(capped.getState().activeBodies, 6);
assert.equal(capped.releaseFragment(first.fragments[0]), true);
assert.equal(capped.getState().activeBodies, 5);
assert.equal(capped.getState().activeEffects, 1, 'an effect remains active while any owned fragment remains');
assert.equal(capped.restoreProp('wood-a'), true);
assert.equal(capped.getState().activeBodies, 0);
assert.equal(capped.getState().activeEffects, 0);

const bodyCapped = createEnvironmentalDestructibility({ maxActiveBodies: 6 });
bodyCapped.registerProp({ id: 'wood-c', materialFamily: 'wood', environmentClass: 'street-furniture' });
bodyCapped.registerProp({ id: 'wood-d', materialFamily: 'wood', environmentClass: 'street-furniture' });
assert.equal(bodyCapped.breakProp('wood-c', { cause: 'vehicle-impact', distance: 3, lod: 'high' }).fragments.length, 6);
const noFragments = bodyCapped.breakProp('wood-d', { cause: 'vehicle-impact', distance: 3, lod: 'high' });
assert.equal(noFragments.changed, true, 'the prop still breaks when the active-body budget is full');
assert.equal(noFragments.fragments.length, 0, 'body limits suppress fragments without preventing world-state change');
bodyCapped.dispose();

assert.throws(() => createEnvironmentalDestructibility({ maxActiveBodies: 13 }), /safety cap/);
assert.equal(capped.getState().limits.maxPooledFragments, ENVIRONMENT_DESTRUCTIBILITY_LIMITS.maxPooledFragments);
assert.equal(capped.getState().staticGeometryPreserved, true);
system.dispose();
capped.dispose();
assert.throws(() => system.registerProp({ id: 'after-dispose', materialFamily: 'wood', environmentClass: 'street-furniture' }), /disposed/);

console.log('Environmental destructibility passed: approved scenery, wear, bounded effects, cleanup and restoration.');
