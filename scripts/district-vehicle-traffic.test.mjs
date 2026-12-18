import assert from 'node:assert/strict';
import { DISTRICT_VEHICLE_ASSETS, DISTRICT_VEHICLE_PROFILES, DISTRICT_VEHICLE_ROSTERS, VEHICLE_PAINT_VARIANTS } from '../src/district-vehicle-traffic.js';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const districts = Object.keys(DISTRICT_VEHICLE_ROSTERS);
assert.deepEqual(districts.sort(), ['yaba', 'ikeja', 'alimosho', 'ekoAtlantic', 'ekiti', 'lekki', 'victoriaIsland'].sort());
const types = new Set();
const typeCounts = new Map();
const paintsByType = new Map();
const districtCounts = {};
let total = 0;
for (const [district, roster] of Object.entries(DISTRICT_VEHICLE_ROSTERS)) {
  assert.ok(roster.length === 128 || roster.length === 129, `${district} should receive a balanced share of the 900-vehicle city fleet`);
  districtCounts[district] = roster.length;
  for (const [type, paint] of roster) {
    assert.ok(DISTRICT_VEHICLE_PROFILES[type], `${district} references unknown vehicle type ${type}`);
    assert.ok(DISTRICT_VEHICLE_PROFILES[type].speed > 0, `${type} needs a positive cruising speed`);
    assert.ok(typeof paint === 'string' && paint.length > 0, `${type} needs a paint variant`);
    types.add(type);
    total++;
    typeCounts.set(type, (typeCounts.get(type) || 0) + 1);
    if (!paintsByType.has(type)) paintsByType.set(type, new Set());
    paintsByType.get(type).add(paint);
  }
}
assert.equal(types.size, 18, 'all eighteen existing vehicle classes must be retained');
assert.equal(total, 900, 'every existing vehicle class must have fifty instances');
for (const type of types) {
  assert.equal(typeCounts.get(type), 50, `${type} must have exactly fifty vehicles`);
  assert.equal(paintsByType.get(type).size, 50, `${type} must have fifty distinctive paint variants`);
}
assert.equal(Object.values(districtCounts).reduce((sum, count) => sum + count, 0), 900);
assert.ok(Object.values(districtCounts).every(count => count >= 128 && count <= 129));
assert.ok(types.has('saloon') && types.has('suv') && types.has('hatchback') && types.has('taxi'));
assert.ok(types.has('danfo') && types.has('minibus') && types.has('city-bus'));
assert.ok(!types.has('coaster'), 'Coaster roster entry was replaced by a model that matches the actual city-bus asset');
assert.ok(types.has('keke') && types.has('okada') && types.has('tractor'));
assert.ok(types.has('pickup') && types.has('light-truck') && types.has('delivery-van'));
assert.ok(types.has('ambulance') && types.has('police-car'));
// Every class receives equal representation; taxis, buses, emergency vehicles,
 // motorcycles, tricycles and utility vehicles are intentionally not filtered.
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
assert.ok(DISTRICT_VEHICLE_ROSTERS.yaba.length >= 128 && DISTRICT_VEHICLE_ROSTERS.yaba.length <= 129, 'Yaba receives its share of the 900-vehicle fleet');
assert.ok(DISTRICT_VEHICLE_ROSTERS.ikeja.length >= 128 && DISTRICT_VEHICLE_ROSTERS.ikeja.length <= 129, 'Ikeja receives its share of the 900-vehicle fleet');
assert.ok(DISTRICT_VEHICLE_ROSTERS.ekiti.some(([type]) => type === 'tractor'));
assert.ok(DISTRICT_VEHICLE_ROSTERS.alimosho.some(([type]) => type === 'danfo'));
const uniqueGlbFiles = new Set([...types].map(type => DISTRICT_VEHICLE_ASSETS[type].file));
assert.equal(uniqueGlbFiles.size, 16, 'the traffic roster uses the 16 downloaded GLB files without claiming extra models');
const trafficSource = readFileSync(resolve('src/district-vehicle-traffic.js'), 'utf8');
assert.ok(trafficSource.includes('maxRenderedModelsPerDistrict = lowMemoryDevice ? 12 : 24'),
  'traffic rendering must remain capped for mobile memory budgets');
assert.equal(VEHICLE_PAINT_VARIANTS.length, 50, 'the runtime must expose fifty distinct paint finishes');
assert.ok(trafficSource.includes('VEHICLE_PAINT_VARIANTS[paintIndex]'),
  'fleet vehicle records must use the fifty-colour paint catalogue');
console.log(JSON.stringify({ result: 'PASS', districts: districts.length, vehicles: total, uniqueTypes: types.size, uniqueGlbFiles: uniqueGlbFiles.size, paintsPerType: 50, byDistrict: Object.fromEntries(Object.entries(DISTRICT_VEHICLE_ROSTERS).map(([key, items]) => [key, items.map(([type]) => type)])) }, null, 2));
