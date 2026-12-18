import assert from 'node:assert/strict';
import { CAR_FLEET_TYPES, CAR_PAINT_VARIANTS, DISTRICT_VEHICLE_ASSETS, DISTRICT_VEHICLE_PROFILES, DISTRICT_VEHICLE_ROSTERS } from '../src/district-vehicle-traffic.js';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const districts = Object.keys(DISTRICT_VEHICLE_ROSTERS);
assert.deepEqual([...districts].sort(), ['alimosho', 'ekoAtlantic', 'ekiti', 'lekki', 'victoriaIsland'].sort());
assert.equal(CAR_FLEET_TYPES.length, 10);
assert.equal(CAR_PAINT_VARIANTS.length, 50);
assert.equal(new Set(CAR_PAINT_VARIANTS).size, 50);

const byType = Object.fromEntries(CAR_FLEET_TYPES.map(type => [type, 0]));
const paintsByType = Object.fromEntries(CAR_FLEET_TYPES.map(type => [type, new Set()]));
let total = 0;
let nonCarTotal = 0;
const uniqueTypes = new Set();

for (const [district, roster] of Object.entries(DISTRICT_VEHICLE_ROSTERS)) {
  for (const [type, paint] of roster) {
    assert.ok(DISTRICT_VEHICLE_PROFILES[type], `${district} references unknown vehicle type ${type}`);
    assert.ok(DISTRICT_VEHICLE_PROFILES[type].speed > 0, `${type} needs a positive cruising speed`);
    assert.ok(typeof paint === 'string' && paint.length > 0, `${type} needs a paint variant`);
    uniqueTypes.add(type);
    total++;
    if (CAR_FLEET_TYPES.includes(type)) {
      byType[type]++;
      paintsByType[type].add(paint);
      assert.ok(CAR_PAINT_VARIANTS.includes(paint), `${type} should use the generated 50-colour palette`);
    } else nonCarTotal++;
  }
}
for (const type of CAR_FLEET_TYPES) {
  assert.equal(byType[type], 50, `${type} should have exactly 50 vehicles across the five districts`);
  assert.equal(paintsByType[type].size, 50, `${type} should have 50 distinct paint variants`);
}
assert.ok(uniqueTypes.has('danfo') && uniqueTypes.has('minibus') && uniqueTypes.has('city-bus'));
assert.ok(uniqueTypes.has('keke') && uniqueTypes.has('okada') && uniqueTypes.has('tractor'));
assert.ok(uniqueTypes.has('ambulance') && uniqueTypes.has('delivery-van') && uniqueTypes.has('light-truck'));
assert.ok(nonCarTotal >= 15, 'Keep non-car Nigerian traffic in all districts');

for (const type of CAR_FLEET_TYPES) {
  const descriptor = DISTRICT_VEHICLE_ASSETS[type];
  assert.ok(descriptor, `${type} needs a real vehicle GLB asset manifest entry`);
  assert.equal(descriptor.wheels.length, DISTRICT_VEHICLE_PROFILES[type].wheels, `${type} wheel pivots should match the vehicle profile`);
  const assetPath = type === 'kora-a9-gt'
    ? resolve('public/assets/vehicles/kora-a9-gt.glb')
    : descriptor.path
      ? resolve('public/assets/vehicles', descriptor.path)
      : resolve('public/assets/vehicles/grab3d', descriptor.file);
  assert.ok(existsSync(assetPath), `${type} GLB is missing: ${assetPath}`);
  assert.ok(statSync(assetPath).size > 100_000, `${type} GLB unexpectedly small; check for a placeholder`);
  const bytes = readFileSync(assetPath);
  assert.equal(bytes.toString('utf8', 0, 4), 'glTF', `${type} must be a real binary glTF file`);
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8').trim());
  const wheelNodeNames = gltf.nodes.filter(node => /wheel/i.test(node.name || '')).map(node => node.name);
  for (const wheelName of descriptor.wheels) assert.ok(wheelNodeNames.includes(wheelName), `${type} wheel pivot missing from GLB: ${wheelName}`);
  if (type === 'kora-a9-gt') {
    assert.ok(gltf.nodes.some(node => node.name === 'THRUSTER_FX_L'), 'KORA left underbody thruster FX anchor missing');
    assert.ok(gltf.nodes.some(node => node.name === 'THRUSTER_FX_R'), 'KORA right underbody thruster FX anchor missing');
    assert.ok(gltf.nodes.some(node => node.name === 'KORA_A9_GT_BODY'), 'KORA production body mesh missing');
    assert.ok(gltf.nodes.some(node => node.name === 'KORA_A9_GT_GREENHOUSE'), 'KORA greenhouse mesh missing');
  } else if (type === 'naija-electric-sedan') {
    assert.ok(gltf.nodes.some(node => node.name === 'Vehicle_0_sports_car'), 'Existing Naija electric sedan body node missing');
    assert.ok(gltf.nodes.some(node => node.name === 'Vehicle_3_Wheel_front_1'), 'Existing Naija electric sedan front-left wheel pivot missing');
    assert.ok(gltf.nodes.some(node => node.name === 'Vehicle_4_Wheel_rear_-1'), 'Existing Naija electric sedan rear-right wheel pivot missing');
  } else {
    assert.ok(gltf.extensionsUsed?.includes('KHR_texture_basisu'), `${type} GLB should use mobile GPU-compressed Basis textures`);
    assert.ok(gltf.images?.length > 0 && gltf.images.every(image => image.mimeType === 'image/ktx2'), `${type} GLB texture payloads should be KTX2`);
    const licensePath = resolve('asset-sources/grab3d-vehicles', `${descriptor.id}-LICENSE.txt`);
    assert.ok(existsSync(licensePath), `${descriptor.id} must keep its source licence`);
    assert.match(readFileSync(licensePath, 'utf8'), /CC0 1\.0 Universal/, `${descriptor.id} must retain CC0 provenance`);
  }
}

console.log(JSON.stringify({
  result: 'PASS',
  districts: districts.length,
  vehicles: total,
  carFamilies: CAR_FLEET_TYPES.length,
  carsPerFamily: 50,
  carTotal: CAR_FLEET_TYPES.length * 50,
  uniquePaintsPerFamily: 50,
  nonCarTraffic: nonCarTotal,
  uniqueTypes: uniqueTypes.size,
  variantsByType: byType
}, null, 2));
