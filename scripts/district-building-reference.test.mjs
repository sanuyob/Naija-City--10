import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

const manifest = JSON.parse(await readFile(new URL('../public/assets/stage-08r-alimosho-duplex-manifest.json', import.meta.url), 'utf8'));
const modelPath = new URL('../public/assets/buildings/alimosho-old-nigerian-duplex.glb', import.meta.url);
const bytes = await readFile(modelPath);
const runtime = await readFile(new URL('../src/stage-08p-building-overhaul.js', import.meta.url), 'utf8');
const generator = await readFile(new URL('./generate-stage-08r-alimosho-duplex.mjs', import.meta.url), 'utf8');

assert.equal(manifest.stage, '08R');
assert.equal(manifest.placements.length, 1);
assert.equal(manifest.placements[0].district, 'alimosho');
assert.equal(manifest.placements[0].id, 'alimosho-old-family-duplex-01');
assert.equal(manifest.placements[0].assetStage, '08R');
assert.equal(manifest.models.length, 1);
assert.equal(manifest.models[0].slug, 'alimosho-old-nigerian-duplex');
assert.equal(manifest.models[0].fullBytes, bytes.length);
assert.equal(bytes.readUInt32LE(0), 0x46546c67, 'Asset must have a GLB 2.0 header.');
assert.equal(bytes.readUInt32LE(4), 2, 'Asset must use GLB version 2.');
assert.equal(bytes.readUInt32LE(8), bytes.length, 'GLB header length must match the file.');
assert.equal(bytes.readUInt32LE(16), 0x4e4f534a, 'First GLB chunk must be JSON.');
const jsonLength = bytes.readUInt32LE(12);
const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8').trim());
assert.equal(gltf.asset.version, '2.0');
assert.equal(gltf.meshes.length, manifest.models[0].meshGroups, 'Geometry must be consolidated by material group.');
assert.ok(gltf.meshes.length <= 16, 'Asset must keep a small number of draw meshes for mobile rendering.');
assert.equal(gltf.materials.length, 13);
assert.ok(manifest.models[0].triangles > 2000 && manifest.models[0].triangles < 6000);
assert.ok(manifest.placements[0].collisionBoxes.length >= 5, 'Compound collision must preserve walkable courtyard access.');
assert.match(runtime, /stage-08r-alimosho-duplex-manifest\.json/);
assert.match(runtime, /item\.collisionBoxes/);
assert.match(generator, /One draw mesh per material family/);
assert.ok((await stat(modelPath)).size < 500_000, 'Alimosho duplex should remain a compact mobile GLB.');

console.log(JSON.stringify({
  result:'PASS',
  stage:manifest.stage,
  district:manifest.placements[0].district,
  bytes:bytes.length,
  meshGroups:gltf.meshes.length,
  triangles:manifest.models[0].triangles,
  collisionParts:manifest.placements[0].collisionBoxes.length
},null,2));
