import assert from 'node:assert/strict';
import { createWeatherModel, pickNext, WEATHER_CONDITIONS } from '../src/weather-model.js';
import { QUALITY_PROFILES, detectQuality, resolveQuality, suggestDowngrade, createQualityManager } from '../src/quality-profiles.js';
import { migrateSave, createSaveSystem, defaultSave, SAVE_VERSION } from '../src/save-system.js';
import { desiredSpeed, stepSpeed, lightState } from '../src/traffic-behaviour.js';

// --- weather ---
const w = createWeatherModel({ initial: 'clear', auto: false });
w.setCondition('heavyRain');
for (let i = 0; i < 1200; i++) w.update(0.5);
let s = w.getState();
assert.ok(s.rain > 0.8 && s.cloud > 0.9, 'heavy rain reached');
assert.ok(s.wetness > 0.9 && s.puddles > 0.5, 'roads soaked, puddles formed only after saturation');
assert.ok(s.visibility < 0.7, 'rain reduces visibility');
w.setCondition('clear');
for (let i = 0; i < 200; i++) w.update(0.5);
s = w.getState();
assert.ok(s.rain < 0.02 && s.wetness < 0.9 && s.wetness > 0, 'wetness dries slowly, not instantly');
const early = createWeatherModel({ initial: 'clear', auto: false });
early.setCondition('lightRain'); for (let i = 0; i < 40; i++) early.update(0.5);
assert.equal(early.getState().puddles, 0, 'no puddles after a brief drizzle');

const storm = createWeatherModel({ initial: 'thunderstorm', auto: false, seed: 7 });
let thunder = 0, flashes = 0;
for (let i = 0; i < 4000; i++) { const st = storm.update(0.25); if (st.flash > 0.3) flashes++; thunder += storm.drainEvents('thunder').length; }
assert.ok(thunder >= 3 && flashes >= 3, `storm lightning ${flashes} / thunder ${thunder}`);
const dry = createWeatherModel({ initial: 'harmattan', auto: false });
for (let i = 0; i < 400; i++) dry.update(0.5);
assert.ok(dry.getState().haze > 0.9 && dry.getState().dust > 0.9 && dry.getState().rain === 0 && dry.getState().stats.lightning === 0);

const a = createWeatherModel({ seed: 5, changeEverySeconds: 30 }), b = createWeatherModel({ seed: 5, changeEverySeconds: 30 });
const seqA = [], seqB = [];
for (let i = 0; i < 600; i++) { seqA.push(a.update(1).target); seqB.push(b.update(1).target); }
assert.deepEqual(seqA, seqB, 'deterministic with seed');
assert.ok(new Set(seqA).size >= 3, 'automatic weather varies');
for (const name of Object.keys(WEATHER_CONDITIONS)) assert.ok(WEATHER_CONDITIONS[pickNext(name, 0.5)]);
const r = createWeatherModel(); r.restore({ condition: 'nonsense', wetness: 9 });
assert.equal(r.getState().condition, 'clear'); assert.equal(r.getState().wetness, 1);

// --- quality ---
assert.equal(detectQuality({ deviceMemory: 2 }), 'low');
assert.equal(detectQuality({ deviceMemory: 8, cores: 8, mobile: true }), 'medium');
assert.equal(detectQuality({ deviceMemory: 8, cores: 12 }), 'high');
assert.equal(detectQuality({ saveData: true, deviceMemory: 16 }), 'low');
assert.equal(resolveQuality({ requested: 'bogus', stored: 'low' }).id, 'low');
assert.ok(QUALITY_PROFILES.low.farClip < QUALITY_PROFILES.high.farClip && QUALITY_PROFILES.low.rainLayers <= QUALITY_PROFILES.high.rainLayers && !QUALITY_PROFILES.low.shadows);
assert.equal(suggestDowngrade(new Array(120).fill(50), 'high'), 'medium');
assert.equal(suggestDowngrade(new Array(120).fill(16), 'high'), null);
assert.equal(suggestDowngrade(new Array(120).fill(60), 'low'), null);
const mem = new Map(); const store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
let applied = null;
const qm = createQualityManager({ storage: store, detect: { deviceMemory: 8, cores: 8 }, search: '?quality=low', apply: p => { applied = p.id; } });
assert.equal(applied, 'low'); qm.set('high'); assert.equal(mem.get('naija-quality'), 'high');

// --- save ---
const v1 = migrateSave({ version: 1, timeHours: 27.5, player: { position: [1, 2, 3] }, discovered: ['a', 5, 'a'], wanted: 99 });
assert.equal(v1.version, SAVE_VERSION); assert.equal(v1.time.hours, 3.5); assert.deepEqual(v1.discovered, ['a']); assert.equal(v1.wanted, 5);
assert.deepEqual(migrateSave('garbage'), defaultSave());
assert.equal(migrateSave({ player: { position: [1, 'x', 3] } }).player.position, null);
const ss = createSaveSystem({ storage: store, now: () => 123 });
ss.save({ player: { position: [4, 0, 5], yaw: 1 }, weather: { condition: 'lightRain', wetness: 0.5 }, scannedCameras: ['cam-1'] });
const back = ss.load();
assert.equal(back.savedAt, 123); assert.equal(back.weather.condition, 'lightRain'); assert.deepEqual(back.scannedCameras, ['cam-1']);
mem.set('naija-city-save', '{broken'); assert.deepEqual(ss.load(), defaultSave());

// --- traffic behaviour + lights ---
assert.equal(desiredSpeed({ cruise: 8 }), 8);
assert.ok(desiredSpeed({ cruise: 8, gapAhead: 7, aheadSpeed: 3 }) < 1, 'closes up -> nearly stops');
assert.ok(desiredSpeed({ cruise: 8, pedestrianGap: 5 }) < 1, 'stops for pedestrian ahead');
assert.ok(desiredSpeed({ cruise: 8, yieldToEmergency: true }) < 3, 'yields to emergency vehicle');
assert.ok(desiredSpeed({ cruise: 8, rain: 1 }) < 8, 'slower in rain');
assert.ok(desiredSpeed({ cruise: 8, redStopGap: 4 }) < 1, 'stops at red');
assert.equal(stepSpeed(8, 0, 0.5), 4.25, 'brakes harder than it accelerates');
assert.ok(stepSpeed(0, 8, 0.5) < 2);
assert.ok(lightState({ speed: 8, night: 0.8 }).head && !lightState({ speed: 8, night: 0 }).head);
assert.ok(lightState({ speed: 5, acceleration: -3 }).brake);
assert.ok(lightState({ speed: 5, rain: 0.8 }).head, 'headlights in heavy rain');
assert.ok(lightState({ speed: 3, steer: 0.6, time: 0 }).indicatorLeft && lightState({ speed: 3, steer: -0.6, time: 0 }).indicatorRight);
assert.ok(lightState({ reversing: true, speed: 1 }).reverse);
console.log('weather-quality-save: ok');
