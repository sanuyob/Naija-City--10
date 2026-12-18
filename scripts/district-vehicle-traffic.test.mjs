import assert from 'node:assert/strict';
import { DISTRICT_VEHICLE_ASSETS, DISTRICT_VEHICLE_PROFILES, DISTRICT_VEHICLE_ROSTERS, VEHICLE_INSTANCES_PER_TYPE, VEHICLE_PAINT_VARIANT_COUNT } from '../src/district-vehicle-traffic.js';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const districts = Object.keys(DISTRICT_VEHICLE_ROSTERS);
assert.deepEqual(districts.sort(), ['yaba', 'ikeja', 'alimosho', 'ekoAtlantic', 'ekiti', 'lekki', 'victoriaIsland'].sort());
const types = new Set();
const byType = {};
const paintsByType = {};
let total = 0;
let carCount = 0;
for (const [district, roster] of Object.entries(DISTRICT_VEHICLE_ROSTERS)) {
  assert.ok(roster.length >= 10, `${district} should retain its representative traffic mix and expanded clones`);
  for (const [type, paint] of roster) {
    assert.ok(DISTRICT_VEHICLE_PROFILES[type], `${district} references unknown vehicle type ${type}`);
    assert.ok(DISTRICT_VEHICLE_PROFILES[type].speed > 0, `${type} needs a positive cruising speed`);
    assert.ok(typeof paint === 'string' && paint.length > 0, `${type} needs a paint variant`);
    types.add(type);
    byType[type] = (byType[type] || 0) + 1;
    if (!paintsByType[type]) paintsByType[type] = new Set();
    paintsByType[type].add(paint);
    total++;
    if (DISTRICT_VEHICLE_PROFILES[type].car) carCount++;
  }
}
assert.equal(VEHICLE_INSTANCES_PER_TYPE, 50);
assert.equal(VEHICLE_PAINT_VARIANT_COUNT, 50);
assert.equal(types.size, 18);
assert.equal(total, 900);
for (const type of types) {
  assert.equal(byType[type], 50, `${type} should have exactly fifty city-wide instances`);
  assert.equal(paintsByType[type].size, 50, `${type} should have fifty distinct paint variants`);
}
assert.ok(types.has('saloon') && types.has('suv') && types.has('hatchback') && types.has('taxi'));
assert.ok(types.has('danfo') && types.has('minibus') && types.has('city-bus'));
assert.ok(!types.has('coaster'), 'Coaster roster entry was replaced by a model that matches the actual city-bus asset');
assert.ok(types.has('keke') && types.has('okada') && types.has('tractor'));
assert.ok(types.has('pickup') && types.has('light-truck') && types.has('delivery-van'));
assert.ok(types.has('ambulance') && types.has('police-car'));
assert.ok(carCount / total >= 0.40, `Equal per-model cloning should retain a substantial car-class fleet: ${carCount}/${total}`);
for (const type of types) {
  const descriptor = DISTRICT_VEHICLE_ASSETS[type];
  assert.ok(descriptor, `${type} needs a real vehicle GLB asset manifest entry`);
  assert.ok(descriptor.wheels.length === DISTRICT_VEHICLE_PROFILES[type].wheels, `${type} wheel pivots should match the vehicle profile`);
  const assetPath = resolve('public/assets/vehicles/grab3d', descriptor.file);
  assert.ok(existsSync(assetPath), `${type} GLB is missing: ${descriptor.file}`);
  assert.ok(statSync(assetPath).size > 100_000, `${type} GLB unexpectedly small; check for a placeholder`);
  const bytes = readFileSync(assetPath);
  assert.equal(bytes.toString('utf8', 0, 4), 'glTF', `${type} must be a real binary glTF file`);
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8').trim());
  assert.ok(gltf.extensionsUsed?.includes('KHR_texture_basisu'), `${type} GLB should use mobile GPU-compressed Basis textures`);
  assert.ok(gltf.images?.length > 0 && gltf.images.every(image => image.mimeType === 'image/ktx2'), `${type} GLB texture payloads should be KTX2`);
  const wheelNodeNames = gltf.nodes.filter(node => /wheel/i.test(node.name || '')).map(node => node.name);
  for (const wheelName of descriptor.wheels) assert.ok(wheelNodeNames.includes(wheelName), `${type} wheel pivot missing from GLB: ${wheelName}`);
  const licensePath = resolve('asset-sources/grab3d-vehicles', `${descriptor.id}-LICENSE.txt`);
  assert.ok(existsSync(licensePath), `${descriptor.id} must keep its source licence`);
  assert.match(readFileSync(licensePath, 'utf8'), /CC0 1\.0 Universal/, `${descriptor.id} must retain CC0 provenance`);
}
assert.ok(DISTRICT_VEHICLE_ROSTERS.ekoAtlantic.filter(([type]) => DISTRICT_VEHICLE_PROFILES[type].car).length >= 7);
assert.ok(DISTRICT_VEHICLE_ROSTERS.yaba.length >= 10, 'Yaba start district retains its own imported vehicle fleet');
assert.ok(DISTRICT_VEHICLE_ROSTERS.ikeja.length >= 10, 'Ikeja electronics district retains its own imported vehicle fleet');
assert.ok(DISTRICT_VEHICLE_ROSTERS.ekiti.some(([type]) => type === 'tractor'));
assert.ok(DISTRICT_VEHICLE_ROSTERS.alimosho.some(([type]) => type === 'danfo'));
const koraPath = resolve('public/assets/vehicles/kora-a9-gt.glb');
assert.ok(existsSync(koraPath), 'KORA A9 GT player GLB must be staged before the game build');
assert.ok(statSync(koraPath).size > 10_000_000, 'KORA A9 GT GLB is a full premium asset, not a placeholder');
const koraBytes = readFileSync(koraPath);
assert.equal(koraBytes.toString('utf8', 0, 4), 'glTF', 'KORA player car must be a binary glTF');
const koraJsonLength = koraBytes.readUInt32LE(12);
const koraGltf = JSON.parse(koraBytes.subarray(20, 20 + koraJsonLength).toString('utf8').trim());
const koraNodes = new Set(koraGltf.nodes.map(node => node.name));
for (const nodeName of ['KORA_A9_GT_BODY','wheel_FL','wheel_FR','wheel_RL','wheel_RR','THRUSTER_CORE_L','THRUSTER_CORE_R']) {
  assert.ok(koraNodes.has(nodeName), `KORA A9 GT GLB is missing gameplay node ${nodeName}`);
}
assert.ok(koraGltf.materials.some(material => material.name?.includes('deep Atlantic titanium metallic') &&
  material.pbrMetallicRoughness?.baseColorFactor?.[2] > .05 &&
  material.extensions?.KHR_materials_clearcoat?.clearcoatFactor > .5),
  'KORA body paint must keep its metallic teal colour and clearcoat');
const uniqueGlbFiles = new Set([...types].map(type => DISTRICT_VEHICLE_ASSETS[type].file));
assert.equal(uniqueGlbFiles.size, 16, 'the traffic roster uses the 16 downloaded GLB files without claiming extra models');
console.log(JSON.stringify({ result: 'PASS', districts: districts.length, vehicles: total, instancesPerType: VEHICLE_INSTANCES_PER_TYPE, paintVariantsPerType: VEHICLE_PAINT_VARIANT_COUNT, uniqueTypes: types.size, uniqueGlbFiles: uniqueGlbFiles.size, carCount, carShare: `${(carCount / total * 100).toFixed(1)}%`, byType, byDistrict: Object.fromEntries(Object.entries(DISTRICT_VEHICLE_ROSTERS).map(([key, items]) => [key, items.length])) }, null, 2));
