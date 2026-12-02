import assert from 'node:assert/strict';
import fs from 'node:fs';

const path = new URL('../public/assets/world-expansion/stage-09-masterplan.json', import.meta.url);
const plan = JSON.parse(fs.readFileSync(path, 'utf8'));

assert.equal(plan.stage, '09');
assert.equal(plan.status, 'planning-baseline');
assert.equal(plan.scale.districtWidth, 5000);
assert.equal(plan.scale.districtDepth, 5000);
assert.equal(plan.scale.districtAreaKm2, 25);
assert.equal(plan.scale.districtCount, 7);
assert.equal(plan.scale.totalDistrictAreaKm2, 175);
assert.equal(plan.scale.planningCellSize, 250);
assert.equal(plan.scale.cellsPerAxis, 20);
assert.equal(plan.scale.cellsPerDistrict, 400);
assert.equal(plan.scale.totalPlanningCells, 2800);
assert.equal(plan.scale.subregionsPerAxis, 5);
assert.equal(plan.districts.length, 7);

const ids = new Set();
const occupied = new Set();
for (const district of plan.districts) {
  assert.ok(!ids.has(district.id), 'District IDs must be unique');
  ids.add(district.id);
  assert.equal(district.tileOrigin[1], 0);
  assert.deepEqual(district.worldCenter, [
    district.tileOrigin[0] + 2500,
    district.tileOrigin[2] + 2500
  ], district.id + ' centre must sit at the centre of its 5 km tile');
  assert.equal(district.legacyCoordinateOffset.length, 3);
  const gridKey = district.column + ':' + district.row;
  assert.ok(!occupied.has(gridKey), 'District tiles must not overlap');
  occupied.add(gridKey);
}
assert.deepEqual([...ids].sort(), [
  'alimosho','eko-atlantic','ekiti-uplands','ikeja','lekki','victoria-island','yaba'
].sort());
assert.equal(plan.grid.layout.length, 2);
assert.equal(plan.grid.layout[0].length, 4);
assert.equal(plan.grid.layout[1].length, 4);
assert.equal(plan.grid.layout[1][1], null);
assert.equal(plan.grid.reservedCells[0].buildable, false);

assert.equal(plan.roadNetwork.links.length, 7);
const connected = new Set(['yaba']);
let changed = true;
while (changed) {
  changed = false;
  for (const link of plan.roadNetwork.links) {
    if (connected.has(link.from) && !connected.has(link.to)) { connected.add(link.to); changed = true; }
    if (connected.has(link.to) && !connected.has(link.from)) { connected.add(link.from); changed = true; }
  }
}
assert.equal(connected.size, 7, 'All seven districts must be reachable in the planned road graph');
for (const [name, range] of Object.entries(plan.roadNetwork.gameArtRoadWidthsMetres)) {
  assert.equal(range.length, 2, name + ' width requires min/max');
  assert.ok(range[0] > 0 && range[1] >= range[0], name + ' width range must be valid');
}
assert.ok(plan.streaming.cellsPerDistrict === 400);
assert.deepEqual(plan.streaming.hierarchy, [
  'world','district-5km-tile','subregion-1km','environment-cell-250m','asset'
]);
assert.equal(plan.rollout.stages.length, 7);
for (const source of Object.values(plan.references)) assert.match(source, /^https:\/\//);

console.log('Stage 09 masterplan validation passed: 7 non-overlapping 5 km tiles, 175 km² total, 2,800 planning cells, connected inter-district road graph and staged streaming contract.');
