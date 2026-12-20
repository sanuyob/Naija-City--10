import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4197;
const origin = 'http://127.0.0.1:' + port;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  let ready = false;
  for (let i = 0; i < 80; i++) {
    try { const response = await fetch(origin); if (response.ok) { ready = true; break; } } catch {}
    if (server.exitCode !== null) throw new Error('Vite server exited');
    await delay(300);
  }
  if (!ready) throw new Error('Vite server did not become ready');
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '?smoke=pulse-caster', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__NAIJA_GAME__?.ready === true && window.__NAIJA_PULSE__, null, { timeout: 120000 });
  await page.waitForFunction(() => window.__NAIJA_PULSE__?.getState?.()?.weaponReady === true, null, { timeout: 60000 });
  // Skip the opening film in this automated test so the live simulation resumes.
  await page.locator('#city-intro .city-intro-enter').click().catch(() => {});

  const initial = await page.evaluate(async () => {
    // The shipped model is intentionally gzip-packed; the runtime decompresses
    // it before creating the PlayCanvas container asset. Verify the real file,
    // not the unshipped .glb URL (which Vite would answer with index.html).
    const response = await fetch('/assets/weapons/astra-nova-pulse-caster.glb.packed', { cache: 'no-store' });
    const packed = await response.arrayBuffer();
    const contentType = response.headers.get('content-type') || '';
    let glbMagic = '';
    if (response.ok && typeof DecompressionStream === 'function') {
      const decompressed = await new Response(
        new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))
      ).arrayBuffer();
      glbMagic = new TextDecoder().decode(decompressed.slice(0, 4));
    }
    return {
      pulse: window.__NAIJA_PULSE__.getState(),
      button: Boolean(document.querySelector('#pulse-button')),
      assetStatus: response.status,
      assetType: contentType,
      packedBytes: packed.byteLength,
      glbMagic,
      gameReady: window.__NAIJA_GAME__.ready
    };
  });
  if (!initial.button || initial.assetStatus !== 200 || /text\/html/i.test(initial.assetType) ||
      initial.packedBytes < 1000 || initial.glbMagic !== 'glTF') {
    throw new Error('Nova Pulse Caster HUD or packed Blender GLB asset missing/invalid: ' + JSON.stringify(initial));
  }
  if (initial.pulse.targetTypes.length !== 1 || initial.pulse.targetTypes[0] !== 'breakable-object' ||
      !Number.isFinite(initial.pulse.targetCounts.object)) {
    throw new Error('Pulse must target registered environment props only: ' + JSON.stringify(initial.pulse));
  }
  const before = initial.pulse.shots;
  await page.locator('#pulse-button').dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0 });
  const fired = await page.evaluate(() => window.__NAIJA_PULSE__.getState());
  if (fired.shots !== before + 1) throw new Error('Mobile pulse button did not fire a shot: ' + JSON.stringify(fired));
  if (errors.length) throw new Error('Browser errors: ' + errors.join(' | '));
  console.log(JSON.stringify({
    passed: true,
    weaponReady: initial.pulse.weaponReady,
    targetCounts: initial.pulse.targetCounts,
    hudButton: initial.button,
    glbStatus: initial.assetStatus,
    shots: fired.shots,
    note: 'Runtime wiring, Blender GLB loading, mobile touch input, and target registry verified; live hit reactions are separately covered by system and Bullet smoke tests.'
  }, null, 2));
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
