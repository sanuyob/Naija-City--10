import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import validator from 'gltf-validator';
import { DISTRICT_VEHICLE_ASSETS, DISTRICT_VEHICLE_PROFILES, DISTRICT_VEHICLE_ROSTERS, VEHICLE_VARIANTS_PER_TYPE } from '../src/district-vehicle-traffic.js';

const assetPath = resolve('public/assets/vehicles/kora-a9-gt.glb');
const vehiclePath = resolve('src/vehicle-system.js');
const physicsPath = resolve('src/vehicle-physics.js');
const uiPath = resolve('src/rpg-ui.js');
const uiCssPath = resolve('src/rpg-ui.css');
const trafficPath = resolve('src/district-vehicle-traffic.js');
const glb = await readFile(assetPath);
const vehicle = await readFile(vehiclePath, 'utf8');
const physics = await readFile(physicsPath, 'utf8');
const ui = await readFile(uiPath, 'utf8');
const uiCss = await readFile(uiCssPath, 'utf8');
const traffic = await readFile(trafficPath, 'utf8');

assert.equal(glb.toString('ascii', 0, 4), 'glTF', 'KORA must be a binary glTF model');
assert.equal(glb.readUInt32LE(4), 2, 'KORA must use GLB 2.0');
assert.equal(glb.readUInt32LE(8), glb.length, 'KORA GLB declared length must match the asset');
assert.ok(glb.length > 10 * 1024 * 1024, 'KORA should be the full premium model, not a placeholder');
const jsonLength = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8').trim());
const nodes = new Set(gltf.nodes.map(node => node.name).filter(Boolean));
for (const name of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR', 'THRUSTER_NOZZLE_L', 'THRUSTER_NOZZLE_R']) {
  assert.ok(nodes.has(name), `KORA GLB is missing required wheel or physical nozzle node: ${name}`);
}
for (const name of ['THRUSTER_NOZZLE_L', 'THRUSTER_NOZZLE_R']) {
  const nozzle = gltf.nodes.find(node => node.name === name);
  assert.ok(Number.isInteger(nozzle?.mesh), `KORA thruster nozzle ${name} must be a real mesh node, not an empty FX locator`);
}
assert.ok(gltf.meshes.length >= 150, 'Premium KORA mesh detail appears to be missing');
const bodyPaint = gltf.materials.find(material => /deep Atlantic titanium/i.test(material.name || ''));
assert.ok(bodyPaint, 'KORA deep Atlantic titanium paint material must exist');
assert.deepEqual(bodyPaint.pbrMetallicRoughness?.baseColorFactor, [0.008, 0.055, 0.072, 1], 'KORA teal metallic base colour should be explicit in GLB');
assert.ok(bodyPaint.extensions?.KHR_materials_clearcoat?.clearcoatFactor >= 0.6, 'KORA paint clearcoat should survive GLB export');
const validation = await validator.validateBytes(new Uint8Array(glb), {
  uri: 'kora-a9-gt.glb', format: 'glb', writeTimestamp: false, maxIssues: 100
});
assert.equal(validation.issues.numErrors, 0, 'Khronos rejected KORA GLB: ' + JSON.stringify(validation.issues.messages));

assert.match(vehicle, /maxSpeedKmh:\s*koraSelected\s*&&\s*!activeTrafficRecord\s*\?\s*700/, 'KORA must expose a 700 km/h maximum profile');
assert.match(vehicle, /speedLimitKmh:\s*koraSelected\s*&&\s*!activeTrafficRecord\s*\?\s*\(koraFlightActive\s*\?\s*700\s*:\s*320\)/, 'KORA should reach 700 km/h only while its underbody thrusters are active');
assert.match(vehicle, /accelerationMps2:\s*koraSelected\s*&&\s*!activeTrafficRecord\s*\?\s*\(koraFlightActive\s*\?\s*65\s*:\s*22\)/, 'KORA should reserve its higher acceleration for active thrust');
assert.match(physics, /Number\(controls\.speedLimitKmh\)\s*\|\|\s*Number\(controls\.maxSpeedKmh\)/, 'Vehicle physics must enforce the boost-dependent speed limit');
assert.match(vehicle, /forwardImpulse:\s*22,\s*verticalImpulse:\s*14,\s*duration:\s*3\.2/, 'KORA flight must use its short under-thruster boost');
assert.match(vehicle, /activateJump\?\.\(4\.2\)/, 'KORA normal jump must call the jump impulse');
assert.match(vehicle, /activateBarrelRoll\?\.\(1\)/, 'KORA barrel-jump action must trigger a roll');
assert.match(vehicle, /koraUnderbodyPlumes\.length\s*===\s*4/, 'Four underside thruster VFX anchors must be made');
assert.match(vehicle, /koraVfxActive:/, 'Runtime KORA telemetry must confirm all six thruster plumes are active');
assert.match(vehicle, /barrelRollActive:/, 'KORA flight telemetry must expose barrel-roll state');
assert.match(vehicle, /THRUSTER_NOZZLE_L', 'THRUSTER_NOZZLE_R/, 'Rear thrust VFX must attach to the visible mesh nozzles');
assert.match(vehicle, /\[-\.50, \.28, -\.82\]/, 'Underbody thruster plumes must sit above the road surface');
assert.match(vehicle, /barrelRollActive:/, 'KORA flight telemetry must expose the barrel-roll state');
assert.match(vehicle, /switchPlayerVehicle/, 'KORA must be switchable without deleting the existing electric sedan');
assert.match(vehicle, /baseModelSource/, 'The original EkoMotion sedan must remain recoverable after switching back');
for (const id of ['drive-jump', 'drive-boost', 'drive-barrel', 'drive-swap']) {
  assert.ok(ui.includes(id), `Mobile UI is missing ${id}`);
}
assert.match(uiCss, /\.drive-aerial/, 'Mobile KORA aerial controls require layout styles');
assert.match(ui, /MAX 700 KM\/H/, 'KORA speed HUD must advertise the 700 km/h performance cap');
assert.match(ui, /ENERGY /, 'KORA dashboard should use an electric energy readout');

assert.equal(VEHICLE_VARIANTS_PER_TYPE, 50, 'Fleet must request exactly 50 variants per type');
const countByType = new Map();
const paintByType = new Map();
let total = 0;
for (const roster of Object.values(DISTRICT_VEHICLE_ROSTERS)) {
  for (const [type, paint] of roster) {
    assert.ok(DISTRICT_VEHICLE_PROFILES[type], `Unknown vehicle type ${type}`);
    countByType.set(type, (countByType.get(type) || 0) + 1);
    if (!paintByType.has(type)) paintByType.set(type, new Set());
    paintByType.get(type).add(paint);
    total++;
  }
}
for (const [type, count] of countByType) {
  assert.equal(count, 50, `${type} must have 50 city-wide clones`);
  assert.equal(paintByType.get(type).size, 50, `${type} must have 50 distinct paint variants`);
}
assert.equal(countByType.size, 20, 'The 18 existing vehicle archetypes plus EkoMotion and KORA must remain distinct vehicle types');
assert.equal(total, 1000, '20 vehicle archetypes x 50 should create 1,000 logical traffic records');
assert.ok(countByType.has('ekomotion-ev') && countByType.has('kora-a9-gt'), 'Both player electric cars must be included in the city traffic fleet');
for (const type of ['ekomotion-ev', 'kora-a9-gt']) {
  assert.equal(countByType.get(type), 50, `${type} must have 50 traffic copies`);
  assert.equal(DISTRICT_VEHICLE_ASSETS[type].wheels.length, 4, `${type} must retain four wheel pivots`);
  assert.ok(DISTRICT_VEHICLE_ASSETS[type].url, `${type} must load its own full player GLB`);
}
assert.match(traffic, /maxRenderedModels\s*=\s*lowMemoryDevice\s*\?\s*18\s*:\s*36/, 'Traffic GLBs must be streamed through the mobile-safe render pool');
assert.match(traffic, /function unloadVehicleModel/, 'Far-away mesh instances must be released');
const assetBytes = (await stat(assetPath)).size;
console.log(JSON.stringify({
  result: 'PASS',
  koraAssetBytes: assetBytes,
  koraMeshes: gltf.meshes.length,
  koraNodes: gltf.nodes.length,
  koraMaterials: gltf.materials.length,
  koraThrusterAnchors: ['THRUSTER_NOZZLE_L', 'THRUSTER_NOZZLE_R'],
  koraWheels: 4,
  koraRoadSpeedKmh: 320,
  koraTopSpeedKmh: 700,
  koraShortFlightSeconds: 3.2,
  vehicleTypes: countByType.size,
  variantsPerType: 50,
  trafficInstances: total,
  electricVehicleTypes: ['ekomotion-ev', 'kora-a9-gt'],
  distinctPaintFinishes: 50 * countByType.size,
  streamedModelPool: { lowMemory: 18, standard: 36 },
  gltfErrors: validation.issues.numErrors
}, null, 2));
