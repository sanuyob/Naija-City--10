import * as pc from 'playcanvas';

const BASE = import.meta.env.BASE_URL || '/';
const assetUrl = path => new URL(String(path).replace(/^\//, ''), new URL(BASE, window.location.origin)).href;
const TILE_CENTER = [-3300, 390];

export function createStage08RAlimoshoExpansion({ app } = {}) {
  if (!app?.root || !app?.assets) throw new Error('Stage 08R requires a PlayCanvas application and asset registry.');
  const root = new pc.Entity('stage08r-alimosho-5km-road-terrain');
  root.enabled = false;
  app.root.addChild(root);
  const state = { stage: '08R', ready: false, active: false, tileMetres: [5000, 5000], roadPolygons: 0, anchorCount: 0, groundMeshLoaded: false, failed: null };
  let roadAsset = null;
  let destroyed = false;
  let mapRecords = [];
  let groundColliders = [];

  async function fetchJson(path) {
    const response = await fetch(assetUrl(path), { cache: 'force-cache' });
    if (!response.ok) throw new Error(`Stage 08R ${path} HTTP ${response.status}`);
    return response.json();
  }

  async function loadRoadNetwork() {
    roadAsset = new pc.Asset('stage08r-alimosho-road-network', 'container', { url: assetUrl('assets/fictional-lagos/alimosho/alimosho-road-network.glb') });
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
    state.groundMeshLoaded = true;
  }

  async function initialize() {
    const [manifest, roadMeta] = await Promise.all([
      fetchJson('assets/fictional-lagos/alimosho/stage-08q-alimosho-buildings-manifest.json'),
      fetchJson('assets/fictional-lagos/alimosho/road-network-metadata.json')
    ]);
    if (manifest.tileMetres?.[0] !== 5000 || manifest.tileMetres?.[1] !== 5000) throw new Error('Alimosho tile manifest is not 5km × 5km');
    const categoryMap = { market: 'activity', transport: 'transport', community: 'public', residential: 'home', clinic: 'hospital', school: 'public', green: 'landmark', industrial: 'service' };
    mapRecords = (manifest.anchors || []).map((anchor, index) => ({
      id: `stage08r-alimosho-anchor-${index + 1}`,
      name: anchor.name,
      category: categoryMap[anchor.category] || 'landmark',
      district: 'Alimosho',
      position: anchor.position.slice(),
      description: `${anchor.name} in the five-kilometre Alimosho game district`,
      enterable: false
    }));
    state.roadPolygons = Number(roadMeta.renderedRoadPolygons) || 0;
    state.anchorCount = mapRecords.length;
    groundColliders = [
      { id: 'stage08r-alimosho-5km-ground', position: [TILE_CENTER[0], -0.10, TILE_CENTER[1]], halfExtents: [2500, 0.10, 2500], surface: 'grass' },
      ...(roadMeta.groundColliders || []).map(item => ({ ...item, id: `stage08r-alimosho-${item.id}` }))
    ];
    state.groundColliders = groundColliders.length;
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

  function getState() { return { ...state, mapRecords: mapRecords.length, tileCenter: TILE_CENTER.slice() }; }
  function destroy() {
    destroyed = true;
    root.destroy();
    if (roadAsset) { try { app.assets.remove(roadAsset); roadAsset.unload(); } catch {} }
    mapRecords = [];
    groundColliders = [];
  }

  return { initialize, update, getState, get mapRecords() { return mapRecords; }, get groundColliders() { return groundColliders; }, destroy };
}
