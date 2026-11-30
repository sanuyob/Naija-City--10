const INVENTORY = [
  { title: 'STAGE 08P IMPORTED DISTRICT BUILDINGS', items: [
    ['Licensed source GLB models', '22'], ['Imported building placements', '117'],
    ['Yaba (shop / mixed use / homes / kiosk)', '48'], ['Ikeja (commercial / homes / civic / service)', '31'],
    ['Alimosho (residential / shops / bus hub)', '12'], ['Lekki (estate homes / apartments / retail)', '11'],
    ['Victoria Island (office towers / hotels / bungalow)', '6'], ['Eko Atlantic (office / high-rise)', '4'],
    ['Ekiti (bungalow / duplex compound homes)', '5'],
    ['Full-detail GLB model files', '22'], ['Lightweight GLB model files', '22'],
    ['Full texture tiers', '2K–4K PBR'], ['Mobile / distant texture tiers', '1K'],
    ['Source licence', 'CC0 1.0 · Grab3D'], ['Streaming / visibility', 'District + distance'],
    ['Persistent imported-building collision proxies', '117']
  ]},
  { title: 'PROTECTED COMPUTER VILLAGE LANDMARK', items: [
    ['Ikeja Computer Village Electronics Plaza', '1 · retained'],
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
  { title: 'STAGE 08C NIGERIAN STREET INFRASTRUCTURE', items: [
    ['Utility poles and overhead service wire spans', '16 poles / 42 wire runs'],
    ['Distributor-road streetlight assemblies', '16'], ['Kerbs and storm-water drain covers', 'Extended network'],
    ['Raised speed-table approaches and tactile paving', '12'], ['Junction and district sign assemblies', '8'],
    ['Pocket-park benches, bins and planters', '3 parks'], ['Bus shelters', '2'],
    ['Static roadside market stalls', '2'], ['Static street-detail meshes', 'Runtime diagnostic']
  ]},
  { title: 'ROAD & STREET', items: [
    ['Road surfaces', '2'], ['Sidewalks / footpaths', '2'], ['Junction kerbs', '2'],
    ['Lane dashes', '16'], ['Zebra-crossing stripes', '18'], ['Stop lines', '2'],
    ['Junction centre marking', '1']
  ]},
  { title: 'STAGE 09 CHARACTER & PEDESTRIAN SYSTEM', items: [
    ['Imported CC0 NPC roster', '64'], ['Dialogue / reaction behaviours', 'Active'],
    ['Role and work profiles', '29'], ['District work / patrol routes', 'Active'],
    ['Ambient pedestrian actors', '10'], ['Optional Hero 01 city NPC', 'Procedural on low-memory profile']
  ]},
  { title: 'STAGE 10 TRAFFIC & VEHICLES', items: [
    ['Downloaded CC0 vehicle model types', '16'], ['Traffic vehicle records', '50'],
    ['Enterable vehicles', '33'], ['Traffic districts', '5'],
    ['Nearest active district fleet', '1'], ['Progressive vehicle attachment', 'Frame-yielded']
  ]},
  { title: 'FOLIAGE & ENVIRONMENT', items: [
    ['Imported tree / undergrowth sources', '9'], ['Imported crop GLBs', '13'],
    ['District foliage placement sets', '7'], ['Wind / LOD / instancing', 'Active'],
    ['Outdoor environment lighting', 'Poly Haven HDRI']
  ]},
  { title: 'BUILDINGS NOT YET FINISHED', items: [
    ['Custom measured Nigerian architecture / photogrammetry', 'Not yet'],
    ['Unique bespoke 2K / 4K facade art per building', 'Not yet'],
    ['Enterable multi-storey interiors / lifts / stairs', 'Not yet'],
    ['Additional high-detail VI / Eko Atlantic landmarks', 'Future asset upgrade']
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
    <p class="asset-note">The former procedural Yaba/Ikeja building-shell set has been removed from the visible building stock. Stage 08P uses locally hosted, licensed Grab3D GLBs with distance-based detail tiers. The Ikeja Computer Village Electronics Plaza is the sole original building retained and keeps its 2K KTX2/Basis PBR materials.</p>
    <p class="asset-note asset-missing"><strong>Still to build:</strong> custom Nigerian reference-based architectural models, additional premium skyline landmarks, enterable building interiors, multi-storey stairs and lifts. The current downloaded library is semi-stylised game architecture, not photogrammetry or a measured reproduction of each Nigerian district.</p>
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
