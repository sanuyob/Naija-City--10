// Day/night clock and in-world CCTV scan session.
import assert from 'node:assert/strict';
import { createDayCycle, nightFactor, moonElevation, SUNRISE, SUNSET } from '../src/day-cycle.js';
import { createScanSession, SCAN_SECONDS } from '../src/drone-scan.js';

const cycle = createDayCycle();
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b);
near(cycle.advance(SUNRISE, 600), SUNSET);
near(cycle.advance(SUNSET, 600), SUNRISE);
near(cycle.advance(9, 1200), 9);
near(createDayCycle({ daySeconds: 300, nightSeconds: 100 }).advance(SUNRISE, 400), SUNRISE);
assert.equal(nightFactor(12), 0);
assert.equal(nightFactor(0), 1);
assert.ok(nightFactor(18.5) > 0 && nightFactor(18.5) < 1, 'Dusk is gradual.');
assert.ok(moonElevation(0) > 30 && moonElevation(12) < 0);

const camera = { id: 'c1', name: 'Test lens', viewPosition: [0, 5, -6] };
const done = [];
const session = createScanSession({ cameras: [camera], onComplete: (c, first) => done.push([c.id, first]) });
assert.equal(session.start([100, 5, 0]), false);
assert.equal(session.start([0, 5, 0]), true);
for (let t = 0; t < SCAN_SECONDS + .2; t += .05) session.update(.05, [0, 5, 0]);
assert.equal(session.getState().phase, 'success');
assert.deepEqual(done, [['c1', true]]);
for (let t = 0; t < 5; t += .05) session.update(.05, [0, 5, 0]);
session.start([0, 5, 0]);
session.update(.05, [0, 5, 40]);
assert.equal(session.getState().phase, 'broken');
console.log('day-scan: all assertions passed');
