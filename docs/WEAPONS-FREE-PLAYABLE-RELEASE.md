# Weapons-Free Playable Release

This playable release combines the two Claude update bundles with the male main-player replacement. It keeps the seven-district city and Alimosho expansion while adding free-running, unarmed street combat, a game HUD, a day/night cycle and drone-assisted CCTV access. There are no weapons.

## Combat and equipment scope

- Unarmed fighting (combos, block, dodge, grab, takedown) and a police wanted level are on by default. Add `?combat=off` to the URL to turn them off.
- No weapons or ammunition are exposed in the player interface.
- No weapon runtime is registered by the game entry points.
- The field-equipment inventory is limited to the field radio, repair kit, survey beacon and scout drone.
- The non-combat loadout regression test is included in `npm run verify` via `scripts/noncombat-loadout.test.mjs`.

## Preserved gameplay

- The Alimosho 5 km district remains integrated with its 269 building placements and 262 road-collider polygons.
- Free-running includes wall-run, ledge grab, shimmy, pull-up, rooftop leap and landing-roll behaviour, integrated with the player controller.
- The HUD includes a radar/compass, objective marker, wanted indicator and touch buttons for punch, block, dodge and grab.
- The day/night cycle runs on a configurable 10-minute day / 10-minute night default, with sun/moon, stars, clouds, fog and district night lighting.
- The scout drone can scan the existing CCTV network, open a camera feed, browse recorded activity snapshots and return control to the drone.
- The main player is the male Casual Walker GLB (CC0 1.0), loaded as the default player with the existing Bullet capsule, movement controller, parkour hooks, IK and ragdoll recovery.

The feature-branch GitHub Pages workflow builds and publishes the playable web build on push. Its live browser checks run after deployment as a non-blocking verification job.
