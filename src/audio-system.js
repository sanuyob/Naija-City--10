/** Small, original Web Audio effects for mobile-friendly player feedback.
 * Audio is created only after a real user gesture, as required by mobile browsers.
 */
export function createAudioSystem() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  let context = null;
  let master = null;
  let noiseBuffer = null;
  let unlocked = false;
  let destroyed = false;
  let lastFootstepAt = -Infinity;
  const played = { footstep: 0, jump: 0, landing: 0, parkour: 0, vehicleStart: 0, vehicleSkid: 0, vehicleImpact: 0, gearEquip: 0, utilityPing: 0, repairReady: 0 };
  let engineOscillator = null, engineFilter = null, engineGain = null;
  const playedSurfaces = { asphalt:0, concrete:0, grass:0, metal:0, wet:0 };
  const now = () => context?.currentTime || 0;

  function ensureContext() {
    if (destroyed || !AudioContextClass) return false;
    if (!context) {
      context = new AudioContextClass({ latencyHint: 'interactive' });
      master = context.createGain();
      master.gain.value = 0.34;
      master.connect(context.destination);
      noiseBuffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.22), context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length * 0.12);
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
    unlocked = context.state === 'running';
    return true;
  }

  const unlock = () => { ensureContext(); };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });

  function tone({ frequency = 120, endFrequency = frequency, duration = 0.12, type = 'sine', gain = 0.12, delay = 0 } = {}) {
    if (!ensureContext() || !master || !context) return;
    const start = now() + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(25, frequency), start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(25, endFrequency), start + duration);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + Math.min(0.012, duration * 0.22));
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.015);
  }

  function noise({ duration = 0.1, frequency = 900, endFrequency = frequency, gain = 0.08, q = 0.7, delay = 0 } = {}) {
    if (!ensureContext() || !master || !context || !noiseBuffer) return;
    const start = now() + delay;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = noiseBuffer;
    filter.type = 'lowpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(80, frequency), start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFrequency), start + duration);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + Math.min(0.01, duration * 0.2));
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(master);
    source.start(start);
    source.stop(start + duration + 0.015);
  }

  function play(type = 'footstep', surface = 'asphalt') {
    if (destroyed || !Object.hasOwn(played, type) || !ensureContext()) return false;
    if (type === 'footstep') {
      const time = now();
      if (time - lastFootstepAt < 0.16) return false;
      lastFootstepAt = time;
      const profiles = {
        asphalt: { tone: 92, end: 58, noise: 520, gain: .075 },
        concrete: { tone: 112, end: 66, noise: 720, gain: .085 },
        grass: { tone: 76, end: 48, noise: 340, gain: .045 },
        metal: { tone: 155, end: 88, noise: 1250, gain: .09 },
        wet: { tone: 68, end: 42, noise: 980, gain: .10 }
      };
      const profile = profiles[surface] || profiles.asphalt;
      tone({ frequency: profile.tone, endFrequency: profile.end, duration: 0.075, type: 'triangle', gain: 0.12 });
      noise({ duration: 0.055, frequency: profile.noise, endFrequency: profile.noise*.46, gain: profile.gain });
      playedSurfaces[surface in playedSurfaces ? surface : 'asphalt']++;
    } else if (type === 'jump') {
      tone({ frequency: 170, endFrequency: 430, duration: 0.19, type: 'sine', gain: 0.09 });
      noise({ duration: 0.1, frequency: 1100, endFrequency: 500, gain: 0.035 });
    } else if (type === 'landing') {
      tone({ frequency: 105, endFrequency: 42, duration: 0.2, type: 'triangle', gain: 0.19 });
      noise({ duration: 0.13, frequency: 420, endFrequency: 120, gain: 0.12 });
    } else if (type === 'parkour') {
      noise({ duration: 0.2, frequency: 1500, endFrequency: 260, gain: 0.075, q: 0.45 });
      tone({ frequency: 135, endFrequency: 78, duration: 0.16, type: 'triangle', gain: 0.08, delay: 0.035 });
    } else if (type === 'gearEquip') {
      tone({ frequency: 390, endFrequency: 620, duration: 0.075, type: 'triangle', gain: 0.045 });
      tone({ frequency: 720, endFrequency: 520, duration: 0.055, type: 'sine', gain: 0.025, delay: 0.065 });
    } else if (type === 'utilityPing') {
      tone({ frequency: 520, endFrequency: 760, duration: 0.12, type: 'sine', gain: 0.055 });
      tone({ frequency: 780, endFrequency: 880, duration: 0.10, type: 'sine', gain: 0.035, delay: 0.11 });
    } else if (type === 'repairReady') {
      noise({ duration: 0.045, frequency: 1700, endFrequency: 850, gain: 0.025 });
      tone({ frequency: 260, endFrequency: 390, duration: 0.09, type: 'triangle', gain: 0.045, delay: 0.045 });
    }
    played[type]++;
    return true;
  }

  function startVehicleEngine() {
    if (!ensureContext() || !context || !master) return false;
    if (engineOscillator) return true;
    engineOscillator = context.createOscillator();
    engineFilter = context.createBiquadFilter();
    engineGain = context.createGain();
    engineOscillator.type = 'sawtooth';
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 360;
    engineGain.gain.value = 0.0001;
    engineOscillator.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOscillator.start();
    played.vehicleStart++;
    return true;
  }

  function updateVehicleEngine(speedKmh = 0, throttle = 0) {
    if (!engineOscillator && !startVehicleEngine()) return false;
    if (!context || !engineOscillator || !engineGain || !engineFilter) return false;
    const speed = Math.max(0, Math.abs(Number(speedKmh) || 0));
    const load = Math.max(0, Math.min(1, Number(throttle) || 0));
    const frequency = 48 + speed * 0.78 + load * 38;
    const nowAt = context.currentTime;
    engineOscillator.frequency.setTargetAtTime(Math.min(260, frequency), nowAt, 0.08);
    engineFilter.frequency.setTargetAtTime(Math.min(1800, 280 + speed * 12 + load * 520), nowAt, 0.08);
    engineGain.gain.setTargetAtTime(0.025 + load * 0.055 + Math.min(.025,speed*.00028), nowAt, 0.10);
    return true;
  }

  function stopVehicleEngine() {
    if (!engineOscillator || !context || !engineGain) return false;
    const oscillator = engineOscillator;
    engineGain.gain.setTargetAtTime(0.0001, context.currentTime, 0.08);
    try { oscillator.stop(context.currentTime + .32); } catch {}
    engineOscillator = null; engineFilter = null; engineGain = null;
    return true;
  }

  function playVehicleSkid() { return play('vehicleSkid'); }
  function playVehicleImpact() { return play('vehicleImpact'); }


  // Weather bed: looping filtered noise for rain and wind, plus distant thunder.
  let weatherBed = null;
  function ensureWeatherBed() {
    if (weatherBed || !ensureContext() || !context || !master) return weatherBed;
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; data[i] = Math.random() * 2 - 1 + last * 6; }
    const make = (type, frequency, q) => {
      const source = context.createBufferSource(); source.buffer = buffer; source.loop = true;
      const filter = context.createBiquadFilter(); filter.type = type; filter.frequency.value = frequency; filter.Q.value = q;
      const gain = context.createGain(); gain.gain.value = 0;
      source.connect(filter); filter.connect(gain); gain.connect(master); source.start();
      return { source, filter, gain };
    };
    weatherBed = { rain: make('highpass', 1800, 0.4), wind: make('lowpass', 420, 0.8) };
    return weatherBed;
  }
  function setWeatherAudio(state = {}) {
    if (!unlocked && !context) return;
    const bed = ensureWeatherBed();
    if (!bed) return;
    const t = now();
    // Real AudioParams support scheduled smoothing; minimal browser-test and
    // embedded audio shims may expose only `.value`, so retain a safe fallback.
    const set = (param, value, timeConstant) => {
      if (typeof param?.setTargetAtTime === 'function') param.setTargetAtTime(value, t, timeConstant);
      else if (param && 'value' in param) param.value = value;
    };
    set(bed.rain.gain.gain, Math.min(0.2, (state.rain || 0) * 0.17), 0.8);
    set(bed.wind.gain.gain, Math.min(0.16, (state.wind || 0) * (state.gust || 0.5) * 0.15), 0.6);
    set(bed.wind.filter.frequency, 260 + (state.gust || 0) * 520, 0.5);
  }
  function playThunder(distance = 1200, strength = 0.8) {
    if (!ensureContext()) return;
    const far = Math.min(1, distance / 2700), gain = (0.2 + 0.25 * strength) * (1 - far * 0.55);
    noise({ duration: 2.4 + far * 2.2, frequency: 220 - far * 90, endFrequency: 55, gain, q: 0.5 });
    tone({ frequency: 62, endFrequency: 30, duration: 2.2, type: 'sawtooth', gain: gain * 0.35, delay: 0.05 });
    played.thunder = (played.thunder || 0) + 1;
  }


  // Emergency siren: wail oscillator whose loudness follows distance to the nearest responder.
  let siren = null;
  function setSiren(gain = 0, distance = Infinity) {
    if (gain < 0.004 && !siren) return;
    if (!ensureContext() || !context || !master) return;
    if (!siren) {
      const osc = context.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 760;
      const lfo = context.createOscillator(); lfo.frequency.value = 0.42;
      const lfoGain = context.createGain(); lfoGain.gain.value = 260;
      const filter = context.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 1100; filter.Q.value = 0.7;
      const out = context.createGain(); out.gain.value = 0;
      lfo.connect(lfoGain); lfoGain.connect(osc.frequency); osc.connect(filter); filter.connect(out); out.connect(master);
      osc.start(); lfo.start();
      siren = { osc, lfo, out, filter };
    }
    const t = now();
    siren.out.gain.setTargetAtTime(Math.min(0.12, gain * 0.14), t, 0.15);
    siren.filter.frequency.setTargetAtTime(700 + Math.max(0, 1 - Math.min(1, distance / 260)) * 900, t, 0.3);
    if (gain < 0.004) { siren.out.gain.setTargetAtTime(0, t, 0.1); }
  }


  // Distinct gadget voices: scanner = falling triple chirp, holo map = rising shimmer, access key = handshake + lock clunk.
  function playGadget(kind) {
    if (!ensureContext()) return;
    if (kind === 'scanner') { for (let i = 0; i < 3; i++) tone({ frequency: 1500 - i * 260, endFrequency: 1200 - i * 260, duration: 0.09, type: 'square', gain: 0.05, delay: i * 0.11 }); }
    else if (kind === 'scanner-lock') { tone({ frequency: 620, endFrequency: 940, duration: 0.18, type: 'triangle', gain: 0.07 }); tone({ frequency: 1240, duration: 0.12, type: 'sine', gain: 0.05, delay: 0.16 }); }
    else if (kind === 'holo-open') { for (let i = 0; i < 5; i++) tone({ frequency: 330 * Math.pow(1.26, i), duration: 0.35, type: 'sine', gain: 0.035, delay: i * 0.05 }); noise({ duration: 0.4, frequency: 3200, endFrequency: 900, gain: 0.02, q: 2 }); }
    else if (kind === 'holo-close') { for (let i = 0; i < 4; i++) tone({ frequency: 880 / Math.pow(1.26, i), duration: 0.22, type: 'sine', gain: 0.03, delay: i * 0.05 }); }
    else if (kind === 'access-scan') { for (let i = 0; i < 8; i++) tone({ frequency: 440 + (i % 4) * 220, duration: 0.06, type: 'sawtooth', gain: 0.025, delay: i * 0.12 }); }
    else if (kind === 'access-granted') { [523, 659, 784, 1047].forEach((f, i) => tone({ frequency: f, duration: 0.14, type: 'triangle', gain: 0.06, delay: i * 0.08 })); noise({ duration: 0.12, frequency: 260, endFrequency: 120, gain: 0.12, q: 0.9, delay: 0.4 }); }
    else if (kind === 'access-denied') { tone({ frequency: 190, endFrequency: 130, duration: 0.4, type: 'sawtooth', gain: 0.06 }); }
  }


  // District ambience beds driven by ambience-model mixes (traffic, crowd, market, generator, insects) + sparse bird calls.
  let ambience = null, birdTimer = 0, lastMix = null;
  function ensureAmbience() {
    if (ambience || !ensureContext() || !context || !master) return ambience;
    const length = context.sampleRate * 2, buffer = context.createBuffer(1, length, context.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const bed = (type, frequency, q, lfoRate = 0, lfoDepth = 0) => {
      const src = context.createBufferSource(); src.buffer = buffer; src.loop = true;
      const f = context.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q;
      const g = context.createGain(); g.gain.value = 0;
      const out = context.createGain(); out.gain.value = 1;
      src.connect(f); f.connect(g); g.connect(out); out.connect(master); src.start();
      if (lfoRate) { const lfo = context.createOscillator(); lfo.frequency.value = lfoRate; const d = context.createGain(); d.gain.value = lfoDepth; lfo.connect(d); d.connect(out.gain); lfo.start(); }
      return { g };
    };
    const osc = (type, frequency, filterFreq, lfoRate = 0, lfoDepth = 0) => {
      const o = context.createOscillator(); o.type = type; o.frequency.value = frequency;
      const f = context.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq;
      const g = context.createGain(); g.gain.value = 0; const out = context.createGain(); out.gain.value = 1;
      o.connect(f); f.connect(g); g.connect(out); out.connect(master); o.start();
      if (lfoRate) { const lfo = context.createOscillator(); lfo.frequency.value = lfoRate; const d = context.createGain(); d.gain.value = lfoDepth; lfo.connect(d); d.connect(out.gain); lfo.start(); }
      return { g };
    };
    ambience = {
      traffic: bed('lowpass', 170, 0.7), crowd: bed('bandpass', 480, 0.9, 0.35, 0.35), market: bed('bandpass', 1500, 1.2, 2.3, 0.45),
      generator: osc('sawtooth', 46, 150, 0.6, 0.15), insects: osc('square', 4300, 6500, 8.5, 0.5)
    };
    return ambience;
  }
  function setAmbienceMix(mix = {}, dt = 0.5) {
    if (!unlocked && !context) return;
    const a = ensureAmbience(); if (!a) return;
    lastMix = mix; const t = now();
    const level = { traffic: 0.11, crowd: 0.07, market: 0.045, generator: 0.03, insects: 0.012 };
    for (const key of Object.keys(level)) a[key].g.gain.setTargetAtTime((mix[key] || 0) * level[key], t, 1.2);
    birdTimer -= dt;
    if (birdTimer <= 0) {
      birdTimer = 2 + Math.random() * 6 / Math.max(0.1, mix.birds || 0.1);
      if ((mix.birds || 0) > 0.15 && Math.random() < mix.birds + 0.2) { const f = 2200 + Math.random() * 1400; tone({ frequency: f, endFrequency: f * 1.3, duration: 0.08, type: 'sine', gain: 0.02 * mix.birds }); tone({ frequency: f * 1.2, endFrequency: f * 0.9, duration: 0.09, type: 'sine', gain: 0.018 * mix.birds, delay: 0.12 }); }
    }
  }
  function getAmbienceMix() { return lastMix; }

  function destroy() {
    destroyed = true;
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    stopVehicleEngine();
    if (context && context.state !== 'closed') context.close().catch(() => {});
    context = null;
    master = null;
    noiseBuffer = null;
  }

  return { setAmbienceMix, getAmbienceMix, playGadget, setSiren, setWeatherAudio, playThunder, play, unlock, startVehicleEngine, updateVehicleEngine, stopVehicleEngine, playVehicleSkid, playVehicleImpact, destroy, getState: () => ({ available: !!AudioContextClass, unlocked, state: context?.state || 'locked-until-user-gesture', effects: ['footstep', 'jump', 'landing', 'parkour', 'vehicle-engine', 'vehicle-skid', 'vehicle-impact', 'gear-equip', 'utility-ping', 'repair-ready'], played: { ...played }, playedSurfaces: { ...playedSurfaces }, mode: 'procedural-web-audio', surfaceProfiles: ['asphalt','concrete','grass','metal','wet'] }) };
}
