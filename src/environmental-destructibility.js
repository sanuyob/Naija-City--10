import { getMaterialPhysicsProfile } from './material-physics-registry.js';

export const ENVIRONMENT_DESTRUCTIBILITY_LIMITS = Object.freeze({
  maxActiveBodies: 12,
  maxPooledFragments: 36,
  maxEffectDistance: 55,
  maxActiveEffects: 8
});

const APPROVED_CLASSES = new Set([
  'street-furniture',
  'roadside-object',
  'loose-scenery',
  'decoration'
]);
const APPROVED_CAUSES = new Set(['vehicle-impact', 'weather-wear', 'world-state']);
const LODS = Object.freeze({ high: 6, medium: 3, low: 0 });

export function createEnvironmentalDestructibility(limits = {}) {
  const budget = Object.freeze({ ...ENVIRONMENT_DESTRUCTIBILITY_LIMITS, ...limits });
  const props = new Map();
  const activeFragments = new Map();
  const activeEffects = new Set();
  let nextFragmentId = 1;
  let disposed = false;
  for (const [key, maximum] of Object.entries(ENVIRONMENT_DESTRUCTIBILITY_LIMITS)) {
    if (!Number.isFinite(budget[key]) || budget[key] < 0 || budget[key] > maximum) {
      throw new RangeError(`Environmental destructibility limit exceeds the safety cap: ${key}`);
    }
  }

  function registerProp({ id, materialFamily, environmentClass, staticGeometry = true, actorType = null } = {}) {
    if (disposed) throw new Error('Environmental destructibility system is disposed.');
    if (!id || props.has(String(id))) throw new Error(`Invalid or duplicate environmental prop id: ${String(id)}`);
    const material = getMaterialPhysicsProfile(materialFamily);
    if (staticGeometry !== true || actorType || !APPROVED_CLASSES.has(environmentClass) ||
        !material.environmentalDestructible) {
      return { eligible: false, reason: 'not-approved-environmental-scenery' };
    }
    const record = {
      id: String(id),
      materialFamily,
      environmentClass,
      state: 'intact',
      wear: 0,
      originalStatic: true,
      breakStates: material.breakStates
    };
    props.set(record.id, record);
    return { eligible: true, state: 'intact' };
  }

  function addWear(id, amount, { visible = true, distance = 0 } = {}) {
    const record = props.get(String(id));
    if (!record || record.state === 'broken') return { changed: false, reason: 'not-intact' };
    if (!visible || !Number.isFinite(distance) || distance > budget.maxEffectDistance) {
      return { changed: false, reason: 'outside-effect-range' };
    }
    const material = getMaterialPhysicsProfile(record.materialFamily);
    record.wear = Math.min(1, record.wear + Math.max(0, Math.min(1, Number(amount) || 0)) * (1 - material.wearResistance));
    if (record.wear > 0.65) record.state = 'damaged';
    return { changed: true, state: record.state, wear: record.wear };
  }

  function breakProp(id, { cause, visible = true, distance = 0, lod = 'high' } = {}) {
    const record = props.get(String(id));
    if (!record || record.state === 'broken') return { changed: false, reason: 'not-intact' };
    if (!APPROVED_CAUSES.has(cause)) return { changed: false, reason: 'cause-not-approved' };
    if (!visible || !Number.isFinite(distance) || distance < 0 || distance > budget.maxEffectDistance) {
      return { changed: false, reason: 'outside-effect-range' };
    }
    if (!Object.hasOwn(LODS, lod)) return { changed: false, reason: 'invalid-lod' };
    let fragmentCount = LODS[lod];
    if (activeEffects.size >= budget.maxActiveEffects) fragmentCount = 0;
    if (activeFragments.size + fragmentCount > budget.maxPooledFragments ||
        activeFragments.size + fragmentCount > budget.maxActiveBodies) fragmentCount = 0;
    record.state = 'broken';
    const fragments = [];
    for (let i = 0; i < fragmentCount; i++) {
      const token = nextFragmentId++;
      activeFragments.set(token, record.id);
      fragments.push(token);
    }
    if (fragments.length) activeEffects.add(record.id);
    return {
      changed: true,
      id: record.id,
      materialFamily: record.materialFamily,
      state: record.state,
      visualState: record.breakStates.broken.id,
      fragments,
      cause
    };
  }

  function releaseFragment(token) {
    const owner = activeFragments.get(token);
    if (!owner || !activeFragments.delete(token)) return false;
    if (![...activeFragments.values()].includes(owner)) activeEffects.delete(owner);
    return true;
  }

  function restoreProp(id) {
    const record = props.get(String(id));
    if (!record) return false;
    for (const [token, owner] of activeFragments) if (owner === record.id) activeFragments.delete(token);
    activeEffects.delete(record.id);
    record.state = 'intact';
    record.wear = 0;
    return true;
  }

  function getState() {
    const counts = { intact: 0, damaged: 0, broken: 0 };
    for (const record of props.values()) counts[record.state]++;
    return {
      registeredProps: props.size,
      ...counts,
      activeBodies: activeFragments.size,
      pooledFragments: budget.maxPooledFragments,
      activeEffects: activeEffects.size,
      limits: budget,
      staticGeometryPreserved: [...props.values()].every(record => record.originalStatic)
    };
  }

  function dispose() {
    props.clear();
    activeFragments.clear();
    activeEffects.clear();
    disposed = true;
  }

  return { registerProp, addWear, breakProp, releaseFragment, restoreProp, getState, dispose };
}
