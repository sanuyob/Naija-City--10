/**
 * Shared physical and presentation response for runtime surface families.
 *
 * @typedef {'asphalt'|'concrete'|'grass'|'wet'|'metal'|'dirt'|'wood'|'plastic'|'glass'|'stone'|'soil'|'foliage'|'sand'|'fabric'|'water'|'vehicle'|'character'|'ragdoll'} MaterialFamily
 * @typedef {object} MaterialPhysicsProfile
 * @property {number} friction
 * @property {number} restitution
 * @property {{densityKgM3:number, defaultMassKg:number, activatedMassKg:number}} mass
 * @property {{linear:number, angular:number}} damping
 * @property {{enabled:boolean, mode:'static'|'dynamic'}} collision
 * @property {{audio:{id:string, tone:number, end:number, noise:number, gain:number}, vfx:{type:string, color:string, scale:number}}} effects
 * @property {number} wearResistance
 * @property {{intact:{id:string, tint:string}, damaged:{id:string, tint:string}, broken:{id:string, tint:string}}} breakStates
 * @property {boolean} environmentalDestructible
 */

const profile = (friction, restitution, densityKgM3, defaultMassKg, activatedMassKg,
  linearDamping, angularDamping, audio, vfx, color, particleScale, wearResistance,
  environmentalDestructible, broken = 'hidden', collisionMode = 'static') => Object.freeze({
  friction,
  restitution,
  mass: Object.freeze({ densityKgM3, defaultMassKg, activatedMassKg }),
  damping: Object.freeze({ linear: linearDamping, angular: angularDamping }),
  collision: Object.freeze({ enabled: true, mode: collisionMode }),
  effects: Object.freeze({
    audio: AUDIO_PROFILES[audio],
    vfx: Object.freeze({ type: vfx, color, scale: particleScale })
  }),
  wearResistance,
  breakStates: Object.freeze({
    intact: Object.freeze({ id: 'intact', tint: '#ffffff' }),
    damaged: Object.freeze({ id: 'weathered', tint: '#9a8060' }),
    broken: Object.freeze({ id: broken, tint: color })
  }),
  environmentalDestructible
});

const AUDIO_PROFILES = Object.freeze({
  asphalt: Object.freeze({ id: 'asphalt', tone: 92, end: 58, noise: 520, gain: 0.075 }),
  concrete: Object.freeze({ id: 'concrete', tone: 112, end: 66, noise: 720, gain: 0.085 }),
  grass: Object.freeze({ id: 'grass', tone: 76, end: 48, noise: 340, gain: 0.045 }),
  wet: Object.freeze({ id: 'wet', tone: 68, end: 42, noise: 980, gain: 0.10 }),
  metal: Object.freeze({ id: 'metal', tone: 155, end: 88, noise: 1250, gain: 0.09 }),
  dirt: Object.freeze({ id: 'dirt', tone: 82, end: 50, noise: 410, gain: 0.06 }),
  wood: Object.freeze({ id: 'wood', tone: 105, end: 62, noise: 640, gain: 0.07 }),
  plastic: Object.freeze({ id: 'plastic', tone: 125, end: 70, noise: 860, gain: 0.06 }),
  glass: Object.freeze({ id: 'glass', tone: 185, end: 112, noise: 1480, gain: 0.075 }),
  stone: Object.freeze({ id: 'stone', tone: 100, end: 55, noise: 610, gain: 0.075 }),
  water: Object.freeze({ id: 'water', tone: 68, end: 42, noise: 980, gain: 0.10 })
});

/** @type {Readonly<Record<MaterialFamily, MaterialPhysicsProfile>>} */
export const MATERIAL_PHYSICS_PROFILES = Object.freeze({
  asphalt: profile(1.0, 0.01, 2300, 0, 0, 0, 0, 'asphalt', 'dust', '#747b7c', 0.65, 0.9, false),
  concrete: profile(0.82, 0.01, 2400, 0, 0, 0, 0, 'concrete', 'dust', '#aaa69a', 0.7, 0.95, false),
  grass: profile(0.72, 0.01, 1050, 0, 0, 0, 0, 'grass', 'grass', '#748b54', 0.8, 0.35, false),
  wet: profile(0.48, 0.02, 1000, 0, 0, 0, 0, 'wet', 'splash', '#6d99a2', 0.9, 0.25, false),
  metal: profile(0.7, 0.08, 7850, 18, 12, 0.12, 0.2, 'metal', 'spark', '#9ba6a4', 0.7, 0.72, true, 'fractured'),
  dirt: profile(0.68, 0.015, 1650, 0, 0, 0, 0, 'dirt', 'dust', '#8e7250', 0.85, 0.48, false),
  wood: profile(0.62, 0.06, 650, 16, 8, 0.16, 0.24, 'wood', 'wood-chip', '#96744e', 0.75, 0.42, true, 'splintered'),
  plastic: profile(0.58, 0.04, 950, 12, 5, 0.2, 0.28, 'plastic', 'plastic-chip', '#598b7c', 0.8, 0.28, true, 'cracked'),
  glass: profile(0.42, 0.03, 2500, 8, 4, 0.18, 0.26, 'glass', 'glass-shard', '#9bbcc0', 0.65, 0.18, true, 'cracked'),
  stone: profile(0.78, 0.015, 2600, 0, 0, 0, 0, 'stone', 'stone-chip', '#99958c', 0.7, 0.97, true, 'fractured'),
  soil: profile(0.64, 0.01, 1500, 0, 0, 0, 0, 'dirt', 'dust', '#8b704b', 0.9, 0.32, false),
  foliage: profile(0.4, 0, 450, 0, 0, 0, 0, 'grass', 'leaf', '#69804d', 1, 0.12, false),
  sand: profile(0.55, 0.01, 1600, 0, 0, 0, 0, 'dirt', 'dust', '#b69b6b', 0.95, 0.2, false),
  fabric: profile(0.45, 0, 300, 0.6, 0.3, 0.12, 0.18, 'grass', 'dust', '#897768', 0.55, 0.1, true, 'torn'),
  water: profile(0.25, 0, 1000, 0, 0, 0, 0, 'wet', 'splash', '#638e9b', 1, 0.05, false),
  vehicle: profile(0.85, 0.02, 1200, 820, 820, 0.025, 0.18, 'metal', 'spark', '#89918e', 0.7, 0.82, false, 'hidden', 'dynamic'),
  character: profile(0.24, 0, 980, 72, 72, 0.02, 0.04, 'concrete', 'dust', '#8f765d', 0.55, 0.5, false, 'hidden', 'dynamic'),
  ragdoll: profile(0.82, 0.015, 980, 8, 8, 0.07, 0.88, 'concrete', 'dust', '#8f765d', 0.55, 0.5, false, 'hidden', 'dynamic')
});

const FAMILY_ALIASES = Object.freeze({ laterite: 'dirt', road: 'asphalt', pavement: 'concrete' });
const FAMILIES = Object.freeze(Object.keys(MATERIAL_PHYSICS_PROFILES));

export function validateMaterialPhysicsProfiles(profiles = MATERIAL_PHYSICS_PROFILES) {
  for (const [family, item] of Object.entries(profiles)) {
    const values = [
      item.friction, item.restitution, item.mass?.densityKgM3, item.mass?.defaultMassKg,
      item.mass?.activatedMassKg,       item.damping?.linear, item.damping?.angular,
      item.wearResistance, item.effects?.vfx?.scale
    ];
    if (!values.every(Number.isFinite) || item.friction < 0 || item.friction > 2 ||
        item.restitution < 0 || item.restitution > 1 || item.mass.densityKgM3 <= 0 ||
        item.mass.defaultMassKg < 0 || item.mass.activatedMassKg < 0 ||
        item.damping.linear < 0 || item.damping.angular < 0 ||
        item.wearResistance < 0 || item.wearResistance > 1 ||
        typeof item.environmentalDestructible !== 'boolean' ||
        typeof item.collision?.enabled !== 'boolean' ||
        !['static', 'dynamic'].includes(item.collision?.mode) ||
        !item.effects?.audio?.id || !Number.isFinite(item.effects.audio.tone) ||
        !Number.isFinite(item.effects.audio.end) || !Number.isFinite(item.effects.audio.noise) ||
        !Number.isFinite(item.effects.audio.gain) || item.effects.audio.gain < 0 ||
        !item.effects.vfx?.type || !/^#[0-9a-f]{6}$/i.test(item.effects.vfx.color) ||
        item.effects.vfx.scale <= 0 ||
        !item.breakStates?.intact?.id || !item.breakStates?.damaged?.id ||
        !item.breakStates?.broken?.id ||
        ![item.breakStates.intact.tint, item.breakStates.damaged.tint, item.breakStates.broken.tint]
          .every(color => /^#[0-9a-f]{6}$/i.test(color))) {
      throw new TypeError(`Invalid material physics profile: ${family}`);
    }
  }
  return true;
}

// Validate eagerly in development; production data is also covered by the registry tests.
if (import.meta.env?.DEV) validateMaterialPhysicsProfiles();

export function getMaterialPhysicsProfile(family) {
  const key = FAMILY_ALIASES[String(family || '').toLowerCase()] || String(family || '').toLowerCase();
  const item = MATERIAL_PHYSICS_PROFILES[key];
  if (!item) throw new RangeError(`Unregistered material family: ${String(family)}`);
  return item;
}

export function listMaterialPhysicsFamilies() {
  return FAMILIES.slice();
}

export function inferEnvironmentalMaterialFamily(name = '') {
  const value = String(name).toLowerCase();
  if (/bench|stall-counter/.test(value)) return 'wood';
  if (/stall-canopy/.test(value)) return 'fabric';
  if (/stall-support|stall-leg/.test(value)) return 'metal';
  if (/litter-bin|park-bin|bollard/.test(value)) return 'plastic';
  if (/side-panel/.test(value)) return 'glass';
  if (/planter/.test(value)) return 'stone';
  if (/bus-stop|shelter-post|sign/.test(value)) return 'metal';
  return null;
}
