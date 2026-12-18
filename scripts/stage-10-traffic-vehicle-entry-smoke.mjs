import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4198;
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
  await page.goto(origin + '?smoke=traffic-car-entry', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__NAIJA_GAME__?.ready && window.__NAIJA_GAME__?.getVehicleState?.()?.modelReady, null, { timeout: 120000 });
  const results = await page.evaluate(async () => {
    const game = window.__NAIJA_GAME__;
    const carTypes = new Set(['saloon','hatchback','suv','taxi','executive','station-wagon','police-car','pickup','kora-a9-gt']);
    const initial = game.getDistrictVehicleTrafficState();
    const targets = Object.entries(initial.byDistrict).flatMap(([district, fleet]) => fleet.vehicles
      .filter(vehicle => carTypes.has(vehicle.type)).map(vehicle => ({ district, ...vehicle })));
    const checked = [];
    for (const target of targets) {
      game.debugSetPlayerForSmoke([target.position[0] + 3.0, 0.12, target.position[2]], 90);
      game.debugUpdateDistrictTrafficForSmoke(target.position);
      const assetState = await game.debugEnsureDistrictTrafficAssetsForSmoke(target.district);
      if (assetState.state !== 'ready') throw new Error(`Traffic GLB assets did not become ready in ${target.district}: ${JSON.stringify(assetState)}`);
      const currentTarget = game.getDistrictVehicleTrafficState().byDistrict[target.district].vehicles.find(vehicle => vehicle.id === target.id);
      if (!currentTarget?.modelReady) throw new Error(`GLB model did not attach to ${target.id}: ${JSON.stringify(currentTarget)}`);
      // Place the test player at the selected vehicle's current live position. A fixed side offset can land closer to another moving car in dense traffic.
      const approach = [currentTarget.position[0], 0.12, currentTarget.position[2]];
      game.debugSetPlayerForSmoke(approach, 90);
      const candidate = game.debugFindNearbyTrafficCarForSmoke(approach);
      if (!candidate || candidate.id !== target.id) throw new Error(`Selection failed for ${target.id}: ${JSON.stringify(candidate)}`);
      if (!candidate.assetId || candidate.wheelCount !== 4) throw new Error(`Traffic car is not using its real GLB and four wheel pivots: ${JSON.stringify(candidate)}`);
      if (!game.debugEnterNearestTrafficCarForSmoke()) throw new Error(`Entry did not start for ${target.id}`);
      const transition = game.debugAdvanceVehicleForSmoke(100, null, 0.05);
      const driving = transition.vehicle;
      if (!driving?.occupied || driving.trafficVehicleId !== target.id || driving.vehicleType !== target.type || !driving.trafficAssetId || driving.trafficVisualWheelCount !== 4) {
        throw new Error(`Control transfer failed for ${target.id}: ${JSON.stringify(driving)}`);
      }
      const during = game.getDistrictVehicleTrafficState().byDistrict[target.district].vehicles.find(vehicle => vehicle.id === target.id);
      if (!during?.playerControlled) throw new Error(`AI did not pause for ${target.id}`);
      game.debugSetVehicleInputForSmoke(0, true, false);
      // Engine startup, contact resolution and the seat-entry handoff can leave
      // a short initial interval with almost no speed. Keep throttle applied in
      // bounded 1.5s steps until wheel rotation and real displacement are both
      // visible, with a strict 6s cap for genuinely blocked vehicles.
      let drive = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        drive = game.debugAdvanceVehicleForSmoke(30, null, 0.05);
        const displacement = Math.hypot(drive.vehicle.position[0] - driving.position[0], drive.vehicle.position[2] - driving.position[2]);
        if (drive.vehicle.trafficVisualWheelSpinRadians > 0.01 && displacement >= 0.1) break;
      }
      game.debugClearVehicleInputForSmoke();
      let koraAerial = null;
      if (target.type === 'kora-a9-gt') {
        koraAerial = await page.evaluate(() => {
          const game = window.__NAIJA_GAME__;
          const boostStarted = game.debugActivateVehicleBoostForSmoke();
          const boostState = game.getVehicleState();
          game.debugAdvanceVehicleForSmoke(2);
          const barrelRollStarted = game.debugActivateVehicleBarrelRollForSmoke();
          const barrelState = game.getVehicleState();
          const afterFlight = game.debugAdvanceVehicleForSmoke(310).vehicle;
          const jumpStarted = game.debugActivateVehicleJumpForSmoke();
          const beforeJump = game.getVehicleState();
          const afterJump = game.debugAdvanceVehicleForSmoke(8).vehicle;
          return { boostStarted, boostState, barrelRollStarted, barrelState, afterFlight, jumpStarted, beforeJump, afterJump };
        });
        if (!koraAerial.boostStarted || koraAerial.boostState.maxSpeedKmh !== 700 ||
            koraAerial.boostState.flightTimeRemaining < 4.5 || !koraAerial.boostState.koraThrusterFxReady ||
            !koraAerial.barrelRollStarted || koraAerial.barrelState.barrelRollRemaining <= 0 ||
            koraAerial.afterFlight.flightMode || !koraAerial.jumpStarted ||
            !(koraAerial.afterJump.position[1] > koraAerial.beforeJump.position[1])) {
          throw new Error('KORA speed, thruster flight, barrel roll or normal jump check failed: ' + JSON.stringify(koraAerial));
        }
      }
      if (!(drive.vehicle.trafficVisualWheelSpinRadians > 0.01)) {
        throw new Error(`Visual wheel pivots did not animate on ${target.id} after ${drive.frames} frames: ${JSON.stringify({speedKmh:drive.vehicle.speedKmh,wheelSpin:drive.vehicle.trafficVisualWheelSpinRadians,position:drive.vehicle.position,physics:drive.vehicle.dynamics})}`);
      }
      if (Math.hypot(drive.vehicle.position[0] - driving.position[0], drive.vehicle.position[2] - driving.position[2]) < 0.1) {
        throw new Error(`Player input did not move ${target.id} after ${drive.frames} frames: ${JSON.stringify({speedKmh:drive.vehicle.speedKmh,position:drive.vehicle.position,dynamics:drive.vehicle.dynamics})}`);
      }
      if (!game.debugExitVehicleForSmoke()) throw new Error(`Exit failed for ${target.id}`);
      const after = game.getVehicleState();
      const resumed = game.getDistrictVehicleTrafficState().byDistrict[target.district].vehicles.find(vehicle => vehicle.id === target.id);
      if (after.occupied || after.trafficVehicleId || !resumed || resumed.playerControlled) {
        throw new Error(`Player/AI ownership was not restored for ${target.id}: ${JSON.stringify({after,resumed})}`);
      }
      checked.push({ id: target.id, type: target.type, district: target.district, assetId: candidate.assetId, wheelPivots: candidate.wheelCount, movedMetres: Number(Math.hypot(drive.vehicle.position[0] - driving.position[0], drive.vehicle.position[2] - driving.position[2]).toFixed(2)), speedKmh: drive.vehicle.speedKmh, koraAerial: koraAerial ? { topSpeedCap: koraAerial.boostState.maxSpeedKmh, flightSeconds: koraAerial.boostState.flightTimeRemaining, barrelRoll: koraAerial.barrelRollStarted, normalJump: koraAerial.jumpStarted } : null });
    }
    return { result: 'PASS', enterableTrafficCarsChecked: checked.length, districts: [...new Set(checked.map(item => item.district))], vehicleTypes: [...new Set(checked.map(item => item.type))], assetModels: [...new Set(checked.map(item => item.assetId))], checked };
  });
  if (errors.length) throw new Error('Browser errors: ' + errors.join('; '));
  console.log(JSON.stringify({ ...results, browserErrors: errors }, null, 2));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
