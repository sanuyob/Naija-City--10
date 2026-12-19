import assert from 'node:assert/strict';
import { raySphereDistance } from '../src/pulse-targeting.js';

const origin = [0, 1, 0], direction = [0, 0, -1];
assert.equal(raySphereDistance(origin, direction, [0, 1, -5], .5, 28), 4.5);
assert.equal(raySphereDistance(origin, direction, [2, 1, -5], .5, 28), null);
assert.equal(raySphereDistance(origin, direction, [0, 1, 2], .5, 28), null);
assert.equal(raySphereDistance(origin, direction, [0, 1, -40], .5, 28), null);

console.log('Pulse target geometry tests passed.');
