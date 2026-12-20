import assert from 'node:assert/strict';
import {
  DISTRICT_VEHICLE_ASSETS, DISTRICT_VEHICLE_PROFILES, DISTRICT_VEHICLE_ROSTERS,
  VEHICLE_PAINT_CATALOG, VEHICLE_PAINT_COLORS, VEHICLE_PAINT_VARIANTS,
  refreshTrafficFollowing
} from '../src/district-vehicle-traffic.js';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const testRoute = { length: 100 };
const forwardLane = [
  { id: 'f1', route: testRoute, direction: 1, progress: 80, speed: 8, currentSpeed: 7 },
  { id: 'f2', route: testRoute, direction: 1, progress: 10, speed: 9, currentSpeed: 8 },
  { id: 'f3', route: testRoute, direction: 1, progress: 40, speed: 10, currentSpeed: 9 }
];
const reverseLane = [
  { id: 'r1', route: testRoute, direction: -1, progress: 80, speed: 8, currentSpeed: 7 },
  { id: 'r2', route: testRoute, direction: -1, progress: 10, speed: 9, currentSpeed: 8 },
  { id: 'r3', route: testRoute, direction: -1, progress: 40, speed: 10, currentSpeed: 9 }
];
assert.equal(refreshTrafficFollowing([forwardLane, reverseLane]), 2);
const byId = records => Object.fromEntries(records.map(record => [record.id, record]));
const forward = byId(forwardLane), reverse = byId(reverseLane);
assert.equal(forward.f1.followingGap, 30, 'forward traffic should see the next vehicle, including wraparound');
assert.equal(forward.f2.followingGap, 30, 'forward traffic should follow increasing route progress');
assert.equal(forward.f3.followingGap, 40, 'forward traffic should use the closest next vehicle');
assert.equal(reverse.r1.followingGap, 40, 'reverse traffic should follow decreasing route progress');
assert.equal(reverse.r2.followingGap, 30, 'reverse traffic should wrap to the last vehicle');
assert.equal(reverse.r3.followingGap, 30, 'reverse traffic should use the closest previous vehicle');
assert.equal(forward.f1.followingSpeed, 8, 'forward traffic should track its next vehicle speed');
assert.equal(reverse.r1.followingSpeed, 9, 'reverse traffic should track its next vehicle speed');
const singleVehicle = [{ id: 'solo', route: testRoute, direction: 1, progress: 25, speed: 6, currentSpeed: 5 }];
refreshTrafficFollowing([singleVehicle]);
assert.equal(singleVehicle[0].followingGap, Infinity, 'a lone vehicle should have an unrestricted lane ahead');
assert.equal(singleVehicle[0].followingSpeed, 6, 'a lone vehicle should retain its own cruise speed as fallback');

const districts = Object.keys(DISTRICT_VEHICLE_ROSTERS);
assert.deepEqual(districts.sort(), ['yaba', 'ikeja', 'alimosho', 'ekoAtlantic', 'ekiti', 'lekki', 'victoriaIsland'].sort());
const types = new Set();
const typeCounts = new Map();
const paintsByType = new Map();
const districtCounts = {};
let total = 0;
for (const [district, roster] of Object.entries(DISTRICT_VEHICLE_ROSTERS)) {
  assert.ok(roster.length >= 142 && roster.length <= 143, `${district} should receive its balanced share of the 1,000-vehicle city fleet`);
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
assert.equal(types.size, 20, 'all eighteen existing traffic classes plus EkoMotion and KORA must be retained');
assert.equal(total, 1000, 'twenty vehicle classes must have fifty city-wide instances each');
for (const type of types) {
  assert.equal(typeCounts.get(type), 50, `${type} must have exactly fifty road vehicles`);
  assert.equal(paintsByType.get(type).size, 50, `${type} must have fifty distinctive paint variants`);
  assert.equal(VEHICLE_PAINT_CATALOG[type]?.length, 50, `${type} must expose all fifty paint finishes`);
  for (const paint of VEHICLE_PAINT_CATALOG[type]) {
    const color = VEHICLE_PAINT_COLORS[paint];
    assert.ok(Array.isArray(color) && color.length === 3 && color.every(Number.isFinite), `${type} paint ${paint} must have valid RGB values`);
  }
}
assert.equal(Object.values(districtCounts).reduce((sum, count) => sum + count, 0), 1000);
assert.ok(Object.values(districtCounts).every(count => count >= 142 && count <= 143));
assert.ok(types.has('saloon') && types.has('suv') && types.has('hatchback') && types.has('taxi'));
assert.ok(types.has('danfo') && types.has('minibus') && types.has('city-bus'));
assert.ok(!types.has('coaster'), 'Coaster roster entry was replaced by a model that matches the actual city-bus asset');
assert.ok(types.has('keke') && types.has('okada') && types.has('tractor'));
assert.ok(types.has('pickup') && types.has('light-truck') && types.has('delivery-van'));
assert.ok(types.has('ambulance') && types.has('police-car'));
assert.ok(types.has('ekomotion-ev'), 'The original EkoMotion V1 must remain a distinct 50-instance traffic type');
assert.equal(DISTRICT_VEHICLE_PROFILES['ekomotion-ev'].wheels, 4);
assert.ok(DISTRICT_VEHICLE_PROFILES['ekomotion-ev'].electric && DISTRICT_VEHICLE_PROFILES['ekomotion-ev'].car);
assert.ok(types.has('kora-a9-gt'), 'KORA A9 GT must be part of the 50-instance city fleet');
assert.equal(DISTRICT_VEHICLE_PROFILES['kora-a9-gt'].maxSpeedKmh, 700);
assert.equal(DISTRICT_VEHICLE_PROFILES['kora-a9-gt'].wheels, 4);
assert.ok(DISTRICT_VEHICLE_PROFILES['kora-a9-gt'].car, 'KORA road variants should remain enterable');

for (const type of types) {
  const descriptor = DISTRICT_VEHICLE_ASSETS[type];
  const profile = DISTRICT_VEHICLE_PROFILES[type];
  assert.ok(descriptor, `${type} needs a real vehicle GLB asset manifest entry`);
  assert.equal(descriptor.wheels.length, profile.wheels, `${type} wheel pivots should match the vehicle profile`);
  const assetDirectory = descriptor.folder === 'root' ? 'public/assets/vehicles' : 'public/assets/vehicles/grab3d';
  const assetPath = resolve(assetDirectory, descriptor.file);
  // KORA is a generated model-artifact download, not committed source. The
  // publish workflow downloads it and runs the full dedicated GLB validation
  // before this same test; the independent source-only verification job does
  // not download external build artifacts.
  if (type === 'kora-a9-gt' && !existsSync(assetPath)) {
    console.log('KORA GLB asset check delegated to kora-a9-gt-integration.test.mjs in the publish workflow.');
    continue;
  }
  assert.ok(existsSync(assetPath), `${type} GLB is missing: ${descriptor.file}`);
  assert.ok(statSync(assetPath).size > 100_000, `${type} GLB unexpectedly small; check for a placeholder`);
  const bytes = readFileSync(assetPath);
  assert.equal(bytes.toString('utf8', 0, 4), 'glTF', `${type} must be a real binary glTF file`);
  assert.equal(bytes.readUInt32LE(4), 2, `${type} must be glTF 2.0`);
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8').trim());
  const wheelNodeNames = gltf.nodes.filter(node => /wheel/i.test(node.name || '')).map(node => node.name);
  for (const wheelName of descriptor.wheels) assert.ok(wheelNodeNames.includes(wheelName), `${type} wheel pivot missing from GLB: ${wheelName}`);
  if (type === 'kora-a9-gt') {
    const nodes = new Set(gltf.nodes.map(node => node.name).filter(Boolean));
    for (const required of ['THRUSTER_FX_L', 'THRUSTER_FX_R']) assert.ok(nodes.has(required), `KORA thruster anchor missing: ${required}`);
    assert.ok(gltf.meshes.length > 200, 'KORA GLB must retain its detailed production geometry');
    assert.ok(gltf.images?.length >= 4, 'KORA GLB must retain its embedded PBR textures');
    const bodyPaint = gltf.materials.find(material => /deep Atlantic titanium metallic/i.test(material.name || ''));
    assert.ok(bodyPaint, 'KORA metallic body material is missing');
    assert.ok(bodyPaint.pbrMetallicRoughness?.baseColorFactor?.[2] > 0, 'KORA teal base colour is missing');
    assert.ok(bodyPaint.extensions?.KHR_materials_clearcoat?.clearcoatFactor > 0, 'KORA clearcoat is missing');
  } else if (type === 'ekomotion-ev') {
    for (const wheelName of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) assert.ok(wheelNodeNames.includes(wheelName), `EkoMotion wheel pivot missing: ${wheelName}`);
    assert.ok(gltf.materials.some(material => material.name === 'Paint'), 'EkoMotion body paint material is missing');
    assert.ok(gltf.materials.some(material => material.name === 'Paint_Accent'), 'EkoMotion accent paint material is missing');
  } else {
    assert.ok(gltf.extensionsUsed?.includes('KHR_texture_basisu'), `${type} GLB should use mobile GPU-compressed Basis textures`);
    assert.ok(gltf.images?.length > 0 && gltf.images.every(image => image.mimeType === 'image/ktx2'), `${type} GLB texture payloads should be KTX2`);
    const licensePath = resolve('asset-sources/grab3d-vehicles', `${descriptor.id}-LICENSE.txt`);
    assert.ok(existsSync(licensePath), `${descriptor.id} must keep its source licence`);
    assert.match(readFileSync(licensePath, 'utf8'), /CC0 1\.0 Universal/, `${descriptor.id} must retain CC0 provenance`);
  }
}
assert.ok(DISTRICT_VEHICLE_ROSTERS.ekoAtlantic.filter(([type]) => DISTRICT_VEHICLE_PROFILES[type].car).length >= 7);
assert.ok(DISTRICT_VEHICLE_ROSTERS.ekiti.some(([type]) => type === 'tractor'));
assert.ok(DISTRICT_VEHICLE_ROSTERS.alimosho.some(([type]) => type === 'danfo'));
assert.equal(new Set([...types].map(type => DISTRICT_VEHICLE_ASSETS[type].file)).size, 18, 'the traffic roster should use 16 legacy GLBs plus EkoMotion and KORA');
assert.equal(VEHICLE_PAINT_VARIANTS.length, 50, 'the runtime must expose fifty distinct paint finishes');
assert.deepEqual(Object.keys(VEHICLE_PAINT_CATALOG).sort(), [...types].sort(), 'every vehicle class must have a fifty-finish catalog');
const trafficSource = readFileSync(resolve('src/district-vehicle-traffic.js'), 'utf8');
assert.ok(trafficSource.includes('maxRenderedModelsPerDistrict = lowMemoryDevice ? 12 : 24'),
  'traffic rendering must remain capped for mobile memory budgets');
assert.ok(trafficSource.includes('VEHICLE_PAINT_VARIANTS[paintIndex]'),
  'fleet vehicle records must use the fifty-colour paint catalogue');
console.log(JSON.stringify({
  result: 'PASS',
  districts: districts.length,
  vehicleTypes: types.size,
  citywideVehicles: total,
  vehiclesPerType: 50,
  paintFinishesPerType: 50,
  uniqueGlbFiles: new Set([...types].map(type => DISTRICT_VEHICLE_ASSETS[type].file)).size,
  koraTopSpeedKmh: DISTRICT_VEHICLE_PROFILES['kora-a9-gt'].maxSpeedKmh,
  byDistrict: districtCounts
}, null, 2));
