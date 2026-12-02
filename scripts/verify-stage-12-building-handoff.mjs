import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const readJson = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const work = readJson('assets/stage-12/building-workorders.json');
const buildgen = readJson('assets/stage-12/buildgen/stage-12-buildgen-inputs.json');
const mesh = readJson('assets/stage-12/mesh-editor/acceptance-checklist.json');
const stage09 = readJson('public/assets/stage-09-district-architecture-manifest.json');
const loader = fs.readFileSync(path.join(root, 'src/stage-08p-building-overhaul.js'), 'utf8');

assert.equal(work.stage, '12');
assert.equal(buildgen.status, 'PENDING_HOUDINI_GENERATION');
assert.equal(mesh.status, 'PENDING_EXTERNAL_MESH_EDITOR_PASS');
assert.equal(work.assets.length, 6);
assert.equal(buildgen.buildings.length, 6);
assert.equal(buildgen.buildGenTool.repository, 'https://github.com/AlexKorotkin-creator/BuildingGenerator');
assert.ok(loader.includes('assets/stage-09-district-architecture-manifest.json'));
assert.ok(loader.includes('spec.lowUrl || spec.url'));

const manifestSlugs = new Set(stage09.models.map(model => model.slug));
const checkedSlugs = new Set();
let roomCount = 0;
let openingCount = 0;

for (const item of work.assets) {
  assert.ok(!checkedSlugs.has(item.slug), 'duplicate work-order slug ' + item.slug);
  checkedSlugs.add(item.slug);
  assert.ok(manifestSlugs.has(item.slug), 'Stage 09 runtime manifest missing ' + item.slug);
  assert.ok(buildgen.buildings.some(model => model.assetId === item.slug), 'BuildGen input missing ' + item.slug);

  const seed = readJson(item.plannrDocument);
  assert.equal(seed._naijaCity.assetId, item.slug);
  assert.equal(seed.units, 'm');
  assert.ok(seed.extensions.construction.storeys.length > 0);
  const storeyCount = seed.extensions.construction.storeys.length;
  const ids = new Set(seed.entities.map(entity => entity.id));
  assert.equal(ids.size, seed.entities.length, item.slug + ': entity ids must be unique');

  const rooms = seed.entities.filter(entity => entity.type === 'construction.room');
  const openings = seed.entities.filter(entity => entity.type === 'construction.opening');
  const roofs = seed.entities.filter(entity => entity.type === 'construction.roof');
  const stairs = seed.entities.filter(entity => entity.type === 'construction.stair');
  assert.ok(rooms.length, item.slug + ': at least one room is required');
  roomCount += rooms.length;
  openingCount += openings.length;

  const roomById = new Map(rooms.map(entity => [entity.id, entity.data]));
  for (const entity of rooms) {
    const data = entity.data;
    assert.ok(Number.isInteger(data.level) && data.level >= 0 && data.level < storeyCount, item.slug + ': invalid room level');
    assert.ok(Array.isArray(data.points) && data.points.length >= 3, item.slug + ': invalid room footprint');
    let area2 = 0;
    for (let i = 0; i < data.points.length; i++) {
      const a = data.points[i], b = data.points[(i + 1) % data.points.length];
      assert.equal(a.length, 2);
      assert.ok(a.every(Number.isFinite));
      area2 += a[0] * b[1] - b[0] * a[1];
    }
    assert.ok(area2 > 0, item.slug + ': room polygon must be counter-clockwise and non-degenerate');
  }
  for (const entity of openings) {
    const data = entity.data;
    const host = roomById.get(data.host?.room);
    assert.ok(host, item.slug + ': opening host room must exist');
    assert.equal(data.level, host.level, item.slug + ': opening level must match host room');
    const edge = data.host.edge;
    assert.ok(Number.isInteger(edge) && edge >= 0 && edge < host.points.length, item.slug + ': invalid opening host edge');
    const a = host.points[edge], b = host.points[(edge + 1) % host.points.length];
    const edgeLength = Math.hypot(b[0] - a[0], b[1] - a[1]);
    assert.ok(data.along - data.width / 2 >= 0 && data.along + data.width / 2 <= edgeLength + 1e-6,
      item.slug + ': opening must fit fully inside its host edge');
  }
  for (const entity of roofs) {
    assert.ok(entity.data.levels >= 1 && entity.data.levels <= storeyCount, item.slug + ': roof must sit on a valid storey stack');
    assert.ok(entity.data.min.length === 2 && entity.data.max.length === 2);
  }
  for (const entity of stairs) {
    assert.ok(Number.isInteger(entity.data.level) && entity.data.level >= 0 && entity.data.level < storeyCount - 1,
      item.slug + ': stair must connect to an existing upper storey');
  }
}
assert.equal(checkedSlugs.size, 6);
assert.equal(mesh.outputPolicy.requiredPerAsset.length, 2);
console.log('Stage 12 handoff verification passed: six work orders, valid Plannr room/opening levels and geometry, BuildGen input records and Stage 09 runtime-loader contracts align.');
