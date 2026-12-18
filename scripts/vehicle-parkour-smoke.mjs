import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4188;
const origin = 'http://127.0.0.1:' + port;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
let browser;

try {
  let ready = false;
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(origin)).ok) { ready = true; break; }
    } catch {}
    if (server.exitCode !== null) throw new Error('Preview exited with ' + server.exitCode);
    await delay(300);
  }
  if (!ready) throw new Error('Preview did not start');

  browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader']
  });
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto(origin + '?smoke=vehicle-parkour', { waitUntil: 'networkidle' });
  await page.waitForFunction(() =>
    window.__NAIJA_GAME__?.ready &&
    window.__NAIJA_GAME__?.playerCharacterReady &&
    window.__NAIJA_GAME__?.getVehicleState?.()?.modelReady,
    null, { timeout: 120000 }
  );
  await page.waitForFunction(() => window.__NAIJA_GAME__?.getPhysicsState?.().player.steps > 10, null, { timeout: 30000 });

  const inventory = await page.evaluate(() => ({
    buildings: window.__NAIJA_GAME__.buildingRoofRoutes,
    accessPoints: window.__NAIJA_GAME__.buildingAccessPoints,
    traversal: window.__NAIJA_GAME__.getTraversalState(),
    vehicle: window.__NAIJA_GAME__.getVehicleState(),
    controls: ['vehicle-controls', 'drive-accelerate', 'drive-brake', 'drive-left', 'drive-right', 'drive-exit', 'drive-boost'].map(id => !!document.getElementById(id))
  }));
  if (inventory.buildings !== 387 || inventory.accessPoints !== 1548 ||
      inventory.traversal.buildingRouteCount !== 387 ||
      inventory.traversal.buildingAccessPointCount !== 1548 ||
      inventory.vehicle.wheelCount !== 4 ||
      !String(inventory.vehicle.modelSource).includes('EkoMotion V1 AeroHalo') ||
      !inventory.vehicle.liftSystemReady ||
      !inventory.vehicle.modelParts?.driverDoor ||
      !inventory.vehicle.modelParts?.driverWindow ||
      !inventory.vehicle.modelParts?.passengerDoor ||
      !inventory.vehicle.modelParts?.passengerWindow ||
      !inventory.vehicle.modelParts?.steeringWheel ||
      inventory.vehicle.wheelAlignmentMaxError === null ||
      !inventory.vehicle.playerCarColliderReady ||
      inventory.controls.some(value => !value)) {
    throw new Error('Building access or vehicle asset contract failed: ' + JSON.stringify(inventory));
  }

  const carCollision = await page.evaluate(() => window.__NAIJA_GAME__.debugProbeVehicleColliderForSmoke());
  const bodyCollision = await page.evaluate(() => window.__NAIJA_GAME__.debugProbeVehicleBodyCollisionForSmoke());
  if (!carCollision.vehicleColliderReady || !carCollision.hit || carCollision.hit.surface !== 'metal' ||
      !bodyCollision.vehicleColliderReady || !bodyCollision.blockedByCar || bodyCollision.finalOffset < 1.25 || bodyCollision.movementTowardCar < .65) {
    throw new Error('The sedan must physically stop the player capsule, not merely be raycast-visible: ' + JSON.stringify({carCollision,bodyCollision}));
  }
  const entered = await page.evaluate(() => window.__NAIJA_GAME__.debugEnterVehicleForSmoke());
  const enteringState = await page.evaluate(() => ({
    vehicle:window.__NAIJA_GAME__.getVehicleState(),
    visible:window.__NAIJA_GAME__.getPlayerState().visible,
    controllerEnabled:window.__NAIJA_GAME__.getPlayerState().controlEnabled,
    bodyEnabled:window.__NAIJA_GAME__.getPhysicsState().player.playerBodyEnabled,
    hudHidden:document.querySelector('#vehicle-controls')?.hidden
  }));
  if (!entered || !enteringState.vehicle.entering || enteringState.vehicle.entryPhase !== 'approach' || !enteringState.visible ||
      enteringState.controllerEnabled || enteringState.bodyEnabled !== true || !enteringState.hudHidden) {
    throw new Error('Visible, collision-aware vehicle approach did not start: ' + JSON.stringify(enteringState));
  }
  // The full city scene is intentionally heavy in SwiftShader. Advance the
  // vehicle entry's fixed-step state deterministically instead of waiting on
  // wall-clock animation frames from a software renderer.
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(140));
  await page.waitForFunction(() => {
    const car=window.__NAIJA_GAME__?.getVehicleState?.();
    return car?.entryPhase==='door' && car?.entryAnimation==='Ara_DoorOpen' && car?.modelParts?.driverDoorAngle>15;
  }, null, { timeout: 45000 });
  const doorPose=await page.evaluate(()=>({vehicle:window.__NAIJA_GAME__.getVehicleState(),animation:window.__NAIJA_GAME__.getHeroAnimationState()}));
  if(doorPose.animation.activeClip!=='Open door'||!doorPose.vehicle.entering){
    throw new Error('Ara must visibly play the dedicated door-opening pose: '+JSON.stringify(doorPose));
  }
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(40));
  await page.waitForFunction(() => {
    const car=window.__NAIJA_GAME__?.getVehicleState?.();
    return car?.entryPhase==='seat' && car?.entryAnimation==='Ara_EnterVehicle';
  }, null, { timeout: 15000 });
  const seatPose=await page.evaluate(()=>({vehicle:window.__NAIJA_GAME__.getVehicleState(),animation:window.__NAIJA_GAME__.getHeroAnimationState(),visible:window.__NAIJA_GAME__.getPlayerState().visible}));
  if(seatPose.animation.activeClip!=='Board convertible (driver)'||!seatPose.visible||seatPose.vehicle.playerCarColliderReady!==true){
    throw new Error('Ara must play the dedicated seat-entry pose while visible: '+JSON.stringify(seatPose));
  }
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(60));
  try {
    await page.waitForFunction(() => window.__NAIJA_GAME__?.getVehicleState?.().occupied === true, null, { timeout: 20000 });
  } catch (error) {
    const state=await page.evaluate(()=>window.__NAIJA_GAME__?.getVehicleState?.());
    if(!state?.occupied)throw new Error('Vehicle entry did not complete: '+JSON.stringify({state,browserErrors:errors,waitError:error.message}));
  }
  const seated = await page.evaluate(() => ({
    vehicle:window.__NAIJA_GAME__.getVehicleState(),
    controllerEnabled:window.__NAIJA_GAME__.getPlayerState().controlEnabled,
    bodyEnabled:window.__NAIJA_GAME__.getPhysicsState().player.playerBodyEnabled,
    visible:window.__NAIJA_GAME__.getPlayerState().visible,
    hudHidden:document.querySelector('#vehicle-controls')?.hidden
  }));
  if (!seated.vehicle.occupied || seated.vehicle.entering || seated.controllerEnabled || seated.bodyEnabled || seated.visible || seated.hudHidden) {
    throw new Error('Vehicle enter handoff did not finish: ' + JSON.stringify(seated));
  }
  await page.waitForFunction(() => window.__NAIJA_GAME__?.getVehicleState?.().modelParts?.driverDoorAngle < 2, null, { timeout: 20000 });

  // Check both control layouts. Two-Handed is the default: steering left,
  // accelerator/brake right. One-Handed moves those axes onto the thumb stick.
  const twoHandedLayout=await page.evaluate(()=>({
    mode:window.__NAIJA_RPG_UI__?.getVehicleControlsMode?.(),
    pedalDisplay:getComputedStyle(document.querySelector('.drive-pedals')).display,
    steeringDisplay:getComputedStyle(document.querySelector('.drive-steering')).display
  }));
  if(twoHandedLayout.mode!=='two-handed'||twoHandedLayout.pedalDisplay==='none'||twoHandedLayout.steeringDisplay==='none'){
    throw new Error('Two-Handed vehicle controls must be visible by default: '+JSON.stringify(twoHandedLayout));
  }
  await page.evaluate(()=>window.__NAIJA_RPG_UI__?.setVehicleControlsMode?.('one-handed'));
  const oneHandedLayout=await page.evaluate(()=>({
    mode:window.__NAIJA_RPG_UI__?.getVehicleControlsMode?.(),
    pedalDisplay:getComputedStyle(document.querySelector('.drive-pedals')).display,
    steeringDisplay:getComputedStyle(document.querySelector('.drive-steering')).display,
    stickDisplay:getComputedStyle(document.querySelector('#move-joystick')).display
  }));
  if(oneHandedLayout.mode!=='one-handed'||oneHandedLayout.pedalDisplay!=='none'||oneHandedLayout.steeringDisplay!=='none'||oneHandedLayout.stickDisplay==='none'){
    throw new Error('One-Handed layout must hide the arrow buttons and expose the thumb stick: '+JSON.stringify(oneHandedLayout));
  }
  await page.evaluate(()=>window.__NAIJA_RPG_UI__?.setVehicleControlsMode?.('two-handed'));

  async function holdButton(selector,physicsFrames){
    const box=await page.locator(selector).boundingBox();
    if(!box)throw new Error('Vehicle touch control is not visible: '+selector);
    const before=await page.evaluate(()=>window.__NAIJA_GAME__.getVehicleState().physicsSteps);
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    try{
      // Keep the control pressed until the vehicle simulation—not wall-clock
      // time—has advanced the requested number of frames. SwiftShader can
      // render slowly, so releasing after a fixed delay produces false fails.
      // Preserve the real pointer-down control path, then advance the same
      // fixed-step vehicle update directly so software-renderer FPS cannot
      // make a 90-frame driving test take several minutes.
      await page.evaluate(({physicsFrames})=>window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(physicsFrames),{physicsFrames});
      return await page.evaluate(()=>window.__NAIJA_GAME__.getVehicleState());
    }finally{
      await page.mouse.up();
    }
  }
  const accelerated = await holdButton('#drive-accelerate',90);
  if (accelerated.speedKmh < 50 || accelerated.dynamics.measuredWheelContacts < 3 ||
      accelerated.wheelAlignmentMaxError > .18 || accelerated.dynamics.uprightTiltDegrees>4.5 || Math.abs(accelerated.dynamics.pitchDegrees)>4.5) {
    throw new Error('The Two-Handed accelerator must move the sedan without tipping and retain four wheel contacts: ' + JSON.stringify(accelerated));
  }

  // Check braking independently on a straight run, before turning or collision
  // geometry can contaminate the measured deceleration.
  const braked = await holdButton('#drive-brake',24);
  const brakeSeconds = Math.max(.001,braked.physicsTimeSeconds-accelerated.physicsTimeSeconds);
  const brakeDecelerationMps2 = Math.max(0,(accelerated.speedKmh-braked.speedKmh)/3.6)/brakeSeconds;
  if (brakeDecelerationMps2 < 16 || braked.dynamics.uprightTiltDegrees>4.5) {
    throw new Error('The brake/reverse arrow must deliver strong, stable forward deceleration: ' + JSON.stringify({beforeBrake:accelerated.speedKmh,braked,brakeDecelerationMps2}));
  }

  // Test each steering direction independently from the same clear lane.
  // The old z=8 pose reached a roadside collider during the steering sweep;
  // z=-20 is a verified clear straight for both independent button checks.
  await page.evaluate(()=>window.__NAIJA_GAME__.debugSetVehiclePositionForSmoke([0,.94,-20],180));
  const steeringStartRight = await holdButton('#drive-accelerate',30);
  const turnedRight = await holdButton('#drive-right',28);
  const rightTurnDelta = ((turnedRight.yaw - steeringStartRight.yaw + 540) % 360) - 180;
  const rightTurnSeconds = Math.max(.001,turnedRight.physicsTimeSeconds-steeringStartRight.physicsTimeSeconds);
  const rightTurnRateDegreesPerSecond = Math.abs(rightTurnDelta)/rightTurnSeconds;
  if (rightTurnDelta > -25 || rightTurnRateDegreesPerSecond < 42 ||
      turnedRight.dynamics.uprightTiltDegrees>4.5 || Math.abs(turnedRight.dynamics.pitchDegrees)>4.5) {
    throw new Error('The right steering button must produce a decisive right turn without tumbling the car: ' + JSON.stringify({rightTurnDelta,rightTurnRateDegreesPerSecond,turnedRight}));
  }

  await page.evaluate(()=>window.__NAIJA_GAME__.debugSetVehiclePositionForSmoke([0,.94,-20],180));
  const steeringStartLeft = await holdButton('#drive-accelerate',30);
  const turnedLeft = await holdButton('#drive-left',28);
  const leftTurnDelta = ((turnedLeft.yaw - steeringStartLeft.yaw + 540) % 360) - 180;
  const leftTurnSeconds = Math.max(.001,turnedLeft.physicsTimeSeconds-steeringStartLeft.physicsTimeSeconds);
  const leftTurnRateDegreesPerSecond = Math.abs(leftTurnDelta)/leftTurnSeconds;
  if (leftTurnDelta < 25 || leftTurnRateDegreesPerSecond < 42 ||
      turnedLeft.dynamics.uprightTiltDegrees>4.5 || Math.abs(turnedLeft.dynamics.pitchDegrees)>4.5) {
    throw new Error('The left steering button must produce a decisive left turn without tumbling the car: ' + JSON.stringify({leftTurnDelta,leftTurnRateDegreesPerSecond,turnedLeft}));
  }

  const boostReady = await page.evaluate(() => ({
    button: !!document.querySelector('#drive-boost'),
    ready: window.__NAIJA_GAME__.getVehicleState().boostReady,
    pods: window.__NAIJA_GAME__.getVehicleState().liftSystemReady
  }));
  if (!boostReady.button || !boostReady.ready || !boostReady.pods) throw new Error('EkoMotion lift control is not ready: ' + JSON.stringify(boostReady));
  const boostButtonBox = await page.locator('#drive-boost').boundingBox();
  if (!boostButtonBox) throw new Error('EkoMotion boost button is not available for touch input');
  // Use the actual mobile touch path, not the internal debug callback.
  await page.touchscreen.tap(boostButtonBox.x + boostButtonBox.width / 2, boostButtonBox.y + boostButtonBox.height / 2);
  const boostStarted = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (!boostStarted.flightMode || boostStarted.flightTimeRemaining < 2.5) {
    throw new Error('The mobile BOOST button did not start the EkoMotion lift: ' + JSON.stringify(boostStarted));
  }
  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehicleInputForSmoke(1, true, false));
  const flightState = await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(48));
  const flightVehicle = flightState?.vehicle || await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (!flightVehicle.flightMode || flightVehicle.flightTimeRemaining < 1.5 ||
      !flightVehicle.dynamics || Math.abs(flightVehicle.dynamics.angularVelocity[0]) < .35 ||
      Math.abs(flightVehicle.dynamics.angularVelocity[2]) < .35 || flightVehicle.dynamics.velocity[1] < 0.8 ||
      flightVehicle.dynamics.uprightTiltDegrees < 90 || flightVehicle.liftPlumeCount !== 4 ||
      !flightVehicle.liftPlumesActive || flightVehicle.liftShuttersOpen < .7) {
    throw new Error('EkoMotion must fire all four lift pods and allow an airborne pitch/roll trick: ' + JSON.stringify(flightVehicle));
  }
  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehicleInputForSmoke(0, false, false));
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(112));
  // Allow one further visual update after the timer expires so all pod plumes
  // are actually hidden and the shutters begin to close before sampling.
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(10));
  const flightEnd = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (flightEnd.flightMode || flightEnd.flightTimeRemaining !== 0 || flightEnd.boostCooldownRemaining < 2 ||
      Math.abs(flightEnd.dynamics.uprightTiltDegrees) > 4.5 || flightEnd.liftPlumesActive) {
    throw new Error('EkoMotion flight timer must end, re-stabilize and enter boost recharge: ' + JSON.stringify(flightEnd));
  }
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(90));
  const landed = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (landed.position[1] < .65 || landed.position[1] > 1.05 ||
      landed.dynamics.measuredWheelContacts < 3 || landed.dynamics.uprightTiltDegrees > 4.5 ||
      landed.boostReady) {
    throw new Error('EkoMotion must land upright on at least three wheels and remain in cooldown: ' + JSON.stringify(landed));
  }
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(78));
  const recharged = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (!recharged.boostReady || recharged.boostCooldownRemaining > .1) {
    throw new Error('EkoMotion boost cooldown did not recover: ' + JSON.stringify(recharged));
  }

  // The KORA is an additional player model, not a replacement for EkoMotion.
  // Switch while stopped, validate the 700 km/h cap in the live physics update,
  // then exercise its ground jump, short thruster flight and barrel roll.
  const switchedToKora = await page.evaluate(() => window.__NAIJA_GAME__.debugSwapKoraForSmoke());
  if (!switchedToKora) throw new Error('Could not switch from EkoMotion to KORA A9 GT');
  const koraReady = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (!koraReady.koraSelected || !koraReady.koraThrusterSystemReady ||
      koraReady.maxSpeedKmh !== 700 || koraReady.koraRearThrusterPlumeCount !== 2 ||
      koraReady.koraUnderbodyPlumeCount !== 4 || koraReady.wheelCount !== 4 ||
      !koraReady.modelSource.includes('KORA A9 GT')) {
    throw new Error('KORA model, thruster anchors, wheel pivots or 700 km/h profile are not ready: ' + JSON.stringify(koraReady));
  }
  for (const id of ['drive-jump', 'drive-boost', 'drive-barrel', 'drive-swap']) {
    if (!await page.locator('#' + id).isVisible()) throw new Error('KORA mobile control is missing: #' + id);
  }

  // The 700 km/h limit belongs to the active lift-thruster window, not normal road driving.
  // Use an open collision-free stretch of the physics ground plane for the speed run.
  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehiclePositionForSmoke([0, .94, -2000], 180));
  const koraSpeedBoostBox = await page.locator('#drive-boost').boundingBox();
  if (!koraSpeedBoostBox) throw new Error('KORA thrust control is not visible for the high-speed run');
  await page.touchscreen.tap(koraSpeedBoostBox.x + koraSpeedBoostBox.width / 2, koraSpeedBoostBox.y + koraSpeedBoostBox.height / 2);
  const koraBoostStart = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (!koraBoostStart.flightMode || koraBoostStart.speedLimitKmh !== 700) {
    throw new Error('KORA must unlock its 700 km/h limit only while the underbody thrusters are firing: ' + JSON.stringify(koraBoostStart));
  }
  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehicleInputForSmoke(0, true, false));
  const koraSpeedRun = await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(60, null, 0.05));
  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehicleInputForSmoke(0, false, false));
  if (koraSpeedRun.vehicle?.speedKmh < 690 || koraSpeedRun.vehicle?.speedKmh > 700.5 ||
      !koraSpeedRun.vehicle?.flightMode || koraSpeedRun.vehicle?.speedLimitKmh !== 700 ||
      !koraSpeedRun.vehicle?.koraThrusterPlumesActive) {
    throw new Error('KORA did not reach and hold its 700 km/h boosted speed band with visible thruster VFX: ' + JSON.stringify(koraSpeedRun.vehicle));
  }

  // Without the lift, keep the same car in its 320 km/h road-speed mode.
  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehiclePositionForSmoke([0, .94, -2000], 180));
  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehicleInputForSmoke(0, true, false));
  const koraRoadRun = await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(240));
  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehicleInputForSmoke(0, false, false));
  if (koraRoadRun.vehicle?.speedKmh > 320.5 || koraRoadRun.vehicle?.speedKmh < 300 ||
      koraRoadRun.vehicle?.speedLimitKmh !== 320) {
    throw new Error('KORA normal driving should stay within its 320 km/h road limit: ' + JSON.stringify(koraRoadRun.vehicle));
  }

  // Put the chassis back at a stationary ground contact, then tap the actual
  // touch controls rather than calling the special-move methods directly.
  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehiclePositionForSmoke([0, .94, -20], 180));
  const jumpButtonBox = await page.locator('#drive-jump').boundingBox();
  if (!jumpButtonBox) throw new Error('KORA normal-jump touch control is not available');
  await page.touchscreen.tap(jumpButtonBox.x + jumpButtonBox.width / 2, jumpButtonBox.y + jumpButtonBox.height / 2);
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(5));
  const koraJump = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (koraJump.flightMode || koraJump.normalJumpReady || koraJump.position[1] < 1.05 ||
      !koraJump.koraThrusterPlumesActive) {
    throw new Error('KORA normal jump did not fire its underbody thrusters: ' + JSON.stringify(koraJump));
  }
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(80));
  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehiclePositionForSmoke([0, .94, -20], 180));

  const koraBoostBox = await page.locator('#drive-boost').boundingBox();
  if (!koraBoostBox) throw new Error('KORA thruster flight touch control is not available');
  await page.touchscreen.tap(koraBoostBox.x + koraBoostBox.width / 2, koraBoostBox.y + koraBoostBox.height / 2);
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(2));
  const koraFlight = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (!koraFlight.flightMode || koraFlight.flightTimeRemaining < 3 ||
      !koraFlight.koraThrusterPlumesActive ||
      Math.hypot(koraFlight.dynamics.velocity[0], koraFlight.dynamics.velocity[2]) < 15) {
    throw new Error('KORA underbody thrusters did not create a short forward flight with VFX: ' + JSON.stringify(koraFlight));
  }

  const barrelButtonBox = await page.locator('#drive-barrel').boundingBox();
  if (!barrelButtonBox) throw new Error('KORA barrel-jump touch control is not available');
  await page.touchscreen.tap(barrelButtonBox.x + barrelButtonBox.width / 2, barrelButtonBox.y + barrelButtonBox.height / 2);
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(3));
  const koraBarrel = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (!koraBarrel.flightMode || !koraBarrel.barrelRollActive ||
      Math.abs(koraBarrel.dynamics.angularVelocity[2]) < 3 ||
      !koraBarrel.koraThrusterPlumesActive) {
    throw new Error('KORA barrel-jump action did not roll while its thrusters were active: ' + JSON.stringify(koraBarrel));
  }

  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehicleInputForSmoke(0, false, false));
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(220));
  const koraFlightEnd = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (koraFlightEnd.flightMode || koraFlightEnd.flightTimeRemaining !== 0 ||
      koraFlightEnd.barrelRollActive || !koraFlightEnd.koraSelected) {
    throw new Error('KORA short flight should end and leave EkoMotion available: ' + JSON.stringify(koraFlightEnd));
  }

  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehiclePositionForSmoke([0, .94, -20], 180));
  const switchedBack = await page.evaluate(() => window.__NAIJA_GAME__.debugSwapKoraForSmoke());
  const restoredEko = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (!switchedBack || restoredEko.koraSelected ||
      !String(restoredEko.modelSource).startsWith('EkoMotion V1') ||
      !restoredEko.liftSystemReady || restoredEko.maxSpeedKmh !== 84.96) {
    throw new Error('Switching back must restore the original EkoMotion sedan and lift system: ' + JSON.stringify(restoredEko));
  }

  const exited = await page.evaluate(() => window.__NAIJA_GAME__.debugExitVehicleForSmoke());
  await page.waitForFunction(() => {
    const car=window.__NAIJA_GAME__?.getVehicleState?.();
    const player=window.__NAIJA_GAME__?.getPlayerState?.();
    return car&&!car.occupied&&player?.controlEnabled===true&&player?.visible===true;
  }, null, { timeout: 15000 });
  const onFoot = await page.evaluate(() => ({
    player:window.__NAIJA_GAME__.getPlayerState(),
    vehicle:window.__NAIJA_GAME__.getVehicleState(),
    bodyEnabled:window.__NAIJA_GAME__.getPhysicsState().player.playerBodyEnabled,
    hudHidden:document.querySelector('#vehicle-controls')?.hidden,
    cameraDistance:window.__NAIJA_GAME__.getPlayerState().cameraActualDistance
  }));
  if (!exited || !onFoot.player.controlEnabled || !onFoot.bodyEnabled || !onFoot.hudHidden ||
      onFoot.vehicle.occupied || onFoot.cameraDistance > 4.6) {
    throw new Error('Vehicle exit must animate Ara back outside and restore the close chase camera: ' + JSON.stringify(onFoot));
  }
  await page.waitForFunction(() => window.__NAIJA_GAME__?.getVehicleState?.().modelParts?.driverDoorAngle < 2, null, { timeout: 15000 });

  // Re-enter the original sedan, switch to the KORA, and exercise the real
  // mobile UI controls for the jump, short flight and barrel-roll sequence.
  const koraReEntry = await page.evaluate(() => window.__NAIJA_GAME__.debugEnterVehicleForSmoke());
  if (!koraReEntry) throw new Error('Could not re-enter the original electric sedan for the KORA swap test.');
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(240));
  await page.waitForFunction(() => window.__NAIJA_GAME__?.getVehicleState?.().occupied === true, null, { timeout: 45000 });
  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehiclePositionForSmoke([0,.94,-20],180));
  const swapButton = page.locator('#drive-swap');
  if (!await swapButton.isVisible()) throw new Error('KORA/EkoMotion swap control is not visible while driving.');
  await swapButton.click();
  await page.waitForFunction(() => {
    const state = window.__NAIJA_GAME__?.getVehicleState?.();
    return state?.koraSelected && state?.koraLoaded && state?.vehicleType === 'kora';
  }, null, { timeout: 120000 });
  const koraReady = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (koraReady.maxSpeedKmh !== 700 || koraReady.koraThrusterAnchorCount !== 2 ||
      !koraReady.koraThrusterSystemReady || koraReady.koraRearThrusterPlumeCount !== 2 ||
      koraReady.koraUnderbodyPlumeCount !== 4 || koraReady.wheelCount !== 4) {
    throw new Error('KORA model, 700 km/h profile or six thruster anchors failed to initialise: ' + JSON.stringify(koraReady));
  }
  const jumpStartY = koraReady.position[1];
  await page.locator('#drive-jump').click();
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(24));
  const koraJump = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (koraJump.position[1] < jumpStartY + .12) {
    throw new Error('KORA normal underbody jump did not lift the vehicle: ' + JSON.stringify({ jumpStartY, koraJump }));
  }
  await page.locator('#drive-boost').click();
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(2));
  const koraFlight = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (!koraFlight.flightMode || koraFlight.flightTimeRemaining < 2.8 || !koraFlight.koraVfxActive) {
    throw new Error('KORA short flight or rear/underbody thrust VFX did not activate: ' + JSON.stringify(koraFlight));
  }
  await page.locator('#drive-barrel').click();
  await page.evaluate(() => window.__NAIJA_GAME__.debugAdvanceVehicleForSmoke(2));
  const koraBarrel = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (!koraBarrel.flightMode || !koraBarrel.barrelRollActive || !koraBarrel.koraVfxActive) {
    throw new Error('KORA barrel-jump/roll sequence or its thrust effects did not activate: ' + JSON.stringify(koraBarrel));
  }
  // Confirm the original EkoMotion is still available after the KORA has been
  // driven, then exit to continue the on-foot parkour regression checks.
  await page.evaluate(() => window.__NAIJA_GAME__.debugSetVehiclePositionForSmoke([0,.94,-20],180));
  await swapButton.click();
  await page.waitForFunction(() => {
    const state = window.__NAIJA_GAME__?.getVehicleState?.();
    return state?.koraSelected === false && String(state?.vehicleName || '').includes('EkoMotion');
  }, null, { timeout: 20000 });
  const sedanRestored = await page.evaluate(() => window.__NAIJA_GAME__.getVehicleState());
  if (!sedanRestored.liftSystemReady || sedanRestored.maxSpeedKmh === 700) {
    throw new Error('Switching back must restore the original EkoMotion sedan, not leave KORA settings active: ' + JSON.stringify(sedanRestored));
  }
  const koraExit = await page.evaluate(() => window.__NAIJA_GAME__.debugExitVehicleForSmoke());
  await page.waitForFunction(() => {
    const player = window.__NAIJA_GAME__?.getPlayerState?.();
    const vehicle = window.__NAIJA_GAME__?.getVehicleState?.();
    return player?.controlEnabled === true && player?.visible === true && vehicle?.occupied === false;
  }, null, { timeout: 20000 });
  if (!koraExit) throw new Error('Could not exit the original sedan after the KORA integration test.');
  await page.waitForFunction(() => window.__NAIJA_GAME__?.getVehicleState?.().modelParts?.driverDoorAngle < 2, null, { timeout: 15000 });
  const koraReport = {
    selected: koraReady.vehicleName,
    maxSpeedKmh: koraReady.maxSpeedKmh,
    normalJumpDeltaY: Number((koraJump.position[1] - jumpStartY).toFixed(2)),
    shortFlightSeconds: Number(koraFlight.flightTimeRemaining.toFixed(2)),
    rearThrusters: koraReady.koraRearThrusterPlumeCount,
    underbodyThrusters: koraReady.koraUnderbodyPlumeCount,
    barrelRollActive: koraBarrel.barrelRollActive,
    vfxActive: koraBarrel.koraVfxActive,
    originalSedanRestored: sedanRestored.vehicleName
  };

  const ladderStart=await page.evaluate(()=>window.__NAIJA_GAME__.debugStartBuildingTraversalForSmoke('yaba-core-01','ladder'));
  if(!ladderStart.started)throw new Error('Could not start a live Yaba building ladder climb: '+JSON.stringify(ladderStart));
  // Run the real PlayCanvas AnimComponentSystem and Bullet solver together at
  // deterministic 50 ms steps. Unlike the old helper, this advances the
  // imported skeletal animation on every physics step and samples limb motion.
  const ladderSimulation=await page.evaluate(()=>window.__NAIJA_GAME__.debugCompleteTraversalForSmoke(900));
  if(!ladderSimulation.completed||ladderSimulation.simulatedFrames<5||!ladderSimulation.animationSystemAvailable){
    throw new Error('The PlayCanvas animation + Bullet ladder simulation did not complete: '+JSON.stringify(ladderSimulation));
  }
  const ladderMidTrace=ladderSimulation.pulseTrace;
  const ladderPulseMetrics={positiveSamples:ladderMidTrace.positiveSamples,holdSamples:ladderMidTrace.holdSamples,maxStep:ladderMidTrace.maxStep};
  const ladderFinal=await page.evaluate(start=>{
    const game=window.__NAIJA_GAME__,player=game.getPlayerState(),traversal=game.getTraversalState();
    const feet=game.getHeroFootPositions?.()||null;
    const roofGround=game.getGroundProbe?.([player.position[0],player.position[1]+.45,player.position[2]],
      [player.position[0],player.position[1]-.45,player.position[2]])||null;
    return {started:true,requestedType:'ladder',completedType:traversal.lastTraversal?.type,
      buildingId:traversal.lastTraversal?.buildingId,clip:traversal.lastTraversal?.clip,
      clips:traversal.lastTraversal?.clips||[],height:player.position[1],destination:traversal.lastTraversal?.destination,
      finalPosition:player.position,facingYaw:player.facingYaw,expectedFacingYaw:start.expectedFacingYaw,
      grounded:player.grounded,rungCount:traversal.lastTraversal?.rungCount||0,
      climbDuration:traversal.lastTraversal?.duration||0,roofGround,feet,
      footPlacementHits:player.footPlacementHits,visualBounds:game.getHeroVisualBounds?.()||null,
      animation:game.getHeroAnimationState?.()||null,traversalsCompleted:traversal.traversalsCompleted,
      routePosition:start.routePosition,approach:start.approach};
  },ladderStart);
  const ladderFootY=[ladderFinal.feet?.left?.[1],ladderFinal.feet?.right?.[1]].filter(Number.isFinite);
  const roofY=ladderFinal.roofGround?.point?.[1];
  const footErrors=Number.isFinite(roofY)&&ladderFootY.length?ladderFootY.map(y=>Number((y-roofY).toFixed(3))):[];
  const ladder= {...ladderFinal,footErrors,pulseTrace:ladderPulseMetrics,clipChanges:ladderSimulation.clipChanges,limbMotion:ladderSimulation.limbMotion,animationSteps:ladderSimulation.animationSteps,physicsSteps:ladderSimulation.physics?.steps||0};

  // Let the ladder-dismount landing transition finish before measuring a
  // separate roof-walk cycle. Sampling during 'Jump land' mixes landing-foot
  // recovery with planted walking and creates a false slide spike.
  await page.evaluate(()=>window.__NAIJA_GAME__.debugAdvanceCharacterSimulationForSmoke(60));
  const preWalkAnimation=await page.evaluate(()=>window.__NAIJA_GAME__.getHeroAnimationState?.()||null);
  if(preWalkAnimation?.activeState==='Jump land')throw new Error('Ladder dismount did not settle before roof-walk measurement: '+JSON.stringify(preWalkAnimation));

  // Walk on the roof using real keyboard events and fixed-step PlayCanvas
  // controller/animation updates. This verifies that the capsule remains on
  // the raised roof and that the authored feet do not skate across it.
  await page.evaluate(()=>window.__NAIJA_GAME__.debugSetPlayerInputForSmoke(0,1,false));
  const roofWalkRun=await page.evaluate(()=>window.__NAIJA_GAME__.debugAdvanceTraversalForSmoke(30));
  await page.evaluate(()=>window.__NAIJA_GAME__.debugSetPlayerInputForSmoke(0,0,false));
  const roofSettle=await page.evaluate(()=>window.__NAIJA_GAME__.debugAdvanceTraversalForSmoke(4));
  const roofWalkSamples=roofWalkRun.trace||[];
  const validRoofWalk=roofWalkSamples.filter(x=>Number.isFinite(x.roofY));
  const maxRoofPenetration=validRoofWalk.length?Math.max(...validRoofWalk.map(x=>x.roofY-x.position[1])):Infinity;
  const maxRoofError=validRoofWalk.length?Math.max(...validRoofWalk.map(x=>Math.abs(x.roofY-x.position[1]))):Infinity;
  const roofTravel=roofWalkSamples.length>1?Math.hypot(roofWalkSamples.at(-1).position[0]-roofWalkSamples[0].position[0],roofWalkSamples.at(-1).position[2]-roofWalkSamples[0].position[2]):0;
  // Select the sole marker (toe or heel) nearest the roof plane for each
  // foot. Reset on marker switches so heel-to-toe rocking is not counted as
  // sliding. Only real sole contacts within 10 cm of the collision surface
  // contribute to the planted-foot displacement measurement.
  const footSlideFor=side=>{
    let previous=null,max=0,total=0,count=0,contacts=0;
    for(const sample of roofWalkSamples){
      if(!Number.isFinite(sample.roofY)){previous=null;continue;}
      const candidates=[
        {kind:'toe',point:sample.limbs?.[side+'SoleToe']},
        {kind:'heel',point:sample.limbs?.[side+'SoleHeel']}
      ].filter(item=>item.point?.every(Number.isFinite));
      if(!candidates.length){previous=null;continue;}
      candidates.sort((a,b)=>Math.abs(a.point[1]-sample.roofY)-Math.abs(b.point[1]-sample.roofY));
      const contact=candidates[0];
      if(Math.abs(contact.point[1]-sample.roofY)>.10){previous=null;continue;}
      contacts++;
      if(previous&&sample.time-previous.time>.034)previous=null;
      if(previous&&previous.kind===contact.kind){
        const delta=Math.hypot(contact.point[0]-previous.point[0],contact.point[2]-previous.point[2]);
        max=Math.max(max,delta);total+=delta;count++;
      }
      previous={kind:contact.kind,point:contact.point};
    }
    return {max:Number(max.toFixed(3)),mean:Number((count?total/count:0).toFixed(3)),pairs:count,contacts};
  };
  const leftFootSlide=footSlideFor('left'),rightFootSlide=footSlideFor('right');
  const walkClipFrames=roofWalkSamples.filter(sample=>/walk|run/i.test(sample.clip||'')).length;
  ladder.roofWalk={preWalkAnimation,walkClipFrames,activeClip:roofWalkRun.animation?.activeClip||null,horizontalSpeed:roofWalkRun.player?.horizontalSpeed??null,samples:roofWalkSamples.length,validSamples:validRoofWalk.length,
    maxRoofPenetration:Number(maxRoofPenetration.toFixed(3)),maxRoofError:Number(maxRoofError.toFixed(3)),travel:Number(roofTravel.toFixed(3)),
    leftFootSlide,rightFootSlide,
    maxLeftFootSlide:leftFootSlide.max,maxRightFootSlide:rightFootSlide.max,
    final:{position:roofSettle.player.position,grounded:roofSettle.player.grounded,animationSystemAvailable:roofSettle.animationSystemAvailable}};

  const parkour=[ladder];
  for (const routeType of ['mantle', 'ledge', 'wall-run']) {
    const result = await page.evaluate(type => {
      const action = window.__NAIJA_GAME__.debugTraverseBuildingForSmoke('yaba-core-01', type);
      return {
        started: action.started,
        requestedType: type,
        completedType: action.traversal.lastTraversal?.type,
        buildingId: action.traversal.lastTraversal?.buildingId,
        clip: action.traversal.lastTraversal?.clip,
        clips: action.traversal.lastTraversal?.clips||[],
        height: action.player.position[1],
        destination: action.traversal.lastTraversal?.destination,
        finalPosition: action.player.position,
        facingYaw: action.player.facingYaw,
        expectedFacingYaw: action.expectedFacingYaw,
        grounded: action.player.grounded,
        rungCount: action.traversal.lastTraversal?.rungCount||0,
        climbDuration: action.traversal.lastTraversal?.duration||0,
        roofGround: window.__NAIJA_GAME__.getGroundProbe?.(
          [action.player.position[0],action.player.position[1]+1.5,action.player.position[2]],
          [action.player.position[0],action.player.position[1]-1.5,action.player.position[2]]
        )||null,
        completed: action.traversal.traversalsCompleted
      };
    }, routeType);
    await page.waitForTimeout(500);
    result.feet = await page.evaluate(()=>window.__NAIJA_GAME__.getHeroFootPositions?.()||null);
    parkour.push(result);
  }
  if (parkour.some(route =>
    !route.started ||
    route.requestedType !== route.completedType ||
    route.buildingId !== 'yaba-core-01' ||
    (route.requestedType !== 'wall-run' && route.height < 6.5) ||
    (route.requestedType === 'wall-run' && Math.hypot(
      route.finalPosition[0] - route.destination[0],
      route.finalPosition[2] - route.destination[2]
    ) > 1.5) ||
    !route.grounded ||
    Math.abs(((route.facingYaw-route.expectedFacingYaw+540)%360)-180)>2 ||
    (route.requestedType==='ladder'&&route.rungCount<19) ||
    (route.requestedType==='ladder'&&route.climbDuration<10) ||
    (route.requestedType==='ladder'&&!['Ara_LadderMount','Ara_LadderClimb','Ara_LadderDismount'].every(name=>route.clips.includes(name))) ||
    (route.requestedType==='ladder'&&(!route.roofGround||Math.abs(route.roofGround.point?.[1]-route.height)>.16)) ||
    (route.requestedType==='ladder'&&(!route.pulseTrace||route.pulseTrace.positiveSamples<8||route.pulseTrace.holdSamples<2||route.pulseTrace.maxStep<.02)) ||
    (route.requestedType==='ladder'&&['Climb ladder up','Climb ladder down'].some(name=>!route.clipChanges.includes(name))) ||
    (route.requestedType==='ladder'&&['leftHandTip','rightHandTip','leftFoot','rightFoot'].some(name=>(route.limbMotion?.[name]?.verticalRange||0)<.12)) ||
    (route.requestedType==='ladder'&&(route.roofWalk?.walkClipFrames??0)<10) ||
    (route.requestedType==='ladder'&&(!route.roofWalk?.validSamples||route.roofWalk.maxRoofPenetration>.08||route.roofWalk.maxRoofError>.08||route.roofWalk.final?.grounded!==true||route.roofWalk.travel<.5)) ||
    (route.requestedType==='ladder'&&Math.max(route.roofWalk?.maxLeftFootSlide??Infinity,route.roofWalk?.maxRightFootSlide??Infinity)>.10) ||
    (route.requestedType==='ladder'&&(route.footErrors.length!==2||route.footErrors.some(error=>error<-.08||error>.55))) ||
    (route.requestedType==='ladder'&&route.footPlacementHits<1) ||
    (route.requestedType!=='wall-run'&&(!route.roofGround||Math.abs(route.finalPosition[1]-route.roofGround.point[1])>.08))
  )) {
    throw new Error('One or more targeted building parkour routes failed: ' + JSON.stringify(parkour));
  }

  if (errors.length) throw new Error('Browser runtime errors: ' + errors.join(' | '));

  console.log(JSON.stringify({
    pass: true,
    buildingNetwork: { buildings: inventory.buildings, accessPoints: inventory.accessPoints, stuntTypes: inventory.traversal.availableTypes },
    kora: koraReport,
    vehicle: {
      model: inventory.vehicle.modelSource,
      wheels: inventory.vehicle.wheelCount,
      driverDoorAnimations: 'visible approach + Ara_DoorOpen + Ara_EnterVehicle + Ara_ExitVehicle + door close',
      solidChassisProxy: carCollision.vehicleColliderReady && carCollision.hit?.surface==='metal' && bodyCollision.blockedByCar,
      twoHandedTouchControls: twoHandedLayout.pedalDisplay!=='none' && twoHandedLayout.steeringDisplay!=='none',
      oneHandedTouchControls: oneHandedLayout.stickDisplay!=='none' && oneHandedLayout.pedalDisplay==='none',
      maximumRollPitchDegrees: Math.max(accelerated.dynamics.uprightTiltDegrees,Math.abs(accelerated.dynamics.pitchDegrees)),
      wheelAlignmentMaxError: accelerated.wheelAlignmentMaxError,
      measuredRoadWheelContacts: accelerated.dynamics.measuredWheelContacts,
      topTestSpeedKmh: accelerated.speedKmh,
      brakedSpeedKmh: braked.speedKmh,
      brakeDecelerationMps2: Number(brakeDecelerationMps2.toFixed(2)),
      rightSteeringTurnDegrees: Number(Math.abs(rightTurnDelta).toFixed(1)),
      rightSteeringRateDegreesPerSecond: Number(rightTurnRateDegreesPerSecond.toFixed(1)),
      leftSteeringTurnDegrees: Number(leftTurnDelta.toFixed(1)),
      leftSteeringRateDegreesPerSecond: Number(leftTurnRateDegreesPerSecond.toFixed(1)),
      exitCameraDistance: onFoot.cameraDistance
    },
    carCollision,
    bodyCollision,
    entry: { visibleApproach: enteringState.visible, dedicatedDoorPose:doorPose.animation.activeClip, dedicatedSeatPose:seatPose.animation.activeClip, staged: true, final: seated },
    parkour,
    browserErrors: errors
  }, null, 2));
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
