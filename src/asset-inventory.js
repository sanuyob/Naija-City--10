const INVENTORY = [
  { title: 'STAGE 08P / 08Q IMPORTED DISTRICT BUILDINGS', items: [
    ['Unique source GLB models', '36 · 22 base + 16 Alimosho expansion'],
    ['Imported building placements', '386'],
    ['Yaba older mixed-use / shop / home frontage', '48'],
    ['Ikeja plazas / commercial / civic buildings', '31'],
    ['Alimosho total placements', '281 · 12 base + 269 new 5km tile'],
    ['Alimosho new expansion tile', '5km × 5km · 269 placements'],
    ['Lekki estates / apartments / retail', '11'],
    ['Victoria Island offices / hotels / bungalow', '6'],
    ['Eko Atlantic offices / high-rise', '4'],
    ['Ekiti bungalow / duplex compound homes', '5'],
    ['Base full-detail GLB model files', '22'],
    ['Base lightweight GLB model files', '22'],
    ['Base texture tiers', '2K–4K PBR · 1K distant'],
    ['Alimosho expansion textures', 'Authored building GLB materials'],
    ['Base source licence', 'CC0 1.0 · Grab3D'],
    ['Alimosho model source', 'Naija City · Plannr + Mesh Editor authored models'],
    ['Streaming / visibility', 'District + distance · nearby buildings load on approach'],
    ['Static imported-building collision proxies', '386']
  ]},
  { title: 'PROTECTED COMPUTER VILLAGE LANDMARK', items: [
    ['Original Computer Village Electronics Plaza', '1 · retained'],
    ['PBR materials', '7'], ['Embedded KTX2 / Basis maps', '10'],
    ['Texture resolution', '2K'], ['Geometry levels of detail', '3'],
    ['Independent collision proxy', '1']
  ]},
  { title: 'STAGE 08M NIGERIAN STREET TECH', items: [
    ['CCTV camera assemblies', '5'], ['Telecom distribution cabinets', '2'],
    ['Neighbourhood generator sets', '1'], ['Prepaid electricity meters', '2'],
    ['Solar streetlights', '3'], ['Smart estate access gate', '1'],
    ['Digital street billboard', '1'], ['Public Wi-Fi mast', '1'],
    ['EV charging stations', '2'], ['Compound video intercom', '1'],
    ['Roadside POS terminal', '1'], ['Transformer enclosure', '1'],
    ['Interactive street-tech devices', '5']
  ]},
  { title: 'STAGE 08C / 08R NIGERIAN STREET NETWORK', items: [
    ['Base utility poles / overhead wire spans', '16 poles / 42 wire runs'],
    ['Distributor-road streetlight assemblies', '16'],
    ['Alimosho conceptual road segments', '74'],
    ['Alimosho rendered road polygons', '262'],
    ['Alimosho map anchors', '23'],
    ['Alimosho new rendered ground tile', '5km × 5km'],
    ['Alimosho–Ikeja connecting road', 'Continuous paved connector + footpaths'],
    ['Kerbs / storm-water drain covers', 'Extended network'],
    ['Raised speed-table approaches / tactile paving', '12'],
    ['Junction and district sign assemblies', '8'],
    ['Pocket-park benches / bins / planters', '3 parks'],
    ['Bus shelters', '2'], ['Static roadside market stalls', '2']
  ]},
  { title: 'STAGE 09 CHARACTER & PEDESTRIAN SYSTEM', items: [
    ['Unique imported CC0 NPC model files', '64'],
    ['District resident actor profiles', '76 · 64 source profiles + 12 Yaba/Ikeja assignments'],
    ['Districts with NPC populations', '7 · Yaba, Ikeja, Alimosho, Lekki, VI, Eko Atlantic, Ekiti'],
    ['Dialogue / reaction behaviours', 'Active'],
    ['District work / patrol routes', 'Active'],
    ['Ambient pedestrian actors', '10'],
    ['Tevy Casual Walker male player rig · CC0', '1 · main player'],
    ['Ara-native traversal / evasive clip set', 'Step, vault, mantle, ledge, shimmy, pull-up, wall-run, wall-hop, drop, landing, roll, left/right dodge']
  ]},
  { title: 'STAGE 10 TRAFFIC & VEHICLES', items: [
    ['Unique downloaded vehicle GLB model files', '16'],
    ['District traffic vehicle records', '70 · 10 per district across 7 districts'],
    ['Districts with streamed vehicle fleets', '7 · including Yaba and Ikeja'],
    ['Enterable vehicle system', '33 configured vehicles'],
    ['Progressive vehicle attachment', 'Frame-yielded']
  ]},
  { title: 'FOLIAGE & ENVIRONMENT', items: [
    ['Imported tree / undergrowth sources', '9'], ['Imported crop GLBs', '13'],
    ['District foliage placement sets', '7'], ['Wind / LOD / instancing', 'Active'],
    ['Outdoor PBR environment lighting', 'Poly Haven HDRI · environment atlas'],
    ['Directional shadow system', '3 cascades · 2K map on standard profile'],
    ['Day/night lighting', 'District-local night fixtures + time-of-day sun']
  ]},
  { title: 'BUILDINGS NOT YET FINISHED', items: [
    ['Measured Nigerian architectural / photogrammetry library', 'Not yet'],
    ['Unique bespoke façade art for every building', 'Not yet'],
    ['Enterable multi-storey interiors / lifts / stairs', 'Not yet'],
    ['Additional premium VI / Eko Atlantic skyline landmarks', 'Still required']
  ]}
];

export function mountAssetInventory() {
  const toggle = document.getElementById('assets-toggle');
  const panel = document.getElementById('assets-panel');
  const close = document.getElementById('assets-close');
  const content = document.getElementById('assets-content');
  if (!toggle || !panel || !close || !content) return null;

  content.innerHTML = INVENTORY.map(group => `
    <section class="asset-group">
      <h3>${group.title}</h3>
      ${group.items.map(([name, count]) => `
        <div class="asset-row"><span>${name}</span><strong>${count}</strong></div>
      `).join('')}
    </section>
  `).join('') + `
    <p class="asset-note">The city currently has 386 imported building placements from 36 unique GLB models: 22 base-library models and 16 authored Alimosho expansion models. The Alimosho tile is 5km × 5km, roughly 3.3 km west of the Yaba spawn. Its buildings stream in as Ara approaches the district; they are not all visible from Yaba. The atlas draws the reviewed Alimosho road network from the same metadata used by the playable roads. The Computer Village Electronics Plaza remains a separate retained landmark with its 2K KTX2/Basis PBR materials.</p>
    <p class="asset-note asset-missing"><strong>Still to build:</strong> measured Nigerian photogrammetry, bespoke district-specific façade art for more buildings, enterable interiors, multi-storey stairs/lifts, and additional premium skyline landmarks. The current library contains authored and CC0 game-ready exterior models; it is not a measured photogrammetry reconstruction of the districts.</p>
  `;

  const setOpen = open => {
    if (open && !panel.open) panel.showModal();
    if (!open && panel.open) panel.close();
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => setOpen(!panel.open));
  close.addEventListener('click', () => setOpen(false));
  panel.addEventListener('click', event => {
    if (event.target === panel) setOpen(false);
  });
  panel.addEventListener('close', () => toggle.setAttribute('aria-expanded', 'false'));
  return INVENTORY.map(group => ({ category: group.title, items: group.items.map(([name, count]) => ({ name, count })) }));
}
