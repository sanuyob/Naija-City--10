/**
 * Pure weather simulation for Naija City (no rendering, no PlayCanvas).
 * Conditions ease towards a target, wetness accumulates while it rains and dries
 * slowly afterwards, and storms schedule lightning with a physically sensible
 * thunder delay (sound travels ~343 m/s).
 */
export const WEATHER_CONDITIONS = Object.freeze({
  clear:        { cloud: 0.12, rain: 0.0,  wind: 0.22, haze: 0.0,  dust: 0.10, storm: 0 },
  cloudy:       { cloud: 0.72, rain: 0.0,  wind: 0.42, haze: 0.05, dust: 0.05, storm: 0 },
  lightRain:    { cloud: 0.82, rain: 0.35, wind: 0.45, haze: 0.10, dust: 0.0,  storm: 0 },
  heavyRain:    { cloud: 0.95, rain: 0.85, wind: 0.70, haze: 0.18, dust: 0.0,  storm: 0 },
  thunderstorm: { cloud: 1.0,  rain: 1.0,  wind: 1.0,  haze: 0.22, dust: 0.0,  storm: 1 },
  harmattan:    { cloud: 0.30, rain: 0.0,  wind: 0.55, haze: 1.0,  dust: 1.0,  storm: 0 }
});

// Rough Lagos-style seasonal chances for the next condition (rows sum to 1).
const NEXT = {
  clear:        [['clear', 0.30], ['cloudy', 0.45], ['harmattan', 0.15], ['lightRain', 0.10]],
  cloudy:       [['clear', 0.30], ['cloudy', 0.15], ['lightRain', 0.35], ['heavyRain', 0.12], ['harmattan', 0.08]],
  lightRain:    [['cloudy', 0.40], ['lightRain', 0.15], ['heavyRain', 0.30], ['clear', 0.15]],
  heavyRain:    [['lightRain', 0.40], ['thunderstorm', 0.30], ['cloudy', 0.25], ['heavyRain', 0.05]],
  thunderstorm: [['heavyRain', 0.45], ['lightRain', 0.35], ['cloudy', 0.20]],
  harmattan:    [['clear', 0.45], ['cloudy', 0.35], ['harmattan', 0.20]]
};

export function mulberry32(seed) {
  let a = (Number(seed) || 1) >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickNext(current, roll) {
  const row = NEXT[current] || NEXT.clear;
  let acc = 0;
  for (const [name, weight] of row) {
    acc += weight;
    if (roll < acc) return name;
  }
  return row[row.length - 1][0];
}

export function createWeatherModel({
  seed = 20501, initial = 'clear', changeEverySeconds = 240, transitionSeconds = 45, auto = true
} = {}) {
  const rng = mulberry32(seed);
  const start = WEATHER_CONDITIONS[initial] ? initial : 'clear';
  let condition = start, target = start, timer = 0, lightningTimer = 8 + rng() * 10;
  let wetness = 0, flash = 0, puddles = 0, autoEnabled = !!auto, windPhase = 0;
  let periodSeconds = Math.max(30, Number(changeEverySeconds) || 240);
  const fade = Math.max(2, Number(transitionSeconds) || 45);
  const current = { ...WEATHER_CONDITIONS[start] };
  const events = [];
  const stats = { changes: 0, lightning: 0, thunder: 0 };

  function setCondition(name, instant = false) {
    if (!WEATHER_CONDITIONS[name]) return false;
    target = name;
    timer = 0;
    if (instant) { condition = name; Object.assign(current, WEATHER_CONDITIONS[name]); }
    stats.changes++;
    return true;
  }

  function update(dt) {
    const delta = Math.max(0, Math.min(Number(dt) || 0, 1));
    if (autoEnabled) {
      timer += delta;
      if (timer >= periodSeconds) { timer = 0; const next = pickNext(target, rng()); if (next !== target) { target = next; stats.changes++; } }
    }
    const goal = WEATHER_CONDITIONS[target];
    const k = Math.min(1, delta / fade * 3);
    for (const key of Object.keys(goal)) current[key] += (goal[key] - current[key]) * k;
    if (Math.abs(current.rain - goal.rain) < 0.01 && Math.abs(current.cloud - goal.cloud) < 0.01) condition = target;

    // Wetness rises quickly in rain and dries over several minutes; puddles only
    // form once the ground is saturated and drain more slowly than wetness.
    wetness += current.rain > 0.05 ? current.rain * delta / 40 : -delta / 240 * (1 - current.haze * 0.4);
    wetness = Math.max(0, Math.min(1, wetness));
    const saturated = Math.max(0, (wetness - 0.55) / 0.45);
    puddles += (saturated - puddles) * Math.min(1, delta / (saturated > puddles ? 30 : 160));
    puddles = Math.max(0, Math.min(1, puddles));

    flash = Math.max(0, flash - delta * 5);
    if (current.storm > 0.5 && current.rain > 0.5) {
      lightningTimer -= delta;
      if (lightningTimer <= 0) {
        lightningTimer = 5 + rng() * 15;
        const distance = 300 + rng() * 2400;
        flash = 0.6 + rng() * 0.4;
        stats.lightning++;
        events.push({ type: 'lightning', strength: flash, distance, thunderIn: distance / 343 });
      }
    }
    for (const event of events) {
      if (event.type === 'lightning' && event.thunderIn !== undefined) {
        event.thunderIn -= delta;
        if (event.thunderIn <= 0) { event.type = 'thunder'; stats.thunder++; }
      }
    }
    windPhase += delta * (0.6 + current.wind * 2.2);
    return getState();
  }

  function drainEvents(kind) {
    const out = [];
    for (let i = events.length - 1; i >= 0; i--) {
      const type = events[i].type;
      if (kind === 'thunder' ? type === 'thunder' : false) { out.push(events[i]); events.splice(i, 1); }
    }
    return out.reverse();
  }

  /** Gust factor 0..1.4 – a slow swell plus a faster flutter, scaled by wind. */
  function gust() {
    const swell = 0.5 + 0.5 * Math.sin(windPhase * 0.37);
    const flutter = 0.5 + 0.5 * Math.sin(windPhase * 1.9 + 1.3);
    return current.wind * (0.55 + 0.6 * swell + 0.25 * flutter) * 0.9;
  }

  function getState() {
    return {
      condition, target, cloud: current.cloud, rain: current.rain, wind: current.wind, haze: current.haze,
      dust: current.dust, storm: current.storm, wetness, puddles, flash, gust: gust(),
      visibility: Math.max(0.25, 1 - current.rain * 0.45 - current.haze * 0.5),
      auto: autoEnabled, periodSeconds, stats: { ...stats }
    };
  }

  return {
    update, getState, setCondition, drainEvents, gust,
    setAuto(value) { autoEnabled = !!value; },
    setPeriod(seconds) { periodSeconds = Math.max(30, Number(seconds) || periodSeconds); },
    /** Safe restore for saved games; unknown values fall back to defaults. */
    restore(saved = {}) {
      const name = WEATHER_CONDITIONS[saved.condition] ? saved.condition : 'clear';
      setCondition(name, true);
      wetness = Math.max(0, Math.min(1, Number(saved.wetness) || 0));
      puddles = Math.max(0, Math.min(1, Number(saved.puddles) || 0));
      stats.changes = 0;
    },
    names: () => Object.keys(WEATHER_CONDITIONS)
  };
}
