import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4195, origin = 'http://127.0.0.1:' + port;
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
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, screen: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(origin + '?smoke=1&stage08m=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__NAIJA_GAME__?.ready === true, null, { timeout: 90000 });

  await page.locator('#equipment-radial-trigger').click();
  await page.waitForFunction(() => document.querySelector('#equipment-radial')?.hidden === false);
  const radial = await page.locator('[data-radial-item]').count();
  if (radial !== 4) throw new Error('Radial menu did not expose all four actual gadgets: ' + radial);
  await page.locator('[data-radial-close]').click();
  await page.locator('[data-loadout="gadgets"]').click();
  const gadgetTray = await page.locator('#loadout-tray-content [data-loadout-activate]').count();
  if (gadgetTray !== 4 || await page.locator('#loadout-tray').isHidden()) {
    throw new Error('Persistent gadgets tray did not display all four real gadget actions.');
  }
  await page.locator('[data-loadout-close]').click();
  // This release intentionally exposes gadgets and unarmed combat only.
  if (await page.locator('.loadout-tools [data-loadout="weapons"]').count() !== 0) {
    throw new Error('This release must not expose a weapons loadout without weapon assets.');
  }

  await page.evaluate(() => window.__NAIJA_GAME__.debugSetPlayerForSmoke([13, 0, -34], 0));
  await page.waitForTimeout(400);
  if (!(await page.locator('#cctv-discovery').isHidden())) throw new Error('The floating nearby-camera box should no longer appear.');
  await page.evaluate(() => window.__NAIJA_GAME__.debugSetPlayerForSmoke([13, 0, -34], 0));
  await page.waitForTimeout(200);
  await page.locator('[data-slot="4"]').click();
  await page.waitForFunction(() => window.__NAIJA_FIELD_EQUIPMENT__?.getDroneState?.().active === true, null, { timeout: 3000 });
  const droneStarted = await page.evaluate(() => ({
    drone: window.__NAIJA_FIELD_EQUIPMENT__?.getDroneState?.(),
    playerControl: window.__NAIJA_GAME__?.getPlayerState?.()?.controlEnabled
  }));
  if (!droneStarted.drone?.active || droneStarted.playerControl !== false) throw new Error('Quick slot 4 did not deploy the drone and take over the camera: ' + JSON.stringify(droneStarted));
  await page.waitForFunction(() => document.querySelector('.drone-scan-button')?.hidden === false, null, { timeout: 8000 });
  const hackButton = 'drone lens scan';
  await page.evaluate(() => window.__NAIJA_DRONE_SCAN__.press());
  await page.waitForFunction(() => window.__NAIJA_DRONE_SCAN__.getState().phase === 'success', null, { timeout: 120000 });
  await page.evaluate(() => window.__NAIJA_DRONE_SCAN__.press());
  await page.waitForFunction(() => window.__NAIJA_SURVEILLANCE__?.getState?.().activeFeed?.source === 'drone', null, { timeout: 3000 });
  const feed = await page.evaluate(() => ({
    feed: window.__NAIJA_SURVEILLANCE__?.getState?.().activeFeed,
    drone: window.__NAIJA_FIELD_EQUIPMENT__?.getDroneState?.(),
    droneControlsHidden: document.querySelector('#drone-controls')?.hidden,
    cctvControlsHidden: document.querySelector('#cctv-controls')?.hidden
  }));
  if (feed.feed?.source !== 'drone' || !feed.drone?.cameraSuspended || !feed.droneControlsHidden || feed.cctvControlsHidden) {
    throw new Error('Drone-to-CCTV handoff did not suspend pilot controls and expose CCTV controls: ' + JSON.stringify(feed));
  }

  await page.evaluate(() => { for (let i = 0; i < 80; i++) window.__NAIJA_SURVEILLANCE__?.update?.(0.05); });
  const archiveCount = await page.evaluate(() => window.__NAIJA_SURVEILLANCE__?.getCameraArchive?.()?.length || 0);
  if (archiveCount < 1) throw new Error('The CCTV session did not create any activity snapshots');
  await page.locator('[data-cctv-action="archive-next"]').click();
  const playback = await page.evaluate(() => window.__NAIJA_SURVEILLANCE__?.getState?.()?.activeFeed);
  if (!playback?.archiveMode) throw new Error('CCTV activity archive did not open a snapshot');
  await page.locator('[data-cctv-action="archive-live"]').click();
  const live = await page.evaluate(() => window.__NAIJA_SURVEILLANCE__?.getState?.()?.activeFeed);
  if (live?.archiveMode) throw new Error('CCTV archive did not return to live mode');

  await page.locator('[data-cctv-action="close"]').click();
  await page.waitForFunction(() => window.__NAIJA_FIELD_EQUIPMENT__?.getDroneState?.().active === true &&
    window.__NAIJA_FIELD_EQUIPMENT__?.getDroneState?.().cameraSuspended === false, null, { timeout: 3000 });
  const returned = await page.evaluate(() => ({
    drone: window.__NAIJA_FIELD_EQUIPMENT__?.getDroneState?.(),
    droneControlsHidden: document.querySelector('#drone-controls')?.hidden,
    feed: window.__NAIJA_SURVEILLANCE__?.getState?.()?.activeFeed
  }));
  if (returned.feed || returned.droneControlsHidden || !returned.drone?.active) throw new Error('Closing CCTV did not restore the still-flying drone view: ' + JSON.stringify(returned));
  const droneMovement = await page.evaluate(() => {
    const equipment = window.__NAIJA_FIELD_EQUIPMENT__;
    const before = equipment.getDroneState();
    equipment.setDroneInput(1, 0);
    for (let i = 0; i < 20; i++) equipment.update(0.05);
    equipment.setDroneInput(0, 0);
    const afterStrafe = equipment.getDroneState();
    equipment.setDroneVertical(1);
    for (let i = 0; i < 20; i++) equipment.update(0.05);
    equipment.setDroneVertical(0);
    equipment.setDronePan(1);
    for (let i = 0; i < 10; i++) equipment.update(0.05);
    equipment.setDronePan(0);
    const afterFlight = equipment.getDroneState();
    return { before, afterStrafe, afterFlight };
  });
  if (Math.hypot(droneMovement.afterStrafe.position[0] - droneMovement.before.position[0], droneMovement.afterStrafe.position[2] - droneMovement.before.position[2]) < 0.5 ||
      droneMovement.afterFlight.altitudeMetres < droneMovement.afterStrafe.altitudeMetres + 0.5 ||
      droneMovement.afterFlight.headingRadians < droneMovement.afterStrafe.headingRadians + 0.1) {
    throw new Error('Scout drone strafe, ascent or yaw controls did not change its state: ' + JSON.stringify(droneMovement));
  }
  await page.locator('[data-drone-action="recall"]').click();
  await page.waitForFunction(() => window.__NAIJA_FIELD_EQUIPMENT__?.getDroneState?.().active === false, null, { timeout: 3000 });
  if (errors.length) throw new Error('Browser console errors: ' + JSON.stringify(errors));
  await page.screenshot({ path: 'artifacts/stage-10-mobile-loadout.png', fullPage: false });
  console.log(JSON.stringify({ result: 'PASS', viewport: '844x390 mobile landscape', radialGadgets: radial, quickSlotDroneDeployment: droneStarted, hackButton, droneCctvFeed: feed.feed, archiveCount, archivePlayback: playback.archiveMode, returnedToDrone: returned.drone.active && !returned.drone.cameraSuspended, droneMovement, browserErrors: errors }, null, 2));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
