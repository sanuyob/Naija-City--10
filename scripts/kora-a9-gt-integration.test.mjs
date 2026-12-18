#!/usr/bin/env node
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const glbPath = resolve(process.argv[2] || 'public/assets/vehicles/kora-a9-gt.glb');
assert.ok(existsSync(glbPath), `KORA A9 GT binary GLB is missing: ${glbPath}`);
const bytes = readFileSync(glbPath);
assert.equal(bytes.toString('utf8', 0, 4), 'glTF', 'KORA asset must be a binary glTF');
assert.equal(bytes.readUInt32LE(4), 2, 'KORA asset must use GLB 2.0');
assert.equal(bytes.readUInt32LE(8), bytes.length, 'GLB header length must match file size');
assert.ok(bytes.length > 10_000_000, 'KORA premium GLB unexpectedly small');

const jsonLength = bytes.readUInt32LE(12);
assert.equal(bytes.readUInt32LE(16), 0x4E4F534A, 'GLB must start with a JSON chunk');
const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8').trim());
const nodeNames = new Set((gltf.nodes || []).map(node => node.name).filter(Boolean));
for (const name of ['KORA_A9_GT_BODY', 'wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR', 'THRUSTER_FX_L', 'THRUSTER_FX_R']) {
  assert.ok(nodeNames.has(name), `KORA GLB is missing required node: ${name}`);
}
assert.ok((gltf.meshes || []).length > 200, 'KORA GLB must retain its detailed production geometry');
assert.ok((gltf.images || []).length >= 4, 'KORA GLB should retain embedded PBR textures');
const bodyPaint = (gltf.materials || []).find(material => /deep Atlantic titanium metallic/i.test(material.name || ''));
assert.ok(bodyPaint, 'KORA metallic body paint material is missing');
assert.ok(bodyPaint.pbrMetallicRoughness?.baseColorFactor?.[2] > 0, 'KORA teal body base colour must be exported');
assert.ok(bodyPaint.extensions?.KHR_materials_clearcoat?.clearcoatFactor > 0, 'KORA clearcoat must be retained');

const vehicleSource = readFileSync(resolve('src/vehicle-system.js'), 'utf8');
const physicsSource = readFileSync(resolve('src/vehicle-physics.js'), 'utf8');
const hudSource = readFileSync(resolve('src/rpg-ui.js'), 'utf8');
assert.ok(vehicleSource.includes('preferredEkoMotionModel'), 'The original EkoMotion model must remain installed');
assert.ok(vehicleSource.includes('KORA A9 GT · KORA Mobility'), 'KORA must be a separate selectable player vehicle');
assert.ok(vehicleSource.includes('maxSpeedKmh: 320, boostMaxSpeedKmh: 700'), 'KORA road speed must be 320 km/h with a 700 km/h thruster-only ceiling');
assert.ok(vehicleSource.includes('boostAccelerationMps2: 65'), 'KORA must use its higher acceleration only during the boost flight');
assert.ok(physicsSource.includes('activeSpeedLimitMps = flightMode ? boostMaxSpeedMps : maxSpeedMps'), 'Vehicle physics must only unlock the 700 km/h cap during thruster flight');
assert.ok(vehicleSource.includes('durationSeconds: 4.2'), 'KORA thruster flight must last 4.2 seconds');
assert.ok(vehicleSource.includes('KORA_UNDERBODY_THRUSTER_'), 'KORA must expose four underbody lift jets');
assert.ok(vehicleSource.includes('koraThrusterVisuals.length !== 6'), 'KORA must initialise all six thrust points');
assert.ok(vehicleSource.includes('activateVehicleJump'), 'KORA normal jump must be wired');
assert.ok(vehicleSource.includes('activateBarrelRoll'), 'KORA aerial barrel roll must be wired');
assert.ok(physicsSource.includes('function setPerformance'), 'Vehicle physics must expose per-car performance settings');
for (const control of ['drive-boost', 'drive-jump', 'drive-roll', 'drive-switch']) {
  assert.ok(hudSource.includes(`id="${control}"`), `Missing KORA touch control: ${control}`);
}
console.log(JSON.stringify({
  result: 'PASS',
  asset: 'KORA A9 GT / KORA Mobility',
  bytes: statSync(glbPath).size,
  meshes: gltf.meshes.length,
  nodes: gltf.nodes.length,
  images: gltf.images.length,
  playerCars: ['EkoMotion V1 AeroHalo', 'KORA A9 GT'],
  koraTopSpeedKmh: 700,
  thrusterFlightSeconds: 4.2,
  underbodyThrusterCount: 4,
  totalThrusterPoints: 6,
  jumpAndBarrelRoll: true
}, null, 2));
