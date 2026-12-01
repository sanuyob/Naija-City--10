# Naija Duplex Lab

A standalone, browser-based procedural concept generator for a contemporary Nigerian family duplex. It is an adaptation inspired by the procedural placement approach in [BuildingGeneratorThreeJS](https://github.com/achrefelouafi/BuildingGeneratorThreeJS), not a modification of that upstream repository.

## Open locally
Serve this folder with any static HTTP server (ES modules are used):
```sh
python -m http.server 8000
```
Then open `http://localhost:8000` and load `index.html`.

## Included
- Contemporary Lagos/Lekki, modern Ekiti and classic Nigerian facade presets
- Adjustable 12–18 m width and 9–14 m depth
- Two-storey massing, window bays, balcony, entrance porch, AC condensers, parapet/roof options
- Perimeter compound wall, sliding gate, driveway, boundary lighting and simple planting
- Seeded design variation
- Binary GLB export for import into PlayCanvas

## Architecture assumptions
This is a game-asset concept, not a construction drawing. The default form uses a two-storey family-house mass, a front entrance porch, balcony, shaded window bays, external AC units and a walled compound. Nigerian duplex plans vary substantially by region, budget, site and architect; the presets are visual starting points, not claims that every Nigerian or Ekiti home shares one style.

Reference examples for further visual study:
- [Nigerian Building Designs — 5-bedroom duplex RF D5026](https://nigerianbuildingdesigns.com/2019/10/16/5-bedroom-duplex-rf-5026/)
- [Nigerian Building Designs — 4-bedroom terrace duplex RF T4002](https://nigerianbuildingdesigns.com/2019/08/19/4-bedroom-terrace-building-rf-t4002/)
- [Contemporary Nigerian duplex inspiration collection](https://www.pinterest.com/chukugeorge/nigeria-duplex/)

## Upstream inspiration and licence
The upstream [BuildingGeneratorThreeJS](https://github.com/achrefelouafi/BuildingGeneratorThreeJS) repository is MIT-licensed. This folder is a separately authored procedural Three.js implementation and does not copy its original Blender asset kit. Keep upstream attribution and the upstream MIT licence with any redistributed upstream code or assets. This generator's geometry is newly created for Naija City.

## Performance notes
The current generator favours low-cost box geometry and shared materials so it can be tested on mobile. Before shipping, run GLB optimisation, merge static meshes by material, generate collision proxies, and test draw calls, texture memory and mobile frame time in the target PlayCanvas scene.
