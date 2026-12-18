# Naija City — Vehicle Roster and Traffic Variants

## Player vehicles

The original EkoMotion V1 AeroHalo electric sedan remains the default player vehicle, with its existing four-pod lift system and short aerial boost. The KORA A9 GT by KORA Mobility is a second, selectable player car; it is loaded only when requested and does not replace EkoMotion.

KORA uses its own GLB (`public/assets/vehicles/kora-a9-gt.glb`), four wheel pivots, two named rear thruster anchors and four underbody lift-effect anchors. Its game speed profile is capped at 700 km/h. The underbody thrusters power a normal jump and a short flight burst; the flight state also supports a barrel roll. The touch UI exposes vehicle-swap, jump, flight/boost and barrel-roll controls while driving. The original EkoMotion lift controls remain intact.

## City traffic fleet

The city traffic roster contains the 18 original vehicle archetypes plus EkoMotion V1 and KORA A9 GT, for 20 distinct vehicle types and exactly 50 city-wide instances each: 1,000 traffic records in total. Each archetype receives 50 distinct paint names and material tints. This preserves the existing model types and traffic roles while giving each copy a different finish. The 20 vehicle types use the existing 16 traffic GLB assets plus the two full electric-sedan GLBs; a few legacy profiles share a compatible source model.

The 50 instances are distributed across the districts where each type already existed. They are not 50 clones per district. The player can encounter the expanded fleets in Yaba, Ikeja, Alimosho, Lekki, Victoria Island, Eko Atlantic and Ekiti.

## Performance policy

All 1,000 traffic records retain their own positions, routes, paint assignments and AI state. Only one nearby or remotely selected district fleet is active at a time. Detailed GLB meshes are streamed around the player and released when vehicles move outside the active visual pool: 18 resident detailed models in low-memory mode and 36 on higher-memory devices. The remaining traffic records remain lightweight and can receive their detailed model as they enter the nearby pool.

This means the game does not try to render 1,000 full-detail vehicles simultaneously, which would be especially costly on mobile devices. Material variants are cached by finish to avoid creating a new material for every frame or every update.

## Verification

- `npm run test:district-vehicles` verifies all 20 vehicle types have exactly 50 records and 50 distinct paint names, checks source GLBs, wheel pivots and CC0 license files.
- `npm run test:browser` includes district model-pool streaming checks and a mobile-touch smoke test for EkoMotion and KORA model switching, KORA's 700 km/h profile, normal jump, short flight, barrel roll and underbody/rear thruster VFX.
- The deployment workflow builds the playable Vite bundle, publishes it through GitHub Pages and runs the browser smoke checks after publication.