# KORA A9 GT and Expanded City Vehicle Fleet

## Player vehicle

KORA A9 GT by KORA Mobility is an additional selectable player vehicle. The original EkoMotion V1 electric sedan remains in the game and can be selected again.

KORA uses the premium GLB from the validated Blender build. Its four wheel pivots and two physical rear nozzle meshes are preserved. The deep Atlantic teal metallic paint includes metallic and clearcoat PBR properties.

- Road speed is capped at 320 km/h.
- Underbody thrust mode raises the available top speed to 700 km/h.
- Underbody thrusters provide a normal jump and a short 3.2-second flight burst.
- The flight state supports a barrel roll.
- Rear and underside thruster visuals use pulsing emissive plumes and boost particles.
- The touch interface exposes swap, jump, thrust/flight and barrel-roll controls.

## City traffic

The 18 existing vehicle archetypes plus EkoMotion V1 and KORA A9 GT are 20 distinct vehicle types. Each has 50 city-wide copies, giving 1,000 traffic records. Every type uses 50 distinct paint finishes. The two electric sedans use their own full GLBs and four-wheel pivots, and copies are distributed across the districts where each type appears.

Only a nearby streamed visual pool is instantiated at once: 18 detailed models on low-memory devices and 36 on standard devices. Distant model meshes unload and are streamed back when they enter the nearby pool.

## Verification

The release pipeline checks the binary GLB header, wheel pivots, physical nozzle meshes, metallic paint and clearcoat, Khronos GLB errors, the 50-per-type fleet count, paint uniqueness, and the mobile-safe visual pool. The browser smoke test also exercises both player cars and the KORA high-speed and aerial controls.
