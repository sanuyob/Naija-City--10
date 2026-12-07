# Naija City — The Gangster main-character handoff

The permanent main-player visual rig is the Ara 3D Gen The Gangster character.

- Runtime asset: public/assets/hero/The_Gangster.glb
- Provenance and licence: public/assets/hero/The_Gangster_LICENSE.txt
- Generator: Ara 3D Gen (https://ara3dgen.com)
- The Ara 3D Gen export is approximately 2.01 m tall, has 70 joints and includes 70 selected authored clips covering locomotion, jumping, parkour, unarmed combat, reactions, interactions, ladder climbing and car/SUV/pickup/keke-style vehicle entry and driving. Its skin texture is `skin_middleage_african_male.jpg`. The runtime scales the visual rig to the existing 1.8 m player capsule without changing collision physics.
- Internal character ID remains male-player for backward compatibility with the existing controller and game systems. Its display name and asset source are The Gangster / ara3dgen-the-gangster.

## Systems that must remain attached

The character is a visual rig mounted under the existing player physics root. Do not replace the player controller, collision world, Bullet/Ammo capsule, camera, movement, sprint, jump, parkour/traversal, IK or ragdoll/recovery implementation. Preserve all collision metadata and district data.

Hero 01 remains an independent city NPC; it is not the main player.

Use the actual clips in the GLB for authored movement and traversal where suitable. Retain procedural fallback clips only for actions without a source animation (for example, wall-run variants or crouch-walk if needed). Do not claim a custom action is authored in the GLB unless that clip exists.

Do not restore any rejected Casual Walker or previous female character as a fallback. If The Gangster fails to load, fail visibly rather than silently substituting another character.

Do not commit, push or deploy unless the project owner explicitly authorizes it.
