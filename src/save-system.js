/** Versioned save game with migration and safe defaults. */
export const SAVE_KEY = 'naija-city-save';
export const SAVE_VERSION = 2;

export function defaultSave() {
  return {
    version: SAVE_VERSION, savedAt: 0,
    player: { position: null, yaw: 0 },
    time: { hours: null },
    weather: { condition: 'clear', wetness: 0, puddles: 0 },
    discovered: [], scannedCameras: [],
    missions: { active: null, completed: [], progress: {} },
    wanted: 0, quality: null
  };
}

const finite = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const strings = list => (Array.isArray(list) ? [...new Set(list.filter(x => typeof x === 'string').slice(0, 500))] : []);

/** Accepts any older/partial/corrupt object and returns a valid current save. */
export function migrateSave(raw) {
  const out = defaultSave();
  if (!raw || typeof raw !== 'object') return out;
  const p = raw.player || {};
  if (Array.isArray(p.position) && p.position.length === 3 && p.position.every(v => Number.isFinite(Number(v)))) out.player.position = p.position.map(Number);
  out.player.yaw = finite(p.yaw, 0);
  const hours = raw.time?.hours ?? raw.timeHours;           // v1 stored timeHours at the top level
  out.time.hours = Number.isFinite(Number(hours)) && hours !== null ? ((Number(hours) % 24) + 24) % 24 : null;
  const w = raw.weather || {};
  out.weather = { condition: typeof w.condition === 'string' ? w.condition : 'clear', wetness: Math.min(1, Math.max(0, finite(w.wetness, 0))), puddles: Math.min(1, Math.max(0, finite(w.puddles, 0))) };
  out.discovered = strings(raw.discovered);
  out.scannedCameras = strings(raw.scannedCameras);
  const m = raw.missions || {};
  out.missions = {
    active: typeof m.active === 'string' ? m.active : null,
    completed: strings(m.completed),
    progress: m.progress && typeof m.progress === 'object' ? Object.fromEntries(Object.entries(m.progress).filter(([, v]) => Number.isFinite(Number(v))).map(([k, v]) => [k, Number(v)])) : {}
  };
  out.wanted = Math.min(5, Math.max(0, Math.round(finite(raw.wanted, 0))));
  out.quality = typeof raw.quality === 'string' ? raw.quality : null;
  out.savedAt = finite(raw.savedAt, 0);
  return out;
}

export function createSaveSystem({ storage = null, now = () => Date.now() } = {}) {
  function load() {
    try { const text = storage?.getItem(SAVE_KEY); return migrateSave(text ? JSON.parse(text) : null); } catch { return defaultSave(); }
  }
  function save(data) {
    const clean = migrateSave({ ...data, savedAt: now() });
    try { storage?.setItem(SAVE_KEY, JSON.stringify(clean)); return clean; } catch { return null; }
  }
  function clear() { try { storage?.removeItem(SAVE_KEY); } catch { /* ignore */ } }
  return { load, save, clear };
}
