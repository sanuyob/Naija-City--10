# Engineer handover progress

Branch: `feature/alimosho-5km-game-integration` (work started on `feature/ara-wd2-parkour-camera-hud`, same base `00a595e`).

## Milestone A — Ara feel: free-running parkour, shoulder camera, thumb HUD

Done (source-level; not yet exercised in a browser, see "Not verified"):

- **Camera** (`src/third-person-controller.js`): `cameraDistance` 1.85 -> 1.6, new `cameraShoulder = 0.38`
  over-the-shoulder offset (Ara frames left of centre), 0.28 height lift (was 0.35), sprint/slide pull-back of
  +0.16 m smoothed by `thirdPersonFraming()`. Collision ray now starts at the head centre, not the shoulder point.
  Both camera paths (per-frame and snap) share the framing helper.
- **Free-running** (`src/traversal-system.js`, `src/game.js`, controller): `tryAutoTraversal` vaults `step`,
  `low-vault`, `high-vault` obstacles when sprinting (>= 4.2 m/s) straight at them; reach scales with speed,
  0.7 s cooldown. Ladders, ledges, mantles, wall-runs and drops stay deliberate (Jump/Interact).
  Keyboard Space now runs the same vault/climb-first logic as the Jump button. A vault no longer cancels sprint.
- **Slide**: crouch (C key or CROUCH · SLIDE button) while sprinting at >= 4.4 m/s starts a committed 0.85 s
  decaying slide (6.2-8.4 m/s). Uses the crouch clip; there is no dedicated slide clip yet.
- **Thumb HUD** (`src/rpg-ui.css`, `src/rpg-ui.js`): COD-style landscape layout. Left stick 132 px (pushing past
  the rim latches sprint until release). Right thumb: 86 px JUMP · CLIMB with SPRINT, CROUCH · SLIDE, INTERACT
  arced around it. Compact variant under 430 px height. Portrait shows a rotate hint.
- **Tests**: `scripts/parkour-wd2.test.mjs` (`npm run test:parkour`, also in `npm run verify`) drives the real
  traversal module and asserts controller/CSS wiring. Camera assertions in `alimosho-5km.test.mjs` and
  `verify-project.mjs` were updated to the new intended framing (not loosened).

## Authoring-session limitations (historical)

- The original authoring session had no `node_modules` and package installs were disabled, so it could not run
  `npm run verify`, the production build or browser smoke tests. Only `node --check` on edited files and
  `parkour-wd2.test.mjs` ran at that time.
- Camera framing, vault timing, slide feel and button placement still require device-level tuning; automated
  browser checks are not a substitute for testing on a physical phone.
- The Box workspace `/workspace/Naija-City--10` was not available during that authoring session.

## Next

1. `npm ci && npm run verify && npm run test:browser` on a machine with network access.
2. Tune `cameraShoulder`, `AUTO_TRAVERSAL_MIN_SPEED`, slide speed on a real phone.
3. Add dynamic ledge detection (raycast mantle on arbitrary building edges) and a roll on hard landings
   (`Ara_Roll` clip already exists).
4. Author a slide clip for Ara.

## Integration status

- Claude's WD2 parkour/camera/HUD patch was applied to `feature/alimosho-5km-game-integration` on 2026-12-04. Alimosho district assets and runtime integration remain in place.
- Verification, production build and browser smoke tests are being run against the integrated branch; this note does not claim device-level tuning or publication.

## Verification follow-up

- The project source assertion for controller target speed now recognizes the committed full-speed slide override while still checking analog joystick pressure scaling.

## Public playable build scope — 2026-12-04

- The player-facing loadout is gadget-only. The field-equipment system is restricted to communication, maintenance, navigation and remote-scouting utilities.
- The only carried item IDs are `field-radio`, `repair-kit`, `survey-beacon` and `scout-drone`.
- `scripts/noncombat-loadout.test.mjs` is included in `npm run verify`; the Ara browser smoke test also checks the rendered UI and live field-equipment state.
- The Alimosho 5 km expansion and Ara's WD2 traversal remain included in the same release branch and verification pipeline.


## Release validation gate — 2026-12-04

- Release scope: Alimosho 5 km district and Ara WD2 traversal, camera and mobile HUD remain integrated.
- Player equipment remains limited to the field radio, repair kit, survey beacon and scout drone.
- Required CI gates: `npm run verify`, production build, bundle-budget analysis, browser runtime/interaction smoke tests and the deployed Pages URL smoke test.
- A release is considered published only after the Pages deploy job and the live-site verification job both succeed.
