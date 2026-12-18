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
    const reports = [];
    for (const district of districts) {
      const first = initial.byDistrict[district].vehicles[0];
      game.debugSetPlayerForSmoke([first.position[0] + 2.5, 0.12, first.position[2]], 90);
      game.debugUpdateDistrictTrafficForSmoke(first.position);
      const loaded = await game.debugEnsureDistrictTrafficAssetsForSmoke(district);
      const expectedPool = Math.min(loaded.total, loaded.poolLimit || loaded.total);
      if (loaded.state !== 'ready' || loaded.ready !== expectedPool || loaded.ready <= 0) {
        throw new Error(`Traffic model stream failed in ${district}: ${JSON.stringify(loaded)}`);
      }
      const trafficState = game.getDistrictVehicleTrafficState();
      if (trafficState.activeDistrictCount !== 1) {
        throw new Error(`Expected exactly one active district fleet while streaming ${district}; got ${trafficState.activeDistrictCount}`);
      }
      const fleet = trafficState.byDistrict[district];
      const loadedVehicles = fleet.vehicles.filter(vehicle => vehicle.modelReady);
      const incomplete = loadedVehicles.filter(vehicle => !vehicle.assetId || vehicle.meshInstanceCount < 1 || vehicle.wheelCount !== ({saloon:4,hatchback:4,suv:4,executive:4,taxi:4,'station-wagon':4,'police-car':4,ambulance:4,'light-truck':4,'city-bus':4,danfo:4,minibus:4,'delivery-van':4,'service-van':4,pickup:4,keke:3,okada:2,tractor:4}[vehicle.type]));
      if (loadedVehicles.length !== loaded.ready || incomplete.length) {
        throw new Error(`Missing GLB mesh or wheel pivots in streamed pool for ${district}: ${JSON.stringify({loaded: loadedVehicles.length, expected: loaded.ready, incomplete})}`);
      }
      reports.push({
        district,
        vehicles: fleet.count,
        loadedModels: fleet.modelsReady,
        modelPoolLimit: loaded.poolLimit,
        uniqueModels: [...new Set(loadedVehicles.map(vehicle => vehicle.assetId))],
        totalMeshInstances: loadedVehicles.reduce((sum, vehicle) => sum + vehicle.meshInstanceCount, 0),
        wheelPivotsVerified: loadedVehicles.reduce((sum, vehicle) => sum + vehicle.wheelCount, 0)
      });
    }
    return {
      result: 'PASS',
      streamedDistricts: reports.length,
      trafficVehiclesVerified: reports.reduce((sum, report) => sum + report.vehicles, 0),
      detailedModelsVerified: reports.reduce((sum, report) => sum + report.loadedModels, 0),
      modelPoolLimits: [...new Set(reports.map(report => report.modelPoolLimit))],
      distinctAssetModels: [...new Set(reports.flatMap(report => report.uniqueModels))].length,
      reports
    };
  });
  if (errors.length) throw new Error('Browser errors: ' + errors.join('; '));
  console.log(JSON.stringify({ ...result, browserErrors: errors }, null, 2));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
