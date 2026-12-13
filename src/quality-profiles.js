/** Low / Medium / High quality profiles. Pure data + detection so it is testable. */
export const QUALITY_PROFILES = Object.freeze({
  low: Object.freeze({
    id: 'low', pixelRatio: 1, shadows: false, shadowResolution: 512, farClip: 650, rainLayers: 1, wetRoads: false,
    vfxPool: 12, foliageDensity: 0.45, npcBudget: 0.5, trafficBudget: 0.5, weatherAudio: true, stars: 600
  }),
  medium: Object.freeze({
    id: 'medium', pixelRatio: 1.0, shadows: true, shadowResolution: 1024, farClip: 900, rainLayers: 1, wetRoads: true,
    vfxPool: 18, foliageDensity: 0.75, npcBudget: 0.75, trafficBudget: 0.75, weatherAudio: true, stars: 1200
  }),
  high: Object.freeze({
    id: 'high', pixelRatio: 1.25, shadows: true, shadowResolution: 2048, farClip: 1300, rainLayers: 2, wetRoads: true,
    vfxPool: 24, foliageDensity: 1, npcBudget: 1, trafficBudget: 1, weatherAudio: true, stars: 2000
  })
});

export function detectQuality({ deviceMemory = 0, cores = 0, mobile = false, saveData = false } = {}) {
  if (saveData) return 'low';
  if ((deviceMemory > 0 && deviceMemory <= 4) || (cores > 0 && cores <= 4)) return 'low';
  if (mobile || (deviceMemory > 0 && deviceMemory <= 6) || (cores > 0 && cores <= 6)) return 'medium';
  return 'high';
}

export function resolveQuality({ requested = null, stored = null, detected = 'medium' } = {}) {
  for (const candidate of [requested, stored, detected]) {
    if (candidate && QUALITY_PROFILES[candidate]) return QUALITY_PROFILES[candidate];
  }
  return QUALITY_PROFILES.medium;
}

/** Adaptive step-down: if the 1% worst frames are slow, suggest a lower profile. */
export function suggestDowngrade(frameMsSamples = [], current = 'high') {
  if (frameMsSamples.length < 90) return null;
  const sorted = [...frameMsSamples].sort((a, b) => a - b);
  const avg = frameMsSamples.reduce((a, b) => a + b, 0) / frameMsSamples.length;
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  if (avg > 33 || p95 > 55) return current === 'high' ? 'medium' : current === 'medium' ? 'low' : null;
  return null;
}

export function createQualityManager({ storage = null, detect = {}, search = '', apply = () => {} } = {}) {
  const read = () => { try { return storage?.getItem('naija-quality') || null; } catch { return null; } };
  const write = id => { try { storage?.setItem('naija-quality', id); } catch { /* ignore */ } };
  const params = new URLSearchParams(search);
  let profile = resolveQuality({ requested: params.get('quality'), stored: read(), detected: detectQuality(detect) });
  apply(profile);
  return {
    get: () => profile,
    set(id, persist = true) {
      if (!QUALITY_PROFILES[id]) return false;
      profile = QUALITY_PROFILES[id];
      if (persist) write(id);
      apply(profile);
      return true;
    }
  };
}
