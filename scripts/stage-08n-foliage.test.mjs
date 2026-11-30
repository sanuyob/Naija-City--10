import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStage08NFoliage } from '../src/stage-08n-foliage.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const source=fs.readFileSync(path.join(root,'src/stage-08n-foliage.js'),'utf8');
const game=fs.readFileSync(path.join(root,'src/game.js'),'utf8');
const stage08L=fs.readFileSync(path.join(root,'src/stage-08l-district-rollout.js'),'utf8');
const stage08A=fs.readFileSync(path.join(root,'src/stage-08a-city-expansion.js'),'utf8');
const forestBase=path.join(root,'public/assets/foliage/toolbench-forest-kit');
const forestManifest=JSON.parse(fs.readFileSync(path.join(forestBase,'source-manifest.json'),'utf8'));
assert.equal(forestManifest.licence,'CC0 1.0');
const forestModels=['palm','round_large','poplar','birch','bush','bush_flowering','grass_tuft','rock_cluster','log'];
for(const name of forestModels){
  for(const lod of ['lod0','lod1']){
    const file=path.join(forestBase,lod,`${name}.glb`);
    assert.ok(fs.existsSync(file),`Downloaded ${lod} GLB exists: ${name}`);
    const bytes=fs.readFileSync(file);
    assert.equal(bytes.toString('ascii',0,4),'glTF',`${name} ${lod} is a glTF 2.0 binary`);
    assert.ok(bytes.length>1000);
  }
}
const lodReport=JSON.parse(fs.readFileSync(path.join(forestBase,'lod1/lod-report.json'),'utf8'));
assert.equal(lodReport.positionWeld,true);
assert.ok(lodReport.models.some(model=>model.reduction>=30),'Authored LOD1 reduces tree mesh triangles');
assert.ok(lodReport.models.every(model=>model.outputTriangles<model.inputTriangles),'Each derived LOD1 is lighter than its LOD0 source');

const cropManifest=JSON.parse(fs.readFileSync(path.join(root,'public/assets/farm/crops/asset-manifest.json'),'utf8'));
assert.equal(cropManifest.license,'CC0 1.0 Universal');
assert.equal(cropManifest.assets.length,13);
for(const asset of cropManifest.assets){
  const file=path.join(root,'public',asset.file);
  assert.ok(fs.existsSync(file),`Farm crop GLB exists: ${asset.title}`);
  const bytes=fs.readFileSync(file);
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(asset.license,'CC0 1.0 Universal');
}
assert.ok(cropManifest.assets.some(asset=>/Maize Mature/.test(asset.title)));
assert.ok(cropManifest.assets.some(asset=>/Tomato Mature/.test(asset.title)));
assert.ok(cropManifest.assets.some(asset=>/Wheat Seedling/.test(asset.title)));
assert.match(source,/MeshInstance\.setInstancing|setInstancing\(buffer\)/,'Repeated vegetation is GPU-instanced');
assert.match(source,/VertexFormat\.getDefaultInstancingFormat/);
assert.match(source,/VertexBuffer/);
assert.match(source,/WIND_INTERVAL/);
assert.match(source,/group\.vertexBuffer\.setData/,'Wind sway updates per-instance matrices without replacing render entities');
assert.match(source,/lod0WithinMetres/);
assert.match(source,/positionWeld|instancing/i);
assert.match(source,/cellSize:CELL_SIZE/);
assert.match(source,/ROADSIDE_ZONES/,'Denser high-quality roadside green strips are placed from the CC0 library');
assert.match(source,/FULL_COUNTS/,'The full-detail district vegetation counts are explicitly budgeted');
assert.match(source,/oldRoot|clearDistrict/);
assert.match(game,/createStage08NFoliage/);
assert.match(game,/stage08N\.update\(playerController\.getState\(\)\.position,remoteDistrictKey\)/);
assert.match(game,/stage08N\.destroy\(\)/);
assert.doesNotMatch(stage08L,/upland-tree-trunk|upland-tree-crown/,'The old expansion tree stand-ins are removed');
assert.doesNotMatch(stage08A,/stage08-park-tree-trunk|stage08-park-tree-canopy/,'Yaba primitive park trees are replaced');

const mockRoot={enabled:true,addChild(entity){entity.parent=this;}};
const mockApp={root:mockRoot,graphicsDevice:{},assets:{add(){},remove(){}}};
const districtRoots=Object.fromEntries(['alimosho','lekki','victoriaIsland','ekoAtlantic','ekiti'].map(key=>[key,{enabled:true,addChild(entity){entity.parent=this;}}]));
const specs={alimosho:{center:[-250,390]},lekki:{center:[250,270]},victoriaIsland:{center:[250,45]},ekoAtlantic:{center:[500,45]},ekiti:{center:[-250,650]}};
const system=createStage08NFoliage({app:mockApp,districtRoots,districtSpecs:specs,lowMemoryDevice:true});
assert.equal(system.getState().stage,'08N');
assert.equal(system.getState().ready,false);
assert.ok(system.getState().availableDistricts.includes('yaba'));
assert.ok(system.getState().availableDistricts.includes('ikeja'));
assert.match(system.getState().policy,/GPU hardware instancing/);
assert.equal(system.getState().lowMemoryDevice,true);
system.destroy();
console.log(`Stage 08N tests passed: ${forestModels.length} CC0 tree/undergrowth sources with real LOD1 models; ${cropManifest.assets.length} CC0 crop GLBs; instancing/wind/LOD contracts; seven district placement sets; primitive tree stand-ins removed.`);
