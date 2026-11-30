import assert from 'node:assert/strict';
import {
  BREAKABLE_PROP_IMPACT_THRESHOLD,
  isBreakablePropImpact
} from '../src/breakable-prop-impact.js';

assert.equal(BREAKABLE_PROP_IMPACT_THRESHOLD, 1600);
assert.equal(isBreakablePropImpact(0), false, 'a resting contact must not destroy a prop');
assert.equal(isBreakablePropImpact(0.54), false, 'a very weak contact must not destroy a prop');
assert.equal(isBreakablePropImpact(1599.99), false, 'an impact below the threshold must not destroy a prop');
assert.equal(isBreakablePropImpact(1600), true, 'the exact threshold is sufficient');
assert.equal(isBreakablePropImpact(10065.5), true, 'a measured strong impact destroys the prop');
assert.equal(isBreakablePropImpact(-10065.5), true, 'impulse magnitude is used');
assert.equal(isBreakablePropImpact(Number.NaN), false);
assert.equal(isBreakablePropImpact(Number.POSITIVE_INFINITY), false);
console.log('Breakable prop impact tests passed: weak impacts stay intact; threshold and strong impacts qualify.');
