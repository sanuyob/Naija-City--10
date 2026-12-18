import * as pc from 'playcanvas';

const BASE = import.meta.env?.BASE_URL || '/';

const DISTRICT_NON_CAR_ROSTERS = {
  alimosho: [['danfo', 'yellow'], ['minibus', 'white'], ['keke', 'green'], ['okada', 'red'], ['light-truck', 'white']],
  lekki: [['minibus', 'white'], ['delivery-van', 'white'], ['keke', 'green']],
  victoriaIsland: [['city-bus', 'white'], ['delivery-van', 'silver'], ['ambulance', 'white']],
  ekoAtlantic: [['service-van', 'white'], ['city-bus', 'white']],
  ekiti: [['minibus', 'white'], ['keke', 'green'], ['okada', 'blue'], ['tractor', 'green'], ['light-truck', 'white']]
};

// Each drivable car family has 50 colour-distinct variants across the five
// regions. KORA's high-detail master is shared and streamed only near the player.
export const CAR_FLEET_TYPES = [
  'saloon', 'hatchback', 'suv', 'executive', 'taxi',
  'station-wagon', 'police-car', 'pickup', 'naija-electric-sedan', 'kora-a9-gt'
];
export const CAR_PAINT_VARIANTS = Array.from({ length: 50 }, (_, index) => `paint-${String(index + 1).padStart(2, '0')}`);

function hslToRgb(h, s, l) {
  const hue = ((h % 360) + 360) % 360 / 360;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const x = chroma * (1 - Math.abs((hue * 6) % 2 - 1));
  const m = l - chroma / 2;
  const sector = Math.floor(hue * 6);
  const rgb = sector === 0 ? [chroma, x, 0] : sector === 1 ? [x, chroma, 0] :
    sector === 2 ? [0, chroma, x] : sector === 3 ? [0, x, chroma] :
    sector === 4 ? [x, 0, chroma] : [chroma, 0, x];
  return rgb.map(value => Number((value + m).toFixed(4)));
}

const GENERATED_PAINT_TINTS = Object.fromEntries(CAR_PAINT_VARIANTS.map((name, index) => {
  const hue = (index * 137.508) % 360;
  const saturation = 0.58 + (index % 4) * 0.075;
  const lightness = [0.30, 0.39, 0.47, 0.55, 0.63][index % 5];
  return [name, hslToRgb(hue, saturation, lightness)];
}));

export const DISTRICT_VEHICLE_ROSTERS = Object.fromEntries(
  Object.entries(DISTRICT_NON_CAR_ROSTERS).map(([district, nonCars], districtIndex) => {
    const carVariants = CAR_FLEET_TYPES.flatMap(type =>
      CAR_PAINT_VARIANTS.slice(districtIndex * 10, districtIndex * 10 + 10).map(paint => [type, paint])
    );
    return [district, [...carVariants, ...nonCars]];
  })
);

function makeDistrictGridRoutes(x, z, lane) {
  return [
    { start: [x - 76, z - 48], end: [x + 76, z - 48], lane },
    { start: [x - 76, z], end: [x + 76, z], lane },
    { start: [x - 76, z + 48], end: [x + 76, z + 48], lane },
    { start: [x - 50, z - 76], end: [x - 50, z + 76], lane },
    { start: [x, z - 76], end: [x, z + 76], lane },
    { start: [x + 50, z - 76], end: [x + 50, z + 76], lane }
  ];
}

const DISTRICT_ROUTES = {
  alimosho: (x, z) => makeDistrictGridRoutes(x, z, 2.25),
  lekki: (x, z) => makeDistrictGridRoutes(x, z, 2.45),
  victoriaIsland: (x, z) => makeDistrictGridRoutes(x, z, 2.45),
  ekoAtlantic: (x, z) => makeDistrictGridRoutes(x, z, 3.15),
  ekiti: (x, z) => makeDistrictGridRoutes(x, z, 1.65)
};

// Grab3D vehicle GLBs are CC0 1.0. Model pivots face local +Z and wheels are
// separate named nodes, so they can be streamed per district and rotated in-game.
export const DISTRICT_VEHICLE_ASSETS = {
  saloon: { id: '1990s-sedan', file: '1990s-sedan.glb', wheels: ['1990s-sedan_wheel_fl', '1990s-sedan_wheel_fr', '1990s-sedan_wheel_rl', '1990s-sedan_wheel_rr'] },
  hatchback: { id: '1990s-hatchback', file: '1990s-hatchback.glb', wheels: ['1990s-hatchback_wheel_fl', '1990s-hatchback_wheel_fr', '1990s-hatchback_wheel_rl', '1990s-hatchback_wheel_rr'] },
  suv: { id: '1990s-suv', file: '1990s-suv.glb', wheels: ['1990s-suv_wheel_fl', '1990s-suv_wheel_fr', '1990s-suv_wheel_rl', '1990s-suv_wheel_rr'] },
  executive: { id: '1980s-sedan', file: '1980s-sedan.glb', wheels: ['1980s-sedan_wheel_fl', '1980s-sedan_wheel_fr', '1980s-sedan_wheel_rl', '1980s-sedan_wheel_rr'] },
  taxi: { id: '1990s-taxi', file: '1990s-taxi.glb', wheels: ['1990s-taxi_wheel_fl', '1990s-taxi_wheel_fr', '1990s-taxi_wheel_rl', '1990s-taxi_wheel_rr'] },
  'station-wagon': { id: '1990s-station-wagon', file: '1990s-station-wagon.glb', wheels: ['1990s-station-wagon_wheel_fl', '1990s-station-wagon_wheel_fr', '1990s-station-wagon_wheel_rl', '1990s-station-wagon_wheel_rr'] },
  'police-car': { id: '1990s-police-car', file: '1990s-police-car.glb', wheels: ['1990s-police-car_wheel_fl', '1990s-police-car_wheel_fr', '1990s-police-car_wheel_rl', '1990s-police-car_wheel_rr'] },
  'naija-electric-sedan': { id: 'naija-electric-sedan', path: 'ara-3d-gen-car.glb', wheels: ['Vehicle_3_Wheel_front_1', 'Vehicle_2_Wheel_front_-1', 'Vehicle_5_Wheel_rear_1', 'Vehicle_4_Wheel_rear_-1'] },
  'kora-a9-gt': { id: 'kora-a9-gt', path: 'kora-a9-gt.glb', wheels: ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'] },
  ambulance: { id: 'ambulance', file: 'ambulance.glb', wheels: ['ambulance_wheel_fl', 'ambulance_wheel_fr', 'ambulance_wheel_rl', 'ambulance_wheel_rr'] },
  'light-truck': { id: '1990s-pickup-truck', file: '1990s-pickup-truck.glb', wheels: ['1990s-pickup-truck_wheel_fl', '1990s-pickup-truck_wheel_fr', '1990s-pickup-truck_wheel_rl', '1990s-pickup-truck_wheel_rr'] },
  'city-bus': { id: 'city-bus', file: 'city-bus.glb', wheels: ['city-bus_wheel_fl', 'city-bus_wheel_fr', 'city-bus_wheel_rl', 'city-bus_wheel_rr'] },
  danfo: { id: 'minibus', file: 'minibus.glb', wheels: ['minibus_wheel_fl', 'minibus_wheel_fr', 'minibus_wheel_rl', 'minibus_wheel_rr'] },
  minibus: { id: '1990s-minivan', file: '1990s-minivan.glb', wheels: ['1990s-minivan_wheel_fl', '1990s-minivan_wheel_fr', '1990s-minivan_wheel_rl', '1990s-minivan_wheel_rr'] },
  'delivery-van': { id: '1990s-delivery-van', file: '1990s-delivery-van.glb', wheels: ['1990s-delivery-van_wheel_fl', '1990s-delivery-van_wheel_fr', '1990s-delivery-van_wheel_rl', '1990s-delivery-van_wheel_rr'] },
  'service-van': { id: '1990s-delivery-van', file: '1990s-delivery-van.glb', wheels: ['1990s-delivery-van_wheel_fl', '1990s-delivery-van_wheel_fr', '1990s-delivery-van_wheel_rl', '1990s-delivery-van_wheel_rr'] },
  pickup: { id: '1990s-pickup-truck', file: '1990s-pickup-truck.glb', wheels: ['1990s-pickup-truck_wheel_fl', '1990s-pickup-truck_wheel_fr', '1990s-pickup-truck_wheel_rl', '1990s-pickup-truck_wheel_rr'] },
  keke: { id: 'tuk-tuk', file: 'tuk-tuk.glb', wheels: ['tuk-tuk_wheel_f', 'tuk-tuk_wheel_rl', 'tuk-tuk_wheel_rr'] },
  okada: { id: 'motorcycle', file: 'motorcycle.glb', wheels: ['motorcycle_wheel_front', 'motorcycle_wheel_rear'] },
  tractor: { id: 'tractor', file: 'tractor.glb', wheels: ['tractor_wheel_fl', 'tractor_wheel_fr', 'tractor_wheel_rl', 'tractor_wheel_rr'] }
};

export const DISTRICT_VEHICLE_PROFILES = {
  saloon: { width: 1.90, length: 4.67, body: 0.60, cabin: 0.72, speed: 8.5, wheels: 4, car: true },
  'naija-electric-sedan': { width: 1.90, length: 4.67, body: 0.64, cabin: 0.78, speed: 9.4, wheels: 4, car: true, electric: true },
  'kora-a9-gt': { width: 2.08, length: 5.17, body: 0.82, cabin: 0.86, speed: 24, wheels: 4, car: true, hypercar: true },
  hatchback: { width: 1.86, length: 4.06, body: 0.62, cabin: 0.72, speed: 8.0, wheels: 4, car: true },
  suv: { width: 1.95, length: 4.69, body: 0.78, cabin: 0.92, speed: 8.8, wheels: 4, car: true },
  executive: { width: 1.79, length: 4.60, body: 0.60, cabin: 0.72, speed: 8.7, wheels: 4, car: true },
  taxi: { width: 1.94, length: 4.83, body: 0.62, cabin: 0.72, speed: 7.8, wheels: 4, car: true },
  'station-wagon': { width: 1.92, length: 4.80, body: 0.62, cabin: 0.72, speed: 7.7, wheels: 4, car: true },
  'police-car': { width: 1.96, length: 5.09, body: 0.72, cabin: 0.82, speed: 9.0, wheels: 4, car: true, emergency: true },
  ambulance: { width: 2.46, length: 6.11, body: 2.05, cabin: 2.10, speed: 7.8, wheels: 4, van: true, emergency: true },
  'light-truck': { width: 2.03, length: 5.32, body: 1.10, cabin: 0.85, speed: 6.0, wheels: 4, truck: true },
  danfo: { width: 2.53, length: 6.18, body: 1.85, cabin: 2.05, speed: 6.4, wheels: 4, bus: true },
  minibus: { width: 1.99, length: 4.57, body: 1.30, cabin: 1.88, speed: 7.1, wheels: 4, bus: true },
  'city-bus': { width: 2.84, length: 12.45, body: 2.42, cabin: 2.80, speed: 7.5, wheels: 4, bus: true },
  'delivery-van': { width: 2.07, length: 4.87, body: 1.75, cabin: 1.85, speed: 7.4, wheels: 4, van: true },
  'service-van': { width: 2.07, length: 4.87, body: 1.75, cabin: 1.85, speed: 6.5, wheels: 4, van: true },
  pickup: { width: 2.03, length: 5.32, body: 0.80, cabin: 0.90, speed: 7.4, wheels: 4, pickup: true, car: true },
  keke: { width: 1.46, length: 2.76, body: 0.82, cabin: 1.20, speed: 5.2, wheels: 3, tricycle: true },
  okada: { width: 0.80, length: 2.11, body: 0.56, cabin: 0.48, speed: 7.0, wheels: 2, motorcycle: true },
  tractor: { width: 2.38, length: 4.73, body: 1.05, cabin: 1.55, speed: 3.6, wheels: 4, tractor: true }
};

const PAINT_TINTS = {
  silver: [0.91, 0.93, 0.95], white: [1, 1, 1], black: [0.25, 0.27, 0.30], dark: [0.40, 0.42, 0.45],
  navy: [0.54, 0.63, 0.83], blue: [0.68, 0.82, 1], yellow: [1, 0.86, 0.48],
  green: [0.68, 0.92, 0.68], red: [1, 0.66, 0.60], ...GENERATED_PAINT_TINTS
};

  function makeRoute(route) {
  const dx = route.end[0] - route.start[0];
  const dz = route.end[1] - route.start[1];
  const length = Math.hypot(dx, dz);
  const ux = dx / length, uz = dz / length;
  const px = -uz, pz = ux;
  return { ...route, length, ux, uz, px, pz };
}

export function createDistrictVehicleTraffic({ app, districtRoots = {}, districtSpecs = {}, lowMemoryDevice = false } = {}) {
  if (!app || !app.root) throw new Error('District vehicle traffic requires a PlayCanvas app.');
  const fleets = {};
  const all = [];
  const assets = new Map();
  const materialVariants = new Map();
  const activeRadius = lowMemoryDevice ? 165 : 220;
  const maxDetailedModels = lowMemoryDevice ? 18 : 28;
  const maxDetailedPerCarType = lowMemoryDevice ? 2 : 3;
  const proxyMaterials = new Map();
  let proxyGlassMaterial = null;
    function getProxyMaterial(paintName) {
      const tint = PAINT_TINTS[paintName] || [0.42, 0.46, 0.49];
      const key = paintName || 'default';
      if (proxyMaterials.has(key)) return proxyMaterials.get(key);
      const material = new pc.StandardMaterial();
      material.diffuse = new pc.Color(tint[0], tint[1], tint[2]);
      material.metalness = 0.42;
      material.shininess = 52;
      material.update();
      proxyMaterials.set(key, material);
      return material;
    }
  
    function getTrafficProxyGlass() {
      if (proxyGlassMaterial) return proxyGlassMaterial;
      proxyGlassMaterial = new pc.StandardMaterial();
      proxyGlassMaterial.diffuse = new pc.Color(0.018, 0.055, 0.072);
      proxyGlassMaterial.metalness = 0.22;
      proxyGlassMaterial.shininess = 80;
      proxyGlassMaterial.update();
      return proxyGlassMaterial;
    }
  
    function createTrafficProxy(record) {
      const profile = DISTRICT_VEHICLE_PROFILES[record.type];
      if (!profile) return null;
      const proxy = new pc.Entity(`traffic-proxy-${record.id}`);
      const body = new pc.Entity(`traffic-proxy-body-${record.id}`);
      body.addComponent('render', { type: 'box', material: getProxyMaterial(record.paint) });
      body.setLocalPosition(0, Math.max(0.22, profile.body * 0.42), 0);
      body.setLocalScale(profile.width * 0.88, Math.max(0.34, profile.body * 0.58), profile.length * 0.9);
      proxy.addChild(body);
      if (profile.car && !profile.truck && !profile.pickup) {
        const cabin = new pc.Entity(`traffic-proxy-glasshouse-${record.id}`);
        cabin.addComponent('render', { type: 'box', material: getTrafficProxyGlass() });
        cabin.setLocalPosition(0, profile.body * 0.88 + profile.cabin * 0.18, -profile.length * 0.035);
        cabin.setLocalScale(profile.width * 0.70, Math.max(0.24, profile.cabin * 0.42), profile.length * 0.42);
        proxy.addChild(cabin);
      }
      record.entity.addChild(proxy);
      return proxy;
    }
let destroyed = false;

  function loadAsset(descriptor) {
    if (assets.has(descriptor.id)) return assets.get(descriptor.id);
    const assetPath = descriptor.path || `grab3d/${descriptor.file}`;
    const url = new URL(`assets/vehicles/${assetPath}`, new URL(BASE, window.location.origin)).href;
    const promise = new Promise((resolve, reject) => {
      const asset = new pc.Asset(`district-vehicle-${descriptor.id}`, 'container', { url });
      app.assets.add(asset);
      asset.once('load', () => resolve(asset));
      asset.once('error', error => reject(new Error(error?.message || String(error || `Failed to load ${descriptor.file}`))));
      app.assets.load(asset);
    });
    assets.set(descriptor.id, promise);
    return promise;
  }

  function tintModel(modelRoot, descriptor, paintName) {
    const tint = PAINT_TINTS[paintName];
    if (!tint) return;
    const paintPattern = /(body_pbr|paint_|KORA.*metallic|Vehicle paint)/i;
    for (const component of modelRoot.findComponents('render') || []) {
      for (const meshInstance of component.meshInstances || []) {
        const baseMaterial = meshInstance.material;
        if (!baseMaterial || !paintPattern.test(baseMaterial.name || '')) continue;
        const key = `${descriptor.id}|${paintName}|${baseMaterial.name}`;
        let variant = materialVariants.get(key);
        if (!variant) {
          variant = baseMaterial.clone();
          variant.diffuse = new pc.Color(tint[0], tint[1], tint[2]);
          variant.update();
          materialVariants.set(key, variant);
        }
        meshInstance.material = variant;
      }
    }
  }

  async function attachVehicleModel(record) {
    const descriptor = DISTRICT_VEHICLE_ASSETS[record.type];
    if (!descriptor) throw new Error(`No GLB manifest entry for district vehicle type ${record.type}`);
    const asset = await loadAsset(descriptor);
    if (destroyed || record.modelReady) return record.modelReady;
    const modelRoot = asset.resource.instantiateRenderEntity();
    modelRoot.name = `district-vehicle-model-${descriptor.id}-${record.id}`;
    modelRoot.setLocalPosition(0, 0, 0);
    modelRoot.setLocalEulerAngles(0, 0, 0);
    modelRoot.setLocalScale(1, 1, 1);
    tintModel(modelRoot, descriptor, record.paint);
    const wheelNodes = descriptor.wheels.map(name => modelRoot.findByName(name)).filter(Boolean);
    if (wheelNodes.length !== descriptor.wheels.length) {
      modelRoot.destroy();
      throw new Error(`${descriptor.id} GLB wheel nodes missing: ${descriptor.wheels.filter(name => !modelRoot.findByName(name)).join(', ')}`);
    }
    record.entity.addChild(modelRoot);
    if (record.proxyRoot) record.proxyRoot.enabled = false;
    record.modelRoot = modelRoot;
    record.assetId = descriptor.id;
    record.wheelNodeNames = descriptor.wheels.slice();
    record.wheelNodes = wheelNodes;
    record.meshInstanceCount = (modelRoot.findComponents('render') || []).reduce((sum, component) => sum + (component.meshInstances?.length || 0), 0);
    if (record.meshInstanceCount < 1) {
      modelRoot.destroy();
      throw new Error(`${descriptor.id} GLB did not instantiate any visible mesh components.`);
    }
    record.wheelBaseEuler = wheelNodes.map(node => node.getLocalEulerAngles().clone());
    record.wheelSpinRadians = 0;
    record.modelReady = true;
    record.modelError = null;
    return true;
  }

  function yieldToRenderFrame() {
    return new Promise(resolve => {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
      else setTimeout(resolve, 0);
    });
  }

  function queueVehicleModel(record) {
    if (!record) return Promise.resolve(false);
    if (record.modelReady) return Promise.resolve(true);
    if (record.modelLoadPromise) return record.modelLoadPromise;
    record.modelLoading = true;
    record.modelLoadPromise = (async () => {
      try {
        await attachVehicleModel(record);
        record.modelError = null;
        return true;
      } catch (error) {
        record.modelError = String(error?.message || error);
        return false;
      } finally {
        record.modelLoading = false;
        record.modelLoadPromise = null;
        const fleet = fleets[record.district];
        if (fleet) {
          fleet.modelsReady = fleet.records.filter(item => item.modelReady).length;
          const loading = fleet.records.some(item => item.modelLoading);
          fleet.assetState = loading ? 'loading' : fleet.modelsReady > 0 ? 'partial' : 'error';
        }
      }
    })();
    return record.modelLoadPromise;
  }

  function streamNearbyFleetAssets(fleet, playerPosition) {
    const nearby = fleet.records.map(record => {
      const p = record.entity.getPosition();
      return { record, distance: Math.hypot(playerPosition[0] - p.x, playerPosition[2] - p.z) };
    }).sort((a, b) => a.distance - b.distance);
    const selected = [];
    const typeCounts = new Map();
    for (const item of nearby) {
      const type = item.record.type;
      const profile = DISTRICT_VEHICLE_PROFILES[type];
      const limit = type === 'kora-a9-gt' ? 1 : profile?.car ? maxDetailedPerCarType : 1;
      const count = typeCounts.get(type) || 0;
      if (count >= limit) continue;
      typeCounts.set(type, count + 1);
      selected.push(item.record);
      if (selected.length >= maxDetailedModels) break;
    }
    const keepDetailed = new Set(selected);
    for (const record of fleet.records) {
      if (record.modelReady && !keepDetailed.has(record) && !record.playerControlled) {
        record.modelRoot?.destroy?.();
        record.modelRoot = null;
        record.modelReady = false;
        record.assetId = null;
        record.wheelNodeNames = [];
        record.wheelNodes = [];
        record.wheelBaseEuler = [];
        record.meshInstanceCount = 0;
        if (record.proxyRoot) record.proxyRoot.enabled = true;
      }
    }
    for (const record of selected) void queueVehicleModel(record);
    fleet.modelsReady = fleet.records.filter(record => record.modelReady).length;
    const loading = fleet.records.some(record => record.modelLoading);
    fleet.assetState = loading ? 'loading' : fleet.modelsReady > 0 ? 'partial' : 'idle';
  }

  async function ensureFleetAssets(fleet) {
    if (fleet.assetPromise) return fleet.assetPromise;
    fleet.assetState = 'loading';
    fleet.assetPromise = (async () => {
      const results = [];
      for (const record of fleet.records) {
        const ready = await queueVehicleModel(record);
        results.push({ id: record.id, ready, ...(record.modelError ? { error: record.modelError } : {}) });
        await yieldToRenderFrame();
        if (destroyed) break;
      }
      const ready = results.filter(result => result.ready).length;
      fleet.modelsReady = fleet.records.filter(record => record.modelReady).length;
      fleet.assetState = ready === fleet.records.length ? 'ready' : (ready > 0 ? 'partial' : 'error');
      return { state: fleet.assetState, ready, total: fleet.records.length, errors: results.filter(result => !result.ready) };
    })();
    return fleet.assetPromise;
  }

  for (const [district, entries] of Object.entries(DISTRICT_VEHICLE_ROSTERS)) {
    const districtParent = districtRoots[district];
    const spec = districtSpecs[district];
    if (!districtParent || !spec?.center) continue;
    const [cx, cz] = spec.center;
    const routes = (DISTRICT_ROUTES[district]?.(cx, cz) || []).map(makeRoute);
    const root = new pc.Entity(`district-traffic-${district}`);
    districtParent.addChild(root);
    const records = [];
    entries.forEach(([type, paintName], index) => {
      const routeIndex = index % routes.length;
      const route = routes[routeIndex];
      const direction = Math.floor(index / routes.length) % 2 === 0 ? 1 : -1;
      const progress = ((Math.floor(index / routes.length) + 0.5) / Math.ceil(entries.length / routes.length)) * route.length;
      const name = `traffic-${district}-${type}-${index + 1}`;
      const entity = new pc.Entity(name);
      root.addChild(entity);
      entity.tags.add('district-vehicle-traffic');
      entity.tags.add(`vehicle-type-${type}`);
      entity.setPosition(
        route.start[0] + route.ux * progress + route.px * route.lane * direction,
        0,
        route.start[1] + route.uz * progress + route.pz * route.lane * direction
      );
      const yaw = Math.atan2(route.ux * direction, route.uz * direction) * 180 / Math.PI;
      entity.setEulerAngles(0, yaw, 0);
      const record = {
        id: `${district}-${type}-${index + 1}`, district, type, paintName, paint: paintName,
        entity, route, progress, direction,
        speed: DISTRICT_VEHICLE_PROFILES[type].speed * (0.88 + (index % 4) * 0.055),
        updates: 0, playerControlled: false, modelReady: false, modelRoot: null,
        assetId: null, wheelNodeNames: [], wheelNodes: [], wheelBaseEuler: [], wheelSpinRadians: 0, modelError: null,
        modelLoading: false, modelLoadPromise: null, proxyRoot: null
      };
      record.proxyRoot = createTrafficProxy(record);
      records.push(record); all.push(record);
    });
    fleets[district] = { root, records, center: spec.center.slice(), active: false, assetState: 'idle', assetPromise: null, modelsReady: 0 };
  }

  function update(dt, playerPosition = [0, 0, 0], remoteDistrictKey = null) {
    const p = Array.isArray(playerPosition) ? playerPosition : playerPosition?.toArray?.() || [playerPosition?.x || 0, playerPosition?.y || 0, playerPosition?.z || 0];
    const step = Math.min(0.05, Math.max(0, Number(dt) || 0));
    const active = [];
    const fleetDistances = Object.entries(fleets).map(([district, fleet]) => ({
      district,
      distance: Math.hypot(Number(p[0] || 0) - fleet.center[0], Number(p[2] || 0) - fleet.center[1])
    }));
    const selectedFleet = remoteDistrictKey && fleets[remoteDistrictKey]
      ? remoteDistrictKey
      : fleetDistances.filter(item => item.distance <= activeRadius).sort((a, b) => a.distance - b.distance)[0]?.district || null;
    for (const [district, fleet] of Object.entries(fleets)) {
      // Keep exactly one district fleet visible/active at a time. Multiple
      // overlapping radii would multiply draw calls and background simulation.
      const enabled = district === selectedFleet;
      fleet.root.enabled = enabled;
      fleet.active = enabled;
      if (!enabled) continue;
      active.push(district);
      streamNearbyFleetAssets(fleet, p);
      if (step <= 0) continue;
      for (const vehicle of fleet.records) {
        if (vehicle.playerControlled) continue;
        const route = vehicle.route;
        vehicle.progress += vehicle.speed * step * vehicle.direction;
        if (vehicle.progress >= route.length) vehicle.progress -= route.length;
        if (vehicle.progress < 0) vehicle.progress += route.length;
        const progress = vehicle.progress;
        vehicle.entity.setPosition(
          route.start[0] + route.ux * progress + route.px * route.lane * vehicle.direction,
          0,
          route.start[1] + route.uz * progress + route.pz * route.lane * vehicle.direction
        );
        const yaw = Math.atan2(route.ux * vehicle.direction, route.uz * vehicle.direction) * 180 / Math.PI;
        vehicle.entity.setEulerAngles(0, yaw, 0);
        vehicle.updates++;
        if (vehicle.wheelNodes?.length) {
          vehicle.wheelSpinRadians = (vehicle.wheelSpinRadians + vehicle.speed * step * vehicle.direction / 0.34) % (Math.PI * 2);
          const spin = vehicle.wheelSpinRadians * 180 / Math.PI;
          vehicle.wheelNodes.forEach((wheel, index) => {
            const base = vehicle.wheelBaseEuler[index];
            wheel.setLocalEulerAngles(base.x + spin, base.y, base.z);
          });
        }
      }
    }
    return {
      activeDistricts: active,
      activeVehicleCount: active.reduce((sum, key) => sum + fleets[key].records.length, 0),
      activeModelReadyCount: active.reduce((sum, key) => sum + fleets[key].modelsReady, 0)
    };
  }

  function getNearestEnterableVehicle(position, radiusMetres = 6.5) {
    if (!Array.isArray(position) || position.length < 3 || !position.slice(0, 3).every(Number.isFinite)) return null;
    const radius = Math.max(1, Math.min(12, Number(radiusMetres) || 6.5));
    let nearest = null;
    for (const vehicle of all) {
      if (!vehicle.modelReady || vehicle.playerControlled || !fleets[vehicle.district]?.active || !DISTRICT_VEHICLE_PROFILES[vehicle.type]?.car) continue;
      const p = vehicle.entity.getPosition();
      const distance = Math.hypot(position[0] - p.x, position[2] - p.z);
      if (distance <= radius && (!nearest || distance < nearest.distance)) {
        nearest = { record: vehicle, id: vehicle.id, type: vehicle.type, district: vehicle.district,
          paint: vehicle.paint, assetId: vehicle.assetId, wheelCount: vehicle.wheelNodes.length,
          position: [p.x, p.y, p.z], yaw: vehicle.entity.getEulerAngles().y,
          distance: Number(distance.toFixed(2)) };
      }
    }
    return nearest;
  }

  function setPlayerControlled(recordOrId, controlled, position = null, yaw = null) {
    const record = typeof recordOrId === 'string' ? all.find(item => item.id === recordOrId) : recordOrId;
    if (!record || !all.includes(record) || (controlled && !record.modelReady)) return false;
    record.playerControlled = Boolean(controlled);
    if (!controlled && Array.isArray(position) && position.length >= 3 && position.slice(0, 3).every(Number.isFinite)) {
      const route = record.route;
      const direction = record.direction || 1;
      const baseX = position[0] - route.px * route.lane * direction;
      const baseZ = position[2] - route.pz * route.lane * direction;
      let progress = (baseX - route.start[0]) * route.ux + (baseZ - route.start[1]) * route.uz;
      progress = ((progress % route.length) + route.length) % route.length;
      record.progress = progress;
      record.entity.setPosition(position[0], 0, position[2]);
      if (Number.isFinite(yaw)) record.entity.setEulerAngles(0, yaw, 0);
    }
    record.entity.enabled = true;
    return true;
  }

  function getNearbyActivity(position, radiusMetres = 64) {
    if (!Array.isArray(position) || position.length < 3 || !position.slice(0, 3).every(Number.isFinite)) return [];
    const radius = Math.max(1, Math.min(180, Number(radiusMetres) || 64));
    return all.map(vehicle => {
      const p = vehicle.entity.getPosition();
      const distance = Math.hypot(Number(position[0]) - p.x, Number(position[2]) - p.z);
      return distance <= radius ? {
        district: vehicle.district,
        type: vehicle.type,
        paint: vehicle.paint,
        assetId: vehicle.assetId,
        modelReady: vehicle.modelReady,
        position: [p.x, p.y, p.z],
        distance: Number(distance.toFixed(1))
      } : null;
    }).filter(Boolean).sort((a, b) => a.distance - b.distance).slice(0, 12);
  }

  function getState() {
    const byDistrict = {};
    const byType = {};
    for (const [district, fleet] of Object.entries(fleets)) {
      byDistrict[district] = {
        count: fleet.records.length, active: fleet.active, assetState: fleet.assetState,
        modelsReady: fleet.modelsReady, modelTotal: fleet.records.length,
        detailedModelBudget: maxDetailedModels,
        proxyCount: fleet.records.filter(vehicle => Boolean(vehicle.proxyRoot?.enabled)).length,
        types: fleet.records.reduce((out, vehicle) => { out[vehicle.type] = (out[vehicle.type] || 0) + 1; return out; }, {}),
        vehicles: fleet.records.map(vehicle => ({
          id: vehicle.id, type: vehicle.type, paint: vehicle.paint, assetId: vehicle.assetId,
          modelReady: vehicle.modelReady, proxyVisible: Boolean(vehicle.proxyRoot?.enabled), wheelCount: vehicle.wheelNodes?.length || 0, meshInstanceCount: vehicle.meshInstanceCount || 0, wheelSpinRadians: vehicle.wheelSpinRadians || 0,
          modelError: vehicle.modelError, playerControlled: vehicle.playerControlled,
          position: vehicle.entity.getPosition().toArray(), updates: vehicle.updates
        }))
      };
      for (const vehicle of fleet.records) byType[vehicle.type] = (byType[vehicle.type] || 0) + 1;
    }
    const carCount = all.filter(item => DISTRICT_VEHICLE_PROFILES[item.type]?.car).length;
    const activeFleets = Object.values(fleets).filter(fleet => fleet.active);
    return {
      totalVehicles: all.length,
      activeVehicles: all.filter(item => fleets[item.district]?.active).length,
      modelReadyVehicles: all.filter(item => item.modelReady).length,
      detailedModelBudget: maxDetailedModels,
      visibleProxyVehicles: all.filter(item => Boolean(item.proxyRoot?.enabled) && fleets[item.district]?.active).length,
      carCount, carShare: all.length ? Number((carCount / all.length).toFixed(3)) : 0,
      byDistrict, byType,
      assetStreaming: true,
      activeDistrictCount: activeFleets.length,
      activeAssetState: activeFleets.length === 0 ? 'idle' : activeFleets.every(fleet => fleet.assetState === 'ready') ? 'ready' :
        activeFleets.some(fleet => fleet.assetState === 'error' || fleet.assetState === 'partial') ? 'partial' :
          activeFleets.some(fleet => fleet.assetState === 'loading') ? 'loading' : 'idle',
      mobileBudget: lowMemoryDevice ? 'low-memory: one nearby district fleet; lazy GLB loading' : 'one nearby district fleet; lazy GLB loading'
    };
  }

  function ensureDistrictAssets(district) {
    const fleet = fleets[district];
    if (!fleet) return Promise.reject(new Error(`Unknown vehicle district: ${district}`));
    return ensureFleetAssets(fleet);
  }

  function destroy() {
    destroyed = true;
    for (const fleet of Object.values(fleets)) fleet.root.destroy();
    for (const material of materialVariants.values()) material.destroy?.();
    for (const material of proxyMaterials.values()) material.destroy?.();
    proxyGlassMaterial?.destroy?.();
    for (const promise of assets.values()) {
      promise.then(asset => {
        asset.unload?.();
        app.assets.remove(asset);
      }).catch(() => {});
    }
  }

  return {
    update, getNearbyActivity, getNearestEnterableVehicle, setPlayerControlled, getState,
    ensureDistrictAssets,
    ensureVehicleModel: recordOrId => {
      const record = typeof recordOrId === 'string' ? all.find(item => item.id === recordOrId) : recordOrId;
      return queueVehicleModel(record);
    },
    getDistrictState: district => getState().byDistrict[district] || null,
    destroy
  };
}
