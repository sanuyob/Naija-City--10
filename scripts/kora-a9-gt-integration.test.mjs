import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const glbPath = resolve('public/assets/vehicles/kora-a9-gt.glb');
assert.ok(existsSync(glbPath), 'KORA A9 GT GLB must be shipped with the game');
const stats = statSync(glbPath);
assert.ok(stats.size > 20_000_000, 'KORA A9 GT GLB should be the real premium model, not a placeholder');
const bytes = readFileSync(glbPath);
assert.equal(bytes.toString('utf8', 0, 4), 'glTF', 'KORA asset must be a binary glTF');
assert.equal(bytes.readUInt32LE(4), 2, 'KORA asset must use GLB v2');
assert.equal(bytes.readUInt32LE(8), bytes.length, 'GLB header byteLength must match the file');
const jsonLength = bytes.readUInt32LE(12);
assert.equal(bytes.readUInt32LE(16), 0x4e4f534a, 'First GLB chunk must be JSON');
const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8').trim());
const nodeNames = new Set((gltf.nodes || []).map(node => node.name).filter(Boolean));
for (const name of [
  'KORA_A9_GT_BODY', 'KORA_A9_GT_GREENHOUSE',
  'wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR',
  'THRUSTER_NOZZLE_L', 'THRUSTER_NOZZLE_R',
  'THRUSTER_ION_RING_L', 'THRUSTER_ION_RING_R',
  'THRUSTER_FX_L', 'THRUSTER_FX_R', 'STEERING_WHEEL'
]) assert.ok(nodeNames.has(name), 'KORA asset is missing rig node: ' + name);
const paint = (gltf.materials || []).find(material => material.name === 'KORA A9 GT | deep Atlantic titanium metallic');
assert.ok(paint, 'Deep Atlantic titanium body paint material must be exported');
assert.deepEqual(paint.pbrMetallicRoughness?.baseColorFactor, [0.008, 0.055, 0.072, 1]);
assert.ok(Math.abs(paint.pbrMetallicRoughness?.metallicFactor - .88) < .002);
assert.ok(Math.abs(paint.extensions?.KHR_materials_clearcoat?.clearcoatFactor - .68) < .002);
assert.ok((gltf.extensionsUsed || []).includes('KHR_materials_clearcoat'), 'Automotive clearcoat extension must be present');

const vehicleSystem = readFileSync(resolve('src/vehicle-system.js'), 'utf8');
const vehiclePhysics = readFileSync(resolve('src/vehicle-physics.js'), 'utf8');
const vehicleUi = readFileSync(resolve('src/rpg-ui.js'), 'utf8');
assert.match(vehicleSystem, /ensureKoraVehicleLoaded/, 'KORA should lazy-load after the player selects it');
assert.match(vehicleSystem, /maxSpeedKmh:\s*700/, 'KORA must use the 700 km/h speed tune');
assert.match(vehicleSystem, /durationSeconds:\s*3\.35/, 'KORA flight should last a few seconds');
assert.match(vehicleSystem, /rollRate:\s*3\.45/, 'KORA flight should permit a barrel-roll input');
assert.match(vehicleSystem, /activateNormalJump/, 'KORA needs a separate normal-jump action');
assert.match(vehicleSystem, /THRUSTER_NOZZLE_L.*THRUSTER_NOZZLE_R/s, 'Both rear thruster anchors must be wired');
assert.match(vehicleSystem, /drive-switch/, 'KORA must be selectable without removing the original sedan');
assert.match(vehiclePhysics, /setVehicleTuning/, 'Physics must support model-specific top speed');
assert.match(vehiclePhysics, /maxSpeedKmh \/ 3\.6/, 'Physics must enforce the selected speed limit');
assert.match(vehiclePhysics, /activateNormalJump/, 'Physics must implement the normal jump');
assert.match(vehicleUi, /drive-switch/, 'Vehicle UI must offer the second sedan');
assert.match(vehicleUi, /drive-jump/, 'Vehicle UI must expose normal jump');

console.log(JSON.stringify({
  result: 'PASS',
  vehicle: 'KORA A9 GT',
  glbBytes: stats.size,
  meshCount: gltf.meshes?.length || 0,
  nodeCount: gltf.nodes?.length || 0,
  materialCount: gltf.materials?.length || 0,
  thrusterNodes: ['THRUSTER_NOZZLE_L', 'THRUSTER_NOZZLE_R', 'THRUSTER_FX_L', 'THRUSTER_FX_R']
}));
