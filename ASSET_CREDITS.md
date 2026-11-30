# Naija City — local and external game asset register

## Police patrol visuals — procedural local version
- Officer: generated from lightweight PlayCanvas primitives in `src/police-patrol-system.js`.
- Parked patrol car: generated from lightweight PlayCanvas primitives in `src/police-patrol-system.js`.
- External Grab3D officer and car GLBs are not requested at runtime. Their previous URLs failed cross-origin checks in browser testing, so they have been removed from the default game path.
- These are ambience-only visuals. The car is parked scenery, not a drivable vehicle; no enforcement or combat interactions are connected.
- The officer uses a procedural walking loop and a four-waypoint neighbourhood patrol.

## Mobile asset policy
- Keep patrol visuals lightweight and fully local so they work offline and do not depend on third-party CORS headers.
- Profile draw calls, memory and frame time on actual Android devices before increasing NPC counts.
- External character and vehicle downloads should only be reintroduced after their hosting origin provides a verified CORS-safe distribution path.

## Weapon and explosive content
This asset register intentionally excludes real weapon and explosive downloads. Naija City can use clearly fictional, non-functional props only where supplied and explicitly requested as static cosmetic assets.

## Fictional Lagos district asset library (2026-11-27)

A new source-tracked library is curated under `public/assets/fictional-lagos/`. The extracted models are unchanged, and source archives are retained outside `public/` in `asset-sources/fictional-lagos/originals/`.

- Kenney City Kit (Commercial), 41 GLB models, CC0 1.0: https://kenney.nl/assets/city-kit-commercial
- Kenney City Kit (Suburban), 40 GLB models, CC0 1.0: https://kenney.nl/assets/city-kit-suburban
- Kenney City Kit (Roads), 95 GLB models, CC0 1.0: https://kenney.nl/assets/city-kit-roads
- Kenney City Kit (Industrial), 37 GLB models, CC0 1.0: https://kenney.nl/assets/city-kit-industrial
- Kenney Nature Kit, 44 selected GLB models, CC0 1.0: https://kenney.nl/assets/nature-kit
- Innerscene Low-poly Nature — Palm tree, 1 GLB model, CC0 dedication: https://www.innerscene.com/tools/library/3d-parts/low-poly-nature-palm-tree-5e953f37

Total: 258 GLB files (10.97 MiB) plus four shared colour atlases (46.2 KB), 11.01 MiB combined. The library includes a machine-readable asset index and CSV rights registers with source URLs, license, credits, file hashes, sizes and triangle counts. Files have been extracted unchanged. This library is not automatically loaded in the playable world; future placement must stream by district and reuse instances.

## District traffic vehicle models (Grab3D, CC0 1.0)

The district traffic system now uses 16 locally hosted, game-ready GLB models from Grab3D's Cozy Retro Cars and Cozy Vehicles kits. The source package includes a per-model `LICENSE.txt` and `manifest.json` under `asset-sources/grab3d-vehicles/`. Each retained licence states CC0 1.0 Universal. The source manifests disclose procedural model generation with AI-assisted scripts; the geometry and textures are not described as generative-AI outputs.

Runtime files are hosted under `public/assets/vehicles/grab3d/`. They were resized to a maximum 1K texture edge and converted to embedded Basis Universal KTX2 ETC1S textures. Named wheel pivots were preserved and are used for traffic and player-controlled wheel rotation. See `asset-sources/grab3d-vehicles/README.md` for the model inventory and source pages.

## Dense vegetation and wind-ready foliage (Toolbench Forest Kit, CC0 1.0)

- Source: https://toolbenchdev.com/gamedev/cc0-game-assets/low-poly-forest-kit/
- Original archive: https://toolbenchdev.com/downloads/lowpoly-forest-kit-1.0.zip
- Locally integrated GLBs include palm, round trees, poplar, birch, bush, flowering bush, grass tuft, rocks and logs. Original LOD0 GLBs are retained under `public/assets/foliage/toolbench-forest-kit/lod0/`.
- LOD1 versions are derived locally with the MIT-licensed meshoptimizer simplifier, retaining original materials and vertex attributes; source and reports are stored in `lod1/`.
- The source models are flat-colour, low-poly meshes, with no source wind animation; runtime wind sway is added by Naija City through per-instance transform updates.

## Farm crops (3DAssets.dev Cozy Farm and Homestead, CC0 1.0)

- Pack: https://3dassets.dev/packs/cozy-farm-and-homestead
- Manifest: https://3dassets.dev/api/v1/packs/cozy-farm-and-homestead
- Thirteen local GLBs cover maize, tomato, pumpkin, wheat, carrot, cabbage, climbing bean and rice, including four seedling variants and a cultivated growing-area module. Per-file source URLs and technical metadata are preserved in `public/assets/farm/crops/asset-manifest.json`.
- The pack discloses AI-assisted model creation with Claude Fable 5.1. Each model is individually identified in the manifest; the pack is licensed CC0 1.0 Universal.

## NPC recorded voice acting (ElevenLabs public stock voices)

- Three generated positional MP3 clips are included under `public/assets/npc-voices/`: market-vendor greeting (Jemmyeh, Nigerian-English female voice), smallholder-farmer greeting (Makun, Nigerian-English male voice), and smallholder-farmer goodbye (Makun).
- Generated with ElevenLabs v4 through Creative Claw. Public stock voices were used; no voice cloning or human studio recording is claimed. Generated audio is subject to the providers' terms.
- Other dialogue branches and player-action reactions use browser speech synthesis until more recorded clips are produced.
- Voice manifest and transcripts are in `public/assets/npc-voices/`.

## Outdoor image-based lighting (Poly Haven)

- HDRI: [Noon Grass](https://polyhaven.com/a/noon_grass), by Greg Zaal.
- Download: 1K Radiance HDR (`noon_grass_1k.hdr`), 1,557,132 bytes.
- License: CC0 1.0 Universal ([Poly Haven license](https://polyhaven.com/license)).
- Runtime: PlayCanvas converts the equirectangular HDR into a 32px/64px lighting source and a 256px/512px prefiltered environment atlas. The atlas provides PBR ambient and reflection lighting; the city's own sky, sun, clouds and moon remain separate.

## District building replacement library (Grab3D, CC0 1.0)

Stage 08P replaces the previous procedurally generated low-detail building stock with 22 downloaded source GLB models and 117 district placements. The only original building left in the root `/assets/buildings/` folder is `yaba-core-01.glb`, the protected Ikeja Computer Village Electronics Plaza at its Ikeja district placement with its existing 2K ambientCG PBR maps packed into KTX2/Basis. All other prior root-level generated building GLBs are deleted by the Stage 08E asset generation step.

The 22 imported models are: mixed-use-building, corner-shop, market-hall, duplex-house, bungalow, apartment-building, office-building, office-tower, hotel, shopping-mall, warehouse, high-rise-apartment, city-hall, bank, convenience-store, car-workshop, modern-house, bus-station, department-store, car-dealership, general-store and newsstand-kiosk. They are sourced from Grab3D's official Building & Architecture library. Full and lightweight GLB assets are kept locally under `public/assets/buildings/grab3d/`; individual model licence text and original source manifests are kept under `asset-sources/grab3d-buildings/`. The source licence is CC0 1.0 Universal, allowing redistribution in commercial games: https://grab3d.com/license/.

The official source lightweight GLBs are used where provided. For department-store, car-dealership, general-store, newsstand-kiosk and modern-house, a local 1K texture variant was derived from the downloaded GLB because the official page did not provide a separate light GLB. Those derived variants reduce texture dimensions only; their geometry triangle count is unchanged. Models with official lightweight variants also use their smaller triangle counts in the mobile tier. Full source models range from 2K to 4K texture maps. The low-memory profile uses the 1K tier; desktop/stronger devices may load the full tier nearby. Runtime placement, progressive streaming, district visibility and AABB collision proxies are implemented in `src/stage-08p-building-overhaul.js`.

Imported placement allocation (Stage 08P, excluding the separately preserved original landmark): Yaba 48, Ikeja 31, Alimosho 12, Lekki 11, Victoria Island 6, Eko Atlantic 4 and Ekiti 5. Ikeja also retains its original Computer Village landmark (one additional building), for 118 visible building assets across the seven areas. The downloaded set is semi-stylised game architecture rather than photogrammetry or a measured Nigerian building survey. The district assignments are architectural interpretations for the Nigerian city setting.

Paid marketplace options were researched but not downloaded: Fab Modular Modern City Buildings, Fab Modular Urban Building Pack, Unity City Pack – Modular and Tileable, and the CGTrader Modern Apartment Building Kit. They require a legitimate purchase/entitlement before integration; the project does not bypass payment or access controls.
