// Stage 08A: connected neighbourhood expansion around the existing Yaba blockout.
// Geometry is intentionally modular and low-cost: reusable material families and simple
// box primitives keep the first expansion editable and suitable for mobile profiling.
export function createStage08ACityExpansion({ app, box, material, m }) {
  const batchGroup = app.batcher?.addGroup('stage08a-static-neighbourhood', false, 128);
  const staticBox = (...args) => {
    const entity = box(...args);
    if (batchGroup && entity.render) entity.render.batchGroupId = batchGroup.id;
    return entity;
  };

  const extra = {
    asphalt: m.asphalt,
    concrete: m.concrete,
    ground: m.ground,
    white: m.white,
    yellow: m.yellow,
    dark: m.dark,
    metal: m.metal,
    shops: m.shops,
    residential: [
      material([0.62, 0.55, 0.43]),
      material([0.47, 0.56, 0.48]),
      material([0.62, 0.62, 0.56]),
      material([0.42, 0.51, 0.58])
    ],
    storefront: material([0.10, 0.19, 0.22], 0.42),
    roof: material([0.22, 0.24, 0.23]),
    park: material([0.17, 0.39, 0.20]),
    tree: material([0.12, 0.28, 0.15]),
    sign: material([0.10, 0.27, 0.39])
  };

  // Extend terrain only beyond the old 46 x 154 m ground slab, avoiding coplanar overlap.
  staticBox('stage08-ground-west', [-35.5, -0.35, -18], [25, 0.5, 370], extra.ground);
  staticBox('stage08-ground-east', [35.5, -0.35, -18], [25, 0.5, 370], extra.ground);
  staticBox('stage08-ground-north', [0, -0.35, -150], [46, 0.5, 110], extra.ground);
  staticBox('stage08-ground-south', [0, -0.35, 114], [46, 0.5, 110], extra.ground);

  // Continue the original central avenue beyond its old north/south ends.
  for (const z of [-149, 113]) {
    staticBox('stage08-main-road-extension', [0, -0.07, z], [11, 0.16, 112], extra.asphalt);
    staticBox('stage08-main-road-footpath', [-6.1, 0.02, z], [1.1, 0.2, 112], extra.concrete);
    staticBox('stage08-main-road-footpath', [6.1, 0.02, z], [1.1, 0.2, 110], extra.concrete);
    for (let offset = -48; offset <= 48; offset += 12) {
      staticBox('stage08-main-road-lane-dash', [0, 0.025, z + offset], [0.14, 0.025, 4.2], extra.yellow);
    }
  }

  // Two parallel distributor streets and three cross streets connect the new blocks.
  for (const x of [-32, 32]) {
    staticBox('stage08-parallel-road', [x, -0.07, -18], [7.5, 0.16, 350], extra.asphalt);
    staticBox('stage08-roadside-footpath', [x - 4.35, 0.02, -18], [1.1, 0.2, 350], extra.concrete);
    staticBox('stage08-roadside-footpath', [x + 4.35, 0.02, -18], [1.1, 0.2, 350], extra.concrete);
    for (let z = -185; z < 150; z += 13) {
      staticBox('stage08-lane-dash', [x, 0.025, z], [0.13, 0.025, 4.5], extra.yellow);
    }
  }
  for (const z of [-110, 42, 118]) {
    staticBox('stage08-cross-street', [0, -0.055, z], [91, 0.17, 7.5], extra.asphalt);
    staticBox('stage08-cross-street-footpath', [0, 0.02, z - 4.4], [91, 0.2, 1.1], extra.concrete);
    staticBox('stage08-cross-street-footpath', [0, 0.02, z + 4.4], [91, 0.2, 1.1], extra.concrete);
    for (const x of [-32, 0, 32]) {
      for (let i = -2; i <= 2; i++) {
        staticBox('stage08-crosswalk-stripe', [x + i * 1.25, 0.035, z - 5.2], [0.72, 0.03, 0.8], extra.white);
        staticBox('stage08-crosswalk-stripe', [x + i * 1.25, 0.035, z + 5.2], [0.72, 0.03, 0.8], extra.white);
      }
    }
  }

  // Legacy box-built commercial and residential shells have been removed. Licensed GLB buildings
  // are placed and streamed by Stage 08P; roads, pocket parks and street signs remain here.

  // Small green pocket parks break up the repeated street grid.
  for (const [x, z] of [[-20, -88], [20, 90], [42, -5]]) {
    staticBox('stage08-pocket-park', [x, 0.02, z], [9, 0.12, 10], extra.park);
    // Imported CC0 trees, bushes and ground cover are streamed by Stage 08N.
  }

  // A readable district marker at the new eastern distributor road.
  staticBox('stage08-district-sign-post', [36.8, 2.2, 4], [0.18, 4.4, 0.18], extra.metal);
  staticBox('stage08-district-sign-board', [36.8, 4.1, 4], [2.8, 1.1, 0.16], extra.sign);

  return {
    stage: '08A',
    expansionBounds: { min: [-48, -1, -205], max: [48, 8, 169] },
    parallelRoads: 2,
    crossStreets: 3,
    commercialBuildings: 0,
    residentialBuildings: 0,
    pocketParks: 3,
    staticBatching: Boolean(batchGroup),
    batchGroupId: batchGroup?.id ?? null,
    note: 'Terrain, road network, parks and district signage only; all buildings are imported and streamed by Stage 08P.'
  };
}
