// Free-running (Watch Dogs 2 style) parkour, slide, shoulder camera and thumb-layout checks.
// Pure Node: drives the real traversal-system module with a stub player controller and
// inspects the real controller/CSS source for the wiring that cannot run without a browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTraversalSystem, AUTO_TRAVERSAL_TYPES, AUTO_TRAVERSAL_MIN_SPEED } from '../src/traversal-system.js';

const box = (x, y, z, sx, sy, sz) => ({ getPosition: () => ({ x, y, z }), getLocalScale: () => ({ x: sx, y: sy, z: sz }) });
function setup(obstacles) {
  const calls = [];
  const playerController = {
    getState: () => ({ grounded: true, traversing: false, facingYaw: 180, position: [0, 0, 0], horizontalSpeed: 6 }),
    performTraversal: (clip, destination, options) => { calls.push({ clip, destination, options }); return true; },
    getClipDuration: () => null
  };
  const system = createTraversalSystem({ playerController, obstacles });
  return { system, calls };
}
// facingYaw 180 -> forward (-sin, -cos) = (0, +1): obstacles with larger z are ahead.
const state = (over = {}) => ({ grounded: true, traversing: false, facingYaw: 180, position: [0, 0, 0], horizontalSpeed: 6.5, ...over });

{ // sprinting into a low vault starts it automatically
  const { system, calls } = setup([{ id: 'v1', type: 'low-vault', height: .72, entity: box(0, .36, 2, 1.25, .72, .55) }]);
  assert.equal(system.tryAutoTraversal(state()), true, 'Sprinting at a low vault must start it without a button press.');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].clip, 'Ara_VaultLow');
  assert.equal(calls[0].options.mode, 'vault');
  assert.equal(system.getState().autoTraversalsStarted, 1);
}
{ // walking does not auto-vault
  const { system, calls } = setup([{ id: 'v1', type: 'low-vault', height: .72, entity: box(0, .36, 2, 1.25, .72, .55) }]);
  assert.equal(system.tryAutoTraversal(state({ horizontalSpeed: 1.6 })), false);
  assert.equal(calls.length, 0);
  assert.ok(AUTO_TRAVERSAL_MIN_SPEED > 1.6 && AUTO_TRAVERSAL_MIN_SPEED < 7.2, 'Threshold sits between walk and sprint speed.');
}
{ // obstacles behind, off to the side, or too far are ignored
  const { system, calls } = setup([
    { id: 'behind', type: 'low-vault', height: .72, entity: box(0, .36, -2, 1.25, .72, .55) },
    { id: 'side', type: 'low-vault', height: .72, entity: box(6, .36, 2, 1.25, .72, .55) },
    { id: 'far', type: 'low-vault', height: .72, entity: box(0, .36, 9, 1.25, .72, .55) }
  ]);
  assert.equal(system.tryAutoTraversal(state()), false);
  assert.equal(calls.length, 0);
}
{ // tall/special routes stay deliberate: ladder, ledge, mantle, wall-run and drop never auto-start
  for (const type of ['ladder', 'ledge', 'mantle', 'wall-run', 'drop']) {
    assert.ok(!AUTO_TRAVERSAL_TYPES.includes(type), type + ' must not auto-start.');
    const { system, calls } = setup([{ id: type, type, height: 1.5, entity: box(0, .75, 2, 1.25, 1.5, .55) }]);
    assert.equal(system.tryAutoTraversal(state()), false);
    assert.equal(calls.length, 0);
  }
}
{ // cooldown stops the same vault re-triggering, then clears with time
  const { system, calls } = setup([
    { id: 'a', type: 'step', height: .44, entity: box(0, .22, 1.8, 1, .44, .55) },
    { id: 'b', type: 'high-vault', height: 1.02, entity: box(0, .51, 2, 1.25, 1.02, .55) }
  ]);
  assert.equal(system.tryAutoTraversal(state()), true);
  assert.equal(system.tryAutoTraversal(state()), false, 'Cooldown/active traversal blocks an immediate second start.');
  for (let i = 0; i < 80; i++) system.update(.05);
  assert.equal(system.tryAutoTraversal(state()), true, 'Cooldown clears after the move finishes.');
  assert.equal(calls.length, 2);
}
{ // the nearest obstacle in front wins
  const { system, calls } = setup([
    { id: 'far', type: 'high-vault', height: 1.02, entity: box(0, .51, 3.2, 1.25, 1.02, .55) },
    { id: 'near', type: 'low-vault', height: .72, entity: box(0, .36, 2, 1.25, .72, .55) }
  ]);
  system.tryAutoTraversal(state());
  assert.equal(calls[0].options.obstacleId, 'near');
}

// ---- wiring that needs a browser to execute: assert the source actually connects it ----
const controller = readFileSync(new URL('../src/third-person-controller.js', import.meta.url), 'utf8');
const game = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/rpg-ui.css', import.meta.url), 'utf8');
const ui = readFileSync(new URL('../src/rpg-ui.js', import.meta.url), 'utf8');

assert.match(game, /autoTraversal:state=>traversalSystem\?\.tryAutoTraversal\(state\)===true/, 'game.js must hand the auto-traversal hook to the controller.');
assert.match(controller, /typeof autoTraversal === 'function' && smoothedMoveSpeed >= AUTO_TRAVERSAL_MIN_SPEED/, 'Controller must call auto traversal only at sprint speed.');
assert.match(controller, /if \(trySlide\(\)\) return;/, 'Crouch input must try a slide before toggling crouch.');
assert.match(controller, /function trySlide\(\)[\s\S]*smoothedMoveSpeed < 4\.4/, 'Slide must require sprint momentum.');
assert.match(controller, /slideTimer=0;\s*\n\s*if\(!Array\.isArray\(destination\)/, 'A traversal must cancel any slide.');
assert.match(controller, /key === ' ' \|\| key === 'space'\) \{ if \(event\.repeat\)[\s\S]*else queueJump\(event\)/, 'Keyboard Space must use the same vault/climb-first jump as the Jump button.');
assert.doesNotMatch(controller, /const started = typeof tryTraversal[\s\S]{0,260}sprintToggled = false/, 'Free-running must keep the sprint latch after a vault.');
assert.match(controller, /length > 1\.15 && !sprintToggled/, 'Pushing the stick past its rim must latch sprint.');
assert.match(controller, /stickSprintLatched[\s\S]*sprintToggled = false/, 'Stick-latched sprint must release with the thumb.');

// Camera: close, shoulder-offset, collision ray from the head rather than the shoulder point.
assert.match(controller, /const cameraDistance = 1\.6;/);
assert.match(controller, /const cameraShoulder = 0\.38;/);
assert.equal((controller.match(/thirdPersonFraming\(/g) || []).length >= 3, true, 'Both third-person camera paths must use the shared framing.');
assert.equal((controller.match(/const rayOrigin\s*=/g) || []).length, 2, 'Both camera paths cast the collision ray from the head centre.');
assert.doesNotMatch(controller, /\+ 0\.35,\s*\n\s*cameraTarget\.z/, 'Old centred camera offset must be gone.');

// HUD: COD-style thumb layout is the last word in the cascade and labelled for the new moves.
const tail = css.slice(css.lastIndexOf('COD-style landscape thumb layout'));
for (const id of ['jump-button', 'crouch-button', 'sprint-button', 'interact-button']) assert.match(tail, new RegExp('#' + id), id + ' needs a positioned thumb slot.');
assert.match(tail, /#jump-button\{[^}]*width:86px/, 'Jump is the dominant thumb target.');
assert.match(tail, /max-height:430px/, 'Short landscape phones need a compact layout.');
assert.match(ui, /CROUCH · SLIDE/);
assert.match(ui, /JUMP · CLIMB/);

console.log('parkour-wd2: all assertions passed');
