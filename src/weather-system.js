import * as pc from 'playcanvas';
import { createWeatherModel } from './weather-model.js';

/** Streak texture for the rain sleeves, drawn once on a small canvas. */
function makeRainTexture(app, seed, streaks) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 256);
  let s = seed;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < streaks; i++) {
    const x = rnd() * 128, y = rnd() * 256, len = 24 + rnd() * 44, a = 0.55 + rnd() * 0.45;
    const g = ctx.createLinearGradient(x, y, x - 1.2, y + len);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(235,244,255,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = g; ctx.lineWidth = 2 + rnd() * 1.8;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 1.2, y + len); ctx.stroke();
  }
  const texture = new pc.Texture(app.graphicsDevice, { width: 128, height: 256, format: pc.PIXELFORMAT_RGBA8, mipmaps: false, addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT });
  texture.setSource(canvas);
  return texture;
}

const ROAD_NAME = /road|street|asphalt|junction|carriageway|lane|highway|tarmac/i;

/**
 * Weather rendering + gameplay hooks. The model owns the numbers; this module
 * only translates them into rain, light, fog, road wetness, wind and sound.
 */
export function createWeatherSystem({
  app, camera, worldLighting = null, audioSystem = null, foliage = null, quality = {}, initial = 'clear',
  auto = true, changeEverySeconds = 240, seed = 20501, onThunder = null
} = {}) {
  if (!app || !camera) throw new Error('Weather requires app and camera');
  const model = createWeatherModel({ initial, auto, changeEverySeconds, seed });
  const settings = { rainLayers: 2, wetRoads: true, ...quality };
  const sleeves = [];
  let rainScroll = 0, wetApplied = -1, scanTimer = 0, destroyed = false, lastState = model.getState();
  const roadMaterials = new Map();
  const stats = { roadMaterials: 0, rainDrawCalls: 0, thunderPlayed: 0, wetUpdates: 0 };

  function buildSleeves() {
    const defs = [
      { radius: 5.5, height: 12, tiling: [2.4, 1.3], speed: 2.4, seed: 11, streaks: 120 },
      { radius: 13, height: 20, tiling: [4, 1.0], speed: 1.7, seed: 29, streaks: 170 }
    ].slice(0, Math.max(0, Math.min(2, settings.rainLayers)));
    for (const def of defs) {
      const material = new pc.StandardMaterial();
      material.name = 'NaijaCity_RainSleeve';
      const tex = makeRainTexture(app, def.seed, def.streaks);
      material.useLighting = false;
      material.diffuse = new pc.Color(0, 0, 0);
      material.emissive = new pc.Color(0.82, 0.88, 0.95);
      material.emissiveMap = tex;
      material.opacityMap = tex;
      material.opacityMapChannel = 'a';
      for (const prefix of ['emissive', 'opacity']) {
        material[prefix + 'MapTiling'] = new pc.Vec2(def.tiling[0], def.tiling[1]);
        material[prefix + 'MapOffset'] = new pc.Vec2(0, 0);
      }
      material.opacity = 0;
      material.blendType = pc.BLEND_NORMAL;
      material.depthWrite = false;
      material.cull = pc.CULLFACE_NONE;
      material.update();
      const entity = new pc.Entity('weather-rain-sleeve');
      entity.addComponent('render', { type: 'cylinder', material, castShadows: false, receiveShadows: false });
      entity.setLocalScale(def.radius * 2, def.height, def.radius * 2);
      entity.enabled = false;
      app.root.addChild(entity);
      sleeves.push({ entity, material, def });
    }
    stats.rainDrawCalls = sleeves.length;
  }
  buildSleeves();

  /** Find road materials in the live scene; run periodically as districts stream in. */
  function scanRoads() {
    if (!settings.wetRoads) return;
    const renders = app.root.findComponents('render');
    for (const render of renders) {
      const name = render.entity?.name || '';
      if (!ROAD_NAME.test(name)) continue;
      for (const instance of render.meshInstances || []) {
        const material = instance.material;
        if (!material || roadMaterials.has(material) || material.name === 'NaijaCity_RainSleeve') continue;
        if (!('gloss' in material) || !material.diffuse) continue;
        roadMaterials.set(material, {
          r: material.diffuse.r, g: material.diffuse.g, b: material.diffuse.b,
          gloss: material.gloss, specR: material.specular?.r ?? 0, useMetalness: !!material.useMetalness,
          metalness: material.metalness
        });
      }
    }
    stats.roadMaterials = roadMaterials.size;
    wetApplied = -1; // force new materials to pick up the current wetness
  }

  function applyWetness(wet, puddles) {
    if (!settings.wetRoads || Math.abs(wet - wetApplied) < 0.02) return;
    wetApplied = wet;
    stats.wetUpdates++;
    const darken = 1 - 0.38 * wet;
    for (const [material, base] of roadMaterials) {
      material.diffuse.set(base.r * darken, base.g * darken, base.b * darken);
      // Wet asphalt is darker and noticeably glossier; puddles push gloss higher still.
      material.gloss = Math.min(0.95, base.gloss + 0.45 * wet + 0.2 * puddles);
      if (material.useMetalness) material.metalness = Math.min(0.35, base.metalness + 0.18 * wet);
      else if (material.specular) { const s = base.specR + 0.22 * wet + 0.12 * puddles; material.specular.set(s, s, s); }
      material.update();
    }
  }

  function update(dt) {
    if (destroyed) return lastState;
    const state = model.update(dt);
    lastState = state;
    const cam = camera.getPosition();
    rainScroll += dt;
    for (const sleeve of sleeves) {
      const on = state.rain > 0.03;
      sleeve.entity.enabled = on;
      if (!on) continue;
      sleeve.entity.setPosition(cam.x, cam.y + 2, cam.z);
      // Wind slants the streaks; heavier rain is denser and faster.
      sleeve.entity.setEulerAngles(state.wind * 9 * Math.sin(rainScroll * 0.3), 0, state.wind * 7);
      const speed = sleeve.def.speed * (0.7 + state.rain * 0.8);
      const offset = -(rainScroll * speed) % 1;
      sleeve.material.emissiveMapOffset.set(rainScroll * 0.02, offset);
      sleeve.material.opacityMapOffset.set(rainScroll * 0.02, offset);
      const target = Math.min(0.95, state.rain * 0.85 + 0.08);
      if (Math.abs(sleeve.material.opacity - target) > 0.01) { sleeve.material.opacity = target; sleeve.material.update(); }
    }
    scanTimer -= dt;
    if (scanTimer <= 0) { scanTimer = roadMaterials.size ? 25 : 4; scanRoads(); }
    applyWetness(state.wetness, state.puddles);
    worldLighting?.setWeather?.(state);
    foliage?.setWind?.(state.gust);
    audioSystem?.setWeatherAudio?.(state);
    for (const event of model.drainEvents('thunder')) {
      stats.thunderPlayed++;
      audioSystem?.playThunder?.(event.distance, event.strength);
      onThunder?.(event);
    }
    return state;
  }

  return {
    update,
    model,
    _sleeves: () => sleeves,
    set: (name, instant = true) => model.setCondition(name, instant),
    setAuto: value => model.setAuto(value),
    setQuality(next = {}) {
      const layersChanged = next.rainLayers !== undefined && next.rainLayers !== settings.rainLayers;
      Object.assign(settings, next);
      if (layersChanged) {
        for (const sleeve of sleeves) { sleeve.entity.destroy(); sleeve.material.destroy(); }
        sleeves.length = 0;
        buildSleeves();
      }
      if (next.wetRoads === false) { wetApplied = -1; for (const [m, b] of roadMaterials) { m.diffuse.set(b.r, b.g, b.b); m.gloss = b.gloss; m.update(); } }
    },
    /** True when a point is sheltered, so pedestrians / audio can behave differently. */
    isRaining: () => lastState.rain > 0.2,
    getState: () => ({ ...lastState, ...stats, rainLayers: sleeves.length, sleeves: sleeves.map(x => ({ enabled: x.entity.enabled, opacity: +x.material.opacity.toFixed(2), y: +x.entity.getPosition().y.toFixed(1) })), wetRoads: settings.wetRoads, mode: 'cylinder-sleeve rain + material wetness + lighting/fog modifiers' }),
    restore: saved => { model.restore(saved); lastState = model.getState(); wetApplied = -1; },
    destroy() {
      destroyed = true;
      for (const sleeve of sleeves) { sleeve.entity.destroy(); sleeve.material.destroy(); }
      sleeves.length = 0;
    }
  };
}
