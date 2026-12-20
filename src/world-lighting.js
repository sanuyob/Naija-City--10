import * as pc from 'playcanvas';
import { createDayCycle, moonElevation, nightFactor } from './day-cycle.js';
import { createStarField } from './night-sky.js';

function makeCloudMesh(device) {
  const positions = [], normals = [], indices = [], segments = 10;
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI * 0.2, radius = 390 + (i % 3) * 35;
    const nx = Math.cos(angle), nz = Math.sin(angle), tx = -nz, tz = nx;
    for (let j = 0; j < 3; j++) {
      const offset = (j - 1) * 27, cx = nx * radius + tx * offset, cz = nz * radius + tz * offset;
      const cy = j === 1 ? 0 : (j === 0 ? 4 : -3), rx = j === 1 ? 54 : 40, ry = j === 1 ? 15 : 12;
      const base = positions.length / 3;
      positions.push(cx, cy, cz); normals.push(-nx, 0, -nz);
      for (let s = 0; s < segments; s++) {
        const a = s * Math.PI * 2 / segments, ca = Math.cos(a), sa = Math.sin(a);
        positions.push(cx + tx * ca * rx, cy + sa * ry, cz + tz * ca * rx);
        normals.push(-nx, 0, -nz);
      }
      for (let s = 0; s < segments; s++) indices.push(base, base + 1 + s, base + 1 + ((s + 1) % segments));
    }
  }
  const mesh = new pc.Mesh(device);
  mesh.setPositions(new Float32Array(positions));
  mesh.setNormals(new Float32Array(normals));
  mesh.setIndices(new Uint16Array(indices));
  mesh.update();
  return { mesh, puffCount: 30, triangleCount: indices.length / 3 };
}

const DAY_PROFILE = [
  [0,0.12,0.42,0.48,0.72,0.38,0.41,0.52,0.075,0.095,0.18,0.25],
  [6,0.32,1.00,0.48,0.25,0.30,0.28,0.32,0.78,0.38,0.25,0.55],
  [9.25,1.35,1.00,0.96,0.90,0.50,0.52,0.56,0.46,0.65,0.84,0.72],
  [12,1.42,1.00,0.98,0.94,0.49,0.52,0.57,0.39,0.61,0.85,0.72],
  [18,0.48,1.00,0.52,0.29,0.30,0.26,0.28,0.91,0.47,0.29,0.58],
  [20,0.12,0.42,0.48,0.72,0.38,0.41,0.52,0.075,0.095,0.18,0.25],
];

function sampleProfile(hours) {
  const h = ((hours % 24) + 24) % 24;
  let i = 1;
  while (i < DAY_PROFILE.length - 1 && DAY_PROFILE[i][0] < h) i++;
  const a = DAY_PROFILE[i - 1], b = DAY_PROFILE[i];
  const t = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0])));
  const v = n => a[n] + (b[n] - a[n]) * t;
  return {
    intensity: v(1),
    sun: [v(2), v(3), v(4)],
    ambient: [v(5), v(6), v(7)],
    sky: [v(8), v(9), v(10)],
    cloudOpacity: v(11)
  };
}

function sunElevation(hours) {
  if (hours < 6) return -10;
  if (hours <= 9.25) return 42 * ((hours - 6) / 3.25);
  if (hours <= 12) return 42 + 23 * ((hours - 9.25) / 2.75);
  if (hours <= 18) return 65 * ((18 - hours) / 6);
  if (hours <= 20) return -10 * ((hours - 18) / 2);
  return -10;
}

/**
 * Mobile-first daylight and atmosphere.
 * Daylight at 09:15 retains the approved sun, ambient fill, exposure and shadows.
 * Clouds use one merged mesh (one extra draw call), with no shadow pass.
 * Night fill is lifted slightly so unlit streets remain readable without adding light sources.
 */
export function createWorldLighting({ app, camera, sun, lowMemoryDevice = false, daySeconds, nightSeconds }) {
  const cycle = createDayCycle({ daySeconds, nightSeconds });
  const stars = createStarField({ app, count: lowMemoryDevice ? 180 : 420 });
  sun.setEulerAngles(48, 28, 0);
  sun.light.isStatic = false;
  sun.light.color = new pc.Color(1.0, 0.96, 0.90);
  sun.light.intensity = 1.35;
  sun.light.castShadows = true;
  // Higher-resolution cascaded shadows keep the player, street furniture and
  // nearby building façades grounded instead of using one smeared shadow map.
  sun.light.shadowResolution = lowMemoryDevice ? 512 : 2048;
  sun.light.shadowDistance = lowMemoryDevice ? 42 : 112;
  sun.light.numCascades = lowMemoryDevice ? 1 : 3;
  sun.light.cascadeDistribution = lowMemoryDevice ? 0.45 : 0.72;
  sun.light.shadowIntensity = 0.78;

  const ambient = new pc.Color(0.38, 0.42, 0.48);
  app.scene.ambientLight = ambient;
  app.scene.exposure = 1.0;
  // One scene-wide linear fog pass: no extra geometry, lights or post-processing.
  app.scene.fog.type = pc.FOG_LINEAR;
  app.scene.fog.start = lowMemoryDevice ? 235 : 285;
  app.scene.fog.end = lowMemoryDevice ? 610 : 790;
  app.scene.fog.color = new pc.Color(0.46, 0.65, 0.84);
  camera.camera.clearColor = new pc.Color(0.46, 0.65, 0.84);

  // A 1K Poly Haven CC0 outdoor HDRI supplies directional ambient and PBR
  // reflections. The existing sky gradient, visible sun/moon and cloud layer
  // remain the background, so the city is not replaced by a countryside plate.
  const previousEnvAtlas = app.scene.envAtlas || null;
  const previousSkyboxIntensity = app.scene.skyboxIntensity;
  const environmentState = {
    enabled: true, ready: false, loading: true,
    source: 'Poly Haven · Noon Grass · 1K HDR',
    license: 'CC0 1.0 Universal',
    file: 'assets/environment/noon_grass_1k.hdr',
    atlasSize: lowMemoryDevice ? 256 : 512,
    lastError: null
  };
  let environmentAsset = null;
  let environmentLightingSource = null;
  let environmentAtlas = null;
  let environmentDestroyed = false;
  const environmentBase = import.meta.env?.BASE_URL || '/';
  const environmentUrl = new URL('assets/environment/noon_grass_1k.hdr', new URL(environmentBase, window.location.origin)).href;
  const nextRenderFrame = () => new Promise(resolve => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 0);
  });

  async function loadEnvironmentLighting() {
    const asset = new pc.Asset('naija-city-polyhaven-noon-grass-1k', 'texture', { url: environmentUrl });
    environmentAsset = asset;
    app.assets.add(asset);
    try {
      await new Promise((resolve, reject) => {
        asset.once('load', resolve);
        asset.once('error', error => reject(new Error(error?.message || String(error || 'HDR environment failed to load'))));
        app.assets.load(asset);
      });
      if (environmentDestroyed) return false;
      if (!asset.resource) throw new Error('Poly Haven HDR image did not decode into a PlayCanvas texture.');
      await nextRenderFrame();
      environmentLightingSource = pc.EnvLighting.generateLightingSource(asset.resource, {
        size: lowMemoryDevice ? 32 : 64
      });
      if (environmentDestroyed) throw new Error('World lighting was disposed while generating the HDR lighting source.');
      await nextRenderFrame();
      environmentAtlas = pc.EnvLighting.generateAtlas(environmentLightingSource, {
        size: environmentState.atlasSize,
        numReflectionSamples: lowMemoryDevice ? 128 : 256,
        numAmbientSamples: lowMemoryDevice ? 256 : 512
      });
      if (environmentDestroyed) { environmentAtlas.destroy(); environmentAtlas = null; throw new Error('World lighting was disposed while generating the environment atlas.'); }
      environmentLightingSource.destroy();
      environmentLightingSource = null;
      app.scene.envAtlas = environmentAtlas;
      app.scene.skyboxIntensity = lowMemoryDevice ? 0.48 : 0.78;
      environmentState.ready = true;
      environmentState.loading = false;
      environmentState.lastError = null;
      asset.unload();
      app.assets.remove(asset);
      environmentAsset = null;
      return true;
    } catch (error) {
      environmentState.loading = false;
      environmentState.lastError = error.message;
      if (environmentLightingSource) {
        environmentLightingSource.destroy();
        environmentLightingSource = null;
      }
      try { asset.unload(); } catch {}
      try { app.assets.remove(asset); } catch {}
      environmentAsset = null;
      if (!environmentDestroyed) console.warn('Naija City HDR environment lighting unavailable; using ambient colour fallback:', error);
      return false;
    }
  }
  void loadEnvironmentLighting();

  const cloudData = makeCloudMesh(app.graphicsDevice);
  const cloudMaterial = new pc.StandardMaterial();
  cloudMaterial.name = 'NaijaCity_LowCost_CloudLayer';
  cloudMaterial.diffuse = new pc.Color(0.92, 0.95, 0.99);
  cloudMaterial.emissive = new pc.Color(0.10, 0.11, 0.13);
  cloudMaterial.opacity = 0.72;
  cloudMaterial.blendType = pc.BLEND_NORMAL;
  cloudMaterial.depthWrite = false;
  cloudMaterial.cull = pc.CULLFACE_NONE;
  cloudMaterial.update();

  const cloudInstance = new pc.MeshInstance(cloudData.mesh, cloudMaterial);
  cloudInstance.castShadow = false;
  cloudInstance.receiveShadow = false;
  const cloudEntity = new pc.Entity('naija-city-single-batch-cloud-layer');
  cloudEntity.addComponent('render', { meshInstances: [cloudInstance] });
  cloudEntity.render.castShadows = false;
  cloudEntity.render.receiveShadows = false;
  app.root.addChild(cloudEntity);

  // A simple emissive celestial disc gives the sky a readable sun/moon while
  // the existing directional light remains the only global light source.
  function createCelestialDisc(name, color, emissiveIntensity, diameter) {
    const material = new pc.StandardMaterial();
    material.name = name + '_Unlit_Emissive';
    material.useLighting = false;
    material.diffuse = new pc.Color(0.02, 0.02, 0.02);
    material.emissive = color;
    material.emissiveIntensity = emissiveIntensity;
    material.cull = pc.CULLFACE_NONE;
    material.update();
    const entity = new pc.Entity(name);
    entity.addComponent('render', { type: 'sphere', material });
    entity.setLocalScale(diameter, diameter, diameter);
    entity.render.castShadows = false;
    entity.render.receiveShadows = false;
    app.root.addChild(entity);
    return { entity, material };
  }
  const sunDisc = createCelestialDisc('naija-city-visible-sun', new pc.Color(1.0, 0.76, 0.40), 2.2, 7.2);
  const moonDisc = createCelestialDisc('naija-city-visible-moon', new pc.Color(0.70, 0.82, 1.0), 1.15, 4.6);
  sunDisc.entity.enabled = true;
  moonDisc.entity.enabled = false;

  // Local fixtures are clustered by district. Only the nearest district's
  // small set of non-shadow-casting omni lights is enabled, and only at night.
  const DISTRICT_CENTERS = {
    yaba: [0, 0], ikeja: [0, 320],
    alimosho: [-5000, -1400], lekki: [250, 270],
    victoriaIsland: [250, 45], ekoAtlantic: [500, 45], ekiti: [-250, 650]
  };
  const FIXTURES = {
    yaba: [
      ['streetlight', -27.45, 6.62, -126], ['streetlight', 27.45, 6.62, -30],
      ['streetlight', -27.45, 6.62, 114], ['interior', 0, 3.2, -82], ['interior', 9, 3.1, -12]
    ],
    ikeja: [
      ['streetlight', -54, 6.42, 300], ['streetlight', 54, 6.42, 364],
      ['streetlight', -89.1, 6.42, 236], ['streetlight', 89.1, 6.42, 428],
      ['interior', -66, 3.2, 330]
    ],
    alimosho: [
      ['streetlight', -5380, 5.92, -1570], ['streetlight', -5040, 5.92, -1240],
      ['streetlight', -2130, 5.9, -580], ['interior', -3028, 2.7, 2070]
    ],
    lekki: [
      ['streetlight', 316, 5.83, 238], ['streetlight', 181, 5.83, 270],
      ['streetlight', 316, 5.83, 320], ['interior', 250, 3.2, 270]
    ],
    victoriaIsland: [
      ['streetlight', 180, 5.7, -4], ['streetlight', 320, 5.7, 96],
      ['streetlight', 250, 5.7, 20], ['interior', 250, 4.0, 45]
    ],
    ekoAtlantic: [
      ['streetlight', 572, 5.83, 10], ['streetlight', 420, 5.83, 106],
      ['streetlight', 580, 5.83, 106], ['interior', 500, 4.0, 45]
    ],
    ekiti: [
      ['streetlight', -312, 5.83, 708], ['streetlight', -170, 5.7, 590],
      ['streetlight', -170, 5.7, 710], ['interior', -250, 3.0, 650]
    ]
  };
  const lightClusters = new Map();
  for (const [district, records] of Object.entries(FIXTURES)) {
    const cluster = new pc.Entity('naija-city-night-light-cluster-' + district);
    cluster.enabled = false;
    app.root.addChild(cluster);
    const fixtures = [];
    for (let index = 0; index < records.length; index++) {
      const [kind, x, y, z] = records[index];
      const fixture = new pc.Entity(`naija-city-${district}-${kind}-light-${index + 1}`);
      fixture.setLocalPosition(x, y, z);
      fixture.addComponent('light', {
        type: 'omni',
        color: kind === 'streetlight' ? new pc.Color(1.0, 0.72, 0.43) : new pc.Color(1.0, 0.78, 0.58),
        intensity: kind === 'streetlight' ? 0.72 : 0.46,
        range: kind === 'streetlight' ? 21 : 14,
        falloffMode: pc.LIGHTFALLOFF_INVERSESQUARED,
        castShadows: false,
        affectDynamic: true,
        affectLightmapped: false
      });
      cluster.addChild(fixture);
      fixtures.push(fixture);
    }
    lightClusters.set(district, { root: cluster, fixtures });
  }

  const importantArchitecture = /residential-house-shell|residential-house-roof|mixed-use-commercial-shell|commercial-roof-parapet|transport-hall-main-shell|transport-hall-roof|bridge-(deck|pier|abutment|girder|support)|streetlight-pole|utility-pole|bus-shelter-roof|shelter-roof/i;
  const detailArchitecture = /roof|tank|canopy|parapet|plinth/i;

  function shouldCastShadow(component) {
    if (component.meshInstances?.some(instance => Boolean(instance.skinInstance))) return true;
    let node = component.entity;
    while (node) {
      const lowerName = String(node.name || '').toLowerCase();
      const tags = node.tags;
      if (lowerName.startsWith('stage08e-')) return true;
      if (tags?.has('stage08a-building') || tags?.has('stage08a-roof') || tags?.has('stage08d-building')) return true;
      if (tags?.has('stage08d-architecture') && detailArchitecture.test(lowerName)) return true;
      if (tags?.has('stage08i-ikeja-district') && importantArchitecture.test(lowerName)) return true;
      if (tags?.has('stage08c-street-detail') && importantArchitecture.test(lowerName)) return true;
      node = node.parent;
    }
    return false;
  }

  const shadowPolicy = {
    fullSceneScans: 0, componentsSeen: 0, castingComponents: 0, receivingComponents: 0,
    registeredEntities: 0, registeredComponents: 0, initialScanMs: 0, lastEntityApplyMs: 0
  };

  // One emissive clone per shared source material, not one clone per window.
  // This prevents hundreds of redundant GPU materials on the low-memory profile.
  const emissiveRecords = new Set();
  const emissiveInstances = new WeakMap();
  const emissiveMaterialCache = new Map();
  let emissiveWindowCount = 0;
  let emissiveLampHeadCount = 0;
  let isNight = false;
  let activeLightingDistrict = null;
  let activeLocalLightCount = 0;

  function stableNameHash(value) {
    let hash = 2166136261;
    const text = String(value || '');
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return hash >>> 0;
  }

  function cacheEmissiveMaterial(meshInstance, kind) {
    const source = meshInstance?.material;
    if (!source || typeof source.clone !== 'function' || emissiveInstances.has(meshInstance)) return;
    let byKind = emissiveMaterialCache.get(source);
    if (!byKind) { byKind = new Map(); emissiveMaterialCache.set(source, byKind); }
    let record = byKind.get(kind);
    if (!record) {
      const clone = source.clone();
      clone.name = (source.name || 'Naija City Material') + (kind === 'window' ? ' · warm interior emission' : ' · LED emission');
      clone.emissive = kind === 'window' ? new pc.Color(0.92, 0.54, 0.23) : new pc.Color(1.0, 0.75, 0.42);
      clone.emissiveIntensity = glow * (kind === 'window' ? 0.95 : 1.4);
      clone.update();
      record = { clone, kind, enabled: isNight, instanceCount: 0 };
      byKind.set(kind, record);
      emissiveRecords.add(record);
    }
    record.instanceCount++;
    emissiveInstances.set(meshInstance, record);
    meshInstance.material = record.clone;
    if (kind === 'window') emissiveWindowCount++;
    else emissiveLampHeadCount++;
  }

  function collectEmissiveMaterials(component) {
    const entityName = String(component.entity?.name || '').toLowerCase();
    for (const instance of component.meshInstances || []) {
      const meshName = String(instance.node?.name || instance.name || '').toLowerCase();
      const combined = entityName + '/' + meshName;
      if (/(window|glazing|shopfront.*glass|glass.*window|window.*glass)/.test(combined)) {
        // Leave some rooms dark for a natural, non-uniform night skyline.
        if (stableNameHash(combined) % 100 < 48) cacheEmissiveMaterial(instance, 'window');
      } else if (/(streetlight-head|solar-streetlight-led-face|streetlight.*led)/.test(combined)) {
        cacheEmissiveMaterial(instance, 'lamp');
      }
    }
  }

  let glow = 0;
  function setNightEmissives(factor) {
    const level = Math.round(factor * 20) / 20;
    const night = level >= 0.5;
    if (glow === level && isNight === night) return;
    glow = level;
    isNight = night;
    for (const record of emissiveRecords.values()) {
      record.clone.emissiveIntensity = level * (record.kind === 'window' ? 0.95 : 1.4);
      record.clone.update();
      record.enabled = night;
    }
  }

  function chooseLightingDistrict(position, remoteDistrictKey = null) {
    if (remoteDistrictKey && FIXTURES[remoteDistrictKey]) return remoteDistrictKey;
    if (!Array.isArray(position)) return activeLightingDistrict || 'yaba';
    return Object.entries(DISTRICT_CENTERS)
      .map(([key, center]) => ({ key, distance: Math.hypot(position[0] - center[0], position[2] - center[1]) }))
      .sort((a, b) => a.distance - b.distance)[0]?.key || 'yaba';
  }

  function fadeLocalLights(district) {
    for (const fixture of lightClusters.get(district)?.fixtures || []) {
      const base = fixture.name.includes('streetlight') ? 0.72 : 0.46;
      fixture.light.intensity = base * glow;
    }
  }

  function updateLocalLighting(position, remoteDistrictKey = null) {
    const district = chooseLightingDistrict(position, remoteDistrictKey);
    if (activeLightingDistrict !== district) {
      activeLightingDistrict = district;
      for (const [key, cluster] of lightClusters) cluster.root.enabled = isNight && key === district;
    } else {
      for (const [key, cluster] of lightClusters) {
        const shouldEnable = isNight && key === district;
        if (cluster.root.enabled !== shouldEnable) cluster.root.enabled = shouldEnable;
      }
    }
    if (isNight) fadeLocalLights(district);
    activeLocalLightCount = isNight ? (lightClusters.get(district)?.fixtures.length || 0) : 0;
  }

  function updateCelestialDisc(hours) {
    const cameraPosition = camera.getPosition();
    const azimuth = (28 + (hours - 9.25) * 15) * Math.PI / 180;
    const elevation = sunElevation(hours) * Math.PI / 180;
    const horizontal = Math.cos(elevation);
    const sunDirection = new pc.Vec3(Math.sin(azimuth) * horizontal, Math.sin(elevation), Math.cos(azimuth) * horizontal).normalize();
    const night = nightFactor(hours) >= 0.5;
    const moonHeight = moonElevation(hours) * Math.PI / 180;
    const moonAzimuth = azimuth + Math.PI;
    const moonHorizontal = Math.cos(moonHeight);
    const moonDirection = new pc.Vec3(Math.sin(moonAzimuth) * moonHorizontal, Math.sin(moonHeight), Math.cos(moonAzimuth) * moonHorizontal).normalize();
    sunDisc.entity.setPosition(cameraPosition.x + sunDirection.x * 320, cameraPosition.y + sunDirection.y * 320, cameraPosition.z + sunDirection.z * 320);
    moonDisc.entity.setPosition(cameraPosition.x + moonDirection.x * 300, cameraPosition.y + moonDirection.y * 300, cameraPosition.z + moonDirection.z * 300);
    sunDisc.entity.enabled = !night;
    moonDisc.entity.enabled = night;
  }

  function applyComponents(components) {
    let casting = 0, receiving = 0;
    for (const component of components) {
      const cloudLayer = component.entity?.name === 'naija-city-single-batch-cloud-layer';
      if (!cloudLayer) collectEmissiveMaterials(component);
      const cast = cloudLayer ? false : shouldCastShadow(component);
      const receive = !cloudLayer;
      if (component.castShadows !== cast) component.castShadows = cast;
      if (component.receiveShadows !== receive) component.receiveShadows = receive;
      if (cast) casting++;
      if (receive) receiving++;
    }
    return { casting, receiving, count: components.length };
  }

  let initialScanDone = false;
  function applyInitialShadowPolicy() {
    if (initialScanDone) return { ...shadowPolicy };
    const started = typeof performance !== 'undefined' ? performance.now() : 0;
    const components = app.root.findComponents('render') || [];
    const result = applyComponents(components);
    shadowPolicy.fullSceneScans = 1;
    shadowPolicy.componentsSeen = result.count;
    shadowPolicy.castingComponents = result.casting;
    shadowPolicy.receivingComponents = result.receiving;
    shadowPolicy.initialScanMs = Number(((typeof performance !== 'undefined' ? performance.now() : started) - started).toFixed(2));
    initialScanDone = true;
    return { ...shadowPolicy };
  }

  function applyToEntity(entity) {
    if (!entity) return { casting: 0, receiving: 0, count: 0 };
    const started = typeof performance !== 'undefined' ? performance.now() : 0;
    const components = entity.findComponents?.('render') || [];
    const result = applyComponents(components);
    shadowPolicy.registeredEntities++;
    shadowPolicy.registeredComponents += result.count;
    shadowPolicy.castingComponents += result.casting;
    shadowPolicy.receivingComponents += result.receiving;
    shadowPolicy.lastEntityApplyMs = Number(((typeof performance !== 'undefined' ? performance.now() : started) - started).toFixed(2));
    return result;
  }

  let gameHours = 9.25;
  let lastPlayerPosition = [0, 0, 0];
  let lastRemoteDistrictKey = 'yaba';
  let profileAccumulator = 0;
  let shadowAccumulator = 0;
  let lastSunElevation = 42;

  // Weather modifiers sit on top of the day/night profile so they never fight it.
  const weatherMod = { cloud: 0, rain: 0, haze: 0, flash: 0, dirty: true };
  const baseLook = { intensity: 1, ambient: [0.3, 0.3, 0.3], sky: [0.5, 0.6, 0.7], fogStart: 285, fogEnd: 790, cloudOpacity: 0.7 };
  let qualityShadows = true;
  const tmpAmbient = new pc.Color(), tmpSky = new pc.Color(), tmpSun = new pc.Color();
  let baseSun = [1, 1, 1];

  function applyWeather() {
    const { cloud, rain, haze, flash } = weatherMod;
    const luma = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    const grey = Math.min(0.65, cloud * 0.5 + rain * 0.2), dust = Math.min(0.75, haze * 0.7);
    const mixSky = baseLook.sky.map((value, i) => {
      const l = luma(baseLook.sky), overcast = l * (0.9 + i * 0.02);
      const sand = l * [1.25, 1.0, 0.72][i];
      let out = value + (overcast - value) * grey;
      out += (sand - out) * dust;
      return out * (1 - rain * 0.12) + flash * 0.25;
    });
    sun.light.intensity = baseLook.intensity * (1 - 0.55 * cloud - 0.12 * rain - 0.25 * haze) + flash * 1.1;
    tmpSun.set(baseSun[0], baseSun[1], baseSun[2]);
    sun.light.color = tmpSun;
    const ambientScale = 1 - 0.18 * cloud + flash * 0.9;
    tmpAmbient.set(baseLook.ambient[0] * ambientScale + flash * 0.1, baseLook.ambient[1] * ambientScale + flash * 0.1, baseLook.ambient[2] * ambientScale + flash * 0.12);
    app.scene.ambientLight = tmpAmbient;
    tmpSky.set(mixSky[0], mixSky[1], mixSky[2]);
    camera.camera.clearColor = tmpSky;
    app.scene.fog.color = tmpSky;
    const closing = Math.max(rain * 0.55, haze * 0.7);
    app.scene.fog.start = baseLook.fogStart * (1 - closing * 0.85);
    app.scene.fog.end = baseLook.fogEnd * (1 - closing * 0.62);
    weatherMod.dirty = false;
  }

  function applyProfile() {
    const profile = sampleProfile(gameHours);
    sun.light.intensity = profile.intensity;
    sun.light.color = new pc.Color(...profile.sun);
    app.scene.ambientLight = new pc.Color(...profile.ambient);
    camera.camera.clearColor = new pc.Color(...profile.sky);
    // Match fog to the sky so distant buildings fade naturally into the horizon.
    app.scene.fog.color = new pc.Color(...profile.sky);
    const factor = nightFactor(gameHours), night = factor >= 0.5;
    const blend = (dayValue, nightValue) => dayValue + (nightValue - dayValue) * factor;
    if (environmentState.ready) app.scene.skyboxIntensity = blend(lowMemoryDevice ? 0.42 : 0.58, lowMemoryDevice ? 0.12 : 0.18);
    setNightEmissives(factor);
    updateLocalLighting(lastPlayerPosition, lastRemoteDistrictKey);
    app.scene.fog.start = blend(lowMemoryDevice ? 235 : 285, lowMemoryDevice ? 165 : 205);
    app.scene.fog.end = blend(lowMemoryDevice ? 610 : 790, lowMemoryDevice ? 500 : 650);
    // The existing directional light becomes a soft cool moonlight at night;
    // it remains the only directional light and never casts night shadows.
    sun.light.castShadows = qualityShadows && !night && gameHours >= 6.15 && gameHours <= 18.6;
    baseLook.intensity = profile.intensity;
    baseLook.ambient = profile.ambient.slice(0, 3);
    baseLook.sky = profile.sky.slice(0, 3);
    baseLook.fogStart = app.scene.fog.start;
    baseLook.fogEnd = app.scene.fog.end;
    baseSun = profile.sun.slice(0, 3);
    const nightCloud = 0.18;
    cloudMaterial.opacity = blend(0.72, nightCloud) + (1 - blend(0, 1)) * weatherMod.cloud * 0.25;
    cloudMaterial.update();
    applyWeather();
  }

  function applySunAndShadow() {
    const elevation = sunElevation(gameHours);
    lastSunElevation = elevation;
    const azimuth = 28 + (gameHours - 9.25) * 15;
    sun.setEulerAngles(90 - elevation, azimuth, 0);
    const daylight = gameHours >= 6.15 && gameHours <= 18.6;
    sun.light.castShadows = qualityShadows && daylight;
    sun.light.shadowUpdateMode = daylight ? pc.SHADOWUPDATE_THISFRAME : pc.SHADOWUPDATE_NONE;
  }

  function setTimeHours(hours) {
    gameHours = ((Number(hours) % 24) + 24) % 24;
    applyProfile();
    applySunAndShadow();
    updateCelestialDisc(gameHours);
    stars.update(nightFactor(gameHours), camera.getPosition());
    updateLocalLighting(lastPlayerPosition, lastRemoteDistrictKey);
    shadowAccumulator = 0;
    profileAccumulator = 0;
    return Number(gameHours.toFixed(3));
  }

  applyProfile();
  applySunAndShadow();
  updateCelestialDisc(gameHours);
  updateLocalLighting(lastPlayerPosition, lastRemoteDistrictKey);

  return {
    update(dt, playerPosition = lastPlayerPosition, remoteDistrictKey = lastRemoteDistrictKey) {
      const delta = Math.max(0, Math.min(Number(dt) || 0, 0.1));
      if (Array.isArray(playerPosition)) lastPlayerPosition = playerPosition.slice(0, 3);
      lastRemoteDistrictKey = remoteDistrictKey || null;
      gameHours = cycle.advance(gameHours, delta);
      profileAccumulator += delta;
      shadowAccumulator += delta;

      if (profileAccumulator >= 1) {
        profileAccumulator %= 1;
        applyProfile();
      }
      // Update the directional shadow map only once every two real seconds.
      // At the 24-minute day length this advances the sun by about half a degree.
      if (shadowAccumulator >= 2) {
        shadowAccumulator %= 2;
        applySunAndShadow();
      }

      const cameraPosition = camera.getPosition();
      stars.update(nightFactor(gameHours), cameraPosition);
      cloudEntity.setPosition(cameraPosition.x, 245, cameraPosition.z);
      updateCelestialDisc(gameHours);
      updateLocalLighting(lastPlayerPosition, lastRemoteDistrictKey);
      if (weatherMod.dirty || weatherMod.flash > 0.001) applyWeather();
    },
    setWeather(state = {}) {
      const next = { cloud: +state.cloud || 0, rain: +state.rain || 0, haze: +state.haze || 0, flash: +state.flash || 0 };
      const changed = Math.abs(next.cloud - weatherMod.cloud) > 0.004 || Math.abs(next.rain - weatherMod.rain) > 0.004 || Math.abs(next.haze - weatherMod.haze) > 0.004 || next.flash !== weatherMod.flash;
      Object.assign(weatherMod, next);
      if (changed) weatherMod.dirty = true;
    },
    setQuality(profile = {}) {
      if (typeof profile.shadows === 'boolean') qualityShadows = profile.shadows;
      if (Number.isFinite(Number(profile.shadowResolution)) && Number(profile.shadowResolution) >= 256) {
        sun.light.shadowResolution = Math.max(256, Math.min(4096, Math.round(Number(profile.shadowResolution))));
      }
      applyProfile();
      applySunAndShadow();
      return { shadows: qualityShadows, shadowResolution: sun.light.shadowResolution };
    },
    setTimeHours,
    applyInitialShadowPolicy,
    applyToEntity,
    getState() {
      const profile = sampleProfile(gameHours);
      const hour = Math.floor(gameHours), minute = Math.floor((gameHours - hour) * 60);
      return {
        enabled: true,
        mode: 'low-cost-day-night-cycle',
        daySeconds: cycle.daySeconds,
        nightSeconds: cycle.nightSeconds,
        nightFactor: Number(nightFactor(gameHours).toFixed(3)),
        weather: { cloud: weatherMod.cloud, rain: weatherMod.rain, haze: weatherMod.haze, flash: weatherMod.flash },
        stars: stars.getState(),
        timeHours: Number(gameHours.toFixed(3)),
        timeLabel: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
        sunIntensity: Number(sun.light.intensity.toFixed(3)),
        sunColor: sun.light.color.toArray(),
        ambientLight: app.scene.ambientLight.toArray(),
        exposure: app.scene.exposure,
        sunElevation: Number(lastSunElevation.toFixed(1)),
        shadows: sun.light.castShadows,
        shadowResolution: sun.light.shadowResolution,
        shadowDistance: sun.light.shadowDistance,
        shadowCascades: sun.light.numCascades,
        shadowIntensity: sun.light.shadowIntensity,
        shadowUpdateMode: 'on-demand-every-2-seconds',
        shadowPolicy: { ...shadowPolicy },
        clouds: { enabled: true, drawCalls: 1, puffCount: cloudData.puffCount, triangles: cloudData.triangleCount, nightOpacity: 0.18 },
        fog: { enabled: true, type: 'linear', start: app.scene.fog.start, end: app.scene.fog.end, color: app.scene.fog.color.toArray(), sceneWide: true, extraDrawCalls: 0 },
        celestial: { sunDisc: sunDisc.entity.enabled, moonDisc: moonDisc.entity.enabled, distanceMetres: 320 },
        nightLighting: { enabled: true, method: 'cool directional moonlight + warm district omni lights + emissive windows', extraLights: activeLocalLightCount, activeDistrict: activeLightingDistrict, availableDistricts: Object.keys(FIXTURES), night: isNight, windowMeshesPrepared: emissiveWindowCount, glowingWindows: isNight ? emissiveWindowCount : 0, windowMaterialVariants: [...emissiveRecords].filter(record => record.kind === 'window').length, glowingLampHeads: isNight ? emissiveLampHeadCount : 0, lampMeshesPrepared: emissiveLampHeadCount },
        skySimulation: 'single batched cloud layer + visible sun/moon discs',
        environmentBake: 'runtime 1K equirectangular HDRI converted to a prefiltered scene envAtlas',
        environmentLighting: { ...environmentState, active: app.scene.envAtlas === environmentAtlas && environmentState.ready, intensity: app.scene.skyboxIntensity }

      };
    },
    destroy() {
      environmentDestroyed = true;
      cloudEntity.destroy();
      cloudData.mesh.destroy();
      cloudMaterial.destroy();
      if (environmentLightingSource) environmentLightingSource.destroy();
      if (environmentAsset) {
        try { environmentAsset.unload(); } catch {}
        try { app.assets.remove(environmentAsset); } catch {}
      }
      if (environmentAtlas) environmentAtlas.destroy();
      if (app.scene.envAtlas === environmentAtlas) app.scene.envAtlas = previousEnvAtlas;
      app.scene.skyboxIntensity = previousSkyboxIntensity;
      sunDisc.entity.destroy(); sunDisc.material.destroy();
      moonDisc.entity.destroy(); moonDisc.material.destroy();
      for (const cluster of lightClusters.values()) cluster.root.destroy();
      for (const record of emissiveRecords) record.clone.destroy?.();
      emissiveRecords.clear(); emissiveMaterialCache.clear();
      emissiveRecords.clear();
    }
  };
}
