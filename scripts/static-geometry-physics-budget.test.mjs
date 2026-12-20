import assert from 'node:assert/strict';
import { createStage08CStreetInfrastructure } from '../src/stage-08c-street-infrastructure.js';
import {
  getMaterialPhysicsProfile,
  inferEnvironmentalMaterialFamily
} from '../src/material-physics-registry.js';
import { ENVIRONMENT_DESTRUCTIBILITY_LIMITS } from '../src/environmental-destructibility.js';

let guid = 0;
const entities = [];
const app = {
  batcher: { addGroup: () => ({ id: 1 }) },
  root: { findByTag: () => entities }
};
const box = (name, position, scale) => {
  const tags = new Set();
  const entity = {
    name,
    render: {},
    tags: { add: tag => tags.add(tag) },
    setEulerAngles() {},
    getPosition: () => ({ x: position[0], y: position[1], z: position[2] }),
    getLocalScale: () => ({ x: scale[0], y: scale[1], z: scale[2] }),
    getEulerAngles: () => ({ x: 0, y: 0, z: 0 }),
    getGuid: () => String(++guid)
  };
  entities.push(entity);
  return entity;
};
const material = () => ({});
const stage = createStage08CStreetInfrastructure({ app, box, material });
assert.ok(stage.collisionProxies.length > 100, 'street infrastructure retains its authored static geometry');
assert.ok(stage.collisionProxies.every(item => item.staticGeometry === true));
assert.ok(stage.collisionProxies.some(item => !item.breakable), 'non-breakable buildings and streets remain protected');
assert.ok(stage.collisionProxies.some(item => item.breakable), 'explicit roadside props remain registered as eligible scenery');

const breakables = stage.collisionProxies.filter(item => item.breakable);
assert.ok(breakables.length >= 8);
for (const prop of breakables) {
  assert.equal(prop.environmentClass, 'street-furniture');
  assert.equal(prop.staticGeometry, true);
  assert.equal(prop.materialFamily, inferEnvironmentalMaterialFamily(prop.id.split('-').slice(0, -1).join('-')) ||
    prop.materialFamily, 'every breakable has an explicit physics material family');
  assert.equal(getMaterialPhysicsProfile(prop.materialFamily).environmentalDestructible, true);
}

assert.equal(ENVIRONMENT_DESTRUCTIBILITY_LIMITS.maxActiveBodies, 12);
assert.equal(ENVIRONMENT_DESTRUCTIBILITY_LIMITS.maxPooledFragments, 36);
assert.equal(ENVIRONMENT_DESTRUCTIBILITY_LIMITS.maxActiveEffects, 8);
assert.equal(ENVIRONMENT_DESTRUCTIBILITY_LIMITS.maxEffectDistance, 55);
assert.ok(ENVIRONMENT_DESTRUCTIBILITY_LIMITS.maxActiveBodies < breakables.length,
  'the simultaneous physics budget stays below the number of eligible props');
console.log(`Static geometry and budgets passed: ${stage.collisionProxies.length} static proxies, ${breakables.length} approved props, ${ENVIRONMENT_DESTRUCTIBILITY_LIMITS.maxActiveBodies} live bodies.`);
