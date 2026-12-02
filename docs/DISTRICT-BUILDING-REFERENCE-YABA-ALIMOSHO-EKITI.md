# Yaba, Alimosho and Ekiti — district building reference

**Prepared:** 2 December 2026  
**Research channels:** Firecrawl and Exa  
**Purpose:** Build a reusable art-direction and GLB production plan for Naija City. This document describes visible architecture for game assets. It is not structural engineering guidance.

## Research result

These three districts should not share one generic “Nigerian building” asset set. The sources show distinct neighbourhood histories, densities and housing mixes.

### Yaba: layered historic mainland fabric

A 2015 street-level report describes a mix of 1920s bungalows, 1980s apartment blocks, renovated historic houses, three- and four-storey tenements, contemporary infill and exposed-block or timber dwellings around some edges. It records large rectangular windows and projecting sills on an old converted colonial bungalow, and decorative moulding and large windows on older houses. The streetscape changes from plot to plot: a historic bungalow can sit beside a tall gated apartment building.

**Asset families to produce**
1. **Older bungalow:** one storey, set-back footprint, large window openings, projecting sills, decorative trim, veranda/entry shade and a weathered but maintained finish.
2. **Face-me-I-face-you rooming house:** long narrow block, repeated rooms on a shared corridor, repeated window/door rhythm and a small shared entrance or landing.
3. **Box tenement:** three to four storeys, narrow plot, stacked windows, simple balcony bays, flat/parapet or modest roof edge and ground-level service frontage.
4. **1980s apartment block:** two to four storeys, simple box massing, stacked windows and later add-ons such as security grilles, repainting and external services.
5. **Mixed-use infill:** lock-up shop or service at street level, signboard/awning and rooms or flats above.
6. **Informal edge dwelling:** exposed blockwork or lightweight timber additions, used only in the relevant constrained edge context rather than across central Yaba.

**World-building implication:** Yaba needs irregular plot depths and building ages, not rows of identical houses. Existing Stage 08K heritage frontages and Stage 08J street work are good anchors for this variation.

### Alimosho: mixed estate and neighbourhood housing

The 2026 Alimosho housing-estate paper sampled three private estates and assessed block-of-flats, semi-detached duplex and detached-duplex housing. It reports that residents rated potable water supply, window burglar-proofing and bedroom count relatively highly, while kitchen natural lighting, fire-safety measures and thermal comfort were weaker. This is useful evidence for visible service and security details, but it is **not** a census of every Alimosho street or a complete construction survey.

**Asset families to produce**
1. **Detached family duplex:** two storeys, walled plot, gate, porch or balcony, security grilles, roof drainage, external service equipment and a tank where appropriate.
2. **Semi-detached duplex pair:** repeated or mirrored façade, shared party wall, two distinct entrances and separate gate/parking zones.
3. **Low-rise block of flats:** two to four floors, stacked windows, stair/landing, balconies or drying rails and shared utility/service yard.
4. **Rooming house:** small repeated rooms, simple shared circulation, security bars and a compact front setback.
5. **Neighbourhood shop:** narrow frontage, roller shutter/security grille, sign fascia and a small canopy.
6. **Market/transport shed:** open-sided roof canopy, counter or waiting edge, loading area and nearby drainage.

**World-building implication:** retain the current Alimosho rooming-house streets, shops, market and transport hub. Add the duplex as a single, recognisable family plot rather than replacing the whole neighbourhood with private-estate villas.

### Ekiti / Ado-Ekiti: urban-core bungalows and courtyard heritage

A 2022 Ado-Ekiti housing-typology study separated the city into urban-core, transitional and peripheral zones. In its urban-core sample, single-family bungalows accounted for 48.1% and face-me-I-face-you housing for 34.2%. Semi-detached and storey types had stronger representation in the transitional and peripheral zones. These are study sample findings, not statewide percentages.

A separate urban-core housing-quality study reports that some existing buildings had poor-condition roofs, doors, windows, walls, ceilings and floors. That supports making aged/maintained/renovated variants rather than portraying all houses as either brand new or ruinous.

Regional Yoruba architecture research also documents the shift from courtyard-oriented compounds and earlier material traditions toward later brick/block, concrete and imported stylistic elements. For traditional compounds, keep the courtyard as the central organising space: rooms or wings should face an open court inside a perimeter wall, rather than forming one closed rectangular block.

**Asset families to produce**
1. **Urban-core bungalow:** compact one-storey family house, veranda/porch, compound wall and roof variants; include maintained and weathered versions.
2. **Face-me-I-face-you house:** repeated rooms along shared circulation, modest windows and courtyard/frontage.
3. **Yoruba courtyard compound:** multiple room wings around a visible open court, perimeter wall and clear entrance.
4. **Transitional semi-detached home:** paired houses with separate entries and a more suburban plot.
5. **Peripheral storey house/duplex:** two or three floors, balcony/porch, yard, water storage and more generous setbacks.
6. **Aged urban-core variant:** patched render, replaced roof sections, worn joinery and repaired openings; avoid applying the same decay to every building.

**World-building implication:** Ekiti needs green gaps, ridges, laterite surfaces, exposed granite and low-rise compounds. Denser house placement should be associated with the urban-core zone; peripheral homes need more yard and setback.

## Construction look: what is evidence and what is an art-direction assumption?

The local studies are stronger on housing typology, adequacy and visible condition than on complete structural drawings or material takeoffs. The game asset pipeline therefore separates three things:

- **Documented local observations:** building forms, floors, rooming-house patterns, window/balcony characteristics, maintenance condition, security features and courtyard organisation.
- **Common visual construction language for game assets:** rendered or exposed masonry, concrete bands and porch slabs, metal window security grilles, aluminium/steel frames, sheet roofs or parapets, gutters/downpipes, compound walls and service equipment.
- **Unverified hidden structure:** footing type, reinforcement details, column/beams sizing, slab design and roof-truss engineering. These should not be invented as “the way all houses are built”. The visible GLB does not claim to be a buildable architectural/structural plan.

For design work on actual buildings, consult qualified Nigerian architects, structural engineers and relevant local approvals. The Federal Ministry's National Building Code overview describes regulated pre-design, design, construction and post-construction responsibilities and minimum safety requirements.

## First asset placed: Alimosho older duplex

**Stage:** 08R  
**Placement:** `[-185, 0.08, 445]` (world coordinates, Y-up metres)  
**District anchor:** Alimosho centre `[-250, 390]`  
**Model:** `public/assets/buildings/alimosho-old-nigerian-duplex.glb`  
**Manifest:** `public/assets/stage-08r-alimosho-duplex-manifest.json`

The model includes a two-storey family house, hipped roof, porch and balcony, window security bars, external water tank, AC/service details, perimeter wall, metal gate, driveway and courtyard planting. The current generated GLB is approximately 274 KB and has 11 consolidated material meshes and about 3,450 triangles. It uses material base colours rather than external bitmap texture maps.

The collision manifest separates the building body from the perimeter walls. This leaves the compound interior accessible rather than making the full footprint one solid collision box. The gate is a visual static gate; interactive opening is not included in this stage.

## Three production stages

1. **BuildGen-inspired structural pass:** use a controlled footprint and floor heights to form the shell, floor bands, porch columns and hipped roof. This uses a project-local procedural generator following the structural logic, not the native Houdini HDA.
2. **Plannr-style architectural refinement:** add openings, windows, doors, burglar bars, balcony rails, gutters, tank, compound wall and gate. The operations are authored parametrically in the same script; this stage does not claim to have imported an intermediate GLB into the native Plannr web app.
3. **Mesh Editor-style consolidation:** combine geometry by material family, keep the model Y-up in metres and export GLB. The result has 11 material-group meshes rather than hundreds of separate box objects. This is a project-side mesh consolidation pass, not a native Mesh Editor session.

Run `npm run assets:08r` to regenerate the model and manifest. The `dev`, `build` and `verify` workflows invoke this asset generation stage. Stage 08P streams the additional Stage 08R manifest and uses its per-part compound collision boxes.

## Next district production order

1. **Yaba:** heritage bungalow → face-me-I-face-you → tenement → 1980s apartment → mixed-use shop/flat.
2. **Alimosho:** bungalow → semi-detached duplex pair → block of flats → rooming house → shop/market canopy.
3. **Ekiti:** courtyard compound → urban-core bungalow → face-me-I-face-you → transitional semi-detached house → peripheral duplex.

Build one representative master GLB per archetype, then create material/roof/paint variants through controlled parameters. Do not duplicate a single mesh with random colours and call it a district-specific building.

## Sources

- Allyn Gaestel, “How Long is Now? Lagos's fast-evolving architectural landscape” (21 July 2015), with street-level descriptions of Yaba. [ICWA article](https://www.icwa.org/how-long-is-now-lagos-fast-evolving-architectural-landscape/)
- Abiola Benjamin Obayomi and Toyin Funmilayo Ogunleye, “An Evaluation of Private Housing Estate Adequacy in Alimosho Local Government Area of Lagos State, Nigeria” (published 26 August 2026). [Full paper](https://ejournal.um.edu.my/index.php/IJPS/article/download/66683/20637/209864)
- Awe Foluso Charles and Akinluyi Muyiwa Lawrence, “Urbanization and Housing Typologies in an Urbanizing City: Ado-Ekiti, Nigeria as a Case Study” (2022). [DOI: 10.11648/j.ijaaa.20220802.16](https://doi.org/10.11648/j.ijaaa.20220802.16)
- Foluso Charles Awe and Funso IsolaOwa Afolabi, “Assessment of Housing Quality in Urban Core of Ado-Ekiti, Nigeria”. [Paper](https://www.iiste.org/Journals/index.php/CER/article/download/37765/38849)
- Femi Emmanuel Arenibafo, “The Transformation of Aesthetics in Architecture from Traditional to Modern Architecture: A case study of the Yoruba (southwestern) region of Nigeria” (2017). [DOI: 10.25034/1761.1(1)35-44](https://doi.org/10.25034/1761.1(1)35-44)
- Federal Ministry of Housing and Urban Development, “Highlights on the National Building Code of Nigeria” (29 August 2025). [Official overview](https://fmhud.gov.ng/read/3615)

Research was conducted with Firecrawl and Exa searches and page reads. Search coverage is not exhaustive; local street photography, planning records and an on-foot survey would improve façade accuracy before producing a large catalogue.
