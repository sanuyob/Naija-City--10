# Weapons-Free Playable Release

This release keeps Naija City focused on exploration, traversal, driving, communication and utility interactions.

## Combat and equipment scope

- No weapons or ammunition are exposed in the player interface.
- No weapon runtime is registered by the game entry points.
- The field-equipment inventory is limited to the field radio, repair kit, survey beacon and scout drone.
- The non-combat loadout regression test is included in `npm run verify` via `scripts/noncombat-loadout.test.mjs`.

## Preserved gameplay

- The Alimosho 5 km district remains integrated with its 269 building placements and 262 road-collider polygons.
- Ara's Watch Dogs 2-style parkour, traversal controls, shoulder camera and landscape mobile HUD remain part of the playable build.

The feature-branch Pages preview must pass the full browser suite and the live-site smoke test before this release is considered published.
