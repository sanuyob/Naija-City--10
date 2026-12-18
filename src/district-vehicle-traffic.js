import * as pc from 'playcanvas';
import { desiredSpeed, stepSpeed } from './traffic-behaviour.js';
import { attachVehicleLights } from './vehicle-lights.js';

const BASE = import.meta.env?.BASE_URL || '/';

const BASE_DISTRICT_VEHICLE_ROSTERS = {
  // These are the two districts where the player currently starts and spends
  // time. Imported vehicles must be present here too, not only in the five
  // remote district slices.
  yaba: [
    ['saloon','silver'], ['hatchback','white'], ['taxi','yellow'], ['danfo','yellow'], ['keke','green'],
    ['okada','red'], ['suv','black'], ['pickup','white'], ['delivery-van','white'], ['minibus','white']
  ],
  ikeja: [
    ['saloon','black'], ['suv','silver'], ['hatchback','blue'], ['taxi','yellow'], ['minibus','white'],
    ['keke','green'], ['okada','blue'], ['pickup','silver'], ['delivery-van','white'], ['city-bus','white']
  ],
  alimosho: [
    ['saloon', 'silver'], ['hatchback', 'white'], ['suv', 'black'], ['taxi', 'yellow'], ['pickup', 'white'],
    ['danfo', 'yellow'], ['minibus', 'white'], ['keke', 'green'], ['okada', 'red'], ['light-truck', 'white']
  ],
  lekki: [
    ['saloon', 'white'], ['saloon', 'silver'], ['suv', 'black'], ['suv', 'blue'], ['executive', 'navy'],
    ['hatchback', 'silver'], ['taxi', 'dark'], ['minibus', 'white'], ['delivery-van', 'white'], ['keke', 'green'],
    ['ekomotion-ev', 'pearl-blue']
  ],
  victoriaIsland: [
    ['saloon', 'black'], ['saloon', 'silver'], ['suv', 'white'], ['executive', 'navy'], ['taxi', 'yellow'],
    ['hatchback', 'silver'], ['police-car', 'black'], ['city-bus', 'white'], ['delivery-van', 'silver'], ['ambulance', 'white'],
    ['ekomotion-ev', 'pearl-white'], ['kora-a9-gt', 'titanium']
  ],
  ekoAtlantic: [
    ['saloon', 'white'], ['saloon', 'silver'], ['saloon', 'navy'], ['suv', 'black'], ['suv', 'white'],
    ['executive', 'dark'], ['hatchback', 'silver'], ['police-car', 'black'], ['service-van', 'white'], ['pickup', 'silver'],
    ['kora-a9-gt', 'teal']
  ],
  ekiti: [
    ['saloon', 'silver'], ['station-wagon', 'green'], ['taxi', 'yellow'], ['pickup', 'white'], ['suv', 'blue'],
    ['minibus', 'white'], ['keke', 'green'], ['okada', 'blue'], ['tractor', 'green'], ['light-truck', 'white']
  ]
};

const DISTRICT_ROUTES = {
  // Yaba follows the existing north/south two-lane street and the four-way
  // junction. Ikeja uses its longer arterial and cross-plaza service road.
  yaba: (x, z) => [
    { start: [x, z - 76], end: [x, z + 58], lane: 2.25 },
    { start: [x - 20, z - 25], end: [x + 20, z - 25], lane: 2.0 }
  ],
  ikeja: (x, z) => [
    { start: [x, z - 112], end: [x, z + 112], lane: 2.55 },
    { start: [x - 86, z + 6], end: [x + 86, z + 6], lane: 2.35 }
  ],
  alimosho: (x, z) => [
    { start: [x - 76, z], end: [x + 76, z], lane: 2.45 },
    { start: [x, z - 61], end: [x, z + 61], lane: 2.25 }
  ],
  lekki: (x, z) => [
    { start: [x - 78, z], end: [x + 78, z], lane: 2.55 },
    { start: [x, z - 62], end: [x, z + 62], lane: 2.2 }
  ],
  victoriaIsland: (x, z) => [
    { start: [x - 78, z], end: [x + 78, z], lane: 2.55 },
    { start: [x, z - 60], end: [x, z + 60], lane: 2.15 }
  ],
  ekoAtlantic: (x, z) => [
    { start: [x - 78, z], end: [x + 78, z], lane: 3.35 },
    { start: [x, z - 62], end: [x, z + 62], lane: 3.25 }
  ],
  ekiti: (x, z) => [
    { start: [x - 78, z + 51], end: [x + 78, z + 26], lane: 1.65 },
    { start: [x - 35, z - 66], end: [x + 43, z + 65], lane: 1.45 }
  ]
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
  tractor: { id: 'tractor', file: 'tractor.glb', wheels: ['tractor_wheel_fl', 'tractor_wheel_fr', 'tractor_wheel_rl', 'tractor_wheel_rr'] },
  'ekomotion-ev': {
    id: 'ekomotion-v1-aerohalo', file: 'ekomotion-v1-aerohalo-rev22.glb', url: 'assets/vehicles/ekomotion-v1-aerohalo-rev22.glb',
    wheels: ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'],
    paintPattern: 'body|paint|car'
  },
  'kora-a9-gt': {
    id: 'kora-a9-gt-premium', file: 'kora-a9-gt.glb', url: 'assets/vehicles/kora-a9-gt.glb',
    wheels: ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'],
    paintPattern: 'titanium|body|paint'
  }
};

export const DISTRICT_VEHICLE_PROFILES = {
  saloon: { width: 1.90, length: 4.67, body: 0.60, cabin: 0.72, speed: 8.5, wheels: 4, car: true },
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
  tractor: { width: 2.38, length: 4.73, body: 1.05, cabin: 1.55, speed: 3.6, wheels: 4, tractor: true },
  'ekomotion-ev': { width: 2.02, length: 5.04, body: .78, cabin: .82, speed: 12.0, wheels: 4, car: true, electric: true },
  'kora-a9-gt': { width: 2.08, length: 5.17, body: .82, cabin: .82, speed: 15.0, wheels: 4, car: true, electric: true, hypercar: true }
};

export const VEHICLE_PAINT_TINTS = {
  silver:[.91,.93,.95], white:[1,1,1], black:[.25,.27,.30], dark:[.40,.42,.45],
  navy:[.24,.31,.52], blue:[.18,.40,.82], yellow:[1,.76,.08], green:[.12,.48,.24], red:[.78,.06,.08],
  pearl:[.94,.90,.78], 'pearl-white':[.97,.95,.88], 'pearl-blue':[.58,.78,.92],
  graphite:[.30,.33,.37], gunmetal:[.25,.29,.34], titanium:[.52,.56,.60],
  champagne:[.76,.64,.42], 'rose-gold':[.78,.40,.34], copper:[.65,.29,.16], bronze:[.48,.28,.12],
  crimson:[.56,.015,.045], scarlet:[.92,.035,.025], burgundy:[.30,.025,.10], coral:[.98,.27,.20],
  orange:[.98,.28,.035], amber:[.95,.49,.04], lemon:[.92,.90,.08], lime:[.42,.72,.05],
  emerald:[.015,.42,.25], forest:[.035,.22,.12], mint:[.32,.79,.61], teal:[.015,.45,.46],
  turquoise:[.02,.68,.68], cyan:[.02,.66,.84], 'ice-blue':[.55,.82,.98], cobalt:[.04,.20,.64],
  sapphire:[.06,.18,.48], indigo:[.18,.15,.48], violet:[.39,.18,.70], purple:[.39,.055,.62],
  magenta:[.78,.02,.48], fuchsia:[.95,.015,.58], 'hot-pink':[.98,.12,.48], blush:[.88,.48,.52],
  sand:[.68,.58,.40], beige:[.78,.69,.53], mocha:[.36,.21,.14], chocolate:[.24,.11,.065],
  cream:[.94,.84,.64], 'satin-black':[.10,.12,.15], slate:[.35,.40,.48], olive:[.36,.38,.10]
};
const PAINT_TINTS = VEHICLE_PAINT_TINTS;

export const VEHICLE_VARIANTS_PER_TYPE = 50;
const PAINT_VARIANT_NAMES = Object.keys(PAINT_TINTS);

function expandVehicleRosters(baseRosters) {
  const expanded = Object.fromEntries(Object.keys(baseRosters).map(district => [district, []]));
  for (const type of Object.keys(DISTRICT_VEHICLE_PROFILES)) {
    const eligibleDistricts = Object.keys(baseRosters)
      .filter(district => baseRosters[district].some(([entryType]) => entryType === type));
    if (!eligibleDistricts.length) continue;
    for (let variant = 0; variant < VEHICLE_VARIANTS_PER_TYPE; variant++) {
      const district = eligibleDistricts[variant % eligibleDistricts.length];
      expanded[district].push([type, PAINT_VARIANT_NAMES[variant]]);
    }
  }
  return expanded;
}

// Exactly 50 city-wide copies per vehicle archetype. Copies share the original
// licensed GLB and receive a unique material tint; district streaming controls
// how many detailed models are resident at once on mobile devices.
export const DISTRICT_VEHICLE_ROSTERS = expandVehicleRosters(BASE_DISTRICT_VEHICLE_ROSTERS);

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
  const maxRenderedModels = lowMemoryDevice ? 18 : 36;
  let destroyed = false;
  const environment = { night: 0, rain: 0, time: 0, obstacles: [], emergency: [] };
  const LIGHT_RADIUS = 90;

  function loadAsset(descriptor) {
    if (assets.has(descriptor.id)) return assets.get(descriptor.id);
    const assetLocation = descriptor.url || `assets/vehicles/grab3d/${descriptor.file}`;
    const url = new URL(assetLocation, new URL(BASE, window.location.origin)).href;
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
    const paintPattern = new RegExp(descriptor.paintPattern || '(body_pbr|paint_)', 'i');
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
    if (record.modelReady) return true;
    if (record.modelLoading) return false;
    record.modelLoading = true;
    let modelRoot = null;
    try {
      const descriptor = DISTRICT_VEHICLE_ASSETS[record.type];
      if (!descriptor) throw new Error(`No GLB manifest entry for district vehicle type ${record.type}`);
      const asset = await loadAsset(descriptor);
      if (destroyed) return false;
      modelRoot = asset.resource.instantiateRenderEntity();
      modelRoot.name = `district-vehicle-model-${descriptor.id}-${record.id}`;
      modelRoot.setLocalPosition(0, 0, 0);
      modelRoot.setLocalEulerAngles(0, 0, 0);
      modelRoot.setLocalScale(1, 1, 1);
      tintModel(modelRoot, descriptor, record.paint);
      const wheelNodes = descriptor.wheels.map(name => modelRoot.findByName(name)).filter(Boolean);
      if (wheelNodes.length !== descriptor.wheels.length) {
        throw new Error(`${descriptor.id} GLB wheel nodes missing: ${descriptor.wheels.filter(name => !modelRoot.findByName(name)).join(', ')}`);
      }
      const meshCount = (modelRoot.findComponents('render') || []).reduce((sum, component) => sum + (component.meshInstances?.length || 0), 0);
      if (meshCount < 1) throw new Error(`${descriptor.id} GLB did not instantiate any visible mesh components.`);
      record.entity.addChild(modelRoot);
      record.modelRoot = modelRoot;
      record.assetId = descriptor.id;
      record.wheelNodeNames = descriptor.wheels.slice();
      record.wheelNodes = wheelNodes;
      record.meshInstanceCount = meshCount;
      record.wheelBaseEuler = wheelNodes.map(node => node.getLocalEulerAngles().clone());
      record.wheelSpinRadians = 0;
      record.modelReady = true;
      record.modelError = null;
      return true;
    } catch (error) {
      modelRoot?.destroy?.();
      record.modelError = String(error?.message || error);
      throw error;
    } finally {
      record.modelLoading = false;
    }
  }

  function unloadVehicleModel(record) {
    if (!record?.modelRoot) return false;
    record.modelRoot.destroy();
    record.modelRoot = null;
    record.modelReady = false;
    record.assetId = null;
    record.wheelNodeNames = [];
    record.wheelNodes = [];
    record.wheelBaseEuler = [];
    record.meshInstanceCount = 0;
    record.wheelSpinRadians = 0;
    record.modelLoading = false;
    return true;
  }

  function yieldToRenderFrame() {
    return new Promise(resolve => {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
      else setTimeout(resolve, 0);
    });
  }

  function ensureFleetAssets(fleet, playerPosition = fleet.center) {
    if (fleet.assetPromise) return fleet.assetPromise;
    fleet.assetState = 'loading';
    fleet.assetPromise = (async () => {
      const target = Array.isArray(playerPosition) ? playerPosition : [0, 0, 0];
      const ordered = fleet.records.map(record => {
        const p = record.entity.getPosition();
        return { record, distance: Math.hypot(target[0] - p.x, target[2] - p.z) };
      }).sort((a, b) => a.distance - b.distance);
      const results = [];
      // Keep only a nearby pool of detailed car meshes resident. All 900 city
      // traffic records remain simulated; far-away model clones stream in as
      // the player moves, and old mesh instances are released on mobile.
      for (const item of ordered.slice(0, maxRenderedModels)) {
        try {
          await attachVehicleModel(item.record);
          results.push({ id: item.record.id, ready: item.record.modelReady });
        } catch (error) {
          item.record.modelError = String(error?.message || error);
          results.push({ id: item.record.id, ready: false, error: item.record.modelError });
        }
        await yieldToRenderFrame();
        if (destroyed) break;
      }
      const ready = fleet.records.filter(record => record.modelReady).length;
      fleet.modelsReady = ready;
      fleet.assetState = ready > 0 ? 'ready' : 'error';
      return { state: fleet.assetState, ready, total: fleet.records.length, poolLimit: maxRenderedModels, errors: results.filter(result => !result.ready) };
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
        currentSpeed: DISTRICT_VEHICLE_PROFILES[type].speed * 0.9, lastAcceleration: 0, lights: null, updates: 0, playerControlled: false, modelReady: false, modelRoot: null,
        assetId: null, wheelNodeNames: [], wheelNodes: [], wheelBaseEuler: [], wheelSpinRadians: 0, modelError: null
      };
      entity.tags.add(`vehicle-paint-${paintName}`);
      entity.tags.add(`vehicle-variant-${index + 1}`);
      records.push(record); all.push(record);
    });
    fleets[district] = { root, records, center: spec.center.slice(), active: false, assetState: 'idle', assetPromise: null, modelsReady: 0 };
  }

  function update(dt, playerPosition = [0, 0, 0], remoteDistrictKey = null) {
    const p = Array.isArray(playerPosition) ? playerPosition : playerPosition?.toArray?.() || [playerPosition?.x || 0, playerPosition?.y || 0, playerPosition?.z || 0];
    const step = Math.min(0.05, Math.max(0, Number(dt) || 0));
    const active = [];
    environment.time += step;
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
      if (!enabled) {
        if (fleet.active) {
          for (const record of fleet.records) unloadVehicleModel(record);
          fleet.modelsReady = 0;
          fleet.assetState = 'idle';
          fleet.assetPromise = null;
        }
        fleet.active = false;
        continue;
      }
      fleet.active = true;
      active.push(district);
      if (fleet.assetState === 'idle') void ensureFleetAssets(fleet, p);
      if (step <= 0) continue;
      fleet.modelStreamClock = (fleet.modelStreamClock || 0) - step;
      if (fleet.modelStreamClock <= 0) {
        fleet.modelStreamClock = lowMemoryDevice ? 1.7 : 1.1;
        const nearestPool = fleet.records.map(record => {
          const pos = record.entity.getPosition();
          return { record, distance: Math.hypot(p[0] - pos.x, p[2] - pos.z) };
        }).filter(item => item.distance <= activeRadius * .96)
          .sort((a, b) => a.distance - b.distance).slice(0, maxRenderedModels);
        const desired = new Set(nearestPool.map(item => item.record));
        const ready = fleet.records.filter(record => record.modelReady);
        const farthestUnneeded = ready.filter(record => !desired.has(record))
          .map(record => {
            const pos = record.entity.getPosition();
            return { record, distance: Math.hypot(p[0] - pos.x, p[2] - pos.z) };
          }).sort((a, b) => b.distance - a.distance);
        const missing = nearestPool.find(item => !item.record.modelReady && !item.record.modelLoading && !item.record.modelError);
        if (missing) {
          if (ready.length >= maxRenderedModels && farthestUnneeded.length) {
            unloadVehicleModel(farthestUnneeded[0].record);
            fleet.modelsReady = Math.max(0, fleet.modelsReady - 1);
          }
          if (fleet.records.filter(record => record.modelReady || record.modelLoading).length < maxRenderedModels) {
            void attachVehicleModel(missing.record).then(() => {
              fleet.modelsReady = fleet.records.filter(record => record.modelReady).length;
            }).catch(error => {
              missing.record.modelError = String(error?.message || error);
            });
          }
        }
      }
      for (const vehicle of fleet.records) {
        if (vehicle.playerControlled) continue;
        const route = vehicle.route;
        const pos = vehicle.entity.getPosition();
        const fx = route.ux * vehicle.direction, fz = route.uz * vehicle.direction;
        let gapAhead = Infinity, aheadSpeed = vehicle.speed;
        for (const other of fleet.records) {
          if (other === vehicle || other.route !== route || other.direction !== vehicle.direction) continue;
          let delta = (other.progress - vehicle.progress) * vehicle.direction;
          if (delta < 0) delta += route.length;
          if (delta < gapAhead) { gapAhead = delta; aheadSpeed = other.currentSpeed; }
        }
        gapAhead -= 4.5; // roughly one vehicle length
        let pedestrianGap = Infinity;
        for (const o of environment.obstacles) {
          const dx = o[0] - pos.x, dz = o[1] - pos.z, along = dx * fx + dz * fz, lateral = Math.abs(dx * fz - dz * fx);
          if (along > 0 && lateral < 2.2 && along < pedestrianGap) pedestrianGap = along;
        }
        let yieldToEmergency = false;
        for (const e of environment.emergency) if (Math.hypot(e[0] - pos.x, e[1] - pos.z) < 45) { yieldToEmergency = true; break; }
        const wanted = desiredSpeed({ cruise: vehicle.speed, gapAhead, aheadSpeed, pedestrianGap, yieldToEmergency, rain: environment.rain, night: environment.night });
        const before = vehicle.currentSpeed;
        vehicle.currentSpeed = stepSpeed(before, wanted, step);
        vehicle.lastAcceleration = (vehicle.currentSpeed - before) / step;
        vehicle.progress += vehicle.currentSpeed * step * vehicle.direction;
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
        const nearDist = Math.hypot(p[0] - pos.x, p[2] - pos.z);
        if (nearDist < LIGHT_RADIUS && vehicle.modelReady) {
          if (!vehicle.lights) { const prof = DISTRICT_VEHICLE_PROFILES[vehicle.type]; vehicle.lights = attachVehicleLights({ app, entity: vehicle.entity, width: prof.width, length: prof.length, height: prof.body }); }
          vehicle.lights.setEnabled(true);
          vehicle.lights.apply({ speed: vehicle.currentSpeed, acceleration: vehicle.lastAcceleration, night: environment.night, rain: environment.rain, time: environment.time });
        } else vehicle.lights?.setEnabled(false);
        if (vehicle.wheelNodes?.length) {
          vehicle.wheelSpinRadians = (vehicle.wheelSpinRadians + vehicle.currentSpeed * step * vehicle.direction / 0.34) % (Math.PI * 2);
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
        types: fleet.records.reduce((out, vehicle) => { out[vehicle.type] = (out[vehicle.type] || 0) + 1; return out; }, {}),
        vehicles: fleet.records.map(vehicle => ({
          id: vehicle.id, type: vehicle.type, paint: vehicle.paint, assetId: vehicle.assetId,
          modelReady: vehicle.modelReady, wheelCount: vehicle.wheelNodes?.length || 0, meshInstanceCount: vehicle.meshInstanceCount || 0, wheelSpinRadians: vehicle.wheelSpinRadians || 0,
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
    for (const promise of assets.values()) {
      promise.then(asset => {
        asset.unload?.();
        app.assets.remove(asset);
      }).catch(() => {});
    }
  }

  return {
    setEnvironment(next = {}) { if (next.night !== undefined) environment.night = +next.night || 0; if (next.rain !== undefined) environment.rain = +next.rain || 0; if (Array.isArray(next.obstacles)) environment.obstacles = next.obstacles; if (Array.isArray(next.emergency)) environment.emergency = next.emergency; },
    getLightStats: () => { let withLights = 0, headOn = 0; for (const v of all) if (v.lights) { withLights++; if (v.lights.lenses.headL.render.meshInstances[0].material.name === 'VL_HeadOn') headOn++; } return { vehicles: all.length, withLights, headOn }; },
    update, getNearbyActivity, getNearestEnterableVehicle, setPlayerControlled, getState,
    ensureDistrictAssets, getDistrictState: district => getState().byDistrict[district] || null,
    destroy
  };
}
