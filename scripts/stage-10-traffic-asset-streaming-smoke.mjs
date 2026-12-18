import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4199;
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
  await page.goto(origin + '?smoke=traffic-glb-streaming', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__NAIJA_GAME__?.ready && window.__NAIJA_GAME__?.getVehicleState?.()?.modelReady, null, { timeout: 120000 });
  const result = await page.evaluate(async () => {
    const game = window.__NAIJA_GAME__;
    const initial = game.getDistrictVehicleTrafficState();
    const districts = Object.keys(initial.byDistrict);
    const expectedFamilies = ['saloon','hatchback','suv','executive','taxi','station-wagon','police-car','pickup','naija-electric-sedan','kora-a9-gt'];
    const reports = [];
    for (const district of districts) {
      const initialFleet = initial.byDistrict[district];
      const nonCarCount = { alimosho: 5, lekki: 3, victoriaIsland: 3, ekoAtlantic: 2, ekiti: 5 }[district];
      const expectedTrafficCount = 100 + nonCarCount;
      if (initialFleet.count !== expectedTrafficCount) throw new Error(`${district} should contain 90 cars plus ${nonCarCount} retained non-car vehicles; got ${initialFleet.count}`);
      for (const type of expectedFamilies) {
        if (initialFleet.types[type] !== 10) throw new Error(`${district} is missing ten ${type} variants: ${JSON.stringify(initialFleet.types)}`);
      }
      const kora = initialFleet.vehicles.find(vehicle => vehicle.type === 'kora-a9-gt');
      if (!kora) throw new Error(`KORA A9 GT fleet copies missing from ${district}`);
      game.debugSetPlayerForSmoke([kora.position[0], 0.12, kora.position[2]], 90);
      game.debugUpdateDistrictTrafficForSmoke(kora.position);
      const koraReady = await game.debugEnsureTrafficVehicleForSmoke(kora.id);
      if (!koraReady) throw new Error(`KORA A9 GT model failed to load in ${district}`);
      await delay(500);
      const traffic = game.getDistrictVehicleTrafficState();
      if (traffic.activeDistrictCount !== 1) throw new Error(`Expected only the selected district to be active; got ${traffic.activeDistrictCount}`);
      const fleet = traffic.byDistrict[district];
      if (fleet.count !== expectedTrafficCount) throw new Error(`Traffic count changed during model streaming in ${district}`);
      if (fleet.modelsReady > fleet.detailedModelBudget) {
        throw new Error(`Detailed-model budget exceeded in ${district}: ${fleet.modelsReady}/${fleet.detailedModelBudget}`);
      }
      if (fleet.proxyCount + fleet.modelsReady !== fleet.count) {
        throw new Error(`Distance proxy coverage mismatch in ${district}: ${fleet.proxyCount} proxies + ${fleet.modelsReady} detailed = ${fleet.count}`);
      }
      const koraRecord = fleet.vehicles.find(vehicle => vehicle.id === kora.id);
      if (!koraRecord?.modelReady || koraRecord.assetId !== 'kora-a9-gt' || koraRecord.wheelCount !== 4) {
        throw new Error(`KORA A9 GT detailed GLB or wheel pivots missing in ${district}: ${JSON.stringify(koraRecord)}`);
      }
      reports.push({
        district,
        trafficVehicles: fleet.count,
        cars: expectedFamilies.reduce((sum, type) => sum + fleet.types[type], 0),
        koraCopies: fleet.types['kora-a9-gt'],
        loadedModels: fleet.modelsReady,
        detailBudget: fleet.detailedModelBudget,
        paintedProxyModels: fleet.proxyCount,
        koraAsset: koraRecord.assetId,
        koraWheelPivots: koraRecord.wheelCount
      });
    }
    return {
      result: 'PASS',
      streamedDistricts: reports.length,
      totalTrafficVehicles: reports.reduce((sum, report) => sum + report.trafficVehicles, 0),
      totalCars: reports.reduce((sum, report) => sum + report.cars, 0),
      carFamilies: expectedFamilies.length,
      carsPerFamily: 50,
      detailedModelBudgetRespected: reports.every(report => report.loadedModels <= report.detailBudget),
      reports
    };
  });
  if (errors.length) throw new Error('Browser errors: ' + errors.join('; '));
  console.log(JSON.stringify({ ...result, browserErrors: errors }, null, 2));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
