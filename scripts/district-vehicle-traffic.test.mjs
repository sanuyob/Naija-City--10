import assert from 'node:assert/strict';
import {
  DISTRICT_VEHICLE_ASSETS, DISTRICT_VEHICLE_PROFILES, DISTRICT_VEHICLE_ROSTERS,
  VEHICLE_CLONE_CATALOG, VEHICLE_CLONES_PER_MODEL, VEHICLE_PAINT_VARIANTS
} from '../src/district-vehicle-traffic.js';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const districts = Object.keys(DISTRICT_VEHICLE_ROSTERS);
assert.deepEqual(districts.sort(), ['yaba', 'ikeja', 'alimosho', 'ekoAtlantic', 'ekiti', 'lekki', 'victoriaIsland'].sort());
const counts = new Map();
const paintsByType = new Map();
const types = new Set();
let total = 0;
let carCount = 0;
for (const [district, roster] of Object.entries(DISTRICT_VEHICLE_ROSTERS)) {
  assert.ok(roster.length > 0, district + ' must have a traffic roster');
  for (const [type, basePaint] of roster) {
    assert.ok(DISTRICT_VEHICLE_PROFILES[type], district + ' references unknown vehicle type ' + type);
    assert.ok(DISTRICT_VEHICLE_PROFILES[type].speed > 0, type + ' needs a positive cruising speed');
    assert.ok(typeof basePaint === 'string' && basePaint.length > 0, type + ' needs a paint base hint');
    counts.set(type, (counts.get(type) || 0) + 1);
    const paints = paintsByType.get(type) || new Set();
    paints.add(basePaint);
    paintsByType.set(type, paints);
    types.add(type);
    total++;
    if (DISTRICT_VEHICLE_PROFILES[type].car) carCount++;
  }
}
assert.equal(types.size, 19, 'all existing traffic models plus KORA A9 GT must be in the city roster');
assert.equal(total, 950, '19 vehicle models x 50 city-wide instances each');
for (const type of types) {
  assert.equal(counts.get(type), 50, type + ' must have exactly fifty actual city-wide traffic instances');
  assert.equal(VEHICLE_CLONE_CATALOG[type].length, 50, type + ' needs fifty paintable model clones');
}
assert.ok(types.has('saloon') && types.has('suv') && types.has('hatchback') && types.has('taxi'));
assert.ok(types.has('danfo') && types.has('minibus') && types.has('city-bus'));
assert.ok(!types.has('coaster'), 'Coaster roster entry was replaced by a model that matches the actual city-bus asset');
assert.ok(types.has('keke') && types.has('okada') && types.has('tractor'));
assert.ok(types.has('pickup') && types.has('light-truck') && types.has('delivery-van'));
assert.ok(types.has('ambulance') && types.has('police-car') && types.has('kora-a9-gt'));
assert.equal(counts.get('kora-a9-gt'), 50, 'KORA A9 GT also gets fifty city-wide traffic instances');
assert.equal(DISTRICT_VEHICLE_PROFILES['kora-a9-gt'].maxSpeedKmh, 700);
assert.equal(DISTRICT_VEHICLE_PROFILES['kora-a9-gt'].wheels, 4);
assert.equal(DISTRICT_VEHICLE_ROSTERS.lekki.filter(([type]) => type === 'kora-a9-gt').length, 25);
assert.equal(DISTRICT_VEHICLE_ROSTERS.ekoAtlantic.filter(([type]) => type === 'kora-a9-gt').length, 25);
assert.ok(DISTRICT_VEHICLE_ROSTERS.ekoAtlantic.filter(([type]) => DISTRICT_VEHICLE_PROFILES[type].car).length >= 7);
assert.ok(DISTRICT_VEHICLE_ROSTERS.ekiti.some(([type]) => type === 'tractor'));
assert.ok(DISTRICT_VEHICLE_ROSTERS.alimosho.some(([type]) => type === 'danfo'));

for (const type of types) {
  const descriptor = DISTRICT_VEHICLE_ASSETS[type];
  const profile = DISTRICT_VEHICLE_PROFILES[type];
  assert.ok(descriptor, type + ' needs a real vehicle GLB asset manifest entry');
  assert.equal(descriptor.wheels.length, profile.wheels, type + ' wheel pivots should match the vehicle profile');
  const assetDirectory = descriptor.folder === 'root' ? 'public/assets/vehicles' : 'public/assets/vehicles/grab3d';
  const assetPath = resolve(assetDirectory, descriptor.file);
  assert.ok(existsSync(assetPath), type + ' GLB is missing: ' + descriptor.file);
  assert.ok(statSync(assetPath).size > 100_000, type + ' GLB unexpectedly small; check for a placeholder');
  const bytes = readFileSync(assetPath);
  assert.equal(bytes.toString('utf8', 0, 4), 'glTF', type + ' must be a real binary glTF file');
  assert.equal(bytes.readUInt32LE(4), 2, type + ' must be glTF 2.0');
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8').trim());
  const wheelNodeNames = gltf.nodes.filter(node => /wheel/i.test(node.name || '')).map(node => node.name);
  for (const wheelName of descriptor.wheels) assert.ok(wheelNodeNames.includes(wheelName), type + ' wheel pivot missing from GLB: ' + wheelName);
  if (type === 'kora-a9-gt') {
    const nodeNames = gltf.nodes.map(node => node.name || '');
    for (const name of ['THRUSTER_NOZZLE_L', 'THRUSTER_NOZZLE_R', 'THRUSTER_ION_RING_L', 'THRUSTER_ION_RING_R']) {
      assert.ok(nodeNames.includes(name), 'KORA thruster anchor/ring missing from GLB: ' + name);
    }
    assert.ok(gltf.materials?.some(material => /deep Atlantic titanium metallic/i.test(material.name || '')), 'KORA body-paint material is missing');
  } else {
    assert.ok(gltf.extensionsUsed?.includes('KHR_texture_basisu'), type + ' GLB should use mobile GPU-compressed Basis textures');
    assert.ok(gltf.images?.length > 0 && gltf.images.every(image => image.mimeType === 'image/ktx2'), type + ' GLB texture payloads should be KTX2');
    const licensePath = resolve('asset-sources/grab3d-vehicles', descriptor.id + '-LICENSE.txt');
    assert.ok(existsSync(licensePath), descriptor.id + ' must keep its source licence');
    assert.match(readFileSync(licensePath, 'utf8'), /CC0 1\.0 Universal/, descriptor.id + ' must retain CC0 provenance');
  }
}

assert.equal(VEHICLE_CLONES_PER_MODEL, 50, 'Every vehicle model must have fifty clone/paint variants');
assert.equal(VEHICLE_PAINT_VARIANTS.length, 50, 'The livery pool must contain fifty variants');
assert.equal(new Set(VEHICLE_PAINT_VARIANTS.map(variant => variant.id)).size, 50, 'Paint variant IDs must be unique');
assert.equal(new Set(VEHICLE_PAINT_VARIANTS.map(variant => variant.rgb.join(','))).size, 50, 'Paint colours must be visually distinct');
assert.deepEqual(Object.keys(VEHICLE_CLONE_CATALOG).sort(), Object.keys(DISTRICT_VEHICLE_PROFILES).sort());
for (const [type, clones] of Object.entries(VEHICLE_CLONE_CATALOG)) {
  assert.equal(clones.length, 50, type + ' must have fifty clone variants');
  assert.equal(new Set(clones.map(clone => clone.id)).size, 50, type + ' clone IDs must be unique');
  assert.equal(new Set(clones.map(clone => clone.paintId)).size, 50, type + ' must use fifty distinct paints');
  assert.ok(clones.every(clone => clone.assetId === DISTRICT_VEHICLE_ASSETS[type].id), type + ' clones must point to the correct GLB model');
  assert.ok(clones.every(clone => clone.paintColor.length === 3 && clone.paintColor.every(Number.isFinite)), type + ' clone paints must have valid RGB values');
}
const clonePoolSize = Object.values(VEHICLE_CLONE_CATALOG).reduce((sum, clones) => sum + clones.length, 0);
assert.equal(clonePoolSize, 950, 'The nineteen city vehicle types must expose a total of 950 clone/paint variants');
const uniqueGlbFiles = new Set([...types].map(type => DISTRICT_VEHICLE_ASSETS[type].file));
assert.equal(uniqueGlbFiles.size, 17, 'The traffic roster uses 16 original GLB files plus KORA A9 GT');
console.log(JSON.stringify({
  result: 'PASS',
  districts: districts.length,
  vehicleTypes: types.size,
  citywideVehicleInstances: total,
  clonesPerModel: VEHICLE_CLONES_PER_MODEL,
  clonePoolSize,
  uniquePaints: VEHICLE_PAINT_VARIANTS.length,
  uniqueGlbFiles: uniqueGlbFiles.size,
  carInstances: carCount,
  byDistrict: Object.fromEntries(Object.entries(DISTRICT_VEHICLE_ROSTERS).map(([key, items]) => [key, items.length]))
}, null, 2));
