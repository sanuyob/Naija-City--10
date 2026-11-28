import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4196, origin = 'http://127.0.0.1:' + port;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  let ready = false;
  for (let i = 0; i < 80; i++) {
    try { const response = await fetch(origin); if (response.ok) { ready = true; break; } } catch {}
    if (server.exitCode !== null) throw new Error('Vite server exited');
    await delay(350);
  }
  if (!ready) throw new Error('Vite server did not become ready');
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '?smoke=breakable-props', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__NAIJA_GAME__?.ready && window.__NAIJA_GAME__?.getVehicleState?.()?.modelReady, null, { timeout: 120000 });

  const before = await page.evaluate(() => {
    const stage = window.__NAIJA_GAME__?.stage08C;
    const props = stage?.collisionProxies?.filter(item => item.breakable) || [];
    return {
      state: window.__NAIJA_GAME__?.getVehicleState?.()?.breakableProps,
      props: props.map(item => ({
        id: item.id, kind: item.breakableKind, position: item.position,
        liveVisual: item.visualEntity?.enabled !== false
      })),
      count: props.length
    };
  });
  if (before.count < 8 || before.state?.active !== before.count) {
    throw new Error('Breakable roadside prop colliders were not registered in Bullet: ' + JSON.stringify(before));
  }

  await page.evaluate(() => window.__NAIJA_GAME__.debugEnterVehicleForSmoke());
  const entry = await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(90, null, 0.05));
  if (!entry.vehicle?.occupied) throw new Error('Smoke driver could not finish the existing sedan entry transition.');
  await page.evaluate(() => {
    window.__NAIJA_GAME__.debugSetVehiclePositionForSmoke([-25.4, 0.94, -140], 0);
    window.__NAIJA_GAME__.debugSetVehicleInputForSmoke(0, true, false);
  });
  const drive = await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(120, null, 0.05));
  await page.evaluate(() => window.__NAIJA_GAME__.debugClearVehicleInputForSmoke());
  const afterImpact = await page.evaluate(() => ({
    state: window.__NAIJA_GAME__?.getVehicleState?.(),
    props: (window.__NAIJA_GAME__?.stage08C?.collisionProxies || [])
      .filter(item => item.breakable)
      .map(item => ({ id: item.id, enabled: item.visualEntity?.enabled, destroyed: item.visualEntity?._destroyed === true, parentPresent: Boolean(item.visualEntity?.parent), parentName: item.visualEntity?.parent?.name })),
    vfx: window.__NAIJA_GAME__?.getVfxState?.()
  }));
  const destroyed = afterImpact.props.filter(item => !item.parentPresent || item.destroyed || item.enabled === false);
  if (afterImpact.state?.breakableProps?.destroyed < 1 || destroyed.length < 1) {
    throw new Error('A strong vehicle impact did not destroy a roadside prop: ' + JSON.stringify({ before, drive, afterImpact }));
  }
  const destroyedCount = afterImpact.state.breakableProps.destroyed;
  const impactEffects = afterImpact.vfx?.byType?.collision || 0;

  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehicleInputForSmoke(0, false, true));
  const continuation = await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(20, null, 0.05));
  await page.evaluate(() => window.__NAIJA_GAME__.debugClearVehicleInputForSmoke());
  const afterContinuation = await page.evaluate(() => ({
    state: window.__NAIJA_GAME__.getVehicleState(),
    vfx: window.__NAIJA_GAME__.getVfxState()
  }));
  if (afterContinuation.state.breakableProps.destroyed !== destroyedCount ||
      afterContinuation.state.breakableProps.active !== before.count - destroyedCount ||
      afterContinuation.state.breakableProps.eventCount !== 0 ||
      afterContinuation.vfx?.byType?.collision !== impactEffects ||
      afterContinuation.state.position[2] <= afterImpact.state.position[2] + 0.1) {
    throw new Error('The destroyed prop produced repeat events or the vehicle remained stuck: ' + JSON.stringify({ afterImpact: afterImpact.state, afterContinuation, impactEffects, destroyedCount, continuation }));
  }
  if (errors.length) throw new Error('Browser errors: ' + JSON.stringify(errors));
  console.log(JSON.stringify({
    result: 'PASS',
    registeredBreakableProps: before.count,
    firstImpactDestroyed: destroyed.slice(0, 1),
    destroyedCount,
    collisionVfxParticles: impactEffects,
    vehicleContinuedAfterImpact: true,
    vehiclePositionAfterImpact: afterImpact.state.position,
    vehiclePositionAfterContinuation: afterContinuation.state.position,
    duplicateDestroyOrVfxEvents: false,
    browserErrors: errors
  }, null, 2));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
