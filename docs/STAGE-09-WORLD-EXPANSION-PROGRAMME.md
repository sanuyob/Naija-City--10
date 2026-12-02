# Stage 09 — Naija City 175 km² World Expansion Programme

**Status:** Stage 09 planning baseline added on the feature branch. This file defines the target scale and technical contracts; it does not claim that 175 km² of playable geometry has already been generated.

## Locked world scale

Naija City has seven districts, each planned as a 5,000 m × 5,000 m square:

- Alimosho
- Ikeja
- Yaba
- Victoria Island
- Ekiti Uplands
- Lekki
- Eko Atlantic

That is **25 km² per district and 175 km² of district coverage**. The seven cells are arranged in a four-column by two-row world envelope of 20 km × 10 km. One cell is intentionally reserved as a lagoon/estuary/wetland transition rather than being silently filled with buildings.

Every district contains twenty 250 m × 250 m planning cells on each axis: 400 cells per district and 2,800 total. The same tile is divided into twenty-five 1 km subregions. This hierarchical structure makes the map editable and streamable; it does not mean all 2,800 cells should be loaded together.

## Coordinate and migration contract

The player start remains in Yaba at the current world origin. Each district has a new tile origin and a declared legacy-coordinate offset. Existing compact scenes must **not** be scaled. Rebase each complete district root once, and transform all related data by the same offset:

- render entities and imported GLB anchors;
- static collision proxies and ground-surface colliders;
- road spline points, terrain samples and navigation nodes;
- world-map records, waypoints and signage anchors;
- traffic lanes, NPC routes, spawn points and district activity data.

A district is not migrated until the render scene, collision scene, route graph and map all agree. This is why the current prototype coordinates are preserved in this Stage 09 baseline rather than being destructively rewritten.

## Road-first development

The inter-district graph is authored before local building plots. It includes the Alimosho–Ikeja–Yaba mainland spine, a Yaba–Victoria Island bridge corridor, Victoria Island–Eko Atlantic and Eko Atlantic–Lekki coastal links, a Yaba–Lekki water crossing and a regional Alimosho–Ekiti highway transition.

Within each district, road production follows this order:

1. Main regional/arterial corridors and bridge approaches.
2. Collector network and major junctions.
3. Residential, estate, market and service lanes.
4. Plot access and pedestrian paths.
5. Surface dressing and roadside systems.

Road widths in the JSON are **game-art layout assumptions only**, not Nigerian road-engineering standards. All road meshes should be spline/terrain-aware. Avoid building long roads as a single flat box: generate road ribbons along sampled control points, maintain junction continuity, and add road-bed grading, shoulders and explicit drainage.

Asphalt is a family of materials rather than one dark colour: fresh asphalt, sun-faded asphalt, repaired patches, concrete paving, compacted gravel and Ekiti laterite. A road segment should use a coherent PBR material set, with controlled roughness and normal detail. Lane markings should vary with road class and local wear.

## Terrain identity by district

**Lagos mainland (Yaba, Ikeja, Alimosho):** low-relief urban ground, drainage corridors, sand/fill transitions, open and covered drains, wet ground in selected low points, dense utility infrastructure and roadside activity.

**Ekiti Uplands:** rolling green ridges, granite outcrops, laterite cuts and tracks, low-rise urban-core compounds, more open peripheral plots and tree cover.

**Lekki:** coastal lowland and wetland buffers, canals/retention areas, estate landscaping and selected sandier ground transitions.

**Victoria Island:** urban coastal lowland, boulevard/public-space edges, commercial clusters and waterfront drainage.

**Eko Atlantic:** distinct engineered coastal platform, planned superblocks, canals, promenade and sea-defence edge. Do not reuse Ekiti terrain or ordinary Lagos residential road dressing here.

Only flatten a road corridor, building pad or selected public plaza. Do not flatten a complete 5 km district tile. Natural terrain, waterways and undeveloped areas are part of the world, not leftover empty space.

## Buildings must become district-specific and varied

The requested first six master archetypes are:

1. **Yaba historic bungalow:** one-storey heritage frontage, veranda/entry shade, deep window reveals and sills, restrained decorative trim, older roof and material variants.
2. **Yaba face-me-I-face-you:** long narrow rooming-house mass, repeated room doors/windows, shared circulation/veranda and plot-level variations.
3. **Yaba 3–4 storey tenement:** stacked floors, repeated window bays, simple balconies/corridor edges, ground-floor shop/service options and external service details.
4. **Ekiti Yoruba courtyard compound:** multiple room wings facing an open central court, visible perimeter wall, controlled entrance and local yard/cooking/service spaces.
5. **Alimosho semi-detached duplex pair:** two joined but distinct homes, separate entrances, mirrored or deliberately non-identical façade details, separate parking/gates and service equipment.
6. **Alimosho low-rise apartment block:** two to four floors, stair/landing, balconies or drying rails, shared yard and water/service infrastructure.

The full districts then need additional families, not just repeats of those six. The masterplan records the broader palette for Ikeja, Lekki, Victoria Island and Eko Atlantic as well.

For believable variation, define plot-level parameters: footprint width/depth, number of floors, roof profile, paint/render family, window/door rhythm, balcony or veranda, security grilles, signage, age/repair state, service equipment, setback and compound treatment. Use deterministic seeds so the same world regenerates consistently. Do not achieve variety by changing the colour of one cloned mesh.

Local studies are evidence for visible typologies, not structural drawings. The generator must not invent reinforcement, footing or structural sizing and present it as real Nigerian construction guidance.

## Streaming and mobile performance

The hierarchy is world → 5 km district → 1 km subregion → 250 m environment cell → asset. A cell record should contain bounds and references, not thousands of heavyweight PlayCanvas entities.

Load in this order: player-critical collision/route, primary roads, terrain/water, nearby buildings, street props, foliage and distant decoration. Unload after leaving a hysteresis boundary. Keep static collision simpler than render geometry. Repeated poles, trees, road signs and street furniture should use instancing/batching where it is beneficial; avoid generating and batching thousands of unique entities at startup.

The official PlayCanvas guidance says a mesh instance represents a draw call and gives 100–200 draw calls as a *rough* low-end mobile target. Treat this as a warning envelope, not a promise. Profile the actual phone, including UI, shadows and post-effects. Use Basis texture compression, shared trim sheets/material atlases, meshopt compression where suitable, a single or very small number of concurrent asset loads for low-data devices, and low-detail collision meshes.

The proposed cell radius, 120 m near-detail distance and 150 m unload hysteresis are initial values only. They must be tuned from device profiling; do not call them certified performance limits.

## Production sequence

| Stage | Main deliverable | Exit gate |
|---|---|---|
| 09 | 7 × 5 km district masterplan, grid, legacy transforms, road graph | All tiles exactly 5 km square, no overlaps, one connected road graph, transform audit |
| 10 | Spline roads, asphalt, junctions, sidewalks, kerbs, drainage, bridges | Route continuity, surface/collision tests, no floating road segments |
| 11 | Terrain, hills, wetlands, water, grading, biome masks | Road and plot height conformity; district terrain identities retained |
| 12 | Six requested master GLBs plus wider district archetype catalogue | GLB validation, LODs, collision manifests, silhouette/material review |
| 13 | Utility networks, lighting, foliage, signage, markets, transport props | Local street dressing and repeatable placement checks |
| 14 | 250 m cell streamer, LODs, batching/instancing, compressed assets | Low-end device memory/FPS/loading/soak tests |
| 15 | Cross-district traffic, pedestrian routes, GPS and ambience | Continuous journeys and route/physics/map consistency |

## References used for the production method

- [PlayCanvas optimization guidelines](https://developer.playcanvas.com/user-manual/optimization/guidelines/) — draw calls, batching, device pixel ratio, lights, shaders, physics and allocation.
- [PlayCanvas loading and unloading](https://developer.playcanvas.com/user-manual/assets/loading-unloading/) — runtime asset lifecycle and concurrent load management.
- [PlayCanvas texture compression](https://developer.playcanvas.com/user-manual/optimization/texture-compression/) — Basis and VRAM reduction.
- [PlayCanvas compressed meshes](https://developer.playcanvas.com/user-manual/graphics/meshes/compressed-meshes/) — Draco versus meshopt.
- [Epic City Sample PCG](https://dev.epicgames.com/documentation/unreal-engine/city-sample-pcg-for-unreal-engine) — a reference for generating road networks, districts and lots before buildings; not a PlayCanvas component.
- [Epic World Partition](https://dev.epicgames.com/documentation/unreal-engine/world-partition-in-unreal-engine) — a reference for spatial streaming concepts; implement the equivalent in the existing PlayCanvas runtime.
- [Poki: Building Multiplayer Open-World Web Games That Run Everywhere](https://medium.com/poki/building-multiplayer-open-world-web-games-that-run-everywhere-b0b2afb4940c) — a production case study on compact world data, workers, spatial visibility, instancing and mobile constraints.

## Verification

Run:

```bash
npm run test:stage-09
```

The Stage 09 test checks exact tile dimensions and total area, the 250 m/1 km hierarchy, non-overlapping district tiles, unique district IDs, connected inter-district road graph and presence of required production stages.

## Mandatory building-authoring pipeline (no PlayCanvas authoring)

The three approved repositories are the building-production toolchain. Keep building authoring and editing outside the Naija City PlayCanvas runtime:

1. **BuildGen — structural concept and procedural shell**  
   Repository: https://github.com/ctrl-cheeb-del/buildgen  
   Use its four-elevation reference workflow and procedural Three.js geometry generation as the concept/shell stage. Keep the 1 unit = 1 metre convention, realistic footprints, Y-up origin and district-specific silhouette. BuildGen's upstream project is a live AI city application and its pipeline relies on external image/LLM services; do not claim those hosted services have run unless they are actually configured and executed.

2. **Plannr + Construction plugin — architectural refinement**  
   Repositories: https://github.com/MatthiasDM/plannr-modeller and https://github.com/MatthiasDM/plannr-plugins  
   Install the Construction plugin from the plugin repository. Use semantic storeys, rooms, shared walls, actual door/window openings, and flat/gable/hip/shed roof definitions. Refine room proportions, verandas, balconies, stairs, compound walls and service spaces. Export the reviewed model as GLB from Plannr. The plugin's documented construction assumptions are Belgian masonry conventions; use its geometry tools for visual modelling only and do not present them as Nigerian structural or building-code specifications.

3. **Mesh Editor — game-asset cleanup and export**  
   Repository: https://github.com/peer2p/mesheditor  
   Import the Plannr GLB. Inspect normals, disconnected parts, manifold/watertight issues where relevant, UVs, material slots and mesh density; retopologize/decimate where needed; preserve silhouette and material separation; export GLB/GLTF. Record before/after triangle counts and file sizes. Keep simplified collision as a separate deliverable rather than relying on the detailed render mesh.

4. **Naija City acceptance gate**  
   Validate each exported GLB (glTF structure, units, Y-up orientation, bounds, materials, texture references, mesh count and triangle count), create a separate collision proxy, and attach a manifest with source repository/version, generation settings, district archetype, scale and validation report. Only after this gate may the asset be referenced by the PlayCanvas runtime. PlayCanvas is a consumer of finished assets, never the building authoring or mesh-editing tool.

The six Stage 09 GLBs currently committed are **first-pass procedural prototypes**, not evidence that the upstream BuildGen, Plannr Construction plugin and Mesh Editor applications have already processed them. They must pass through this toolchain before being promoted to production-approved district assets.

## Stage 10 road graph baseline

The first local-road graph is now generated at `public/assets/world-expansion/stage-10-road-network.json` by `scripts/generate-stage-10-road-network.mjs`. It defines **270 district-local junction nodes, 349 local road edges and all 7 cross-district links**. The regression test verifies that each district's local graph is connected, every node and control point stays inside its 5 km tile, and the combined seven-district graph is connected through the inter-district links.

The local patterns are district-specific: Yaba's irregular historic street fabric, Ikeja's commercial/civic grid, Alimosho's residential loops, Ekiti's ridge-following laterite roads, Lekki's estate loops, Victoria Island's boulevard pattern and Eko Atlantic's planned superblocks/promenade. Road widths remain provisional game-art values.

**This is a connected centreline/route graph, not finished road geometry.** Stage 10 still needs spline sampling, terrain-conforming road ribbons, junction aprons, asphalt/laterite PBR surfaces, markings, shoulders, kerbs, drainage, sidewalks, bridges, streetlights and utility dressing. That geometry must be tested against Stage 11 terrain before the roads are considered production-complete.
