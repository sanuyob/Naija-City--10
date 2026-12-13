import * as pc from 'playcanvas';
import { lightState } from './traffic-behaviour.js';

const mats = new WeakMap();
function lensMaterials(app) {
  if (mats.has(app)) return mats.get(app);
  const make = (name, diffuse, emissive, opacity = 1) => {
    const m = new pc.StandardMaterial(); m.name = name; m.diffuse = new pc.Color(...diffuse); m.emissive = new pc.Color(...emissive);
    m.opacity = opacity; m.update(); return m;
  };
  const set = {
    headOff: make('VL_HeadOff', [0.75, 0.78, 0.8], [0, 0, 0]),
    headOn: make('VL_HeadOn', [1, 1, 0.9], [1.0, 0.95, 0.75]),
    tailOff: make('VL_TailOff', [0.25, 0.02, 0.02], [0.05, 0, 0]),
    tailOn: make('VL_TailOn', [0.6, 0, 0], [0.55, 0.02, 0.02]),
    brake: make('VL_Brake', [1, 0.05, 0.05], [1.0, 0.04, 0.04]),
    reverse: make('VL_Reverse', [1, 1, 1], [0.9, 0.9, 0.95]),
    amberOff: make('VL_AmberOff', [0.45, 0.25, 0.02], [0, 0, 0]),
    amberOn: make('VL_AmberOn', [1, 0.6, 0.05], [1.0, 0.55, 0.04]),
    sirenRed: make('VL_SirenRed', [1, 0.05, 0.05], [1.0, 0.03, 0.03]),
    sirenBlue: make('VL_SirenBlue', [0.1, 0.3, 1], [0.05, 0.25, 1.0]),
    sirenOff: make('VL_SirenOff', [0.2, 0.2, 0.22], [0, 0, 0])
  };
  mats.set(app, set);
  return set;
}

/** Attaches small lens fixtures (not gameplay objects) to a vehicle entity, near the player only. */
export function attachVehicleLights({ app, entity, width = 1.9, length = 4.6, height = 0.6 }) {
  const set = lensMaterials(app);
  const lenses = {};
  const add = (key, x, z, w, material) => {
    const e = new pc.Entity('vehicle-light-' + key);
    e.addComponent('render', { type: 'box', material, castShadows: false, receiveShadows: false });
    e.setLocalPosition(x, height * 0.72, z);
    e.setLocalScale(w, 0.13, 0.05);
    entity.addChild(e);
    lenses[key] = e;
  };
  const x = width * 0.36, f = length / 2, b = -length / 2;
  add('headL', -x, f, 0.28, set.headOff); add('headR', x, f, 0.28, set.headOff);
  add('tailL', -x, b, 0.3, set.tailOff); add('tailR', x, b, 0.3, set.tailOff);
  add('indFL', -x * 1.12, f, 0.12, set.amberOff); add('indFR', x * 1.12, f, 0.12, set.amberOff);
  add('sirenL', -0.32, 0, 0.5, set.sirenOff); add('sirenR', 0.32, 0, 0.5, set.sirenOff);
  lenses.sirenL.setLocalPosition(-0.32, height + 0.95, 0.15); lenses.sirenR.setLocalPosition(0.32, height + 0.95, 0.15);
  for (const k of ['sirenL', 'sirenR']) lenses[k].setLocalScale(0.5, 0.14, 0.2);
  const setMat = (key, mat) => { const r = lenses[key].render; if (r.meshInstances[0].material !== mat) r.meshInstances[0].material = mat; };
  let lastKey = '', sirenActive = false;
  return {
    lenses,
    apply(input) {
      const s = lightState(input);
      const phaseSiren = input.siren ? (Math.floor((input.time || 0) * 6) % 2 === 0 ? 1 : 2) : 0;
      const hazardOn = input.hazard && Math.floor((input.time || 0) * 2.5) % 2 === 0;
      if (hazardOn) { s.indicatorLeft = true; s.indicatorRight = true; }
      const key = [s.head, s.brake, s.reverse, s.park, s.indicatorLeft, s.indicatorRight, phaseSiren].join();
      if (key !== lastKey) {
        lastKey = key;
        setMat('headL', s.head ? set.headOn : set.headOff); setMat('headR', s.head ? set.headOn : set.headOff);
        const tail = s.brake ? set.brake : s.reverse ? set.reverse : (s.head || s.park) ? set.tailOn : set.tailOff;
        setMat('tailL', tail); setMat('tailR', tail);
        setMat('indFL', s.indicatorLeft ? set.amberOn : set.amberOff); setMat('indFR', s.indicatorRight ? set.amberOn : set.amberOff);
        setMat('sirenL', phaseSiren === 1 ? set.sirenRed : set.sirenOff); setMat('sirenR', phaseSiren === 2 ? set.sirenBlue : set.sirenOff);

      }
      sirenActive = !!input.siren;
      lenses.sirenL.enabled = lenses.sirenR.enabled = sirenActive;
      return s;
    },
    setEnabled(on) { for (const [k, e] of Object.entries(lenses)) e.enabled = on && (!k.startsWith('siren') || sirenActive); },
    destroy() { for (const e of Object.values(lenses)) e.destroy(); }
  };
}
