import * as pc from 'playcanvas';

const VOICE_MANIFEST = 'assets/npc-voices/manifest.json';

/**
 * NPC speech uses PlayCanvas positional SoundComponents for authored MP3s.
 * Until generated lines are supplied, the system uses the browser's speech
 * synthesis voice as an explicit placeholder rather than pretending the
 * dialogue is already professionally voice acted.
 */
export function createNpcVoiceSystem({ app, lowMemoryDevice = false } = {}) {
  if (!app?.assets || !app?.systems?.sound) throw new Error('NPC voice system requires PlayCanvas SoundComponentSystem and AudioHandler.');
  const base = import.meta.env?.BASE_URL || '/';
  const assetUrl = path => new URL(path, new URL(base, window.location.origin)).href;
  const synth = typeof window !== 'undefined' ? window.speechSynthesis || null : null;
  const utteranceAvailable = typeof window !== 'undefined' && typeof window.SpeechSynthesisUtterance === 'function';
  let manifest = { clips: {} };
  let manifestPromise = null;
  let currentSource = null;
  let currentSoundEntity = null;
  let currentAsset = null;
  let currentSlot = null;
  let sequence = 0;
  let enabled = true;
  let destroyed = false;
  const assets = new Map();
  const state = {
    enabled: true,
    mode: 'browser-speech-fallback',
    manifestLoaded: false,
    recordedVoiceReady: false,
    voiceName: null,
    language: 'en',
    clipsAvailable: 0,
    plays: 0,
    fallbackPlays: 0,
    positionalPlays: 0,
    errors: 0,
    currentSpeaker: null,
    currentVoiceKey: null,
    lastVoiceKey: null,
    lastError: null,
    lowMemoryDevice
  };

  async function loadManifest() {
    if (manifestPromise) return manifestPromise;
    manifestPromise = fetch(assetUrl(VOICE_MANIFEST), { cache: 'no-cache' })
      .then(response => {
        if (!response.ok) throw new Error(`NPC voice manifest returned HTTP ${response.status}`);
        return response.json();
      })
      .then(data => {
        manifest = data && typeof data === 'object' ? data : { clips: {} };
        state.manifestLoaded = true;
        state.voiceName = manifest.voiceName || null;
        state.language = manifest.voiceLanguage || 'en';
        state.clipsAvailable = Object.keys(manifest.clips || {}).length;
        state.recordedVoiceReady = state.clipsAvailable > 0;
        return manifest;
      })
      .catch(error => {
        state.lastError = error.message;
        state.errors++;
        return manifest;
      });
    return manifestPromise;
  }

  function stop() {
    sequence++;
    try { synth?.cancel?.(); } catch {}
    try { currentSlot?.stop?.(); } catch {}
    try { currentSoundEntity?.sound?.stop?.(); } catch {}
    currentSoundEntity?.destroy?.();
    currentSoundEntity = null;
    currentAsset = null;
    currentSlot = null;
    currentSource = null;
    state.currentSpeaker = null;
    state.currentVoiceKey = null;
    if (state.recordedVoiceReady) state.mode = 'playcanvas-positional-audio';
    else state.mode = utteranceAvailable ? 'browser-speech-fallback' : 'unavailable';
  }

  function resolveVoiceAsset(key) {
    if (!key) return null;
    const clips = manifest.clips || {};
    return clips[key] || clips.fallback || null;
  }

  async function loadAudioAsset(key, descriptor) {
    const path = typeof descriptor === 'string' ? descriptor : descriptor?.file;
    if (!path) throw new Error(`NPC voice clip ${key} has no local file path.`);
    const normalized = String(path).replace(/^\/+/, '');
    if (assets.has(normalized)) return assets.get(normalized);
    const asset = new pc.Asset(`npc-voice-${key}-${assets.size + 1}`, 'audio', { url: assetUrl(normalized) });
    app.assets.add(asset);
    try {
      await new Promise((resolve, reject) => {
        asset.once('load', resolve);
        asset.once('error', error => reject(new Error(error?.message || String(error || `Audio failed to load: ${normalized}`))));
        app.assets.load(asset);
      });
      if (!asset.resource) throw new Error(`NPC voice clip has no decoded audio resource: ${normalized}`);
      assets.set(normalized, asset);
      return asset;
    } catch (error) {
      app.assets.remove(asset);
      throw error;
    }
  }

  async function playPositionalClip({ key, descriptor, position, speaker, token, onEnded }) {
    const asset = await loadAudioAsset(key, descriptor);
    if (destroyed || token !== sequence || !enabled) return { ok: false, reason: 'cancelled' };
    const source = new pc.Entity('npc-voice-source-' + key);
    const p = Array.isArray(position) ? position : [0, 0, 0];
    source.setPosition(Number(p[0]) || 0, (Number(p[1]) || 0) + 1.55, Number(p[2]) || 0);
    source.addComponent('sound', {
      positional: true,
      volume: 1,
      distanceModel: pc.DISTANCE_INVERSE,
      refDistance: 2.2,
      maxDistance: lowMemoryDevice ? 20 : 28,
      rollOffFactor: 1
    });
    app.root.addChild(source);
    source.sound.addSlot('voice', { asset: asset.id, volume: Number(descriptor?.volume) || 0.95, pitch: 1, loop: false, overlap: false, autoPlay: false });
    currentSoundEntity = source;
    currentAsset = asset;
    currentSlot = source.sound.slot('voice');
    currentSource = 'playcanvas-positional-audio';
    currentSlot.once('end', () => {
      if (token === sequence) {
        source.destroy();
        currentSoundEntity = null; currentAsset = null; currentSlot = null; currentSource = null;
        state.currentSpeaker = null; state.currentVoiceKey = null;
        try { onEnded?.(); } catch {}
      }
    });
    currentSlot.play();
    state.mode = 'playcanvas-positional-audio';
    state.positionalPlays++;
    state.plays++;
    state.currentSpeaker = speaker || key;
    state.currentVoiceKey = key;
    state.lastVoiceKey = key;
    return { ok: true, mode: state.mode, key, speaker };
  }

  function speakFallback({ text, speaker, token, onEnded }) {
    if (!synth || !utteranceAvailable) {
      state.mode = 'unavailable';
      state.lastError = 'This browser does not expose speech synthesis; generated MP3 voice clips are needed.';
      state.errors++;
      return { ok: false, reason: 'speech-synthesis-unavailable' };
    }
    try {
      const utterance = new window.SpeechSynthesisUtterance(String(text));
      utterance.lang = 'en-NG';
      utterance.rate = 0.96;
      utterance.pitch = 1;
      const voices = synth.getVoices?.() || [];
      const selected = voices.find(voice => /^en-NG$/i.test(voice.lang))
        || voices.find(voice => /^en-GB/i.test(voice.lang))
        || voices.find(voice => /^en-US/i.test(voice.lang))
        || voices.find(voice => /^en/i.test(voice.lang));
      if (selected) {
        utterance.voice = selected;
        utterance.lang = selected.lang || utterance.lang;
        state.voiceName = selected.name;
      }
      utterance.onend = () => {
        if (token === sequence) {
          state.currentSpeaker = null;
          state.currentVoiceKey = null;
          currentSource = null;
          try { onEnded?.(); } catch {}
        }
      };
      utterance.onerror = event => {
        if (token === sequence) {
          state.lastError = event.error || 'Browser speech synthesis failed';
          state.errors++;
        }
      };
      synth.speak(utterance);
      currentSource = 'browser-speech-fallback';
      state.mode = currentSource;
      state.fallbackPlays++;
      state.plays++;
      state.currentSpeaker = speaker || 'City resident';
      state.currentVoiceKey = null;
      return { ok: true, mode: state.mode, speaker: state.currentSpeaker, voiceName: state.voiceName };
    } catch (error) {
      state.lastError = error.message;
      state.errors++;
      return { ok: false, reason: 'speech-synthesis-error', error: error.message };
    }
  }

  async function speak({ text, speaker = 'City resident', voiceKey = null, position = [0, 0, 0], onEnded = null } = {}) {
    if (destroyed || !enabled || !String(text || '').trim()) return { ok: false, reason: 'disabled-or-empty' };
    stop();
    const token = sequence;
    await loadManifest();
    if (destroyed || token !== sequence || !enabled) return { ok: false, reason: 'cancelled' };
    const descriptor = resolveVoiceAsset(voiceKey);
    if (descriptor) {
      try {
        return await playPositionalClip({ key: voiceKey || 'fallback', descriptor, position, speaker, token, onEnded });
      } catch (error) {
        state.lastError = error.message;
        state.errors++;
      }
    }
    return speakFallback({ text, speaker, token, onEnded });
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    state.enabled = enabled;
    if (!enabled) stop();
    return enabled;
  }

  function getState() {
    return {
      ...state,
      enabled,
      recordedVoiceReady: Object.keys(manifest.clips || {}).length > 0,
      clipsAvailable: Object.keys(manifest.clips || {}).length,
      positionalAudioEnabled: true,
      listenerComponent: true,
      placeholderNote: Object.keys(manifest.clips || {}).length ? null : 'No generated voice actor MP3 files attached yet; browser speech is a temporary fallback.'
    };
  }

  void loadManifest();
  return {
    speak,
    stop,
    setEnabled,
    getState,
    destroy() {
      if (destroyed) return;
      stop();
      destroyed = true;
      for (const asset of assets.values()) {
        try { asset.unload(); } catch {}
        try { app.assets.remove(asset); } catch {}
      }
      assets.clear();
    }
  };
}
