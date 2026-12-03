import * as pc from 'playcanvas';

const BASE = import.meta.env.BASE_URL || '/';
const assetUrl = path => new URL(String(path).replace(/^\//, ''), new URL(BASE, window.location.origin)).href;
const REMOVE_TAGS = [
  'stage08a-building', 'stage08a-roof', 'stage08b-detail',
  'stage08d-core-building', 'stage08d-building', 'stage08d-architecture'
];
const LEGACY_BUILDING_NAMES = [
  /^stage08g-(?:mixed-use-shop-shell|shopfront-glazing|shop-sign-fascia|security-grille|upper-window|awning|pos-kiosk|pos-sign)(?:-|$)/,
  /^stage08i-(?:residential-house-shell|residential-house-plinth|residential-house-roof|residential-window|residential-window-lintel|residential-window-grille|residential-entry-door|residential-entry-canopy|residential-rooftop-water-tank|residential-ac-condenser|mixed-use-commercial-shell|commercial-shopfront-glass|commercial-security-grille|commercial-fascia|commercial-awning|commercial-upper-window|commercial-roof-parapet|transport-hall-main-shell|transport-hall-roof|transport-hall-entry|transport-hall-canopy|transport-hall-nameboard|transport-hall-clock-face)(?:-|$)/,
  /^stage08k-(?:bungalow-|tenement-|compound-room-wing|compound-flat-roof|compound-window|compound-courtyard-floor|compound-cooking-shed|compound-courtyard-tree)(?:-|$)/,
  /^stage08l-alimosho-(?:face-me-face-you-rooming-house|rooming-house-shade-veranda|market-shopfront|market-shop-security-shutter|bus-terminal-roof|bus-terminal-column|bus-terminal-nameboard)(?:-|$)/,
  /^stage08l-lekki-(?:gated-estate-villa|villa-balcony|villa-balcony-rail|estate-apartment-block|estate-retail-front)(?:-|$)/,
  /^stage08l-victoriaIsland-(?:victoria-office-tower|office-tower-crown|victoria-hotel|hotel-entry-canopy|converted-older-bungalow)(?:-|$)/,
  /^stage08l-ekoAtlantic-(?:eko-office-tower|tower-roof-mechanical-screen)(?:-|$)/,
  /^stage08l-ekiti-(?:courtyard-room-wing|courtyard-room-roof|courtyard-room-door|compound-cooking-shed)(?:-|$)/,
];

/** Remove the old box-built shells/facades while preserving roads, street props and the Computer Village landmark. */
export function removeLegacyBuildingGeometry(app) {
  const remove = new Set();
  for (const tag of REMOVE_TAGS) {
    for (const entity of app.root.findByTag(tag) || []) remove.add(entity);
  }
  const visit = entity => {
    if (LEGACY_BUILDING_NAMES.some(pattern => pattern.test(entity.name || ''))) remove.add(entity);
    for (const child of entity.children || []) visit(child);
  };
  visit(app.root);
  let destroyed = 0;
  for (const entity of remove) {
    if (!entity || entity === app.root || !entity.parent) continue;
    entity.destroy();
    destroyed++;
  }
  return destroyed;
}

export function isLegacyBuildingCollision(proxy) {
  const id = String(proxy?.id || '');
  return LEGACY_BUILDING_NAMES.some(pattern => pattern.test(id));
}

export function createStage08PBuildingOverhaul({
  app,
  districtRoots = {},
  lowMemoryDevice = false,
  lowDataMode = false,
  applyShadowPolicy = () => {}
} = {}) {
  const state = {
    stage: '08P', ready: false, legacyBuildingEntitiesRemoved: 0,
    expectedBuildings: 0, visibleBuildings: 0, loadedBuildings: 0,
    highDetailInstances: 0, lightweightInstances: 0,
    loadedModelTiers: [], pendingLoads: 0, preloadBytes: 0, failedLoads: [],
    source: 'Grab3D CC0 GLB library', texturePolicy: lowMemoryDevice ? '1K lightweight GLB only' : '2K/4K near, 1K distant',
    lodNearMetres: 82, renderRadiusMetres: 190, evictionRadiusMetres: 235
  };
  const records = [];
  const modelSpecs = new Map();
  const assetPromises = new Map();
  const assetObjects = new Map();
  const queued = new Set();
  const queue = [];
  const maxConcurrentLoads = lowMemoryDevice || lowDataMode ? 1 : 2;
  let activeLoads = 0;
  let updateTick = 0;
  let destroyed = false;
  let localRoots = {};
  const nearDistance = lowMemoryDevice || lowDataMode ? 0 : 82;
  const renderRadius = lowDataMode ? 105 : (lowMemoryDevice ? 140 : 190);
  const evictionRadius = lowDataMode ? 155 : (lowMemoryDevice ? 190 : 235);
  state.lodNearMetres = nearDistance || 0;
  state.renderRadiusMetres = renderRadius;
  state.evictionRadiusMetres = evictionRadius;

  function getRoot(district) {
    if (districtRoots[district]) return districtRoots[district];
    if (!localRoots[district]) {
      localRoots[district] = new pc.Entity('stage08p-district-' + district);
      app.root.addChild(localRoots[district]);
    }
    return localRoots[district];
  }

  function positionArray(value) {
    if (Array.isArray(value)) return value;
    if (ArrayBuffer.isView(value)) return Array.from(value);
    if (value?.toArray) return value.toArray();
    return [value?.x || 0, value?.y || 0, value?.z || 0];
  }

  async function fetchManifest() {
    const response = await fetch(assetUrl('assets/stage-08p-buildings-manifest.json'), { cache: 'force-cache' });
    if (!response.ok) throw new Error('Stage 08P building manifest HTTP ' + response.status);
    const manifest = await response.json();
    if (manifest.stage !== '08P' || !Array.isArray(manifest.models) || !Array.isArray(manifest.placements)) {
      throw new Error('Invalid Stage 08P imported-building manifest');
    }
    const manifests = [manifest];
    const alimoshoResponse = await fetch(assetUrl('assets/fictional-lagos/alimosho/stage-08q-alimosho-buildings-manifest.json'), { cache: 'force-cache' });
    if (!alimoshoResponse.ok) throw new Error('Alimosho Stage 08Q building manifest HTTP ' + alimoshoResponse.status);
    const alimoshoManifest = await alimoshoResponse.json();
    if (alimoshoManifest.stage !== '08P' || !Array.isArray(alimoshoManifest.models) || !Array.isArray(alimoshoManifest.placements)) {
      throw new Error('Invalid Alimosho Stage 08Q building manifest');
    }
    manifests.push(alimoshoManifest);
    for (const source of manifests) for (const model of source.models) modelSpecs.set(model.slug, model);
    for (const source of manifests) for (const item of source.placements) {
      const spec = modelSpecs.get(item.model);
      if (!spec) throw new Error('Missing model specification for ' + item.model);
      const anchor = new pc.Entity('stage08p-' + item.id);
      anchor.tags.add('stage08p-imported-building');
      anchor.setPosition(item.position[0], item.position[1], item.position[2]);
      anchor.setEulerAngles(0, Number(item.rotationY) || 0, 0);
      getRoot(item.district).addChild(anchor);
      records.push({ ...item, spec, anchor, visual: null, variantMaterials: [], tier: null, desiredTier: null, pendingTier: null, distance: Infinity, inRange: false });
    }
    state.source = 'Naija City reviewed Plannr + Mesh Editor GLBs; Grab3D CC0 retail assets';
    state.expectedModels = modelSpecs.size;
    state.alimoshoBuildings = alimoshoManifest.placements.length;
    state.expectedBuildings = records.length;
    state.ready = true;
    return state;
  }

  function loadAsset(model, tier) {
    const spec = modelSpecs.get(model);
    if (!spec) return Promise.reject(new Error('Unknown imported building model ' + model));
    const url = tier === 'low' ? (spec.lowUrl || spec.url) : spec.url;
    const cacheKey = model + ':' + tier + ':' + url;
    if (assetPromises.has(cacheKey)) return assetPromises.get(cacheKey);
    const promise = new Promise((resolve, reject) => {
      const asset = new pc.Asset('stage08p-' + model + '-' + tier, 'container', { url: assetUrl(url) });
      asset.once('load', () => {
        if (!asset.resource) { reject(new Error('GLB loaded without a container resource: ' + url)); return; }
        assetObjects.set(cacheKey, asset);
        resolve(asset);
      });
      asset.once('error', error => reject(new Error(error?.message || String(error || 'GLB model load failed'))));
      app.assets.add(asset);
      app.assets.load(asset);
    });
    assetPromises.set(cacheKey, promise);
    promise.catch(error => {
      state.failedLoads.push({ model, tier, error: error.message });
      assetPromises.delete(cacheKey);
    });
    return promise;
  }

  const paintPalettes = [
    [0.83, 0.78, 0.70], [0.71, 0.55, 0.48], [0.60, 0.64, 0.58],
    [0.78, 0.72, 0.61], [0.73, 0.67, 0.57], [0.54, 0.62, 0.64], [0.66, 0.52, 0.43]
  ];

  function releaseVisual(record) {
    if (record.visual) record.visual.destroy();
    record.visual = null;
    for (const material of record.variantMaterials || []) {
      try { material.destroy(); } catch {}
    }
    record.variantMaterials = [];
  }

  function applyPaintVariant(visual, variant, model) {
    // Keep the deliberately different ivory, peach and sage plaster materials on the custom pillar-front duplex.
    if (model === 'pillar-front-duplex') return [];
    const tint = paintPalettes[Math.abs(Number(variant) || 0) % paintPalettes.length];
    const materialCopies = new Map();
    for (const render of visual.findComponents('render') || []) {
      for (const meshInstance of render.meshInstances || []) {
        const material = meshInstance.material;
        const name = String(material?.name || '');
        if (!material || !/(plaster|paint)/i.test(name)) continue;
        let copy = materialCopies.get(material);
        if (!copy) {
          copy = material.clone();
          if (copy.diffuse?.set) copy.diffuse.set(tint[0], tint[1], tint[2]);
          else if (copy.albedoColor?.set) copy.albedoColor.set(tint[0], tint[1], tint[2]);
          copy.update?.();
          materialCopies.set(material, copy);
        }
        meshInstance.material = copy;
      }
    }
    return [...materialCopies.values()];
  }

  function createVisual(record, asset, tier) {
    const spec = record.spec;
    const native = spec.nativeSize;
    const size = record.size;
    const visual = asset.resource.instantiateRenderEntity();
    visual.name = 'stage08p-model-' + record.id + '-' + tier;
    visual.setLocalScale(size[0] / native[0], size[1] / native[1], size[2] / native[2]);
    const variantMaterials = applyPaintVariant(visual, record.paintVariant, record.model);
    for (const render of visual.findComponents('render')) {
      render.castShadows = false;
      render.receiveShadows = true;
    }
    applyShadowPolicy(visual);
    record.anchor.addChild(visual);
    releaseVisual(record);
    record.visual = visual;
    record.variantMaterials = variantMaterials;
    record.tier = tier;
    record.pendingTier = null;
    return visual;
  }

  function requestVisual(record, tier) {
    const requestKey = record.id + ':' + tier;
    if (queued.has(requestKey) || record.pendingTier === tier || (record.visual && record.tier === tier)) return;
    queued.add(requestKey);
    record.pendingTier = tier;
    queue.push({ record, tier, requestKey });
    queue.sort((a, b) => a.record.distance - b.record.distance);
    processQueue();
  }

  function processQueue() {
    while (!destroyed && activeLoads < maxConcurrentLoads && queue.length) {
      const task = queue.shift();
      queued.delete(task.requestKey);
      if (task.record.anchor._destroyed || !task.record.inRange || task.record.desiredTier !== task.tier) {
        if (task.record.pendingTier === task.tier) task.record.pendingTier = null;
        continue;
      }
      activeLoads++;
      state.pendingLoads = activeLoads + queue.length;
      (async () => {
        try {
          let asset;
          try {
            asset = await loadAsset(task.record.model, task.tier);
          } catch (error) {
            if (task.tier === 'high' && task.record.spec.lowUrl && task.record.spec.lowUrl !== task.record.spec.url) {
              asset = await loadAsset(task.record.model, 'low');
              task.tier = 'low';
              task.record.desiredTier = 'low';
              task.record.pendingTier = 'low';
            } else throw error;
          }
          if (!destroyed && task.record.inRange && task.record.desiredTier === task.tier) createVisual(task.record, asset, task.tier);
          else if (task.record.pendingTier === task.tier) task.record.pendingTier = null;
        } catch (error) {
          task.record.pendingTier = null;
          task.record.anchor.enabled = false;
          state.failedLoads.push({ id: task.record.id, model: task.record.model, error: error.message });
        } finally {
          activeLoads = Math.max(0, activeLoads - 1);
          state.pendingLoads = activeLoads + queue.length;
          processQueue();
        }
      })();
    }
    state.pendingLoads = activeLoads + queue.length;
  }

  function getCollisionProxies() {
    return records.map(item => ({
      id: 'building-' + item.id,
      position: [item.position[0], item.position[1] + item.size[1] / 2, item.position[2]],
      halfExtents: [item.size[0] / 2, item.size[1] / 2, item.size[2] / 2],
      rotationY: Number(item.rotationY) || 0,
      source: 'stage08p-grab3d-cc0'
    }));
  }

  function update(playerPosition, remoteDistrictKey = null) {
    if (!state.ready || destroyed) return;
    updateTick++;
    if (updateTick % 8 !== 0) return;
    const p = positionArray(playerPosition);
    const candidates = [];
    for (const record of records) {
      const distance = Math.hypot(p[0] - record.position[0], p[2] - record.position[2]);
      record.distance = distance;
      const root = getRoot(record.district);
      const forced = remoteDistrictKey === record.district;
      const districtEnabled = record.district === 'yaba' || record.district === 'ikeja' || forced || root.enabled;
      record.inRange = districtEnabled && distance <= renderRadius;
      record.anchor.enabled = record.inRange;
      if (!record.inRange) {
        if (distance > evictionRadius && record.visual) {
          releaseVisual(record);
          record.tier = null;
        }
        continue;
      }
      const desired = lowMemoryDevice || lowDataMode || distance >= nearDistance ? 'low' : 'high';
      record.desiredTier = desired;
      if (!record.visual || record.tier !== desired) candidates.push(record);
    }
    candidates.sort((a, b) => a.distance - b.distance);
    for (const record of candidates) requestVisual(record, record.desiredTier);
    const visible = records.filter(record => record.inRange && record.visual);
    state.visibleBuildings = visible.length;
    state.loadedBuildings = records.filter(record => Boolean(record.visual)).length;
    state.highDetailInstances = visible.filter(record => record.tier === 'high').length;
    state.lightweightInstances = visible.filter(record => record.tier === 'low').length;
    state.loadedModelTiers = [...assetObjects.keys()].sort();
  }

  async function preloadArea(position = [0, 0, 0], radius = 50, onProgress = () => {}) {
    if (!state.ready) throw new Error('Stage 08P manifest must be initialized before preload');
    const p = positionArray(position);
    const targets = records
      .map(record => ({ record, distance: Math.hypot(p[0] - record.position[0], p[2] - record.position[2]) }))
      .filter(item => item.distance <= radius)
      .sort((a, b) => a.distance - b.distance);
    let bytes = 0;
    const sourceKeys = new Set();
    for (let index = 0; index < targets.length; index++) {
      const { record, distance } = targets[index];
      record.distance = distance;
      record.inRange = true;
      record.anchor.enabled = true;
      record.desiredTier = lowMemoryDevice || lowDataMode || distance >= nearDistance ? 'low' : 'high';
      let tier = record.desiredTier;
      try {
        let cacheKey = record.model + ':' + tier + ':' + (tier === 'low' ? (record.spec.lowUrl || record.spec.url) : record.spec.url);
        const isNewSource = !assetObjects.has(cacheKey) && !sourceKeys.has(cacheKey);
        let asset;
        try {
          asset = await loadAsset(record.model, tier);
        } catch (error) {
          if (tier !== 'high' || !record.spec.lowUrl || record.spec.lowUrl === record.spec.url) throw error;
          tier = 'low';
          cacheKey = record.model + ':low:' + record.spec.lowUrl;
          asset = await loadAsset(record.model, 'low');
          record.desiredTier = 'low';
        }
        if (isNewSource && !sourceKeys.has(cacheKey)) bytes += Number(tier === 'low' ? record.spec.lowBytes : record.spec.fullBytes) || 0;
        sourceKeys.add(cacheKey);
        if (!destroyed) createVisual(record, asset, tier);
      } catch (error) {
        state.failedLoads.push({ id: record.id, model: record.model, error: error.message });
      }
      onProgress({ total: targets.length, completed: index + 1, loaded: targets.filter(item => Boolean(item.record.visual)).length, bytes, percent: (index + 1) / Math.max(1, targets.length) * 100 });
      // Yield through a rendered frame between model placements to prevent one burst of scene construction.
      await new Promise(resolve => requestAnimationFrame(() => resolve()));
    }
    update(position);
    state.preloadBytes = bytes;
    return { total: targets.length, loaded: targets.filter(item => Boolean(item.record.visual)).length, bytes, failed: state.failedLoads.length, ready: targets.every(item => Boolean(item.record.visual)) && state.failedLoads.length === 0, sourceModels: sourceKeys.size };
  }

  function destroy() {
    destroyed = true;
    for (const record of records) { releaseVisual(record); record.anchor.destroy(); }
    for (const asset of assetObjects.values()) {
      try { app.assets.remove(asset); asset.unload(); } catch {}
    }
    assetObjects.clear();
    for (const root of Object.values(localRoots)) root.destroy();
    records.length = 0;
  }

  return {
    initialize: async () => {
      state.legacyBuildingEntitiesRemoved = removeLegacyBuildingGeometry(app);
      await fetchManifest();
      state.collisionMode = 'static AABB proxies generated from each imported model footprint';
      return state;
    },
    preloadArea,
    update,
    getCollisionProxies,
    get mapRecords() {
      const districtNames = {
        yaba: 'Yaba', ikeja: 'Ikeja', alimosho: 'Alimosho', lekki: 'Lekki',
        victoriaIsland: 'Victoria Island', ekoAtlantic: 'Eko Atlantic', ekiti: 'Ekiti'
      };
      return records.map(record => {
        const modelLabel = String(record.model || 'building').replace(/-/g, ' ')
          .replace(/\b\w/g, letter => letter.toUpperCase());
        const category = /house|duplex|apartment|tenement|rooming/i.test(record.model) ? 'home'
          : /shop|market|retail|plaza|store/i.test(record.model) ? 'shop'
          : /school|clinic|health|terminal|warehouse/i.test(record.model) ? 'public'
          : 'landmark';
        const district = districtNames[record.district] || String(record.district || 'City');
        return {
          id: 'building-' + record.id,
          name: district + ' · ' + modelLabel + ' · ' + record.id.slice(-3),
          category,
          district,
          model: record.model,
          position: record.position.slice(),
          size: Array.isArray(record.size) ? record.size.slice() : null,
          rotationY: Number(record.rotationY) || 0,
          description: 'Imported exterior building placement. ' + modelLabel + ' model; interior access is not enabled.',
          enterable: false
        };
      });
    },
    filterLegacyCollisionProxies: list => list.filter(proxy => !isLegacyBuildingCollision(proxy)),
    getState: () => ({ ...state, placements: records.map(record => ({ id: record.id, district: record.district, model: record.model, position: record.position.slice(), size: record.size.slice(), tier: record.tier, distance: Number.isFinite(record.distance) ? Math.round(record.distance) : null, visible: Boolean(record.inRange && record.visual) })) }),
    destroy
  };
}
