# Naija City — Alimosho District Review 01

**Status: REVIEW ONLY. Nothing has been added to the playable game.**

## District scale and layout

Alimosho is represented as a local 5,000 m × 5,000 m game-design tile (25 km²). It uses a 20 × 20 reference grid of 250 m cells (400 total), and 25 planning subregions of 1 km × 1 km. This is a fictional game tile, not a GIS cutout of Alimosho LGA or its statutory boundary.

The Plannr masterplan contains 378 entities (355 faces) and 74 road segments, using arterial, collector and local street classes. It marks 23 approximate market, transport, public-service, recreation and service anchors.

### Everyday-life anchors represented

Wholesale and neighbourhood market centres around Katangowa, Oke-Odo/Ile-Epo, Iyana-Ipaja, Owode, Olorunda, Ayobo, Olugbede, Egbeda, Ikotun and Igando; transport interchanges/stops around Iyana-Ipaja, Akowonjo, Shasha, Idimu and Ayobo; community schools, health centres, recreation spaces, workshops and a logistics yard. All positions are approximate game-design placements, not surveyed locations.

## Building catalogue

| Building | Review model |
|---|---|
| `face-me-face-you-8room` | One-storey 8-room rooming house with shared passage and pitched roof. Full: 9,848 triangles. Low: 8,538 triangles (13.30% reduction). |
| `face-me-face-you-2storey` | Two-storey rooming house with shared corridors and stair. Full: 37,132 triangles. Low: 24,354 triangles (34.41% reduction). |
| `semi-detached-duplex-pair` | Two mirrored family homes with separate layouts/stairs. Full: 48,064 triangles. Low: 29,594 triangles (38.43% reduction). |
| `detached-family-duplex-compound` | Detached family duplex with compound walls, gate and drive apron. Full: 25,592 triangles. Low: 16,264 triangles (36.45% reduction). |
| `low-rise-apartment-block-3storey` | Three-storey walk-up block with shared stairs and flats. Full: 72,056 triangles. Low: 40,078 triangles (44.38% reduction). |
| `tenement-block-4storey` | Four-storey tenement/rental block with common access and balconies. Full: 72,458 triangles. Low: 40,338 triangles (44.33% reduction). |
| `mixed-use-shop-flats-3storey` | Street-front shops with apartments above. Full: 51,292 triangles. Low: 27,804 triangles (45.79% reduction). |
| `neighbourhood-shop-row-7units` | Seven-bay neighbourhood retail row with fascias/awnings. Full: 7,984 triangles. Low: 6,938 triangles (13.10% reduction). |
| `market-produce-hall` | Covered produce market hall with counters and service rooms. Full: 6,012 triangles. Low: 5,696 triangles (5.26% reduction). |
| `wholesale-warehouse` | Wholesale storage/logistics shed with loading doors and service rooms. Full: 5,760 triangles. Low: 5,566 triangles (3.37% reduction). |
| `community-school-block` | Community school classrooms, staff/admin and library. Full: 6,828 triangles. Low: 6,078 triangles (10.98% reduction). |
| `community-health-centre` | Reception, consultation, treatment and service rooms. Full: 7,456 triangles. Low: 7,028 triangles (5.74% reduction). |
| `local-transport-terminal` | Bus/keke passenger hall, operator office and terminal fittings. Full: 5,280 triangles. Low: 4,928 triangles (6.67% reduction). |

## Road and streetscape kit

The separate 3D kit includes representative 24 m arterial, 12 m collector, 7.5 m residential and 5.5 m laterite road sections, with markings, kerbs, footpaths, open drainage/grates, streetlights, utility poles/cables, market stall fixtures, bus shelter, route sign, waste bin, shade tree, bench, static keke and yellow minibus props. These are representative modules, not a completed 25 km² road mesh network.

The street kit has 227 meshes, 9,680 triangles, 16 embedded images, 16 textures and 154 UV-mapped primitives. Its low tier has 7,736 triangles (20.08% reduction).

## Modelling process used

1. **Plannr Construction:** semantic room, opening, roof and stair entities; 13 building project documents plus the masterplan.
2. **Mesh Editor:** static district fittings, procedural 512 px PBR surface sets, UV unwrap, normal/ORM/AO maps and full-detail GLB export.
3. **Mesh Editor QEM:** separate low-detail exports by simplifying up to three principal meshes while retaining smaller detail meshes.
4. **BuildGen:** not executed. The Houdini HDA needs Houdini 21 and Unreal Engine 5.8/Houdini Engine, unavailable in this workspace. Do not describe this as a completed BuildGen run.

## Validation and limitations

- GLB validation: **PASS** for 13 building full/low pairs. The separate streetscape full/low files were also validated.
- Every full building GLB has 16 embedded image/texture entries across the four PBR surface families (albedo, normal, ORM and AO maps).
- Models use visual game-art assumptions, not construction drawings, architectural code compliance, structural engineering or permit-ready designs.
- The 5 km tile, land-use patches and centre placements are approximate. Final road/terrain integration needs actual topography, surveyed alignment, drainage catchments, parcel boundaries and GIS reference.
- Low-detail optimisation is a first mobile LOD pass, not Android performance certification. Texture streaming, atlasing, collision proxies, draw-call budgets and device profiling remain outstanding.
- No NPC, pedestrians, dialogue, traffic AI or character systems were touched. No PlayCanvas runtime files or game manifest were modified.

## Review workflow

Inspect PNG previews, then full-detail GLBs, then compare low-detail files. Request changes by asset name. Only explicitly approved models can move to a separate game-integration branch.

## Reference sources

The 2022–2042 Alimosho Model City Plan is listed by Lagos State MPPUD; the earlier public plan map is used for land-use and road-class vocabulary. The newer plan is listed as a very large 577 MB download and was not ingested during this pass. The 5 km game tile is not a literal reproduction of statutory planning maps.

1. Lagos State Ministry of Physical Planning and Urban Development, [Development Plans — Alimosho Model City Plan (2022–2042)](https://mppud-opp.com/index.php?page=development-plans-new).
2. Lagos State Building Control Agency, [Alimosho Model City Plan (2010–2020), land-use and infrastructure proposal map](https://lasbca.lagosstate.gov.ng/wp-content/uploads/2021/07/ALIMOSHO-MODEL-CITY-PLAN-2010-2020.pdf). Its legend includes expressway, major, main and minor roads; residential, commercial, industrial, public infrastructure, recreation, agricultural and swamp-forest uses.
3. Olatunbosun (2018), [Residential quality in Iba Estate and Unity Estate, Alimosho](https://academicjournals.org/journal/JGRP/article-full-text/E8BE55556894).
4. Egwuogu (2025), [Flood Vulnerability Analysis in Alimosho Local Government Area](https://www.ijsrmt.com/index.php/ijsrmt/article/view/299).
5. Abdul-Azeez and Adeniran (2025), [Transportation Land Use and Urban Mobility Crisis in Alimosho, Lagos State](https://ebsu-jssh.com/index.php/EBSUJSSH/article/download/301/275/369).
