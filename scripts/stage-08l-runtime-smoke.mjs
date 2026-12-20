import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4187;
const origin = 'http://127.0.0.1:' + port;
const reviewDir = new URL('../artifacts/stage-08l-review/', import.meta.url);
await mkdir(reviewDir, { recursive: true });

const districts = [
  { key: 'alimosho', x: -250, z: 390, camera: [-214, 10, 434], target: [-250, 2, 390] },
  { key: 'lekki', x: 250, z: 270, camera: [210, 13, 310], target: [250, 3, 270] },
  { key: 'victoriaIsland', x: 250, z: 45, camera: [315, 28, 120], target: [250, 16, 45] },
  { key: 'ekoAtlantic', x: 500, z: 45, camera: [585, 26, 120], target: [535, 8, 45] },
  { key: 'ekiti', x: -250, z: 650, camera: [-210, 16, 700], target: [-250, 3, 650] }
];

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  let ready = false;
  for (let i = 0; i < 80; i++) {
    try {
      const response = await fetch(origin);
      if (response.ok) { ready = true; break; }
    } catch {}
    if (server.exitCode !== null) throw new Error('Vite preview exited with code ' + server.exitCode);
    await delay(350);
  }
  if (!ready) throw new Error('Vite preview did not become ready');

  browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 1024, height: 640 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(origin + '?smoke=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__NAIJA_GAME__?.ready === true, null, { timeout: 90000 });
  await page.waitForFunction(() => window.__NAIJA_RENDER_DIAGNOSTICS__?.drawCallCount > 0, null, { timeout: 25000 });

  const baseline = await page.evaluate(() => {
    const g = window.__NAIJA_GAME__;
    return {
      stage: g.stage08L?.stage,
      districtKeys: Object.keys(g.stage08L?.districts || {}),
      mapPins: g.stage08L?.mapRecords?.length || 0,
      roadNetwork: g.stage08L?.roadNetwork || null,
      staticBatch: g.getStaticBatchState?.().stage08L || null,
      stage08QBatching: g.getStaticBatchState?.().stage08Q || null,
      renderBreakdown: g.getRenderBreakdown?.() || null,
      worldMapCount: g.getWorldIdentityState?.().count || 0,
      farClip: window.__NAIJA_RENDER_DIAGNOSTICS__?.camera?.farClip || null
    };
  });
  if (baseline.stage !== '08L' || baseline.districtKeys.length !== 5 || baseline.mapPins !== 5 || baseline.roadNetwork?.interDistrictConnectors !== 6) {
    throw new Error('Stage 08L runtime manifest failed: ' + JSON.stringify(baseline));
  }

  const probes = [];
  await page.evaluate(() => { window.__NAIJA_RPG_PAUSED__ = false; });
  for (const district of districts) {
    await page.evaluate(({ key, x, z }) => {
      window.__NAIJA_GAME__.debugSetPlayerForSmoke([x, 0, z], 0);
    }, district);
    await page.waitForFunction(key => window.__NAIJA_GAME__?.stage08L?.districtRoots?.[key]?.enabled === true, district.key, { timeout: 5000 });
    await page.evaluate(({ camera, target }) => {
      window.__NAIJA_RPG_PAUSED__ = true;
      const g = window.__NAIJA_GAME__;
      g.debugSetCameraForSmoke(camera, target);
      g.debugSetCameraFarClipForSmoke(300);
    }, district);
    await page.waitForTimeout(120);
    const result = await page.evaluate(({ key, x, z }) => {
      const g = window.__NAIJA_GAME__;
      const position = g.getPlayerState?.().position || [];
      const root = g.stage08L?.districtRoots?.[key];
      const ground = g.getGroundProbe?.([x, 4, z], [x, -2, z]) || null;
      return {
        district: key,
        rootActive: root?.enabled === true,
        playerPosition: position,
        groundHit: Boolean(ground),
        groundNormalY: ground?.normal?.[1] ?? null,
        groundSurface: ground?.surface ?? null,
        visibleChildren: root?.children?.length ?? 0
      };
    }, district);
    if (!result.rootActive || result.visibleChildren < 20 || !result.groundHit || (result.groundNormalY ?? 0) < 0.5) {
      throw new Error('District walkability/stream activation failed: ' + JSON.stringify(result));
    }
    probes.push(result);
    await page.evaluate(() => { window.__NAIJA_RPG_PAUSED__ = false; });
  }

  // Probe the actual new 5 km Alimosho tile, separately from the retained old gateway.
  const alimoshoManifest = JSON.parse(await readFile(new URL('../public/assets/fictional-lagos/alimosho/stage-08q-alimosho-buildings-manifest.json', import.meta.url), 'utf8'));
  const tileCenter = [-3300, 0, 390];
  const pillarPlacement = alimoshoManifest.placements
    .filter(item => item.model === 'pillar-front-duplex')
    .sort((a, b) => Math.hypot(a.position[0] - tileCenter[0], a.position[2] - tileCenter[2]) - Math.hypot(b.position[0] - tileCenter[0], b.position[2] - tileCenter[2]))[0];
  if (!pillarPlacement) throw new Error('No pillar-front Alimosho placements in the runtime manifest');
  const pillarProbe = { id: pillarPlacement.id, position: pillarPlacement.position };
  await page.evaluate(({ position }) => {
    window.__NAIJA_RPG_PAUSED__ = false;
    window.__NAIJA_GAME__.debugSetPlayerForSmoke(position, 0);
  }, pillarProbe);
  await page.waitForFunction(() => window.__NAIJA_GAME__?.getStage08RState?.().active === true, null, { timeout: 12000 });
  await page.waitForFunction(id => window.__NAIJA_GAME__?.getStage08PState?.().placements?.some(item => item.id === id && item.visible), pillarProbe.id, { timeout: 20000 });
  await page.evaluate(({ position }) => {
    const g = window.__NAIJA_GAME__;
    window.__NAIJA_RPG_PAUSED__ = true;
    g.debugSetCameraForSmoke([position[0] - 30, 17, position[2] + 32], [position[0], 3, position[2]]);
    g.debugSetCameraFarClipForSmoke(260);
  }, pillarProbe);
  await page.waitForTimeout(250);
  const alimoshoTileProbe = await page.evaluate(({ id, position }) => {
    const g = window.__NAIJA_GAME__;
    const ground = g.getGroundProbe?.([position[0], 4, position[2]], [position[0], -2, position[2]]) || null;
    const state = g.getStage08RState?.() || null;
    const building = g.getStage08PState?.().placements?.find(item => item.id === id) || null;
    return {
      active: state?.active === true,
      tileMetres: state?.tileMetres,
      groundColliderCount: state?.groundColliders || 0,
      roadPolygons: state?.roadPolygons || 0,
      groundHit: Boolean(ground),
      groundSurface: ground?.surface || null,
      groundNormalY: ground?.normal?.[1] ?? null,
      streamedPillarVisible: building?.visible === true,
      streamedPillarTier: building?.tier || null,
      pillarPlacement: id
    };
  }, pillarProbe);
  if (!alimoshoTileProbe.active || alimoshoTileProbe.groundColliderCount !== 263 || !alimoshoTileProbe.groundHit || (alimoshoTileProbe.groundNormalY ?? 0) < 0.5 || !alimoshoTileProbe.streamedPillarVisible) {
    throw new Error('Alimosho 5km runtime/stream/ground probe failed: ' + JSON.stringify(alimoshoTileProbe));
  }
  probes.push({ district: 'alimosho-5km-tile', ...alimoshoTileProbe });
  await page.evaluate(() => { window.__NAIJA_RPG_PAUSED__ = false; });

  if (errors.length) throw new Error('Browser errors: ' + JSON.stringify(errors));
  const summary = {
    result: 'PASS',
    viewport: '1024x640 Chromium / SwiftShader',
    baseline,
    districtGroundAndStreamingProbes: probes,
    browserErrors: errors,
    limitation: 'Software WebGL validation only; this is not a physical Android performance or thermal test.'
  };
  await writeFile(new URL('runtime-summary.json', reviewDir), JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
