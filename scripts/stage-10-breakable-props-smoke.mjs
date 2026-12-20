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
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '?smoke=breakable-props', { waitUntil: 'domcontentloaded' });
  try {
    await page.waitForFunction(() => window.__NAIJA_GAME__?.ready && window.__NAIJA_GAME__?.getVehicleState?.()?.modelReady, null, { timeout: 120000 });
  } catch (error) {
    const diagnostic = await page.evaluate(() => ({
      gameReady: window.__NAIJA_GAME__?.ready,
      playerCharacterReady: window.__NAIJA_GAME__?.playerCharacterReady,
      vehicle: window.__NAIJA_GAME__?.getVehicleState?.(),
      paused: window.__NAIJA_RPG_PAUSED__
    }));
    throw new Error('Breakable-prop browser scene did not become ready: ' + JSON.stringify({ diagnostic, errors, error: error.message }));
  }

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
  let drive = null;
  for (let frame = 0; frame < 120; frame += 10) {
    drive = await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(10, null, 0.05));
    if (drive.vehicle?.breakableProps?.destroyed > 0) break;
  }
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
  const lifetime = await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(100, null, 0.05));
  const afterLifetime = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState().breakableProps);
  const impactEvent = afterImpact.state.breakableProps.lastBreakageEvent;
  const effectPoolReturned = impactEvent?.debrisCount > 0
    ? afterLifetime.debrisPooled >= 1
    : impactEvent?.lod === 'low' && afterLifetime.debrisBodiesAllocated === 0;
  if (afterImpact.state.breakableProps.debrisActive > 12 ||
      afterImpact.state.breakableProps.debrisBodiesAllocated > 36 ||
      afterLifetime.debrisActive !== 0 || !effectPoolReturned ||
      afterLifetime.debrisBodiesAllocated > 36) {
    throw new Error('Environmental debris exceeded its budget or did not return to the pool: ' + JSON.stringify({ afterImpact: afterImpact.state.breakableProps, afterLifetime, lifetime }));
  }
  const restoredId = destroyed[0]?.id;
  const restored = await page.evaluate(id => window.__NAIJA_GAME__.debugRestoreEnvironmentalPropForSmoke(id), restoredId);
  const restoredState = await page.evaluate(id => ({
    state: window.__NAIJA_GAME__.getVehicleState().breakableProps,
    prop: window.__NAIJA_GAME__.stage08C.collisionProxies.find(item => item.id === id)
  }), restoredId);
  if (!restored || restoredState.prop?.visualEntity?.enabled === false ||
      restoredState.state.active !== afterLifetime.active + 1) {
    throw new Error('A temporary scenery break did not restore its static prop and collider: ' + JSON.stringify({ restored, restoredState }));
  }
  if (errors.length) throw new Error('Browser errors: ' + JSON.stringify(errors));
  console.log(JSON.stringify({
    result: 'PASS',
    registeredBreakableProps: before.count,
    firstImpactDestroyed: destroyed.slice(0, 1),
    destroyedCount,
    collisionVfxParticles: impactEffects,
    debrisLod: impactEvent?.lod || null,
    debrisFragmentsSpawned: impactEvent?.debrisCount ?? null,
    vehicleContinuedAfterImpact: true,
    vehiclePositionAfterImpact: afterImpact.state.position,
    vehiclePositionAfterContinuation: afterContinuation.state.position,
    duplicateDestroyOrVfxEvents: false,
    debrisPool: { activeAfterImpact: afterImpact.state.breakableProps.debrisActive, pooledAfterLifetime: afterLifetime.debrisPooled, allocatedMaximum: afterLifetime.debrisBodiesAllocated },
    staticPropRestored: restored,
    browserErrors: errors
  }, null, 2));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
