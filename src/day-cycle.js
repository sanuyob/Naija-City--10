/** Configurable day/night clock: by default 10 real minutes of day and 10 of night. */
export const SUNRISE = 6;
export const SUNSET = 18.5;
const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = t => t * t * (3 - 2 * t);
const wrap = h => ((h % 24) + 24) % 24;

export function createDayCycle({ daySeconds = 600, nightSeconds = 600 } = {}) {
  const valid = (v, fallback) => Number.isFinite(Number(v)) && Number(v) >= 10 ? Number(v) : fallback;
  const day = valid(daySeconds, 600), night = valid(nightSeconds, 600);
  const isDaytime = hours => wrap(hours) >= SUNRISE && wrap(hours) < SUNSET;
  function advance(hours, seconds) {
    let h = wrap(hours), left = Math.max(0, seconds);
    while (left > 1e-9) {
      const daytime = isDaytime(h);
      const rate = daytime ? (SUNSET - SUNRISE) / day : (24 - SUNSET + SUNRISE) / night;
      const boundary = daytime ? SUNSET : SUNRISE;
      const gap = wrap(boundary - h) || 24;
      const need = gap / rate;
      if (left < need) return wrap(h + left * rate);
      h = boundary; left -= need;
    }
    return h;
  }
  return { advance, isDaytime, daySeconds: day, nightSeconds: night };
}

/** 0 in full daylight, 1 in full night, eased across dusk and dawn. */
export function nightFactor(hours) {
  const h = wrap(hours);
  if (h >= 12) return smooth(clamp01((h - 17.9) / 1.3));
  return 1 - smooth(clamp01((h - 5.3) / 1.3));
}

/** Moon height in degrees: rises after sunset, peaks mid-night, sets at sunrise. */
export function moonElevation(hours) {
  const span = 24 - SUNSET + SUNRISE, since = wrap(hours - SUNSET);
  return since <= span ? 4 + Math.sin(Math.PI * since / span) * 48 : -15;
}
