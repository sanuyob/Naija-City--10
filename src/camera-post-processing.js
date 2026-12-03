import { CameraFrame, SmaaEffect, SSAOTYPE_COMBINE } from 'playcanvas';

/**
 * High quality but restrained finishing pass for the city scene.
 * This module is lazy-loaded so the large post-processing graph is not part
 * of the initial game entry chunk.
 */
export function createCameraPostProcessing(app, cameraComponent, lowMemoryDevice = false) {
  let frame = null;
  let smaa = null;
  const state = {
    enabled: false,
    active: false,
    pipeline: 'PlayCanvas CameraFrame HDR',
    ssao: false,
    smaa: false,
    bloom: false,
    ssaoIntensity: 0,
    ssaoRadiusMetres: 0,
    bloomIntensity: 0,
    bloomThreshold: 0,
    samples: 1,
    fallback: null
  };

  try {
    frame = new CameraFrame(app, cameraComponent);
    if (frame.rendering) {
      frame.rendering.toneMapping = cameraComponent.toneMapping;
      frame.rendering.samples = lowMemoryDevice ? 1 : 2;
      state.samples = frame.rendering.samples;
    }

    frame.ssao.type = SSAOTYPE_COMBINE;
    frame.ssao.intensity = lowMemoryDevice ? 0.18 : 0.28;
    frame.ssao.radius = lowMemoryDevice ? 1.7 : 2.4;
    frame.ssao.samples = lowMemoryDevice ? 6 : 12;
    frame.ssao.scale = lowMemoryDevice ? 0.5 : 0.75;
    frame.ssao.blurEnabled = true;
    state.ssao = true;
    state.ssaoIntensity = frame.ssao.intensity;
    state.ssaoRadiusMetres = frame.ssao.radius;

    frame.bloom.intensity = lowMemoryDevice ? 0.006 : 0.012;
    frame.bloom.threshold = 1.35;
    state.bloom = frame.bloom.intensity > 0;
    state.bloomIntensity = frame.bloom.intensity;
    state.bloomThreshold = frame.bloom.threshold;

    if (!lowMemoryDevice) {
      smaa = new SmaaEffect(app.graphicsDevice);
      frame.addEffect(smaa);
      state.smaa = true;
    }

    frame.update();
    state.enabled = true;
    state.active = Boolean(frame.enabled);
  } catch (error) {
    state.fallback = error?.message || String(error);
    try { smaa?.destroy?.(); } catch {}
    try { frame?.destroy?.(); } catch {}
    smaa = null;
    frame = null;
    state.enabled = false;
    state.active = false;
    state.ssao = false;
    state.smaa = false;
    state.bloom = false;
    console.warn('Naija City HDR camera finishing pass unavailable:', state.fallback);
  }

  return {
    getState: () => ({ ...state, active: Boolean(frame?.enabled) }),
    destroy() {
      try { smaa?.destroy?.(); } catch {}
      try { frame?.destroy?.(); } catch {}
      smaa = null;
      frame = null;
      state.active = false;
      state.enabled = false;
    }
  };
}
