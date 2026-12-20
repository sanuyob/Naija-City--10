import * as pc from 'playcanvas';

const BASE = import.meta.env.BASE_URL || '/';
const assetUrl = path => new URL(String(path).replace(/^\//, ''), new URL(BASE, window.location.origin)).href;
const TILE_CENTER = [-3300, 390];
const CONNECTOR_POINTS = [
  [-820, 390], [-650, 370], [-475, 345], [-290, 325], [-105, 320]
];

export function createStage08RAlimoshoExpansion({ app, applyShadowPolicy = () => {} } = {}) {
  if (!app?.root || !app?.assets) throw new Error('Stage 08R requires a PlayCanvas application and asset registry.');
  const root = new pc.Entity('stage08r-alimosho-5km-road-terrain');
  root.enabled = false;
  app.root.addChild(root);
  const state = {
    stage: '08R', ready: false, active: false, tileMetres: [5000, 5000],
    roadPolygons: 0, anchorCount: 0, groundMeshLoaded: false,
    connectorRoadSegments: 0, failed: null
  };
  let roadAsset = null;
  let destroyed = false;
  let mapRecords = [];
  let mapRoadSegments = [];
  let groundColliders = [];

  function makeMaterial(name, diffuse, options = {}) {
    const mat = new pc.StandardMaterial();
    mat.name = name;
    mat.diffuse = new pc.Color(diffuse[0], diffuse[1], diffuse[2]);
    mat.gloss = options.gloss ?? 0.08;
    mat.shininess = options.shininess ?? 4;
    if (options.emissive) {
      mat.emissive = new pc.Color(options.emissive[0], options.emissive[1], options.emissive[2]);
      mat.emissiveIntensity = options.emissiveIntensity ?? 0.4;
    }
    mat.update();
    return mat;
  }

  const materials = {
    soil: makeMaterial('Alimosho · humid Lagos grass and soil', [0.20, 0.31, 0.17]),
    asphalt: makeMaterial('Alimosho connector · worn dark asphalt', [0.105, 0.12, 0.125]),
    footpath: makeMaterial('Alimosho connector · concrete footpath', [0.46, 0.45, 0.40]),
    kerb: makeMaterial('Alimosho connector · kerb stone', [0.58, 0.56, 0.49]),
    lane: makeMaterial('Alimosho connector · faded road marking', [0.82, 0.73, 0.43]),
    metal: makeMaterial('Alimosho connector · galvanized street hardware', [0.20, 0.23, 0.24]),
    lamp: makeMaterial('Alimosho connector · warm street lamp', [0.32, 0.28, 0.17], {
      emissive: [1, 0.72, 0.36], emissiveIntensity: 0.8
    })
  };

  function addBox(name, position, scale, material, yaw = 0) {
    const entity = new pc.Entity(name);
    entity.addComponent('render', { type: 'box', material });
    entity.setPosition(position[0], position[1], position[2]);
    entity.setLocalScale(scale[0], scale[1], scale[2]);
    entity.setEulerAngles(0, yaw, 0);
    root.addChild(entity);
    applyShadowPolicy(entity);
    return entity;
  }

  function addGroundAndConnector() {
    // The original Stage 08R collider had a 5 km footprint but no rendered
    // ground surface. Add a visible ground plane under the imported roads and
    // 269 buildings so the Alimosho models do not appear to float over empty sky.
    addBox('stage08r-alimosho-5km-grass-ground',
      [TILE_CENTER[0], -0.16, TILE_CENTER[1]], [5000, 0.32, 5000], materials.soil);

    // Close the 700 m gap from the eastern Alimosho boundary into the Ikeja
    // arterial. This is a continuous playable road, not just a map-only line.
    addBox('stage08r-alimosho-ikeja-connector-ground',
      [-462.5, -0.16, 355], [785, 0.32, 210], materials.soil);

    let segmentCount = 0;
    for (let i = 0; i < CONNECTOR_POINTS.length - 1; i++) {
      const a = CONNECTOR_POINTS[i], b = CONNECTOR_POINTS[i + 1];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const length = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      const ux = dx / length, uz = dz / length;
      const px = -uz, pz = ux;
      const mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];

      addBox('stage08r-alimosho-ikeja-connector-asphalt-' + i,
        [mid[0], 0.015, mid[1]], [12, 0.16, length + 0.5], materials.asphalt, angle * 180 / Math.PI);

      for (const side of [-1, 1]) {
        const footX = mid[0] + px * side * 7.1;
        const footZ = mid[1] + pz * side * 7.1;
        const kerbX = mid[0] + px * side * 8.15;
        const kerbZ = mid[1] + pz * side * 8.15;
        addBox('stage08r-connector-footpath-' + i + '-' + side,
          [footX, 0.035, footZ], [1.65, 0.12, length + 0.5], materials.footpath, angle * 180 / Math.PI);
        addBox('stage08r-connector-kerb-' + i + '-' + side,
          [kerbX, 0.13, kerbZ], [0.20, 0.26, length + 0.5], materials.kerb, angle * 180 / Math.PI);
      }

      // Broken, slightly faded centre markings help the long road read at a
      // glance without painting it as a pristine new motorway.
      for (let along = 7; along < length - 3; along += 10) {
        addBox('stage08r-connector-lane-dash-' + segmentCount,
          [a[0] + ux * along, 0.105, a[1] + uz * along],
          [0.16, 0.025, 2.8], materials.lane, angle * 180 / Math.PI);
        segmentCount++;
      }
      groundColliders.push({
        id: 'stage08r-alimosho-ikeja-asphalt-' + i,
        position: [mid[0], -0.02, mid[1]],
        halfExtents: [6, 0.10, length * 0.5 + 0.25],
        rotationY: angle * 180 / Math.PI,
        surface: 'asphalt'
      });
    }

    groundColliders.push({
      id: 'stage08r-alimosho-ikeja-connector-ground',
      position: [-462.5, -0.10, 355],
      halfExtents: [392.5, 0.10, 105],
      surface: 'grass'
    });

    // Utility poles, modest sodium-style lamps and overhead service lines make
    // this edge feel like a lived-in Lagos connector rather than a bare test road.
    const polePositions = [
      [-760, 382], [-590, 362], [-405, 338], [-220, 320], [-135, 320]
    ];
    for (let i = 0; i < polePositions.length; i++) {
      const [x, z] = polePositions[i];
      for (const side of [-1, 1]) {
        const px = x, pz = z + side * 11;
        addBox('stage08r-connector-utility-pole-' + i + '-' + side,
          [px, 4.0, pz], [0.18, 8.0, 0.18], materials.metal);
        addBox('stage08r-connector-light-arm-' + i + '-' + side,
          [px + 0.62, 7.45, pz], [1.35, 0.12, 0.12], materials.metal);
        addBox('stage08r-connector-light-head-' + i + '-' + side,
          [px + 1.22, 7.32, pz], [0.46, 0.16, 0.28], materials.lamp);
      }
    }
    state.connectorRoadSegments = CONNECTOR_POINTS.length - 1;
    state.connectorLaneDashes = segmentCount;
    state.groundMeshLoaded = true;
  }

  async function fetchJson(path) {
    const response = await fetch(assetUrl(path), { cache: 'force-cache' });
    if (!response.ok) throw new Error('Stage 08R ' + path + ' HTTP ' + response.status);
    return response.json();
  }

  async function loadRoadNetwork() {
    roadAsset = new pc.Asset('stage08r-alimosho-road-network', 'container', {
      url: assetUrl('assets/fictional-lagos/alimosho/alimosho-road-network.glb')
    });
    app.assets.add(roadAsset);
    await new Promise((resolve, reject) => {
      roadAsset.once('load', resolve);
      roadAsset.once('error', error => reject(new Error(error?.message || String(error || 'Alimosho road GLB failed'))));
      app.assets.load(roadAsset);
    });
    if (!roadAsset.resource) throw new Error('Alimosho road GLB loaded without a container resource');
    const visual = roadAsset.resource.instantiateRenderEntity();
    visual.name = 'stage08r-alimosho-5km-road-network-mesh';
    for (const render of visual.findComponents('render') || []) {
      render.castShadows = false;
      render.receiveShadows = true;
    }
    root.addChild(visual);
    applyShadowPolicy(visual);
  }

  async function initialize() {
    const [manifest, roadMeta] = await Promise.all([
      fetchJson('assets/fictional-lagos/alimosho/stage-08q-alimosho-buildings-manifest.json'),
      fetchJson('assets/fictional-lagos/alimosho/road-network-metadata.json')
    ]);
    if (manifest.tileMetres?.[0] !== 5000 || manifest.tileMetres?.[1] !== 5000) {
      throw new Error('Alimosho tile manifest is not 5km × 5km');
    }
    const categoryMap = {
      market: 'activity', transport: 'transport', community: 'public', residential: 'home',
      clinic: 'hospital', school: 'public', green: 'landmark', industrial: 'service'
    };
    mapRecords = (manifest.anchors || []).map((anchor, index) => ({
      id: 'stage08r-alimosho-anchor-' + (index + 1),
      name: anchor.name,
      category: categoryMap[anchor.category] || 'landmark',
      district: 'Alimosho',
      position: anchor.position.slice(),
      description: anchor.name + ' in the five-kilometre Alimosho game district',
      enterable: false
    }));
    state.roadPolygons = Number(roadMeta.renderedRoadPolygons) || 0;
    mapRoadSegments = (roadMeta.groundColliders || []).filter(item => item.surface === 'asphalt').map(item => ({
      id: item.id, position: item.position.slice(), halfExtents: item.halfExtents.slice(), rotationY: Number(item.rotationY) || 0
    }));
    state.anchorCount = mapRecords.length;
    groundColliders = [
      { id: 'stage08r-alimosho-5km-ground', position: [TILE_CENTER[0], -0.10, TILE_CENTER[1]], halfExtents: [2500, 0.10, 2500], surface: 'grass' },
      ...(roadMeta.groundColliders || []).map(item => ({ ...item, id: 'stage08r-alimosho-' + item.id }))
    ];
    state.groundColliders = groundColliders.length;
    addGroundAndConnector();
    await loadRoadNetwork();
    state.ready = true;
    return getState();
  }

  function update(position) {
    if (destroyed || !state.ready) return getState();
    const p = Array.isArray(position) ? position : position?.toArray?.() || [position?.x || 0, position?.y || 0, position?.z || 0];
    const distance = Math.hypot(Number(p[0] || 0) - TILE_CENTER[0], Number(p[2] || 0) - TILE_CENTER[1]);
    const radius = state.active ? 3800 : 3650;
    state.active = distance <= radius;
    root.enabled = state.active;
    state.distanceToTileMetres = Math.round(distance);
    return getState();
  }

  function getState() {
    return {
      ...state,
      mapRecords: mapRecords.length,
      mapRoadSegments: mapRoadSegments.length,
      tileCenter: TILE_CENTER.slice(),
      connectorToIkeja: true,
      connectorPoints: CONNECTOR_POINTS.map(point => point.slice())
    };
  }

  function destroy() {
    destroyed = true;
    root.destroy();
    if (roadAsset) { try { app.assets.remove(roadAsset); roadAsset.unload(); } catch {} }
    mapRecords = [];
    mapRoadSegments = [];
    groundColliders = [];
  }

  return {
    initialize, update, getState,
    get mapRecords() { return mapRecords; },
    get mapRoadSegments() { return mapRoadSegments; },
    get groundColliders() { return groundColliders; },
    destroy
  };
}
