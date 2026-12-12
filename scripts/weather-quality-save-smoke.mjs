import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4194;
const origin = 'http://127.0.0.1:' + port;
const expected = [-6.1, 0.32, -41.5];
const seed = {
  version: 2, savedAt: 1,
  player: { position: [-6.1, 0.12, -41.7], yaw: 90 },
  time: { hours: 15.5 },
  weather: { condition: 'heavyRain', wetness: 0.68, puddles: 0.45 },
  discovered: ['yaba-core-01'], scannedCameras: ['yaba-cam-01'],
  missions: { active: 'first-steps', completed: [], progress: {} },
  wanted: 0, quality: 'low'
};
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(origin)).ok) { ready = true; break; } } catch {}
    if (server.exitCode !== null) throw new Error('Vite exited with ' + server.exitCode);
    await delay(300);
  }
  if (!ready) throw new Error('Preview did not start');
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(save => localStorage.setItem('naija-city-save', JSON.stringify(save)), seed);
  await page.goto(origin + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__NAIJA_GAME__?.ready && window.__NAIJA_WEATHER__ && window.__NAIJA_QUALITY__ && window.__NAIJA_SAVE__, null, { timeout: 120000 });
  await page.waitForTimeout(900);
  const result = await page.evaluate(() => {
    const player = window.__NAIJA_GAME__.getPlayerState();
    const weather = window.__NAIJA_WEATHER__.getState();
    const quality = window.__NAIJA_QUALITY__.get();
    const lightingState = window.__NAIJA_GAME__.getWorldLightingState();
    const lighting = { weather: lightingState.weather, shadows: lightingState.shadows, shadowResolution: lightingState.shadowResolution };
    const written = window.__NAIJA_SAVE__.write();
    const loaded = window.__NAIJA_SAVE__.load();
    return {
      player: { position: player.position, facingYaw: player.facingYaw },
      weather: { condition: weather.condition, rain: weather.rain, wetness: weather.wetness, puddles: weather.puddles, rainLayers: weather.rainLayers, wetRoads: weather.wetRoads },
      lighting,
      quality: { id: quality.id, farClip: quality.farClip, pixelRatio: quality.pixelRatio },
      save: { written: !!written, version: loaded.version, player: loaded.player, weather: loaded.weather, quality: loaded.quality, discovered: loaded.discovered, scannedCameras: loaded.scannedCameras }
    };
  });
  const close = (a, b, tolerance = .22) => Math.abs(Number(a) - Number(b)) <= tolerance;
  if (!close(result.player.position[0], expected[0]) || !close(result.player.position[1], expected[1]) || !close(result.player.position[2], expected[2]) ||
      result.quality.id !== 'low' || result.weather.condition !== 'heavyRain' || result.weather.rain < .8 || result.weather.wetness < .6 ||
      result.lighting.weather.rain < .8 || result.lighting.shadows !== false || result.lighting.shadowResolution !== 512 || !result.save.written || result.save.version !== 2 || result.save.weather.condition !== 'heavyRain' ||
      result.save.quality !== 'low' || result.save.discovered[0] !== 'yaba-core-01' || result.save.scannedCameras[0] !== 'yaba-cam-01') {
    throw new Error('Weather/quality/save restore failed: ' + JSON.stringify(result));
  }
  if (errors.length) throw new Error('Browser errors: ' + errors.join(' | '));
  console.log(JSON.stringify({ pass: true, ...result, browserErrors: errors }, null, 2));
} catch (error) {
  console.error(error.stack || error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
