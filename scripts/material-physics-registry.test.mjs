import assert from 'node:assert/strict';
import {
  getMaterialPhysicsProfile,
  inferEnvironmentalMaterialFamily,
  listMaterialPhysicsFamilies,
  MATERIAL_PHYSICS_PROFILES,
  validateMaterialPhysicsProfiles
} from '../src/material-physics-registry.js';

assert.equal(validateMaterialPhysicsProfiles(), true);
assert.ok(listMaterialPhysicsFamilies().length >= 18, 'all runtime material families are explicitly registered');

for (const family of listMaterialPhysicsFamilies()) {
  const profile = getMaterialPhysicsProfile(family);
  assert.ok(Number.isFinite(profile.friction) && profile.friction >= 0);
  assert.ok(Number.isFinite(profile.restitution) && profile.restitution >= 0 && profile.restitution <= 1);
  assert.ok(profile.mass.densityKgM3 > 0);
  assert.ok(profile.mass.defaultMassKg >= 0 && profile.mass.activatedMassKg >= 0);
  assert.ok(profile.damping.linear >= 0 && profile.damping.angular >= 0);
  assert.ok(profile.collision.enabled);
  assert.ok(profile.effects.audio.id && profile.effects.vfx.type && profile.effects.vfx.color);
  assert.ok(profile.wearResistance >= 0 && profile.wearResistance <= 1);
  assert.ok(profile.breakStates.intact.id && profile.breakStates.damaged.id && profile.breakStates.broken.id);
  assert.equal(typeof profile.environmentalDestructible, 'boolean');
}

for (const family of ['asphalt', 'concrete', 'grass', 'wet', 'dirt', 'soil', 'foliage', 'sand', 'water']) {
  assert.equal(getMaterialPhysicsProfile(family).collision.mode, 'static', `${family} world geometry stays static`);
  assert.equal(getMaterialPhysicsProfile(family).environmentalDestructible, false, `${family} is not a breakable scenery prop`);
}

assert.equal(getMaterialPhysicsProfile('laterite'), getMaterialPhysicsProfile('dirt'));
assert.equal(getMaterialPhysicsProfile('road'), getMaterialPhysicsProfile('asphalt'));
assert.equal(inferEnvironmentalMaterialFamily('stage08c-park-bench-seat'), 'wood');
assert.equal(inferEnvironmentalMaterialFamily('stage08c-roadside-litter-bin'), 'plastic');
assert.equal(inferEnvironmentalMaterialFamily('stage08c-bus-shelter-side-panel'), 'glass');
assert.equal(inferEnvironmentalMaterialFamily('stage08c-roadside-stall-canopy'), 'fabric');
assert.equal(inferEnvironmentalMaterialFamily('stage08c-pedestrian-bollard'), 'plastic');
assert.throws(() => getMaterialPhysicsProfile('unregistered-material'), /Unregistered material family/);

assert.throws(() => validateMaterialPhysicsProfiles({
  invalid: { ...MATERIAL_PHYSICS_PROFILES.concrete, friction: -1 }
}), /Invalid material physics profile/);
assert.throws(() => validateMaterialPhysicsProfiles({ invalid: {} }), /Invalid material physics profile/);
assert.throws(() => validateMaterialPhysicsProfiles({
  invalid: {
    ...MATERIAL_PHYSICS_PROFILES.concrete,
    effects: {
      ...MATERIAL_PHYSICS_PROFILES.concrete.effects,
      vfx: { ...MATERIAL_PHYSICS_PROFILES.concrete.effects.vfx, color: 'not-a-color' }
    }
  }
}), /Invalid material physics profile/);

console.log(`Material physics registry passed: ${listMaterialPhysicsFamilies().length} profiles validated.`);
