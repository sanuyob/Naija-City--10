# Naija City — male player character handoff

The rejected Ara female player model has been removed from the active game asset folder and is no longer selected by the player loader.

## Local replacement asset
- `public/assets/hero/NaijaCity_Male_Player_CasualWalker_v1.glb`
- License: `public/assets/hero/NaijaCity_Male_Player_CasualWalker_v1.license.txt` (CC0 1.0)
- Source: https://tevy.dev/models/casual-walker
- Adult male, natural human scale (1.788 m), 27,997 triangles, 55-joint humanoid rig, idle/look-around/walk/wave source clips.

## Existing systems to preserve and improve
- `src/game.js`: player character loading and game wiring.
- `src/asset-loader.js`: GLB loading, semantic rig mapping, animation binding, generated player action clips.
- `src/third-person-controller.js`: input, grounded locomotion, camera follow, animation state, sprint, crouch/slide, parkour handoff and ragdoll recovery.
- `src/player-physics.js`: player capsule, collision queries and ragdoll lifecycle.
- `src/traversal-system.js`: step-up, vault, mantle, ledge and wall traversal.
- `src/character-ragdoll.js`, `src/character-recovery.js`, `src/two-bone-ik.js`: articulated physics, recovery and IK helpers.

## Handoff objective
Use the local male GLB as the only main player mesh. Retain the existing player capsule and controller as the authority for movement and collision. Retarget/author animation clips against the male rig, correct model scale/orientation/ground contact, and tune walk/run cadence and foot planting so the character feels like a normally proportioned human. Do not reintroduce Ara, do not replace the player physics with mesh scaling, and do not remove existing parkour or recovery systems.
