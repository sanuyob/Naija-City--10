import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const work = JSON.parse(fs.readFileSync(path.join(root, 'assets/stage-12/building-workorders.json'), 'utf8'));
const buildgen = JSON.parse(fs.readFileSync(path.join(root, 'assets/stage-12/buildgen/stage-12-buildgen-inputs.json'), 'utf8'));
const mesh = JSON.parse(fs.readFileSync(path.join(root, 'assets/stage-12/mesh-editor/acceptance-checklist.json'), 'utf8'));
const stage09 = JSON.parse(fs.readFileSync(path.join(root, 'public/assets/stage-09-district-architecture-manifest.json'), 'utf8'));
const loader = fs.readFileSync(path.join(root, 'src/stage-08p-building-overhaul.js'), 'utf8');
assert.equal(work.stage, '12');
assert.equal(buildgen.status, 'PENDING_HOUDINI_GENERATION');
assert.equal(mesh.status, 'PENDING_EXTERNAL_MESH_EDITOR_PASS');
assert.equal(work.assets.length, 6);
assert.equal(buildgen.buildings.length, 6);
assert.ok(loader.includes('assets/stage-09-district-architecture-manifest.json'));
assert.ok(loader.includes('spec.lowUrl || spec.url'));
const slugs = new Set(stage09.models.map(model => model.slug));
for (const item of work.assets) {
  assert.ok(slugs.has(item.slug), 'Stage 09 runtime manifest missing ' + item.slug);
  const seed = JSON.parse(fs.readFileSync(path.join(root, item.plannrDocument), 'utf8'));
  assert.equal(seed._naijaCity.assetId, item.slug);
  assert.ok(seed.extensions.construction.storeys.length > 0);
  assert.ok(seed.entities.some(entity => entity.type === 'construction.room'));
}
console.log('Stage 12 handoff verification passed: six work orders, six Plannr seeds and Stage 09 runtime-loader contracts align.');
