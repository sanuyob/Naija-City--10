import * as pc from 'playcanvas';
import { desiredSpeed, stepSpeed } from './traffic-behaviour.js';
import { attachVehicleLights } from './vehicle-lights.js';

const BASE = import.meta.env?.BASE_URL || '/';

export const DISTRICT_VEHICLE_ROSTERS = {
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
    ['hatchback', 'silver'], ['taxi', 'dark'], ['minibus', 'white'], ['delivery-van', 'white'], ['keke', 'green']
  ],
  victoriaIsland: [
    ['saloon', 'black'], ['saloon', 'silver'], ['suv', 'white'], ['executive', 'navy'], ['taxi', 'yellow'],
    ['hatchback', 'silver'], ['police-car', 'black'], ['city-bus', 'white'], ['delivery-van', 'silver'], ['ambulance', 'white']
  ],
  ekoAtlantic: [
    ['saloon', 'white'], ['saloon', 'silver'], ['kora-a9-gt', 'deep-atlantic'], ['suv', 'black'], ['suv', 'white'],
    ['executive', 'dark'], ['hatchback', 'silver'], ['police-car', 'black'], ['service-van', 'white'], ['pickup', 'silver']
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
  'kora-a9-gt': { id: 'kora-a9-gt', file: 'kora-a9-gt.glb', path: 'assets/vehicles/kora-a9-gt.glb', source: 'project-generated', mobileCompressed: false, wheels: ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'] },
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
  tractor: { id: 'tractor', file: 'tractor.glb', wheels: ['tractor_wheel_fl', 'tractor_wheel_fr', 'tractor_wheel_rl', 'tractor_wheel_rr'] }
};

export const DISTRICT_VEHICLE_PROFILES = {
  'kora-a9-gt': { width: 2.08, length: 5.17, body: 0.83, cabin: 0.78, speed: 11.8, wheels: 4, car: true, hypercar: true },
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
  tractor: { width: 2.38, length: 4.73, body: 1.05, cabin: 1.55, speed: 3.6, wheels: 4, tractor: true }
};

const PAINT_VARIANT_NAMES = Object.freeze([
  'silver', 'white', 'black', 'dark', 'navy', 'blue', 'yellow', 'green', 'red', 'deep-atlantic',
  'pearl-white', 'arctic-silver', 'titanium', 'graphite-grey', 'midnight-indigo', 'cobalt-blue', 'electric-blue',
  'ice-cyan', 'lagoon-turquoise', 'emerald-jade', 'racing-green', 'mint-metallic', 'lime-gold', 'sunburst-yellow',
  'champagne-gold', 'amber-metallic', 'burnt-orange', 'copper-metallic', 'vermilion-red', 'candy-red',
  'crimson', 'ruby', 'burgundy', 'rose-gold', 'blush-pink', 'magenta', 'orchid', 'violet', 'amethyst',
  'royal-purple', 'indigo', 'lavender', 'bronze', 'sandstone', 'desert-beige', 'slate-grey', 'storm-grey',
  'ice-blue', 'aqua-pearl', 'obsidian-black'
]);
const LEGACY_PAINT_TINTS = {
  silver: [0.91, 0.93, 0.95], white: [1, 1, 1], black: [0.25, 0.27, 0.30], dark: [0.40, 0.42, 0.45],
  navy: [0.54, 0.63, 0.83], blue: [0.68, 0.82, 1], yellow: [1, 0.86, 0.48],
  green: [0.68, 0.92, 0.68], red: [1, 0.66, 0.60], 'deep-atlantic': [0.008, 0.055, 0.072]
};
function hslToRgb(hue, saturation, lightness) {
  const h = ((hue % 360) + 360) % 360 / 360;
  const s = Math.max(0, Math.min(1, saturation));
  const l = Math.max(0, Math.min(1, lightness));
  const k = n => (n + h * 12) % 12;
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map(n => {
    const value = l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return Number(value.toFixed(4));
  });
}
const PAINT_TINTS = Object.freeze(Object.fromEntries(PAINT_VARIANT_NAMES.map((name, index) => {
  const saturation = 0.48 + (index % 4) * 0.115;
  const lightness = 0.33 + (index % 5) * 0.075;
  return [name, LEGACY_PAINT_TINTS[name] || hslToRgb(index * 137.507764, saturation, lightness)];
})));
const PAINT_FINISHES = Object.freeze(Object.fromEntries(PAINT_VARIANT_NAMES.map((name, index) => [name, {
  metalness: [0.32, 0.48, 0.64, 0.78, 0.9][index % 5],
  shininess: [38, 52, 68, 86, 104][index % 5]
}])));
export const VEHICLE_PAINT_VARIANTS = Object.freeze(Object.fromEntries(
  Object.keys(DISTRICT_VEHICLE_PROFILES).map(type => [type, PAINT_VARIANT_NAMES])
));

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
  let destroyed = false;
  const environment = { night: 0, rain: 0, time: 0, obstacles: [], emergency: [] };
  const LIGHT_RADIUS = 90;

  function loadAsset(descriptor) {
    if (assets.has(descriptor.id)) return assets.get(descriptor.id);
    const assetPath = descriptor.path || `assets/vehicles/grab3d/${descriptor.file}`;
    const url = new URL(assetPath, new URL(BASE, window.location.origin)).href;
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
    const paintPattern = /(body_pbr|paint_)/i;
    for (const component of modelRoot.findComponents('render') || []) {
      for (const meshInstance of component.meshInstances || []) {
        const baseMaterial = meshInstance.material;
        if (!baseMaterial) continue;
        const isKoraBody = descriptor.id === 'kora-a9-gt' && /KORA A9 GT.*metallic/i.test(baseMaterial.name || '');
        if (!paintPattern.test(baseMaterial.name || '') && !isKoraBody) continue;
        const key = `${descriptor.id}|${paintName}|${baseMaterial.name}`;
        let variant = materialVariants.get(key);
        if (!variant) {
          variant = baseMaterial.clone();
          const finish = PAINT_FINISHES[paintName] || { metalness: 0.62, shininess: 58 };
          variant.diffuse = new pc.Color(tint[0], tint[1], tint[2]);
          variant.metalness = finish.metalness;
          variant.shininess = finish.shininess;
          variant.update();
          materialVariants.set(key, variant);
        }
        meshInstance.material = variant;
      }
    }
  }

function attachKoraThrusterEffects(modelRoot) {
  const plumeMaterial = new pc.StandardMaterial();
  plumeMaterial.name = 'KORA A9 GT ion-thruster plume';
  plumeMaterial.diffuse = new pc.Color(0.03, 0.52, 0.88);
  plumeMaterial.emissive = new pc.Color(0.08, 0.76, 1.0);
  plumeMaterial.opacity = 0.82;
  plumeMaterial.blendType = pc.BLEND_ADDITIVE;
  plumeMaterial.useLighting = false;
  plumeMaterial.depthWrite = false;
  plumeMaterial.cull = pc.CULLFACE_NONE;
  plumeMaterial.update();

  const coreMaterial = new pc.StandardMaterial();
  coreMaterial.name = 'KORA A9 GT ion-thruster core';
  coreMaterial.diffuse = new pc.Color(0.28, 0.84, 1.0);
  coreMaterial.emissive = new pc.Color(0.35, 0.9, 1.0);
  coreMaterial.useLighting = false;
  coreMaterial.update();

  for (const side of ['L', 'R']) {
    const anchorName = `THRUSTER_FX_${side}`;
    const anchor = modelRoot.findByName(anchorName);
    if (!anchor) throw new Error(`KORA A9 GT GLB is missing its ${anchorName} effect anchor.`);
    anchor.setLocalPosition(side === 'L' ? -0.62 : 0.62, 0.12, -1.92);

    const plume = new pc.Entity(`KORA_THRUSTER_PLUME_${side}`);
    plume.addComponent('render', { type: 'cone', material: plumeMaterial });
    plume.setLocalPosition(0, -0.34, 0);
    plume.setLocalEulerAngles(180, 0, 0);
    plume.setLocalScale(0.18, 0.78, 0.18);
    plume.render.enabled = false;
    anchor.addChild(plume);

    const core = new pc.Entity(`KORA_THRUSTER_CORE_${side}`);
    core.addComponent('render', { type: 'sphere', material: coreMaterial });
    core.setLocalPosition(0, -0.035, 0);
    core.setLocalScale(0.16, 0.16, 0.16);
    core.render.enabled = false;
    anchor.addChild(core);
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
    if (record.type === 'kora-a9-gt') attachKoraThrusterEffects(modelRoot);
    const wheelNodes = descriptor.wheels.map(name => modelRoot.findByName(name)).filter(Boolean);
    if (wheelNodes.length !== descriptor.wheels.length) {
      modelRoot.destroy();
      throw new Error(`${descriptor.id} GLB wheel nodes missing: ${descriptor.wheels.filter(name => !modelRoot.findByName(name)).join(', ')}`);
    }
    record.entity.addChild(modelRoot);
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

  function ensureFleetAssets(fleet) {
    if (fleet.assetPromise) return fleet.assetPromise;
    fleet.assetState = 'loading';
    fleet.assetPromise = (async () => {
      const results = [];
      // Load/instantiate one vehicle at a time. KTX2 transcoding and scene-node
      // creation can spike on low-memory phones; yielding between vehicles
      // keeps the city interactive while its nearest district streams in.
      for (const record of fleet.records) {
        try {
          await attachVehicleModel(record);
          results.push({ id: record.id, ready: true });
        } catch (error) {
          record.modelError = String(error?.message || error);
          results.push({ id: record.id, ready: false, error: record.modelError });
        }
        await yieldToRenderFrame();
        if (destroyed) break;
      }
      const ready = results.filter(result => result.ready).length;
      fleet.modelsReady = ready;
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
    const districtIndex = Object.keys(DISTRICT_VEHICLE_ROSTERS).indexOf(district);
    entries.forEach(([type, requestedPaint], index) => {
      const typeSeed = [...type].reduce((sum, character) => sum + character.charCodeAt(0), 0);
      const paintIndex = (index * 17 + districtIndex * 11 + typeSeed) % PAINT_VARIANT_NAMES.length;
      const usesCustomPaint = DISTRICT_VEHICLE_PROFILES[type].car && !['taxi', 'police-car'].includes(type);
      const paintName = type === 'kora-a9-gt' ? 'deep-atlantic' : usesCustomPaint ? PAINT_VARIANT_NAMES[paintIndex] : requestedPaint;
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
      fleet.active = enabled;
      if (!enabled) continue;
      active.push(district);
      if (fleet.assetState === 'idle') void ensureFleetAssets(fleet);
      if (step <= 0) continue;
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
