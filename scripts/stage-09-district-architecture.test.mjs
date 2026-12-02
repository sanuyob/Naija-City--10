import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root=process.cwd();
const manifestPath=path.join(root,'public/assets/stage-09-district-architecture-manifest.json');
const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
assert.equal(manifest.stage,'09');
assert.equal(manifest.coordinateFrame,'legacy-compact-world');
assert.equal(manifest.models.length,6,'The first Stage 09 batch must contain six master archetypes');
assert.equal(manifest.placements.length,6,'Each first-batch archetype must have a test placement');

const slugs=new Set();
for(const model of manifest.models){
  assert.ok(!slugs.has(model.slug),'Model slugs must be unique');
  slugs.add(model.slug);
  assert.ok(model.nativeSize.length===3&&model.nativeSize.every(n=>Number.isFinite(n)&&n>0));
  const file=path.join(root,'public',model.url.replace(/^\/assets\//,'assets/'));
  const bytes=fs.readFileSync(file);
  assert.equal(bytes.toString('ascii',0,4),'glTF',model.slug+' must be a binary GLB');
  assert.equal(bytes.readUInt32LE(4),2,model.slug+' must use glTF 2.0');
  assert.equal(bytes.readUInt32LE(8),bytes.length,model.slug+' declared GLB length must match file size');
  const jsonLength=bytes.readUInt32LE(12),jsonType=bytes.readUInt32LE(16);
  assert.equal(jsonType,0x4e4f534a,'First GLB chunk must be JSON');
  const gltf=JSON.parse(bytes.toString('utf8',20,20+jsonLength).trim());
  assert.equal(gltf.asset.version,'2.0');
  assert.ok(gltf.meshes.length>=6,model.slug+' should consolidate into multiple meaningful material groups');
  assert.ok(gltf.materials.length>=10);
  assert.ok(gltf.meshes.every(mesh=>mesh.primitives.length>0));
  for(const mesh of gltf.meshes){
    const primitive=mesh.primitives[0];
    assert.ok(Number.isInteger(primitive.material));
    assert.ok(gltf.accessors[primitive.attributes.POSITION].count>0);
    assert.ok(gltf.accessors[primitive.indices].count>0);
  }
  const binHeader=20+jsonLength;
  assert.equal(bytes.readUInt32LE(binHeader+4),0x004e4942,'Second GLB chunk must be BIN');
  assert.equal(model.fullBytes,bytes.length);
  assert.ok(model.triangles>=1000,model.slug+' should not be a placeholder mesh');
}
const bySlug=new Set(manifest.models.map(m=>m.slug));
const placementIds=new Set();
for(const placement of manifest.placements){
  assert.ok(!placementIds.has(placement.id),'Placement IDs must be unique');
  placementIds.add(placement.id);
  assert.ok(bySlug.has(placement.model),'Every placement must resolve to a generated model');
  assert.ok(['yaba','alimosho','ekiti'].includes(placement.district));
  assert.equal(placement.position.length,3);
  assert.ok(placement.position.every(Number.isFinite));
  assert.ok(placement.size.length===3&&placement.size.every(n=>Number.isFinite(n)&&n>0));
  assert.ok(Array.isArray(placement.collisionBoxes)&&placement.collisionBoxes.length>0);
}
for(const slug of ['yaba-historic-bungalow','yaba-face-me-face-you-rooming-house','yaba-four-storey-tenement','ekiti-yoruba-courtyard-compound','alimosho-semi-detached-duplex-pair','alimosho-low-rise-apartment-block']){
  assert.ok(bySlug.has(slug),'Missing requested first-batch archetype '+slug);
}
console.log('Stage 09 architecture validation passed: six original GLB models, valid glTF 2.0 chunks, material-group meshes, six placement/collision records.');
