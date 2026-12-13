/** Pure district ambience mix: location, time, weather and nearby activity decide bed levels (0..1). */
export const DISTRICT_AMBIENCE = Object.freeze({
  yaba:      { traffic: 0.55, crowd: 0.6, market: 0.5, generator: 0.35, birds: 0.35, insects: 0.5 },
  ikeja:     { traffic: 0.75, crowd: 0.55, market: 0.3, generator: 0.3, birds: 0.2, insects: 0.3 },
  victoriaIsland: { traffic: 0.65, crowd: 0.4, market: 0.1, generator: 0.15, birds: 0.3, insects: 0.2 },
  ekoAtlantic: { traffic: 0.4, crowd: 0.3, market: 0.05, generator: 0.1, birds: 0.5, insects: 0.4 },
  ekiti:     { traffic: 0.2, crowd: 0.25, market: 0.2, generator: 0.1, birds: 0.8, insects: 0.8 },
  alimosho:  { traffic: 0.5, crowd: 0.55, market: 0.55, generator: 0.5, birds: 0.4, insects: 0.5 },
  default:   { traffic: 0.45, crowd: 0.4, market: 0.25, generator: 0.2, birds: 0.4, insects: 0.4 }
});

const clamp01 = v => Math.max(0, Math.min(1, v));

export function nightness(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 19 || h < 5) return 1;
  if (h >= 18 && h < 19) return h - 18;
  if (h >= 5 && h < 6) return 1 - (h - 5);
  return 0;
}

export function ambienceMix({ district = 'default', hour = 12, rain = 0, wind = 0.3, vehicles = 0, walkers = 0, emergency = false, indoors = false } = {}) {
  const base = DISTRICT_AMBIENCE[district] || DISTRICT_AMBIENCE.default;
  const night = nightness(hour), day = 1 - night;
  const business = hour >= 7 && hour < 20 ? 1 : 0.25;
  const wet = 1 - rain * 0.55;
  const mix = {
    traffic: clamp01(base.traffic * (0.25 + Math.min(1, vehicles / 8) * 0.75) * (0.45 + 0.55 * day) * (1 + rain * 0.25)),
    crowd: clamp01(base.crowd * Math.min(1, walkers / 10) * business * wet),
    market: clamp01(base.market * business * day * wet),
    generator: clamp01(base.generator * (0.35 + 0.65 * night)),   // generators run more at night / power cuts
    birds: clamp01(base.birds * day * wet * (hour >= 5.5 && hour < 9 || hour >= 16 && hour < 19 ? 1 : 0.35)),
    insects: clamp01(base.insects * night * wet),
    wind: clamp01(wind * 0.8)
  };
  if (emergency) mix.traffic = clamp01(mix.traffic * 0.8);
  if (indoors) for (const k of Object.keys(mix)) mix[k] *= 0.3;
  return mix;
}
