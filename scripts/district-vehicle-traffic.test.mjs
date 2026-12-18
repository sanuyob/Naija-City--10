import assert from 'node:assert/strict';
import { DISTRICT_VEHICLE_ASSETS, DISTRICT_VEHICLE_PROFILES, DISTRICT_VEHICLE_ROSTERS, VEHICLE_PAINT_VARIANTS } from '../src/district-vehicle-traffic.js';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const districts = Object.keys(DISTRICT_VEHICLE_ROSTERS);
assert.deepEqual(districts.sort(), ['yaba', 'ikeja', 'alimosho', 'ekoAtlantic', 'ekiti', 'lekki', 'victoriaIsland'].sort());
const types = new Set();
let total = 0;
let carCount = 0;
for (const [district, roster] of Object.entries(DISTRICT_VEHICLE_ROSTERS)) {
  assert.equal(roster.length, 10, `${district} should have ten representative traffic vehicles`);
  for (const [type, paint] of roster) {
    assert.ok(DISTRICT_VEHICLE_PROFILES[type], `${district} references unknown vehicle type ${type}`);
    assert.ok(DISTRICT_VEHICLE_PROFILES[type].speed > 0, `${type} needs a positive cruising speed`);
    assert.ok(typeof paint === 'string' && paint.length > 0, `${type} needs a paint variant`);
    types.add(type);
    total++;
    if (DISTRICT_VEHICLE_PROFILES[type].car) carCount++;
  }
}
assert.equal(total, 70);
assert.ok(types.has('saloon') && types.has('suv') && types.has('hatchback') && types.has('taxi'));
assert.ok(types.has('kora-a9-gt'), 'Eko Atlantic includes the KORA A9 GT premium vehicle');
assert.ok(DISTRICT_VEHICLE_ROSTERS.ekoAtlantic.some(([type]) => type === 'kora-a9-gt'));
assert.ok(types.has('danfo') && types.has('minibus') && types.has('city-bus'));
assert.ok(!types.has('coaster'), 'Coaster roster entry was replaced by a model that matches the actual city-bus asset');
assert.ok(types.has('keke') && types.has('okada') && types.has('tractor'));
assert.ok(types.has('pickup') && types.has('light-truck') && types.has('delivery-van'));
assert.ok(types.has('ambulance') && types.has('police-car'));
assert.ok(carCount / total >= 0.60, `Private/road cars should remain the majority: ${carCount}/${total}`);
for (const type of Object.keys(DISTRICT_VEHICLE_PROFILES)) {
  const variants = VEHICLE_PAINT_VARIANTS[type];
  assert.ok(Array.isArray(variants), `${type} needs a paint variant catalogue`);
  assert.equal(variants.length, 50, `${type} must expose 50 paint variants`);
  assert.equal(new Set(variants).size, 50, `${type} paint variants must be distinct`);
}
for (const type of types) {
  const descriptor = DISTRICT_VEHICLE_ASSETS[type];
  assert.ok(descriptor, `${type} needs a real vehicle GLB asset manifest entry`);
  assert.ok(descriptor.wheels.length === DISTRICT_VEHICLE_PROFILES[type].wheels, `${type} wheel pivots should match the vehicle profile`);
  const assetPath = descriptor.path ? resolve('public', descriptor.path) : resolve('public/assets/vehicles/grab3d', descriptor.file);
  assert.ok(existsSync(assetPath), `${type} GLB is missing: ${descriptor.file}`);
  assert.ok(statSync(assetPath).size > 100_000, `${type} GLB unexpectedly small; check for a placeholder`);
  const bytes = readFileSync(assetPath);
  assert.equal(bytes.toString('utf8', 0, 4), 'glTF', `${type} must be a real binary glTF file`);
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8').trim());
  if (descriptor.mobileCompressed !== false) {
    assert.ok(gltf.extensionsUsed?.includes('KHR_texture_basisu'), `${type} GLB should use mobile GPU-compressed Basis textures`);
    assert.ok(gltf.images?.length > 0 && gltf.images.every(image => image.mimeType === 'image/ktx2'), `${type} GLB texture payloads should be KTX2`);
  } else {
    assert.ok(gltf.images?.length > 0, `${type} project-built GLB should retain its embedded PBR maps`);
  }
  const wheelNodeNames = gltf.nodes.filter(node => /wheel/i.test(node.name || '')).map(node => node.name);
  for (const wheelName of descriptor.wheels) assert.ok(wheelNodeNames.includes(wheelName), `${type} wheel pivot missing from GLB: ${wheelName}`);
  if (descriptor.source === 'project-generated') {
    for (const nodeName of ['THRUSTER_FX_L', 'THRUSTER_FX_R']) {
      assert.ok(gltf.nodes.some(node => node.name === nodeName), `KORA model missing thruster anchor ${nodeName}`);
    }
  } else {
    const licensePath = resolve('asset-sources/grab3d-vehicles', `${descriptor.id}-LICENSE.txt`);
    assert.ok(existsSync(licensePath), `${descriptor.id} must keep its source licence`);
    assert.match(readFileSync(licensePath, 'utf8'), /CC0 1\.0 Universal/, `${descriptor.id} must retain CC0 provenance`);
  }
}
assert.ok(DISTRICT_VEHICLE_ROSTERS.ekoAtlantic.filter(([type]) => DISTRICT_VEHICLE_PROFILES[type].car).length >= 7);
assert.equal(DISTRICT_VEHICLE_ROSTERS.yaba.length, 10, 'Yaba start district has its own imported vehicle fleet');
assert.equal(DISTRICT_VEHICLE_ROSTERS.ikeja.length, 10, 'Ikeja electronics district has its own imported vehicle fleet');
assert.ok(DISTRICT_VEHICLE_ROSTERS.ekiti.some(([type]) => type === 'tractor'));
assert.ok(DISTRICT_VEHICLE_ROSTERS.alimosho.some(([type]) => type === 'danfo'));
const uniqueGlbFiles = new Set([...types].map(type => DISTRICT_VEHICLE_ASSETS[type].path || DISTRICT_VEHICLE_ASSETS[type].file));
assert.equal(uniqueGlbFiles.size, 17, 'the fleet uses 16 downloaded GLBs plus the KORA A9 GT project model');
console.log(JSON.stringify({ result: 'PASS', districts: districts.length, vehicles: total, uniqueTypes: types.size, uniqueGlbFiles: uniqueGlbFiles.size, paintVariantsPerModel: 50, totalPaintedModelVariants: Object.keys(DISTRICT_VEHICLE_PROFILES).length * 50, carCount, carShare: `${(carCount / total * 100).toFixed(1)}%`, byDistrict: Object.fromEntries(Object.entries(DISTRICT_VEHICLE_ROSTERS).map(([key, items]) => [key, items.map(([type]) => type)])) }, null, 2));
