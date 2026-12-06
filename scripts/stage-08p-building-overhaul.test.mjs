import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import validator from 'gltf-validator';

const manifest = JSON.parse(await readFile(new URL('../public/assets/stage-08p-buildings-manifest.json', import.meta.url), 'utf8'));
const assetsDirectory = new URL('../public/assets/buildings/grab3d/', import.meta.url);
const sourcesDirectory = new URL('../asset-sources/grab3d-buildings/', import.meta.url);
const naijaCitySourcesDirectory = new URL('../asset-sources/naija-city/', import.meta.url);
const naijaCityModels = manifest.models.filter(model => model.source === 'Naija City original asset');
const grab3dModels = manifest.models.filter(model => model.source === 'Grab3D');
const files = await readdir(assetsDirectory);
const rootBuildingFiles = (await readdir(new URL('../public/assets/buildings/', import.meta.url))).filter(name => name.endsWith('.glb'));
const heroManifest = JSON.parse(await readFile(new URL('../public/assets/stage-08e-manifest.json', import.meta.url), 'utf8'));
const runtime = await readFile(new URL('../src/stage-08p-building-overhaul.js', import.meta.url), 'utf8');
const game = await readFile(new URL('../src/game.js', import.meta.url), 'utf8');

assert.equal(manifest.stage, '08P');
assert.equal(manifest.license, 'PER_MODEL');
assert.equal(manifest.placements.length, 118);
assert.equal(manifest.models.length, 23);
assert.deepEqual(rootBuildingFiles, ['yaba-core-01.glb'], 'Computer Village must be the only GLB outside the separately managed Grab3D library.');
assert.equal(heroManifest.models.length, 1, 'The Computer Village landmark must be the only Stage 08E building.');
assert.equal(heroManifest.models[0].id, 'yaba-core-01');
assert.equal(heroManifest.models[0].pbrResolution, 2048);
assert.ok(naijaCityModels.length === 1, 'The original Alimosho duplex must be represented once in the streamed model library.');
const duplexPlacement = manifest.placements.find(item => item.id === 'alimosho-old-family-duplex');
assert.ok(duplexPlacement && duplexPlacement.district === 'alimosho', 'The old duplex must be placed in Alimosho.');
assert.deepEqual(duplexPlacement.position, [-192,0.22,330]);
assert.deepEqual(duplexPlacement.size, naijaCityModels[0].nativeSize);
assert.match(naijaCityModels[0].url, /naija-city\/old-duplex-alimosho\.glb$/);


const districts = manifest.placements.reduce((out, item) => {
  out[item.district] = (out[item.district] || 0) + 1;
  return out;
}, {});
assert.deepEqual(districts, {
  yaba: 48, ikeja: 31, alimosho: 13, lekki: 11,
  victoriaIsland: 6, ekoAtlantic: 4, ekiti: 5
});
assert.equal(new Set(manifest.placements.map(item => item.id)).size, manifest.placements.length, 'Placement IDs must be unique.');
assert.ok(manifest.placements.every(item => item.position.length === 3 && item.size.length === 3 && item.size.every(value => value > 0)));
for (const item of manifest.placements) {
  const model = manifest.models.find(entry => entry.slug === item.model);
  assert.ok(model, `No source model metadata for ${item.id}`);
  assert.ok(item.size[0] > 0 && item.size[1] > 0 && item.size[2] > 0);
}

for (const model of manifest.models) {
  for (const [tier, url] of [['full', model.url], ['low', model.lowUrl]]) {
    const path = new URL('../public' + url, import.meta.url);
    const bytes = await readFile(path);
    assert.equal(bytes.readUInt32LE(0), 0x46546c67, `${model.slug} ${tier} must be a GLB 2.0 file.`);
    assert.ok(bytes.length > 30000, `${model.slug} ${tier} file is unexpectedly small.`);
    const report = await validator.validateBytes(new Uint8Array(bytes), {
      uri: `${model.slug}-${tier}.glb`, format: 'glb', writeTimestamp: false, maxIssues: 100
    });
    assert.equal(report.issues.numErrors, 0, `${model.slug} ${tier} failed Khronos validation: ${JSON.stringify(report.issues.messages)}`);
  }
  if (model.source === 'Naija City original asset') {
    assert.equal(model.license, 'Naija City project asset');
    const sourceManifest = JSON.parse(await readFile(new URL('old-duplex-alimosho-manifest.json', naijaCitySourcesDirectory), 'utf8'));
    assert.equal(sourceManifest.id, 'alimosho-old-family-duplex');
    assert.equal(sourceManifest.license, 'Naija City project asset');
    assert.ok(sourceManifest.triangleCount > 0 && sourceManifest.geometryGroups > 0);
  } else {
    const license = await readFile(new URL(model.slug + '-LICENSE.txt', sourcesDirectory), 'utf8');
    assert.match(license, /CC0\s*1\.0/i, `${model.slug} source license must be retained.`);
    const sourceManifest = JSON.parse(await readFile(new URL(model.slug + '-manifest.json', sourcesDirectory), 'utf8'));
    assert.ok(sourceManifest.extras?.license || sourceManifest.license || sourceManifest.licenseId || sourceManifest.rights, `${model.slug} source manifest must retain licence metadata.`);
  }
}

for (const suffix of ['.glb', '-light.glb', '-LICENSE.txt', '-manifest.json']) {
  const names = grab3dModels.map(model => model.slug + suffix);
  assert.ok(names.every(name => files.includes(name)), `Missing Grab3D files matching ${suffix}.`);
}
assert.match(runtime, /removeLegacyBuildingGeometry/);
assert.match(runtime, /stage08a-building/);
assert.match(runtime, /stage08b-detail/);
assert.match(runtime, /stage08d-core-building/);
assert.match(runtime, /Original and licensed GLB sources/);
assert.match(runtime, /evictionRadius/);
assert.match(runtime, /maxConcurrentLoads/);
assert.match(runtime, /requestAnimationFrame/);
assert.match(game, /stage08P\.update\(playerController\.getState\(\)\.position,remoteDistrictKey\)/);
assert.match(game, /importedBuildingProxies/);
assert.match(game, /stage08P\.destroy\(\)/);

const totalBytes = (await Promise.all(manifest.models.flatMap(model => [model.url, model.lowUrl]).map(async url => (await stat(new URL('../public' + url, import.meta.url))).size))).reduce((sum, n) => sum + n, 0);
console.log(JSON.stringify({
  result: 'PASS', sourceModels: manifest.models.length,
  fullAndLowGlbFiles: manifest.models.length * 2,
  placements: manifest.placements.length, districts,
  protectedComputerVillageBuildings: heroManifest.models.length,
  importedGlbBytes: totalBytes, importedGlbMiB: +(totalBytes / 1024 / 1024).toFixed(2)
}, null, 2));
