import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import validator from 'gltf-validator';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assetRoot = path.join(root, 'public/assets/fictional-lagos/alimosho');
const manifest = JSON.parse(fs.readFileSync(path.join(assetRoot, 'stage-08q-alimosho-buildings-manifest.json'), 'utf8'));
const roadMeta = JSON.parse(fs.readFileSync(path.join(assetRoot, 'road-network-metadata.json'), 'utf8'));
const stage08p = fs.readFileSync(path.join(root, 'src/stage-08p-building-overhaul.js'), 'utf8');
const stage08l = fs.readFileSync(path.join(root, 'src/stage-08l-district-rollout.js'), 'utf8');
const stage08r = fs.readFileSync(path.join(root, 'src/stage-08r-alimosho-expansion.js'), 'utf8');
const game = fs.readFileSync(path.join(root, 'src/game.js'), 'utf8');
const rpg = fs.readFileSync(path.join(root, 'src/rpg-ui.js'), 'utf8');
const player = fs.readFileSync(path.join(root, 'src/third-person-controller.js'), 'utf8');
const map = fs.readFileSync(path.join(root, 'src/world-map-ui.js'), 'utf8');

assert.equal(manifest.stage, '08P');
assert.deepEqual(manifest.tileMetres, [5000, 5000]);
assert.equal(manifest.placements.length, 269);
assert.equal(manifest.models.length, 16);
const count = slug => manifest.placements.filter(item => item.model === slug).length;
assert.equal(count('face-me-face-you-8room'), 35);
assert.equal(count('face-me-face-you-2storey'), 15);
assert.equal(count('semi-detached-duplex-pair'), 10);
assert.equal(count('detached-family-duplex-compound'), 10);
assert.equal(count('low-rise-apartment-block-3storey'), 15);
assert.equal(count('tenement-block-4storey'), 15);
assert.equal(count('pillar-front-duplex'), 20);
assert.equal(count('mixed-use-shop-flats-3storey') + count('neighbourhood-shop-row-7units'), 100);
assert.equal(count('department-store'), 12);
assert.equal(count('shopping-mall'), 8);
assert.equal(count('market-produce-hall'), 20);
assert.equal(count('wholesale-warehouse'), 2);
assert.equal(count('community-school-block'), 5);
assert.equal(count('community-health-centre'), 1);
assert.equal(count('local-transport-terminal'), 1);
assert.equal(new Set(manifest.placements.map(item => item.id)).size, 269);

// The local 5 km tile is placed west of the original compact Alimosho gateway.
for (const item of manifest.placements) {
  assert.ok(item.position[0] >= -5800 && item.position[0] <= -800, `${item.id} outside X tile bounds`);
  assert.ok(item.position[2] >= -2110 && item.position[2] <= 2890, `${item.id} outside Z tile bounds`);
  assert.ok(Number.isInteger(item.paintVariant) && item.paintVariant >= 0 && item.paintVariant <= 6);
}
const residential = manifest.placements.filter(item => /rooming house|duplex|tenement|flat block/i.test(item.role));
assert.ok(residential.every(item => Boolean(item.frontageMode)), 'Residential plots must explicitly declare optional shop/retail frontage treatment');
assert.ok(residential.some(item => item.frontageMode === 'residential-only'), 'Some homes must have no shop frontage');
assert.ok(residential.some(item => item.frontageMode !== 'residential-only'), 'Selected residential plots must have nearby/attached retail');

const pillar = manifest.models.find(item => item.slug === 'pillar-front-duplex');
assert.ok(pillar);
assert.equal(pillar.triangles, 27428);
assert.ok(pillar.fullBytes < 19 * 1024 * 1024, 'Pillar-front GLB must remain below the mobile asset budget');
const pillarBytes = fs.readFileSync(path.join(root, 'public', pillar.url));
assert.equal(pillarBytes.readUInt32LE(0), 0x46546c67);
const jsonLength = pillarBytes.readUInt32LE(12);
const pillarGlb = JSON.parse(pillarBytes.subarray(20, 20 + jsonLength).toString('utf8').trim());
assert.ok(pillarGlb.materials.some(material => /Faded Ivory Plaster/.test(material.name)));
assert.ok(pillarGlb.materials.some(material => /Sun Faded Peach Plaster/.test(material.name)));
assert.ok(pillarGlb.materials.some(material => /Muted Sage Plaster/.test(material.name)));
assert.ok(pillarGlb.materials.some(material => /Weathered Reinforced Concrete/.test(material.name)));
assert.ok(pillarGlb.materials.some(material => /Charcoal Painted Steel/.test(material.name)));
assert.ok(pillarGlb.materials.some(material => /Warm Timber Joinery/.test(material.name)));
assert.ok(pillarGlb.materials.filter(material => material.pbrMetallicRoughness?.baseColorTexture).length >= 9);
assert.ok(pillarGlb.images.length >= 60, 'PBR images must be embedded in the pillar-front model');

const filesToValidate = new Set([
  ...manifest.models.filter(item => item.url.startsWith('/assets/fictional-lagos/alimosho/')).map(item => path.join(root, 'public', item.url)),
  path.join(assetRoot, 'alimosho-road-network.glb'),
  path.join(root, 'public/assets/buildings/grab3d/department-store.glb'),
  path.join(root, 'public/assets/buildings/grab3d/shopping-mall.glb')
]);
const strictValidation = new Set(filesToValidate);
for (const file of filesToValidate) {
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, `${path.basename(file)} must be GLB 2.0`);
  assert.ok(bytes.length > 30_000, `${path.basename(file)} must not be an empty/placeholder file`);
  if (strictValidation.has(file)) {
    const report = await validator.validateBytes(new Uint8Array(bytes), { uri: path.basename(file), format: 'glb', writeTimestamp: false, maxIssues: 200 });
    assert.equal(report.issues.numErrors, 0, `${path.basename(file)} GLB errors: ${JSON.stringify(report.issues.messages.filter(issue => issue.severity === 0))}`);
  }
}

assert.equal(roadMeta.tileMetres[0], 5000);
assert.equal(roadMeta.tileMetres[1], 5000);
assert.equal(roadMeta.renderedRoadPolygons, 262);
assert.equal(roadMeta.groundColliders.length, 262);
assert.equal(roadMeta.anchors.length, 23);
assert.match(stage08p, /stage-08q-alimosho-buildings-manifest\.json/);
assert.match(stage08p, /applyPaintVariant/);
assert.match(stage08p, /paintPalettes/);
assert.match(stage08p, /size: Array\.isArray\(record\.size\) \? record\.size\.slice\(\) : null/, 'Imported building map records must expose real footprint dimensions.');
assert.match(stage08p, /rotationY: Number\(record\.rotationY\) \|\| 0/, 'Imported building map records must preserve footprint orientation.');
assert.match(map, /for\(const record of records\)/, 'The atlas must draw imported placement footprints, not invented filler parcels.');
assert.match(map, /record\.size/, 'Atlas building geometry must derive from authored placement sizes.');
assert.match(map, /ctx\.rotate\(yaw\)/, 'Atlas building footprints must respect authored model orientation.');
assert.match(map, /KATANGOWA|OKE-ODO|IYANA-IPAJA|IKOTUN|EGBEDA|SHASHA/, 'Alimosho sub-neighbourhoods must be labelled on the atlas.');
assert.match(map, /scaleMetres=500/, 'The world atlas must show a 500-metre scale bar.');
assert.match(player, /getLocomotionClipProgress/, 'Ara foot planting must follow the selected blend-tree child clip phase.');

assert.match(stage08l, /five-kilometre-tile-gateway/);
assert.match(stage08l, /legacyCenter/);
assert.match(stage08r, /tileMetres: \[5000, 5000\]/);
assert.match(stage08r, /mapRoadSegments = \(roadMeta\.groundColliders/);
assert.match(map, /for\(const segment of roads\)/, 'The atlas must draw the reviewed Alimosho road network.');
assert.match(map, /setRoads\(next\)/);
assert.match(rpg, /setWorldMapRoads:worldMapUI\.setRoads/);
assert.match(game, /setWorldMapRoads\?\.\(stage08R\.mapRoadSegments/);
assert.match(stage08r, /groundColliders = \[/, 'Alimosho must expose walkable ground and road collider descriptors');
assert.match(game, /\.\.\.\(stage08R\.groundColliders\|\|\[\]\)/, 'Alimosho ground and road colliders must be included in player physics');
assert.ok(game.includes("...(stage08R.groundColliders||[]).filter(item=>item.surface==='asphalt')"), 'Alimosho roads must be included in vehicle street collision descriptors');
assert.match(stage08r, /alimosho-road-network\.glb/);
assert.match(game, /createStage08RAlimoshoExpansion/);
assert.match(game, /stage08R\.update\(playerController\.getState\(\)\.position\)/);
assert.match(game, /stage08R\.destroy\(\)/);
assert.match(player, /clamp\(body\.position\[0\],-6200,700\)/);
assert.match(player, /clamp\(body\.position\[2\],-2200,3000\)/);
assert.match(map, /minX:-6200,maxX:700,minZ:-2200,maxZ:3000/);
assert.match(map, /data-visit-district="alimosho"/, 'The map must expose a direct visit action for Alimosho');
assert.match(game, /alimosho:\[-5000,0\.12,-1400\]/, 'Alimosho fast travel must land at the populated residential/traffic hub');
assert.match(game, /districtNpcSystem\.setActiveDistrict\(key\)/, 'Fast travel must activate the matching district residents');
assert.match(game, /districtVehicleTraffic\.update\(1\/60,position,key\)/, 'Fast travel must activate the matching imported vehicle fleet');
assert.match(player, /const cameraDistance = 1\.6;/, 'Third-person follow camera must use the closer collision-aware framing.');
assert.match(player, /const cameraShoulder = 0\.38;/, 'Third-person camera must be offset over the shoulder so the character frames left of centre.');

console.log(JSON.stringify({
  result: 'PASS',
  tileKm: 5,
  placedStructures: manifest.placements.length,
  buildingModels: manifest.models.length,
  validGlbContainers: filesToValidate.size,
  khronosStrictChecks: strictValidation.size,
  pillarFront: { triangles: pillar.triangles, bytes: pillarBytes.length, materials: pillarGlb.materials.length, images: pillarGlb.images.length },
  roadPolygons: roadMeta.renderedRoadPolygons,
  roadAnchors: roadMeta.anchors.length,
  roadColliderDescriptors: roadMeta.groundColliders.length + 1,
  residentialPlots: residential.length,
  residentialOnly: residential.filter(item => item.frontageMode === 'residential-only').length,
  withRetailNearbyOrAtPlot: residential.filter(item => item.frontageMode !== 'residential-only').length
}, null, 2));
