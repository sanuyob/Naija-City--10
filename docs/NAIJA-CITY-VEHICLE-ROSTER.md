# Naija City — District Vehicle Roster

## Fleet size and distribution

Naija City now has **20 traffic vehicle classes × 50 instances each = 1,000 traffic vehicles (18 established classes plus EkoMotion and KORA)**. Every class receives exactly fifty distinct paint names and generated body tints. The 1,000 records are distributed across Yaba, Ikeja, Alimosho, Lekki, Victoria Island, Eko Atlantic and Ekiti, with 142–143 vehicles per district.

The two futuristic electric sedans remain selectable player vehicles: the original EkoMotion V1 AeroHalo and the KORA A9 GT. Switching between them does not remove or overwrite either car. Each model also has fifty traffic instances with distinct paint finishes.

## Existing classes retained

| Class | Instances | Source model |
|---|---:|---|
| Saloon | 50 | 1990s sedan |
| Hatchback | 50 | 1990s hatchback |
| SUV | 50 | 1990s SUV |
| Executive | 50 | 1980s sedan |
| Taxi | 50 | 1990s taxi |
| Station wagon | 50 | 1990s station wagon |
| Police car | 50 | 1990s police car |
| Ambulance | 50 | Ambulance |
| Light truck | 50 | Pickup truck |
| Danfo | 50 | Minibus |
| Minibus | 50 | 1990s minivan |
| City bus | 50 | City bus |
| Delivery van | 50 | 1990s delivery van |
| Service van | 50 | 1990s delivery van |
| Pickup | 50 | Pickup truck |
| Keke | 50 | Tuk-tuk |
| Okada | 50 | Motorcycle |
| Tractor | 50 | Tractor |
| EkoMotion V1 AeroHalo | 50 | EkoMotion V1 AeroHalo |
| KORA A9 GT | 50 | KORA A9 GT Premium GLB |
| **Total** | **1,000** | **18 shared GLB files** |

Each traffic type rotates through a generated 50-colour HSL palette. This gives individual paint assignments without duplicating the source GLB files. Shared model resources and cached material variants prevent each vehicle from needing its own source asset download.

## Runtime and mobile performance

- Traffic AI records and route movement are retained for all 1,000 vehicles.
- Each district has ten parallel route lanes derived from its two authored street routes, spreading vehicles over the local road network.
- Only the district near the player, or the district explicitly selected by remote CCTV, is active at one time.
- The renderer instantiates only the nearest **12 full GLB vehicle models on low-memory devices** or **24 on normal devices**. Other traffic records remain lightweight route/AI entities until the player moves close enough for model streaming.
- The model window recentres as the player moves; old distant model hierarchies are released while shared cached assets remain available.
- The current traffic GLBs retain named wheel pivots and CC0 provenance. Vehicle types that share one base source asset still receive their own route entity, paint and traffic behaviour.

## Player performance vehicles

**EkoMotion V1 AeroHalo** remains the original electric sedan and keeps its existing lift-pod boost behaviour and normal handling profile.

**KORA A9 GT / KORA Mobility** is the new selectable premium electric GT. Its game tuning has a 700 km/h top-speed cap, stronger acceleration and braking, a short 4.2-second thruster flight burst, a separate normal jump, and an aerial barrel-roll action. The two rear thrusters and four underside lift jets provide six thrust points, additive ion-plume/glow meshes and repeated boost VFX. Road speed is capped at 320 km/h; 700 km/h is available only during the active thruster flight window. These are fictional gameplay settings, not real-world vehicle performance claims.

Driving controls:
- Tap **KORA A9 GT / EKO MOTION** to switch the active player car.
- Tap **THRUST / FLIGHT** for the short lift burst.
- Tap **NORMAL JUMP** to jump.
- Tap **BARREL ROLL** after becoming airborne.
- Keyboard: **V** switches car, **Space** activates thrusters, **J** jumps and **Q** rolls.

## Verification

`npm run test:district-vehicles` checks the 1,000-record distribution, fifty unique paint variants per class, all 20 profiles, the 18 shared GLB source models, KTX2-compressed texture payloads, wheel pivots and CC0 source licences.

The deployment workflow also downloads the built KORA GLB artifact into the public vehicle asset directory before Vite builds the playable site. A live asset check verifies that `/assets/vehicles/kora-a9-gt.glb` is present after deployment.
