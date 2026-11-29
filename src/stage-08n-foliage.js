import * as pc from 'playcanvas';

const ASSETS = Object.freeze({
  palm: 'assets/fictional-lagos/library/nature/nature__tree_palmTall.glb',
  oak: 'assets/fictional-lagos/library/nature/nature__tree_oak.glb',
  broadleaf: 'assets/fictional-lagos/library/nature/nature__tree_default.glb',
  bush: 'assets/fictional-lagos/library/nature/nature__plant_bushDetailed.glb',
  shrub: 'assets/fictional-lagos/library/nature/nature__plant_bushLarge.glb',
  grass: 'assets/fictional-lagos/library/nature/nature__grass_large.glb'
});

// Positions are deliberately on district verges / wetland edges, not in road lanes.
const PLACEMENTS = Object.freeze({
  yaba: [
    ['palm', -20, 0, -88, 4.8, 8], ['broadleaf', 20, 0, 90, 4.0, 34], ['oak', 42, 0, -5, 5.4, 62],
    ['bush', -23.5, 0, -91.5, 3.2, 0], ['bush', 16.5, 0, 93.5, 3.2, 0], ['bush', 44.5, 0, -1.5, 3.2, 0],
    ['grass', -17.5, 0, -84, 2.4, 0], ['grass', 22.5, 0, 94, 2.4, 0], ['grass', 39.5, 0, -9, 2.4, 0]
  ],
  ikeja: [
    ['broadleaf', -66, 0, 324, 4.1, 12], ['bush', -72, 0, 330, 3.5, 0], ['bush', -60, 0, 330, 3.5, 0],
    ['grass', -66, 0, 336, 2.5, 0]
  ],
  alimosho: [
    ['palm', -326, 0, 350, 5.2, 18], ['broadleaf', -176, 0, 356, 4.2, 42],
    ['broadleaf', -326, 0, 430, 4.0, 76], ['bush', -315, 0, 390, 3.7, 0],
    ['shrub', -184, 0, 425, 4.0, 0], ['grass', -310, 0, 412, 2.8, 0]
  ],
  lekki: [
    ['palm', 178, 0, 215, 5.1, 12], ['palm', 322, 0, 220, 5.4, 38],
    ['palm', 180, 0, 324, 5.0, 72], ['broadleaf', 320, 0, 324, 4.1, 20],
    ['bush', 188, 0, 266, 4.0, 0], ['bush', 312, 0, 280, 4.2, 0],
    ['shrub', 198, 0, 335, 4.0, 0], ['grass', 298, 0, 338, 2.8, 0]
  ],
  victoriaIsland: [
    ['palm', 178, 0, -4, 5.0, 18], ['palm', 322, 0, -4, 5.0, 42],
    ['broadleaf', 180, 0, 96, 4.0, 0], ['oak', 320, 0, 96, 5.4, 26],
    ['bush', 194, 0, 58, 3.8, 0], ['shrub', 306, 0, 60, 4.2, 0]
  ],
  ekoAtlantic: [
    ['palm', 420, 0, 106, 5.3, 14], ['palm', 580, 0, 106, 5.3, 36],
    ['palm', 420, 0, -16, 5.0, 68], ['palm', 580, 0, -16, 5.0, 92],
    ['shrub', 436, 0, 64, 4.2, 0], ['shrub', 564, 0, 64, 4.2, 0],
    ['grass', 450, 0, -42, 2.6, 0], ['grass', 550, 0, -42, 2.6, 0]
  ],
  ekiti: [
    ['palm', -330, 0, 590, 5.0, 12], ['oak', -170, 0, 590, 5.7, 32],
    ['broadleaf', -330, 0, 710, 4.0, 62], ['palm', -170, 0, 710, 5.2, 88],
    ['bush', -320, 0, 650, 4.2, 0], ['bush', -180, 0, 650, 4.0, 0],
    ['shrub', -300, 0, 735, 4.1, 0], ['grass', -280, 0, 740, 2.8, 0],
    ['grass', -220, 0, 740, 2.8, 0]
  ]
});

const SCALE_LOW = new Set(['palm', 'oak', 'broadleaf']);
const nextFrame = () => new Promise(resolve => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
  else setTimeout(resolve, 0);
});

export function createStage08NFoliage({ app, districtRoots = {}, districtSpecs = {}, lowMemoryDevice = false } = {}) {
  if (!app?.root) throw new Error('Stage 08N foliage requires a PlayCanvas app.');
  const state = {
    stage: '08N', source: 'Kenney Nature Kit CC0 1.0', ready: false,
    loadedDistrict: null, activeDistrict: null, loadingDistrict: null,
    treeCount: 0, bushCount: 0, grassCount: 0, meshInstances: 0,
    assetLoads: 0, failedAssets: [], lowMemoryDevice,
    policy: 'nearest district only; one resident district root; sequential GLB loading and per-instance frame yields; unused GLB assets released; no foliage collision'
  };
  const assets = new Map();
  const roots = new Map();
  const allDistrictSpecs = { yaba: { center: [0, 0] }, ikeja: { center: [0, 320] }, ...districtSpecs };
  let destroyed = false;
  let requestToken = 0;

  const base = import.meta.env?.BASE_URL || '/';
  const assetUrl = path => new URL(path, new URL(base, window.location.origin)).href;

  function districtRoot(key) {
    if (roots.has(key)) return roots.get(key);
    const parent = districtRoots[key] || app.root;
    const root = new pc.Entity('stage08n-foliage-' + key);
    root.enabled = false;
    parent.addChild(root);
    roots.set(key, root);
    return root;
  }

  async function loadAsset(id) {
    if (assets.has(id)) return assets.get(id);
    const path = ASSETS[id];
    if (!path) throw new Error('Unknown foliage asset: ' + id);
    const asset = new pc.Asset('stage08n-' + id, 'container', { url: assetUrl(path) });
    app.assets.add(asset);
    try {
      await new Promise((resolve, reject) => {
        asset.once('load', resolve);
        asset.once('error', error => reject(new Error(error?.message || String(error || 'GLB load failed'))));
        app.assets.load(asset);
      });
      if (!asset.resource) throw new Error('Foliage GLB has no container resource: ' + id);
      assets.set(id, asset);
      state.assetLoads++;
      return asset;
    } catch (error) {
      app.assets.remove(asset);
      state.failedAssets.push({ id, error: error.message });
      throw error;
    }
  }

  function setFoliageMaterial(entity) {
    for (const component of entity.findComponents('render') || []) {
      for (const instance of component.meshInstances || []) {
        const material = instance.material;
        if (material && material.useLighting !== undefined) {
          material.useLighting = true;
          material.useMetalness = true;
          material.metalness = 0;
          material.gloss = 0.16;
          material.update();
        }
        instance.castShadow = false;
        instance.receiveShadow = true;
        state.meshInstances++;
      }
    }
  }

  function releaseUnusedAssets(required) {
    for (const [id, asset] of assets) {
      if (required.has(id)) continue;
      try { asset.unload(); } catch {}
      try { app.assets.remove(asset); } catch {}
      assets.delete(id);
    }
  }

  async function buildDistrict(key, token) {
    const records = PLACEMENTS[key] || [];
    const treeRecords = records.filter(record => SCALE_LOW.has(record[0]));
    const selected = lowMemoryDevice
      ? [treeRecords[0], treeRecords[1], records.find(record => record[0] === 'bush' || record[0] === 'shrub'), records.find(record => record[0] === 'grass')].filter(Boolean)
      : records;
    const required = [...new Set(selected.map(record => record[0]))];
    const requiredSet = new Set(required);
    for (const [oldKey, oldRoot] of roots) {
      if (oldKey === key) continue;
      oldRoot.destroy();
      roots.delete(oldKey);
    }
    state.treeCount = state.bushCount = state.grassCount = state.meshInstances = 0;
    state.loadedDistrict = null;
    releaseUnusedAssets(requiredSet);
    const loaded = new Map();
    for (const id of required) {
      await loadAsset(id);
      loaded.set(id, assets.get(id));
      await nextFrame();
      if (destroyed || token !== requestToken) return false;
    }
    const root = districtRoot(key);
    for (let index = 0; index < selected.length; index++) {
      const [type, x, y, z, scale, yaw] = selected[index];
      const asset = loaded.get(type);
      const entity = asset.resource.instantiateRenderEntity({ castShadows: false });
      entity.name = `stage08n-${key}-${type}-${index + 1}`;
      entity.setPosition(x, y, z);
      entity.setEulerAngles(0, yaw, 0);
      entity.setLocalScale(scale, scale, scale);
      entity.tags.add('stage08n-imported-foliage');
      setFoliageMaterial(entity);
      root.addChild(entity);
      if (SCALE_LOW.has(type)) state.treeCount++;
      else if (type === 'bush' || type === 'shrub') state.bushCount++;
      else state.grassCount++;
      await nextFrame();
      if (destroyed || token !== requestToken) {
        root.destroy();
        roots.delete(key);
        state.treeCount = state.bushCount = state.grassCount = state.meshInstances = 0;
        return false;
      }
    }
    state.loadedDistrict = key;
    state.loadingDistrict = null;
    state.ready = true;
    root.enabled = state.activeDistrict === key;
    return true;
  }

  function update(playerPosition, remoteDistrictKey = null) {
    if (destroyed) return getState();
    const p = Array.isArray(playerPosition) ? playerPosition
      : playerPosition?.toArray?.() || [playerPosition?.x || 0, playerPosition?.y || 0, playerPosition?.z || 0];
    const candidates = Object.entries(allDistrictSpecs).map(([key, spec]) => ({
      key, distance: Math.hypot(Number(p[0] || 0) - spec.center[0], Number(p[2] || 0) - spec.center[1])
    })).sort((a, b) => a.distance - b.distance);
    const nearest = remoteDistrictKey && PLACEMENTS[remoteDistrictKey]
      ? remoteDistrictKey
      : candidates[0]?.distance <= (lowMemoryDevice ? 155 : 245) ? candidates[0].key : null;
    state.activeDistrict = nearest;
    for (const [key, root] of roots) root.enabled = key === nearest && key === state.loadedDistrict;
    if (nearest && nearest !== state.loadedDistrict && nearest !== state.loadingDistrict) {
      const token = ++requestToken;
      state.loadingDistrict = nearest;
      void buildDistrict(nearest, token).catch(error => {
        if (token === requestToken) state.loadingDistrict = null;
        console.warn('Stage 08N foliage load failed:', nearest, error);
      });
    }
    return getState();
  }

  function getState() {
    return { ...state, loadedAssets: [...assets.keys()], availableDistricts: Object.keys(PLACEMENTS), instances: [...roots.keys()] };
  }

  function destroy() {
    destroyed = true;
    requestToken++;
    for (const root of roots.values()) root.destroy();
    roots.clear();
    for (const asset of assets.values()) {
      try { asset.unload(); } catch {}
      try { app.assets.remove(asset); } catch {}
    }
    assets.clear();
    state.treeCount = state.bushCount = state.grassCount = state.meshInstances = 0;
  }

  return { update, getState, destroy };
}
