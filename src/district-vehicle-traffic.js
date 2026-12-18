import * as pc from 'playcanvas';
import { desiredSpeed, stepSpeed } from './traffic-behaviour.js';
import { attachVehicleLights } from './vehicle-lights.js';

const BASE = import.meta.env?.BASE_URL || '/';

// Runtime rosters are generated below: 50 distinct paint variants per vehicle type.
export const DISTRICT_VEHICLE_ROSTERS = {
  yaba: [], ikeja: [], alimosho: [], lekki: [],
  victoriaIsland: [], ekoAtlantic: [], ekiti: []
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
  'ekomotion-ev': { id: 'ekomotion-v1-aerohalo', file: 'ekomotion-v1-aerohalo-rev22.glb', folder: 'root', wheels: ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'], paintPattern: '^Paint$|^Paint_Accent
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
  'ekomotion-ev': { width: 2.02, length: 5.04, body: 0.78, cabin: 0.82, speed: 12.0, wheels: 4, car: true, electric: true },
  'kora-a9-gt': { width: 2.08, length: 5.17, body: 0.83, cabin: 0.92, speed: 12.5, wheels: 4, car: true, electric: true, maxSpeedKmh: 700 }
};

function hslToRgb(hue, saturation, lightness) {
  const k = n => (n + hue / 30) % 12;
  const a = saturation * Math.min(lightness, 1 - lightness);
  const f = n => lightness - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}

const SIGNATURE_PAINTS = {
  silver: [0.91, 0.93, 0.95], white: [1, 1, 1], black: [0.25, 0.27, 0.30], dark: [0.40, 0.42, 0.45],
  navy: [0.54, 0.63, 0.83], blue: [0.68, 0.82, 1], yellow: [1, 0.86, 0.48],
  green: [0.68, 0.92, 0.68], red: [1, 0.66, 0.60]
};
const SPECTRUM_PAINTS = Object.fromEntries(Array.from({ length: 41 }, (_, index) => {
  const hue = (index * 360 / 41 + 7) % 360;
  const lightness = [0.38, 0.44, 0.50, 0.56, 0.62][index % 5];
  const name = 'custom-' + String(index + 1).padStart(2, '0');
  return [name, hslToRgb(hue, .82, lightness)];
}));
const PAINT_TINTS = Object.freeze({ ...SIGNATURE_PAINTS, ...SPECTRUM_PAINTS });

// Every road-vehicle model, including the separately driven KORA, has a
// 50-finish catalogue. Geometry is shared and paint materials are cloned
// lazily, rather than loading 50 duplicate meshes for every model on mobile.
export const VEHICLE_PAINT_VARIANTS = Object.freeze(Object.keys(PAINT_TINTS));
export const VEHICLE_PAINT_COLORS = PAINT_TINTS;
export const VEHICLE_PAINT_CATALOG = Object.freeze(Object.fromEntries(
  Object.keys(DISTRICT_VEHICLE_PROFILES).map(type => [type, VEHICLE_PAINT_VARIANTS])
));

// Reuse the existing fifty-colour paint catalogue; its signature colours and
// 41 generated spectrum finishes are frozen after construction.
const FLEET_PAINT_NAMES = VEHICLE_PAINT_VARIANTS;

// Every existing traffic model gets exactly fifty separate game vehicles.
// Distribute each type across all seven districts and rotate through fifty
// distinct paint finishes, without duplicating the underlying GLB files.
const FLEET_DISTRICTS = Object.keys(DISTRICT_VEHICLE_ROSTERS);
Object.keys(DISTRICT_VEHICLE_PROFILES).forEach((type, typeIndex) => {
  for (let variant = 0; variant < 50; variant++) {
    const districtIndex = (variant * 5 + typeIndex * 3) % FLEET_DISTRICTS.length;
    const paintIndex = (variant * 17 + typeIndex * 11) % VEHICLE_PAINT_VARIANTS.length;
    DISTRICT_VEHICLE_ROSTERS[FLEET_DISTRICTS[districtIndex]].push([type, VEHICLE_PAINT_VARIANTS[paintIndex]]);
  }
});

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
    const folder = descriptor.folder === 'root' ? 'assets/vehicles/' : 'assets/vehicles/grab3d/';
    const url = new URL(`${folder}${descriptor.file}`, new URL(BASE, window.location.origin)).href;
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
    const paintPattern = descriptor.paintPattern
      ? new RegExp(descriptor.paintPattern, 'i')
      : /(body_pbr|paint_|kora a9 gt \| deep atlantic titanium metallic)/i;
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

  const maxRenderedModelsPerDistrict = lowMemoryDevice ? 12 : 24;
  const streamRecenterDistance = lowMemoryDevice ? 22 : 34;
  const streamRefreshSeconds = 6;

  function releaseVehicleModel(record) {
    record.lights?.setEnabled(false);
    record.lights = null;
    record.modelRoot?.destroy?.();
    record.modelRoot = null;
    record.wheelNodes = [];
    record.wheelBaseEuler = [];
    record.modelReady = false;
    record.meshInstanceCount = 0;
  }

  function ensureFleetAssets(fleet, playerPosition = [fleet.center[0], 0, fleet.center[1]]) {
    if (fleet.assetPromise) return fleet.assetPromise;
    const [px, , pz] = playerPosition;
    const nearest = fleet.records
      .map(record => ({ record, distance: Math.hypot(record.entity.getPosition().x - px, record.entity.getPosition().z - pz) }))
      .sort((a, b) => a.distance - b.distance);
    const desiredRecords = nearest.slice(0, maxRenderedModelsPerDistrict).map(item => item.record);
    const desired = new Set(desiredRecords);
    fleet.lastStreamCenter = [px, pz];
    fleet.lastStreamAt = environment.time;
    fleet.assetState = 'loading';
    fleet.assetPromise = (async () => {
      // Keep the nearest 12 (low-memory) or 24 (normal) complete GLB models
      // visible. The remaining vehicles retain route, paint and traffic AI data
      // but no per-instance mesh hierarchy, so a 900-car city stays mobile-safe.
      for (const record of fleet.records) {
        if (!desired.has(record) && record.modelReady && !record.playerControlled) releaseVehicleModel(record);
      }
      const errors = [];
      for (const record of desiredRecords) {
        try {
          await attachVehicleModel(record);
        } catch (error) {
          record.modelError = String(error?.message || error);
          errors.push({ id: record.id, error: record.modelError });
        }
        await yieldToRenderFrame();
        if (destroyed) break;
      }
      fleet.modelsReady = fleet.records.filter(record => record.modelReady).length;
      fleet.assetState = errors.length === 0 && fleet.modelsReady >= desiredRecords.length
        ? 'ready' : (fleet.modelsReady > 0 ? 'partial' : 'error');
      return { state: fleet.assetState, ready: fleet.modelsReady, total: fleet.records.length,
        renderedBudget: maxRenderedModelsPerDistrict, errors };
    })().finally(() => { fleet.assetPromise = null; });
    return fleet.assetPromise;
  }

  for (const [district, entries] of Object.entries(DISTRICT_VEHICLE_ROSTERS)) {
    const districtParent = districtRoots[district];
    const spec = districtSpecs[district];
    if (!districtParent || !spec?.center) continue;
    const [cx, cz] = spec.center;
    const baseRoutes = DISTRICT_ROUTES[district]?.(cx, cz) || [];
    const offsets = [-12, -6, 0, 6, 12];
    const routes = baseRoutes.flatMap(route => offsets.map(offset => {
      const dx = route.end[0] - route.start[0];
      const dz = route.end[1] - route.start[1];
      const vertical = Math.abs(dz) > Math.abs(dx);
      return makeRoute({
        ...route,
        start: vertical ? [route.start[0] + offset, route.start[1]] : [route.start[0], route.start[1] + offset],
        end: vertical ? [route.end[0] + offset, route.end[1]] : [route.end[0], route.end[1] + offset]
      });
    }));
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
      records.push(record); all.push(record);
    });
    fleets[district] = { root, records, center: spec.center.slice(), active: false, assetState: 'idle',
      assetPromise: null, modelsReady: 0, lastStreamCenter: null, lastStreamAt: -Infinity };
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
      if (!enabled) {
        // Release distant district mesh instances as the player travels. Keep
        // only a currently borrowed vehicle model until the player exits it.
        if (!fleet.assetPromise && fleet.modelsReady > 0) {
          for (const record of fleet.records) {
            if (record.modelReady && !record.playerControlled) releaseVehicleModel(record);
          }
          fleet.modelsReady = fleet.records.filter(record => record.modelReady).length;
          fleet.assetState = fleet.modelsReady > 0 ? 'partial' : 'idle';
          fleet.lastStreamCenter = null;
          fleet.lastStreamAt = -Infinity;
        }
        continue;
      }
      active.push(district);
      const streamMoved = !fleet.lastStreamCenter ||
        Math.hypot(p[0] - fleet.lastStreamCenter[0], p[2] - fleet.lastStreamCenter[1]) >= streamRecenterDistance;
      const streamExpired = environment.time - fleet.lastStreamAt >= streamRefreshSeconds;
      if (fleet.assetState === 'idle' || streamMoved || streamExpired) void ensureFleetAssets(fleet, p);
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
      paintVariantsPerModel: VEHICLE_PAINT_VARIANTS.length,
      paintVariantModels: Object.keys(VEHICLE_PAINT_CATALOG).length,
      mobileBudget: lowMemoryDevice ? 'one district active; maximum 12 nearby GLB models' : 'one district active; maximum 24 nearby GLB models'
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
 },
  'kora-a9-gt': { id: 'kora-a9-gt', file: 'kora-a9-gt.glb', folder: 'root', wheels: ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'] }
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
  'kora-a9-gt': { width: 2.08, length: 5.17, body: 0.83, cabin: 0.92, speed: 12.5, wheels: 4, car: true, electric: true, maxSpeedKmh: 700 }
};

function hslToRgb(hue, saturation, lightness) {
  const k = n => (n + hue / 30) % 12;
  const a = saturation * Math.min(lightness, 1 - lightness);
  const f = n => lightness - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}

const SIGNATURE_PAINTS = {
  silver: [0.91, 0.93, 0.95], white: [1, 1, 1], black: [0.25, 0.27, 0.30], dark: [0.40, 0.42, 0.45],
  navy: [0.54, 0.63, 0.83], blue: [0.68, 0.82, 1], yellow: [1, 0.86, 0.48],
  green: [0.68, 0.92, 0.68], red: [1, 0.66, 0.60]
};
const SPECTRUM_PAINTS = Object.fromEntries(Array.from({ length: 41 }, (_, index) => {
  const hue = (index * 360 / 41 + 7) % 360;
  const lightness = [0.38, 0.44, 0.50, 0.56, 0.62][index % 5];
  const name = 'custom-' + String(index + 1).padStart(2, '0');
  return [name, hslToRgb(hue, .82, lightness)];
}));
const PAINT_TINTS = Object.freeze({ ...SIGNATURE_PAINTS, ...SPECTRUM_PAINTS });

// Every road-vehicle model, including the separately driven KORA, has a
// 50-finish catalogue. Geometry is shared and paint materials are cloned
// lazily, rather than loading 50 duplicate meshes for every model on mobile.
export const VEHICLE_PAINT_VARIANTS = Object.freeze(Object.keys(PAINT_TINTS));
export const VEHICLE_PAINT_COLORS = PAINT_TINTS;
export const VEHICLE_PAINT_CATALOG = Object.freeze(Object.fromEntries(
  Object.keys(DISTRICT_VEHICLE_PROFILES).map(type => [type, VEHICLE_PAINT_VARIANTS])
));

// Reuse the existing fifty-colour paint catalogue; its signature colours and
// 41 generated spectrum finishes are frozen after construction.
const FLEET_PAINT_NAMES = VEHICLE_PAINT_VARIANTS;

// Every existing traffic model gets exactly fifty separate game vehicles.
// Distribute each type across all seven districts and rotate through fifty
// distinct paint finishes, without duplicating the underlying GLB files.
const FLEET_DISTRICTS = Object.keys(DISTRICT_VEHICLE_ROSTERS);
Object.keys(DISTRICT_VEHICLE_PROFILES).forEach((type, typeIndex) => {
  for (let variant = 0; variant < 50; variant++) {
    const districtIndex = (variant * 5 + typeIndex * 3) % FLEET_DISTRICTS.length;
    const paintIndex = (variant * 17 + typeIndex * 11) % VEHICLE_PAINT_VARIANTS.length;
    DISTRICT_VEHICLE_ROSTERS[FLEET_DISTRICTS[districtIndex]].push([type, VEHICLE_PAINT_VARIANTS[paintIndex]]);
  }
});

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
    const folder = descriptor.folder === 'root' ? 'assets/vehicles/' : 'assets/vehicles/grab3d/';
    const url = new URL(`${folder}${descriptor.file}`, new URL(BASE, window.location.origin)).href;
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
    const paintPattern = /(body_pbr|paint_|kora a9 gt \| deep atlantic titanium metallic)/i;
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

  const maxRenderedModelsPerDistrict = lowMemoryDevice ? 12 : 24;
  const streamRecenterDistance = lowMemoryDevice ? 22 : 34;
  const streamRefreshSeconds = 6;

  function releaseVehicleModel(record) {
    record.lights?.setEnabled(false);
    record.lights = null;
    record.modelRoot?.destroy?.();
    record.modelRoot = null;
    record.wheelNodes = [];
    record.wheelBaseEuler = [];
    record.modelReady = false;
    record.meshInstanceCount = 0;
  }

  function ensureFleetAssets(fleet, playerPosition = [fleet.center[0], 0, fleet.center[1]]) {
    if (fleet.assetPromise) return fleet.assetPromise;
    const [px, , pz] = playerPosition;
    const nearest = fleet.records
      .map(record => ({ record, distance: Math.hypot(record.entity.getPosition().x - px, record.entity.getPosition().z - pz) }))
      .sort((a, b) => a.distance - b.distance);
    const desiredRecords = nearest.slice(0, maxRenderedModelsPerDistrict).map(item => item.record);
    const desired = new Set(desiredRecords);
    fleet.lastStreamCenter = [px, pz];
    fleet.lastStreamAt = environment.time;
    fleet.assetState = 'loading';
    fleet.assetPromise = (async () => {
      // Keep the nearest 12 (low-memory) or 24 (normal) complete GLB models
      // visible. The remaining vehicles retain route, paint and traffic AI data
      // but no per-instance mesh hierarchy, so a 900-car city stays mobile-safe.
      for (const record of fleet.records) {
        if (!desired.has(record) && record.modelReady && !record.playerControlled) releaseVehicleModel(record);
      }
      const errors = [];
      for (const record of desiredRecords) {
        try {
          await attachVehicleModel(record);
        } catch (error) {
          record.modelError = String(error?.message || error);
          errors.push({ id: record.id, error: record.modelError });
        }
        await yieldToRenderFrame();
        if (destroyed) break;
      }
      fleet.modelsReady = fleet.records.filter(record => record.modelReady).length;
      fleet.assetState = errors.length === 0 && fleet.modelsReady >= desiredRecords.length
        ? 'ready' : (fleet.modelsReady > 0 ? 'partial' : 'error');
      return { state: fleet.assetState, ready: fleet.modelsReady, total: fleet.records.length,
        renderedBudget: maxRenderedModelsPerDistrict, errors };
    })().finally(() => { fleet.assetPromise = null; });
    return fleet.assetPromise;
  }

  for (const [district, entries] of Object.entries(DISTRICT_VEHICLE_ROSTERS)) {
    const districtParent = districtRoots[district];
    const spec = districtSpecs[district];
    if (!districtParent || !spec?.center) continue;
    const [cx, cz] = spec.center;
    const baseRoutes = DISTRICT_ROUTES[district]?.(cx, cz) || [];
    const offsets = [-12, -6, 0, 6, 12];
    const routes = baseRoutes.flatMap(route => offsets.map(offset => {
      const dx = route.end[0] - route.start[0];
      const dz = route.end[1] - route.start[1];
      const vertical = Math.abs(dz) > Math.abs(dx);
      return makeRoute({
        ...route,
        start: vertical ? [route.start[0] + offset, route.start[1]] : [route.start[0], route.start[1] + offset],
        end: vertical ? [route.end[0] + offset, route.end[1]] : [route.end[0], route.end[1] + offset]
      });
    }));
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
      records.push(record); all.push(record);
    });
    fleets[district] = { root, records, center: spec.center.slice(), active: false, assetState: 'idle',
      assetPromise: null, modelsReady: 0, lastStreamCenter: null, lastStreamAt: -Infinity };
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
      if (!enabled) {
        // Release distant district mesh instances as the player travels. Keep
        // only a currently borrowed vehicle model until the player exits it.
        if (!fleet.assetPromise && fleet.modelsReady > 0) {
          for (const record of fleet.records) {
            if (record.modelReady && !record.playerControlled) releaseVehicleModel(record);
          }
          fleet.modelsReady = fleet.records.filter(record => record.modelReady).length;
          fleet.assetState = fleet.modelsReady > 0 ? 'partial' : 'idle';
          fleet.lastStreamCenter = null;
          fleet.lastStreamAt = -Infinity;
        }
        continue;
      }
      active.push(district);
      const streamMoved = !fleet.lastStreamCenter ||
        Math.hypot(p[0] - fleet.lastStreamCenter[0], p[2] - fleet.lastStreamCenter[1]) >= streamRecenterDistance;
      const streamExpired = environment.time - fleet.lastStreamAt >= streamRefreshSeconds;
      if (fleet.assetState === 'idle' || streamMoved || streamExpired) void ensureFleetAssets(fleet, p);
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
      paintVariantsPerModel: VEHICLE_PAINT_VARIANTS.length,
      paintVariantModels: Object.keys(VEHICLE_PAINT_CATALOG).length,
      mobileBudget: lowMemoryDevice ? 'one district active; maximum 12 nearby GLB models' : 'one district active; maximum 24 nearby GLB models'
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
