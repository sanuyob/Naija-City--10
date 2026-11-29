import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4201;
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(origin)).ok) { ready = true; break; } } catch {}
    await delay(250);
  }
  if (!ready) throw new Error('Vite server did not become ready.');
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '?smoke=stage-08n-foliage', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__NAIJA_GAME__?.ready && typeof window.__NAIJA_GAME__?.debugUpdateFoliageForSmoke === 'function', null, { timeout: 120000 });
  const first = await page.evaluate(() => window.__NAIJA_GAME__.debugUpdateFoliageForSmoke([0, 0, 0], 'yaba'));
  await page.waitForFunction(() => window.__NAIJA_GAME__?.getFoliageState?.().loadedDistrict === 'yaba', null, { timeout: 60000 });
  const yaba = await page.evaluate(() => window.__NAIJA_GAME__.getFoliageState());
  if (yaba.treeCount < 1 || yaba.meshInstances < 1 || !yaba.loadedAssets.includes('palm') || yaba.grassCount < 1 || yaba.loadedAssets.length > 4) throw new Error('Yaba imported pocket-park foliage did not stream: ' + JSON.stringify(yaba));
  await page.evaluate(() => window.__NAIJA_GAME__.debugUpdateFoliageForSmoke([-250, 0, 650], 'ekiti'));
  await page.waitForFunction(() => window.__NAIJA_GAME__?.getFoliageState?.().loadedDistrict === 'ekiti', null, { timeout: 60000 });
  const ekiti = await page.evaluate(() => window.__NAIJA_GAME__.getFoliageState());
  if (ekiti.treeCount < 1 || ekiti.meshInstances < 1 || !ekiti.loadedAssets.includes('palm')) throw new Error('Ekiti imported foliage did not stream: ' + JSON.stringify(ekiti));
  await page.evaluate(() => window.__NAIJA_GAME__.debugUpdateFoliageForSmoke([250, 0, 270], 'lekki'));
  await page.waitForFunction(() => window.__NAIJA_GAME__?.getFoliageState?.().loadedDistrict === 'lekki', null, { timeout: 60000 });
  const lekki = await page.evaluate(() => window.__NAIJA_GAME__.getFoliageState());
  if (lekki.loadedDistrict !== 'lekki' || lekki.instances.length !== 1 || lekki.instances[0] !== 'lekki' || lekki.treeCount < 1 || lekki.bushCount < 1 || lekki.loadedAssets.length > 4) {
    throw new Error('Foliage did not switch to a single resident Lekki set: ' + JSON.stringify(lekki));
  }
  if (errors.length) throw new Error('Browser errors: ' + errors.join('; '));
  console.log(JSON.stringify({ result: 'PASS', firstDistrict: { loaded: yaba.loadedDistrict, trees: yaba.treeCount, bushes: yaba.bushCount, grass: yaba.grassCount, meshInstances: yaba.meshInstances }, intermediateDistrict: { loaded: ekiti.loadedDistrict, trees: ekiti.treeCount, bushes: ekiti.bushCount, grass: ekiti.grassCount, meshInstances: ekiti.meshInstances }, switchedDistrict: { loaded: lekki.loadedDistrict, residentRoots: lekki.instances, trees: lekki.treeCount, bushes: lekki.bushCount, meshInstances: lekki.meshInstances }, browserErrors: errors }, null, 2));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
