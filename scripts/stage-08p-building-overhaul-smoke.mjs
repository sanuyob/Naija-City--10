import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4206;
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
  page.on('console', message => { if (message.type() === 'error' && !/WebGL.*software|DevTools failed/i.test(message.text())) errors.push(message.text()); });
  const failedRequests = [];
  page.on('requestfailed', request => failedRequests.push({ url: request.url(), failure: request.failure()?.errorText }));
  await page.goto(origin + '?smoke=stage-08p-building-overhaul', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__NAIJA_GAME__?.ready === true && typeof window.__NAIJA_GAME__?.getStage08PState === 'function', null, { timeout: 120000 });
  await page.waitForFunction(() => {
    const s = window.__NAIJA_GAME__?.getStage08PState?.();
    return s && s.loadedBuildings > 0 && s.visibleBuildings > 0;
  }, null, { timeout: 60000 });
  await page.evaluate(() => window.__NAIJA_GAME__?.debugSetPlayerForSmoke?.([-36, 0, 310], 180));
  await page.waitForFunction(() => window.__NAIJA_GAME__?.getStage08EState?.()?.heroBuildingLoaded === true, null, { timeout: 90000 });
  const yaba = await page.evaluate(() => ({
    hero: window.__NAIJA_GAME__.getStage08EState(),
    buildings: window.__NAIJA_GAME__.getStage08PState(),
    collisions: window.__NAIJA_GAME__.worldCollision
  }));
  if (yaba.hero.expectedBuildings !== 1 || yaba.hero.heroBuildingId !== 'yaba-core-01' || yaba.hero.buildings?.[0]?.district !== 'Ikeja' || yaba.hero.buildings?.[0]?.position?.[2] !== 310 || !yaba.hero.heroTextureEncoding.includes('KHR_texture_basisu')) {
    throw new Error('Protected Computer Village 2K PBR landmark changed or failed: ' + JSON.stringify(yaba.hero));
  }
  if (yaba.buildings.expectedBuildings !== 117 || yaba.buildings.loadedBuildings < 1 || yaba.buildings.visibleBuildings < 1 || yaba.buildings.legacyBuildingEntitiesRemoved < 100 || yaba.buildings.failedLoads.length) {
    throw new Error('Imported building replacement did not initialise cleanly: ' + JSON.stringify(yaba.buildings));
  }

  await page.waitForFunction(() => {
    const state = window.__NAIJA_GAME__?.getStage08PState?.();
    return state?.placements?.some(item => item.district === 'ikeja' && item.visible);
  }, null, { timeout: 45000 });
  const ikejaBuildings = await page.evaluate(() => window.__NAIJA_GAME__.getStage08PState().placements.filter(item => item.district === 'ikeja' && item.visible));
  if (!ikejaBuildings.length) throw new Error('No imported Ikeja buildings visible beside the protected Computer Village landmark.');
  const districtResults = [{ district: 'ikeja', visibleImportedBuildings: ikejaBuildings.length, modelTypes: [...new Set(ikejaBuildings.map(item => item.model))], loadedModelTiers: yaba.buildings.loadedModelTiers.length, failures: 0 }];
  for (const district of [
    { key: 'lekki', position: [250, 0, 270] },
    { key: 'victoriaIsland', position: [250, 0, 45] },
    { key: 'ekoAtlantic', position: [500, 0, 45] },
    { key: 'ekiti', position: [-250, 0, 650] },
    { key: 'alimosho', position: [-250, 0, 390] }
  ]) {
    await page.evaluate(({ key, position }) => {
      window.__NAIJA_GAME__.debugSetPlayerForSmoke(position, 0);
      window.__NAIJA_GAME__.debugUpdateFoliageForSmoke(position, key);
    }, district);
    await page.waitForFunction(key => {
      const state = window.__NAIJA_GAME__?.getStage08PState?.();
      return state?.visibleBuildings > 0 && state.placements?.some(item => item.district === key && item.visible);
    }, district.key, { timeout: 45000 });
    const state = await page.evaluate(() => window.__NAIJA_GAME__.getStage08PState());
    const records = state.placements.filter(item => item.district === district.key && item.visible);
    if (!records.length) throw new Error('No imported architecture visible in ' + district.key);
    districtResults.push({
      district: district.key, visibleImportedBuildings: records.length,
      modelTypes: [...new Set(records.map(item => item.model))],
      loadedModelTiers: state.loadedModelTiers.length,
      failures: state.failedLoads.length
    });
  }
  if (errors.length) throw new Error('Browser errors: ' + JSON.stringify(errors));
  console.log(JSON.stringify({
    result: 'PASS',
    computerVillage: { id: yaba.hero.heroBuildingId, encoding: yaba.hero.heroTextureEncoding, pbrMaterials: yaba.hero.heroPbrMaterials.length },
    importedBuildings: {
      placements: yaba.buildings.expectedBuildings, sourceTypes: 22,
      legacyShellsRemoved: yaba.buildings.legacyBuildingEntitiesRemoved,
      initialVisible: yaba.buildings.visibleBuildings,
      initialLoaded: yaba.buildings.loadedBuildings,
      highDetail: yaba.buildings.highDetailInstances,
      lightweight: yaba.buildings.lightweightInstances,
      collisionProxies: yaba.collisions.importedBuildingProxies,
      loadedModelTiers: yaba.buildings.loadedModelTiers.length
    },
    districtResults, browserErrors: errors, failedRequests
  }, null, 2));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
