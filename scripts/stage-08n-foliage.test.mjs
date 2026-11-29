import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createStage08NFoliage } from '../src/stage-08n-foliage.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'src/stage-08n-foliage.js'), 'utf8');
const game = fs.readFileSync(path.join(root, 'src/game.js'), 'utf8');
const stage08L = fs.readFileSync(path.join(root, 'src/stage-08l-district-rollout.js'), 'utf8');
const stage08A = fs.readFileSync(path.join(root, 'src/stage-08a-city-expansion.js'), 'utf8');
const assetPaths = [
  'nature__tree_palmTall.glb', 'nature__tree_oak.glb', 'nature__tree_default.glb',
  'nature__plant_bushDetailed.glb', 'nature__plant_bushLarge.glb', 'nature__grass_large.glb'
];
for (const name of assetPaths) {
  const file = path.join(root, 'public/assets/fictional-lagos/library/nature', name);
  assert.ok(fs.existsSync(file), `Downloaded foliage GLB exists: ${name}`);
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF', `${name} is a GLB`);
  assert.ok(bytes.length > 1000, `${name} contains real mesh data`);
}
assert.match(source, /Kenney Nature Kit CC0 1\.0/);
assert.match(source, /await nextFrame\(\)/, 'Asset loading and entity creation yield between render frames');
assert.match(source, /loadedDistrict/);
assert.match(source, /activeDistrict/);
assert.match(source, /oldRoot\.destroy\(\)/, 'Only one district foliage set stays resident');
assert.match(source, /releaseUnusedAssets\(requiredSet\)/, 'Unused district GLB assets are released from memory');
assert.match(source, /lowMemoryDevice\s*\?/);
assert.match(game, /createStage08NFoliage/);
assert.match(game, /stage08N\.update\(playerController\.getState\(\)\.position,remoteDistrictKey\)/);
assert.match(game, /stage08N\.destroy\(\)/);
assert.doesNotMatch(stage08L, /upland-tree-trunk|upland-tree-crown/, 'The old primitive tree stand-ins are removed');
assert.doesNotMatch(stage08A, /stage08-park-tree-trunk|stage08-park-tree-canopy/, 'Yaba pocket-park primitive trees are replaced with imported foliage');
assert.match(source, /yaba: \[/, 'Yaba pocket parks receive imported foliage');
assert.match(source, /ikeja: \[/, 'Ikeja pocket park receives imported foliage');

const mockRoot = { enabled: true, addChild(entity) { entity.parent = this; } };
const mockApp = { root: mockRoot, assets: { add() {}, remove() {} } };
const districtRoots = Object.fromEntries(['alimosho','lekki','victoriaIsland','ekoAtlantic','ekiti'].map(key => [key, { enabled: true, addChild(entity) { entity.parent = this; } }]));
const specs = {
  alimosho:{center:[-250,390]}, lekki:{center:[250,270]}, victoriaIsland:{center:[250,45]},
  ekoAtlantic:{center:[500,45]}, ekiti:{center:[-250,650]}
};
const system = createStage08NFoliage({app:mockApp,districtRoots,districtSpecs:specs,lowMemoryDevice:true});
assert.equal(system.getState().stage,'08N');
assert.equal(system.getState().ready,false);
assert.ok(system.getState().availableDistricts.includes('yaba'));
assert.ok(system.getState().availableDistricts.includes('ikeja'));
assert.equal(system.getState().source,'Kenney Nature Kit CC0 1.0');
system.destroy();
console.log('Stage 08N foliage checks passed: six verified CC0 GLBs, per-frame loading, single-district residency, mobile density limits and primitive tree stand-ins removed.');
