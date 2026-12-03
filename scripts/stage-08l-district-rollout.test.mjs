import assert from 'node:assert/strict';
import fs from 'node:fs';

const game = fs.readFileSync('src/game.js', 'utf8');
const stage = fs.readFileSync('src/stage-08l-district-rollout.js', 'utf8');
const map = fs.readFileSync('src/world-map-ui.js', 'utf8');
const stage08r = fs.readFileSync('src/stage-08r-alimosho-expansion.js', 'utf8');
const controller = fs.readFileSync('src/third-person-controller.js', 'utf8');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

assert.match(game, /createStage08LDistrictRollout/, 'Stage 08L must be imported and mounted');
assert.match(game, /stage08L\.collisionProxies/, 'District collision proxies must enter player and actor physics');
assert.match(game, /stage08L\.groundColliders/, 'District ground and road colliders must enter physics');
assert.match(game, /stage08L\.update\(playerController\.getState\(\)\.position,remoteDistrictKey\)/, 'District visibility must follow the player/vehicle position and remote CCTV feed');
assert.match(game, /districtRolloutProxies/, 'District collision coverage must be exposed');
assert.match(game, /stage08K,stage08L,stage08M,stage08N,stage08P:stage08P\.getState\(\),stage08R,getStage08RState/, 'District and Alimosho runtime state must be exposed to QA');
assert.match(game, /createStage08RAlimoshoExpansion/, 'Stage 08R must be mounted for the Alimosho 5km road tile');
assert.match(game, /stage08R\.update\(playerController\.getState\(\)\.position\)/, 'Alimosho road terrain must follow the player location');
assert.match(stage, /center: \[-3300, 390\].*legacyCenter: \[-250, 390\].*half: \[2500, 2500\]/, 'Alimosho must own the 5km tile and retain its old gateway');
assert.match(stage08r, /tileMetres: \[5000, 5000\]/, 'Stage 08R must enforce a five-kilometre square tile');
assert.match(controller, /clamp\(body\.position\[0\],-6200,700\)/, 'Bullet movement must allow access to the Alimosho 5km extension');
assert.match(controller, /clamp\(body\.position\[2\],-2200,3000\)/, 'Bullet movement must allow access to the Alimosho 5km north/south extent');
assert.match(controller, /clamp\(p\.x\+velocity\.x\*step,-6200,700\)/, 'Fallback movement must allow access to the Alimosho 5km extension');

for (const feature of [
  'face-me-face-you-rooming-house', 'market-shopfront', 'bus-terminal-apron',
  'wetland-water-retention-pond', 'estate-perimeter-wall-north', 'gated-estate-villa',
  'victoria-office-tower', 'victoria-hotel', 'converted-older-bungalow',
  'canal-sheet-pile-wall-west', 'canal-bridge-deck', 'seawall-armor-block',
  'tetrapod-cross-arm', 'agbo-ile-yard', 'courtyard-room-wing',
  'green-ridge-slope', 'granite-rock-outcrop', 'laterite-approach'
]) assert.ok(stage.includes(feature), 'Missing district feature: ' + feature);

for (const district of ['alimosho', 'lekki', 'victoriaIsland', 'ekoAtlantic', 'ekiti']) {
  assert.ok(stage.includes("const key = '" + district + "'"), 'Missing authored district section ' + district);
  const mapId = district === 'victoriaIsland' ? 'victoria-island' : district === 'ekoAtlantic' ? 'eko-atlantic' : district;
  assert.ok(stage.includes("mapRecords.push({ id: 'stage08l-" + mapId), 'Missing map atlas record for ' + district);
}

assert.match(stage, /interDistrictConnectors: 6/, 'Five existing district connectors plus the Alimosho tile gateway must be declared');
assert.match(stage, /groundZones: Object\.keys\(DISTRICTS\)\.length/, 'Every district needs its own ground support');
assert.match(stage, /liveTrafficAdded: true/, 'Stage 08L must advertise the district vehicle fleet integration');
assert.match(stage, /sharedSurfaceMaps: Object\.keys\(surfaces\)\.length/, 'PBR-like materials must use shared low-memory texture maps');
assert.match(stage, /surfaceMapResolution: 64/, 'Shared maps must stay at the compact 64px resolution');
assert.match(stage, /lowMemoryDevice \? 320 : 460/, 'District root activation must adapt to low-memory devices');
assert.match(stage, /root\.enabled = key === remoteDistrictKey \|\| distance <= districtRadius/, 'District geometry must be proximity streamed or temporarily activated by remote surveillance');
assert.doesNotMatch(stage, /Math\.random\(/, 'Procedural assets must be deterministic across builds');

for (const district of ['ALIMOSHO', 'LEKKI', 'VICTORIA ISLAND', 'EKO ATLANTIC', 'EKITI']) {
  assert.ok(map.includes("name:'" + district + "'"), 'World map must display ' + district);
}
assert.match(map, /minX:-6200,maxX:700,minZ:-2200,maxZ:3000/, 'World atlas bounds must include the 5km Alimosho tile and existing city');
assert.match(map, /road\(\[\[-820,390\],\[-650,370\]/, 'City atlas must show the continuous Alimosho-to-Ikeja connector');
assert.match(map, /const coreDistricts=/, 'City atlas must retain the enlarged Lagos core district inset');
assert.match(map, /const alimosho=\[\[-5800,-2110\]/, 'City atlas must outline the full Alimosho 5km tile');

assert.ok(pkg.scripts.verify.includes('stage-08l-district-rollout.test.mjs'), 'Full verification must include the Stage 08L regression test');
console.log('Stage 08L district rollout tests passed: five authored neighbourhoods, 5km Alimosho tile gateway, map pins, connecting roads, mobile proximity activation, shared surfaces and collision/runtime integration.');
