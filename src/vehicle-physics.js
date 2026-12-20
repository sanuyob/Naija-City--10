import * as pc from 'playcanvas';
import { BREAKABLE_PROP_IMPACT_THRESHOLD, isBreakablePropImpact } from './breakable-prop-impact.js';
import { DISTRICT_VEHICLE_PROFILES } from './district-vehicle-traffic.js';
import { getMaterialPhysicsProfile, inferEnvironmentalMaterialFamily } from './material-physics-registry.js';
import { createEnvironmentalDestructibility, ENVIRONMENT_DESTRUCTIBILITY_LIMITS } from './environmental-destructibility.js';

// Ammo is fetched only when the driving scene starts. The initial HTML shell and
// PlayCanvas renderer stay separate from this several-hundred-kilobyte module.
const BASE = import.meta.env.BASE_URL || '/';
const localAmmo = file => new URL(`${BASE}assets/wasm/ammo/${file}`, window.location.origin).href;
const AMMO_ASSETS = {
  glueUrl: localAmmo('ammo.wasm.js'),
  wasmUrl: localAmmo('ammo.wasm.wasm'),
  fallbackUrl: localAmmo('ammo.js')
};

export async function loadAmmo() {
  pc.WasmModule.setConfig('Ammo', AMMO_ASSETS);
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Ammo physics module timed out while loading. Check your connection and reload.')), 25000);
    pc.WasmModule.getInstance('Ammo', () => {
      clearTimeout(timeout);
      resolve();
    });
  });
  const Ammo = globalThis.Ammo;
  if (!Ammo?.btDiscreteDynamicsWorld || !Ammo?.btRaycastVehicle) {
    throw new Error('Ammo loaded, but the required Bullet vehicle APIs are unavailable.');
  }
  return Ammo;
}

export async function createVehiclePhysics(car, traffic = [], wheelRoots = [], options = {}) {
  const Ammo = await loadAmmo();
  const app = options.app || car?.app || null;
  const owned = [];
  const own = value => { owned.push(value); return value; };
  const vector = (x, y, z) => own(new Ammo.btVector3(x, y, z));
  const vehicleProfile = getMaterialPhysicsProfile('vehicle');
  const transform = (x, y, z, yaw = 0) => {
    const t = own(new Ammo.btTransform());
    t.setIdentity();
    t.setOrigin(vector(x, y, z));
    const half = yaw * Math.PI / 360;
    t.setRotation(own(new Ammo.btQuaternion(0, Math.sin(half), 0, Math.cos(half))));
    return t;
  };

  const collisionConfig = own(new Ammo.btDefaultCollisionConfiguration());
  const dispatcher = own(new Ammo.btCollisionDispatcher(collisionConfig));
  const broadphase = own(new Ammo.btDbvtBroadphase());
  const solver = own(new Ammo.btSequentialImpulseConstraintSolver());
  const world = own(new Ammo.btDiscreteDynamicsWorld(dispatcher, broadphase, solver, collisionConfig));
  const normalGravity = vector(0, -9.81, 0);
  const flightGravity = vector(0, -3.25, 0);
  world.setGravity(normalGravity);

  function addBody({ shape, mass, position, yaw = 0, kinematic = false, friction = vehicleProfile.friction, restitution = vehicleProfile.restitution }) {
    const start = transform(position.x, position.y, position.z, yaw);
    const motionState = own(new Ammo.btDefaultMotionState(start));
    const inertia = vector(0, 0, 0);
    if (mass > 0) shape.calculateLocalInertia(mass, inertia);
    const info = own(new Ammo.btRigidBodyConstructionInfo(mass, motionState, shape, inertia));
    const body = own(new Ammo.btRigidBody(info));
    body.setFriction(friction);
    body.setRestitution(restitution);
    if (kinematic) {
      body.setCollisionFlags(body.getCollisionFlags() | 2); // CF_KINEMATIC_OBJECT
      body.setActivationState(4); // DISABLE_DEACTIVATION
    }
    world.addRigidBody(body);
    return { body, shape, motionState, kinematic, transform: own(new Ammo.btTransform()), origin: vector(position.x, position.y, position.z), rotation: own(new Ammo.btQuaternion(0, 0, 0, 1)) };
  }

  // A simple low-poly collision floor is deliberately cheaper than colliding
  // against every visible road and pavement primitive.
  const groundShape = own(new Ammo.btBoxShape(vector(100, 0.1, 310)));
  const ground = addBody({ shape: groundShape, mass: 0, position: { x: 0, y: -0.1, z: 135 }, friction: getMaterialPhysicsProfile('asphalt').friction });

  // The chassis is a single compound-sized box, not the detailed render mesh.
  // This is the recommended mobile-friendly separation of render and collision geometry.
  const chassisShape = own(new Ammo.btBoxShape(vector(1.04, 0.60, 2.42)));
  const initialPosition = options.position || { x: 0, y: 0.94, z: 8 };
  const initialYaw = Number.isFinite(options.yaw) ? options.yaw : 180;
  const chassis = addBody({
    shape: chassisShape, mass: vehicleProfile.mass.defaultMassKg, position: initialPosition,
    yaw: initialYaw, friction: vehicleProfile.friction, restitution: vehicleProfile.restitution
  });
  chassis.body.setDamping(vehicleProfile.damping.linear, vehicleProfile.damping.angular);
  // A player sedan should steer around world-up, not roll or pitch like a
  // loose box. Bullet's angular factor locks X/Z while preserving yaw.
  const uprightAngularFactor = vector(0, 1, 0);
  const flightAngularFactor = vector(1, 1, 1);
  chassis.body.setAngularFactor(uprightAngularFactor);
  chassis.body.setActivationState(4);
  chassis.body.setCcdMotionThreshold?.(0.5);
  chassis.body.setCcdSweptSphereRadius?.(0.62);

  const tuning = own(new Ammo.btVehicleTuning());
  const raycaster = own(new Ammo.btDefaultVehicleRaycaster(world));
  const vehicle = own(new Ammo.btRaycastVehicle(tuning, chassis.body, raycaster));
  const driveForceVector = vector(0,0,0);
  const lateralForceVector = vector(0,0,0);
  const steeringTorqueVector = vector(0,0,0);
  let controlledSpeedMps = 0;
  let simulationSteps = 0;
  let simulationTimeSeconds = 0;
  let flightMode = false;
  let flightTimeRemaining = 0;
  let boostCooldownRemaining = 0;
  let jumpMode = false;
  let jumpTimeRemaining = 0;
  let jumpCooldownRemaining = 0;
  let barrelRollRemaining = 0;
  let barrelRollDirection = 1;
  let maxSpeedMps = 23.6;
  let boostMaxSpeedMps = 23.6;
  let accelerationMps2 = 10.5;
  let boostAccelerationMps2 = 10.5;
  let brakingMps2 = 22;
  const chassisMassKg = vehicleProfile.mass.defaultMassKg;
  vehicle.setCoordinateSystem(0, 1, 2);
  world.addAction(vehicle);

  // Bullet retains these vectors through each wheel's lifetime. Keep a unique
  // set per wheel; do not free or share the vectors before the vehicle is removed.
  const wheelDefinitions = [
    { x: -0.912, y: -0.10, z: -1.662, front: true },
    { x:  0.912, y: -0.10, z: -1.662, front: true },
    { x: -0.912, y: -0.10, z:  1.662, front: false },
    { x:  0.912, y: -0.10, z:  1.662, front: false }
  ];
  wheelDefinitions.forEach((wheel, index) => {
    const connection = vector(wheel.x, wheel.y, wheel.z);
    const direction = vector(0, -1, 0);
    const axle = vector(-1, 0, 0);
    const info = vehicle.addWheel(connection, direction, axle, 0.36, 0.42, tuning, wheel.front);
    info.set_m_suspensionStiffness(25);
    info.set_m_wheelsDampingRelaxation(2.3);
    info.set_m_wheelsDampingCompression(4.4);
    info.set_m_frictionSlip(4.6);
    info.set_m_rollInfluence(0.12);
  });

  // Scripted traffic remains AI-driven, but now each car has a kinematic Bullet
  // collider. The player chassis can physically collide with it and lose momentum.
  // Compact static collision proxies let the car hit real buildings and street
  // infrastructure without asking Bullet to collide with every visual mesh.
  const environmentBodies = [];
  const environmentOwners = new Map();
  const breakableBodies = new Map();
  const breakageEvents = [];
  const breakableContactSamples = [];
  const debrisBodies = [];
  const debrisPool = [];
  const allDebrisRecords = [];
  const debrisMaterials = new Map();
  const maxDebrisBodies = ENVIRONMENT_DESTRUCTIBILITY_LIMITS.maxPooledFragments;
  const destructibility = createEnvironmentalDestructibility();
  const destructibleProps = new Map();
  const restoredBreakables = new Map();
  const scratchContactsByProp = new Map();
  const breakableSampleCapacity = 20;
  let breakableSampleCursor = 0;
  let breakableSampleCount = 0;
  let nextBreakableIndex = 10001;
  let destroyedBreakableCount = 0;
  let pulseCount = 0;
  let lastBreakageEvent = null;
  const cameraEntity = app?.root?.findByName?.('chase-camera') || null;
  const effectSphere = new pc.BoundingSphere(new pc.Vec3(), 0.9);
  const addEnvironmentBox = (position, halfExtents, rotationY = 0, ownerId = 'initial', meta = null) => {
    const allocationStart = owned.length;
    const shape = own(new Ammo.btBoxShape(vector(
      Math.max(.04, halfExtents[0]), Math.max(.04, halfExtents[1]), Math.max(.04, halfExtents[2])
    )));
    const materialFamily = meta?.materialFamily || meta?.surface || inferEnvironmentalMaterialFamily(meta?.id || meta?.breakableKind || '') || 'concrete';
    const materialProfile = getMaterialPhysicsProfile(materialFamily);
    const record = addBody({
      shape, mass: 0, position: { x: position[0], y: position[1], z: position[2] },
      yaw: rotationY, friction: materialProfile.friction, restitution: materialProfile.restitution
    });
    record.resources = owned.slice(allocationStart);
    record.ownerId = ownerId;
    record.removed = false;
    if (meta?.breakable === true && meta?.visualEntity?.destroy) {
      const index = nextBreakableIndex++;
      record.breakableIndex = index;
      record.breakableId = String(meta.id || meta.breakableKind || ('breakable-' + index));
      record.breakableKind = String(meta.breakableKind || 'roadside-prop');
      record.visualEntity = meta.visualEntity;
      record.position = position.slice(0, 3);
      record.halfExtents = halfExtents.slice(0, 3).map(value => Math.max(.04, Math.abs(value)));
      record.rotationY = rotationY;
      record.materialFamily = materialFamily;
      record.environmentClass = meta.environmentClass || 'street-furniture';
      record.body.setUserIndex?.(index);
      if (typeof record.body.getUserIndex === 'function') {
        const eligibility = destructibleProps.has(record.breakableId)
          ? { eligible: true }
          : destructibility.registerProp({
            id: record.breakableId,
            materialFamily,
            environmentClass: record.environmentClass,
            staticGeometry: meta.staticGeometry !== false,
            actorType: meta.actorType || null
          });
        if (eligibility.eligible) {
          record.destructible = true;
          breakableBodies.set(index, record);
          destructibleProps.set(record.breakableId, { visualEntity: record.visualEntity, ownerId, ...record });
        }
      }
    }
    environmentBodies.push(record);
    return record;
  };
  for (const item of (options.colliders || [])) {
    let position, halfExtents, rotationY = Number(item?.rotationY) || 0;
    if (Array.isArray(item?.position) && Array.isArray(item?.halfExtents)) {
      position = item.position; halfExtents = item.halfExtents;
    } else {
      const p = item?.entity?.getPosition?.(), s = item?.entity?.getLocalScale?.();
      if (!p || !s) continue;
      position = [p.x,p.y,p.z];
      halfExtents = [Math.abs(s.x)/2,Math.abs(s.y)/2,Math.abs(s.z)/2];
      rotationY = item?.entity?.getEulerAngles?.().y || rotationY;
    }
    if (!position || !halfExtents || halfExtents[1] < 0.04) continue;
    addEnvironmentBox(position, halfExtents, rotationY, 'initial', item);
  }

  function addStaticColliders(items = [], ownerId = 'dynamic-world') {
    if (!ownerId || !Array.isArray(items)) return 0;
    if (environmentOwners.has(ownerId)) return environmentOwners.get(ownerId).length;
    const records = [];
    for (const item of items) {
      const position = item?.position;
      const halfExtents = item?.halfExtents;
      if (!Array.isArray(position) || !Array.isArray(halfExtents) || position.length < 3 || halfExtents.length < 3) continue;
      if (![...position, ...halfExtents].every(Number.isFinite)) continue;
      if (Math.abs(halfExtents[1]) < 0.04) continue;
      const record = addEnvironmentBox(position, halfExtents, Number(item.rotationY) || 0, ownerId, item);
      records.push(record);
    }
    environmentOwners.set(ownerId, records);
    return records.length;
  }

  function removeEnvironmentRecord(record, destroyVisual = false) {
    if (!record || record.removed) return false;
    record.removed = true;
    if (record.breakableIndex !== undefined) breakableBodies.delete(record.breakableIndex);
    try { world.removeRigidBody(record.body); } catch {}
    for (let i = (record.resources || []).length - 1; i >= 0; i--) {
      const resource = record.resources[i];
      const ownedIndex = owned.indexOf(resource);
      if (ownedIndex >= 0) owned.splice(ownedIndex, 1);
      try { Ammo.destroy(resource); } catch {}
    }
    const index = environmentBodies.indexOf(record);
    if (index >= 0) environmentBodies.splice(index, 1);
    const ownerRecords = environmentOwners.get(record.ownerId);
    if (ownerRecords) {
      const ownerIndex = ownerRecords.indexOf(record);
      if (ownerIndex >= 0) ownerRecords.splice(ownerIndex, 1);
      if (!ownerRecords.length) environmentOwners.delete(record.ownerId);
    }
    if (destroyVisual) {
      try { record.visualEntity?.destroy?.(); } catch {}
    }
    return true;
  }

  function removeStaticColliders(ownerId) {
    const records = environmentOwners.get(ownerId);
    if (!records) return 0;
    let removed = 0;
    for (const record of [...records]) if (removeEnvironmentRecord(record)) removed++;
    environmentOwners.delete(ownerId);
    return removed;
  }

  function recordPropContact(body) {
    let index = 0;
    try { index = body?.getUserIndex?.() || 0; } catch {}
    const record = breakableBodies.get(index);
    if (!record || record.removed) return;
    const existing = scratchContactsByProp.get(record);
    const impulse = currentStrongestImpulse;
    const point = currentStrongestPoint;
    if (contactCountCurrent > 0) {
      breakableContactSamples[breakableSampleCursor] = {
        id: record.breakableId,
        kind: record.breakableKind,
        impulse: Number(impulse.toFixed(2)),
        thresholdMet: isBreakablePropImpact(impulse)
      };
      breakableSampleCursor = (breakableSampleCursor + 1) % breakableSampleCapacity;
      breakableSampleCount = Math.min(breakableSampleCount + 1, breakableSampleCapacity);
    }
    if (!isBreakablePropImpact(impulse)) return;
    if (!existing || impulse > existing.impulse) {
      scratchContactsByProp.set(record, { impulse, position: point });
    }
  }

  let currentStrongestImpulse = 0;
  let currentStrongestPoint = null;
  let contactCountCurrent = 0;

  function processBreakableContacts() {
    if (!breakableBodies.size) return;
    scratchContactsByProp.clear();
    const manifoldCount = dispatcher.getNumManifolds?.() || 0;
    for (let i = 0; i < manifoldCount; i++) {
      let manifold;
      try { manifold = dispatcher.getManifoldByIndexInternal(i); } catch { continue; }
      if (!manifold) continue;
      let body0, body1;
      try { body0 = manifold.getBody0(); body1 = manifold.getBody1(); } catch { continue; }
      const body0Index = body0?.getUserIndex?.() || 0;
      const body1Index = body1?.getUserIndex?.() || 0;
      if (!breakableBodies.has(body0Index) && !breakableBodies.has(body1Index)) continue;
      const contactCount = manifold.getNumContacts?.() || 0;
      let strongestImpulse = 0;
      let strongestPoint = null;
      for (let j = 0; j < contactCount; j++) {
        let point;
        try { point = manifold.getContactPoint(j); } catch { continue; }
        const impulse = Math.abs(Number(point?.getAppliedImpulse?.()) || 0);
        if (impulse > strongestImpulse) {
          strongestImpulse = impulse;
          strongestPoint = point;
        }
      }
      let impactPosition = null;
      try {
        const p = strongestPoint?.getPositionWorldOnB?.() || strongestPoint?.getPositionWorldOnA?.();
        if (p) impactPosition = [p.x(), p.y(), p.z()];
      } catch {}
      currentStrongestImpulse = strongestImpulse;
      currentStrongestPoint = impactPosition;
      contactCountCurrent = contactCount;
      recordPropContact(body0);
      recordPropContact(body1);
    }
    for (const [record, contact] of scratchContactsByProp) {
      if (record.removed) continue;
      destroyBreakableRecord(record, contact, 'vehicle-impact');
    }
  }

  function consumeBreakableEvents() {
    return breakageEvents.splice(0, breakageEvents.length);
  }

  function getBreakableState() {
    const samples = breakableSampleCount === breakableSampleCapacity
      ? breakableContactSamples.slice(breakableSampleCursor).concat(breakableContactSamples.slice(0, breakableSampleCursor))
      : breakableContactSamples.slice(0, breakableSampleCount);
    return {
      registered: destructibleProps.size,
      active: breakableBodies.size,
      destroyed: destructibility.getState().broken,
      debrisActive: debrisBodies.length,
      debrisPooled: debrisPool.length,
      debrisBodiesAllocated: allDebrisRecords.length,
      pulseCount,
      impactThreshold: BREAKABLE_PROP_IMPACT_THRESHOLD,
      eventCount: breakageEvents.length,
      lastBreakageEvent,
      lastContactSamples: samples.slice(-8),
      destructibility: destructibility.getState(),
      mode: 'bullet-prop-breakage-with-bounded-dynamic-debris'
    };
  }

  function ensureDebrisMaterial(materialFamily) {
    if (!app) return null;
    if (debrisMaterials.has(materialFamily)) return debrisMaterials.get(materialFamily);
    const profile = getMaterialPhysicsProfile(materialFamily);
    const color = profile.effects.vfx.color;
    const material = new pc.StandardMaterial();
    material.name = `Naija City | ${materialFamily} environmental debris`;
    material.diffuse = new pc.Color(
      parseInt(color.slice(1, 3), 16) / 255,
      parseInt(color.slice(3, 5), 16) / 255,
      parseInt(color.slice(5, 7), 16) / 255
    );
    material.metalness = materialFamily === 'metal' ? 0.42 : 0.04;
    material.shininess = materialFamily === 'metal' ? 34 : 8;
    material.update();
    debrisMaterials.set(materialFamily, material);
    return material;
  }

  function releaseOwnedResources(resources = []) {
    for (let i = resources.length - 1; i >= 0; i--) {
      const resource = resources[i];
      const index = owned.lastIndexOf(resource);
      if (index >= 0) owned.splice(index, 1);
      try { Ammo.destroy(resource); } catch {}
    }
  }

  function removeDebris(record) {
    if (!record || record.pooled) return false;
    record.pooled = true;
    if (record.inWorld) {
      try { world.removeRigidBody(record.body); } catch {}
      record.inWorld = false;
    }
    if (record.visual) record.visual.enabled = false;
    if (record.lease !== null) destructibility.releaseFragment(record.lease);
    record.lease = null;
    record.propId = null;
    const index = debrisBodies.indexOf(record);
    if (index >= 0) debrisBodies.splice(index, 1);
    debrisPool.push(record);
    return true;
  }

  function createDebrisRecord() {
    if (!app) return null;
    const allocationStart = owned.length;
    const shape = own(new Ammo.btBoxShape(vector(.12, .12, .12)));
    shape.setMargin?.(.006);
    const scale = vector(1, 1, 1);
    const start = own(new Ammo.btTransform());
    start.setIdentity();
    const motionState = own(new Ammo.btDefaultMotionState(start));
    const inertia = vector(0, 0, 0);
    const mass = 0.4;
    shape.calculateLocalInertia(mass, inertia);
    const info = own(new Ammo.btRigidBodyConstructionInfo(mass, motionState, shape, inertia));
    const body = own(new Ammo.btRigidBody(info));
    body.setActivationState?.(4);
    const visual = new pc.Entity('environment-debris-' + allDebrisRecords.length);
    visual.addComponent('render', { type: 'box', material: ensureDebrisMaterial('metal') });
    app.root.addChild(visual);
    visual.enabled = false;
    const result = {
      body, shape, scale, transform: start, motionState, inertia, visual,
      rotation: new pc.Quat(), velocity: vector(0, 0, 0), angularVelocity: vector(0, 0, 0),
      size: [0, 0, 0], age: 0, lifetime: 3.1, resources: owned.slice(allocationStart),
      inWorld: false, pooled: true, lease: null, propId: null
    };
    allDebrisRecords.push(result);
    return result;
  }

  function spawnBreakableDebris(record, position, pulseDirection = null, requestedCount = 6, leases = []) {
    if (!app) return 0;
    const materialFamily = record.materialFamily || 'metal';
    const material = ensureDebrisMaterial(materialFamily);
    if (!material) return 0;
    const materialProfile = getMaterialPhysicsProfile(materialFamily);
    const extents = record.halfExtents || [.18, .28, .18];
    const base = Array.isArray(position) ? position : record.position || [0, .3, 0];
    const direction = Array.isArray(pulseDirection) ? pulseDirection : [0, .1, 0];
    const dirLength = Math.hypot(direction[0], direction[1], direction[2]) || 1;
    const dx = direction[0] / dirLength, dy = direction[1] / dirLength, dz = direction[2] / dirLength;
    const seedText = String(record.breakableId || '');
    let seedValue = 0;
    for (let i = 0; i < seedText.length; i++) seedValue += seedText.charCodeAt(i);
    const seed = (seedValue % 97) / 97;
    const count = Math.max(0, Math.min(10, Math.floor(Number(requestedCount) || 0), leases.length || 10));
    const largestExtent = Math.max(extents[0], extents[1], extents[2]);
    let spawned = 0;
    for (let i = 0; i < count; i++) {
      while (debrisBodies.length >= ENVIRONMENT_DESTRUCTIBILITY_LIMITS.maxActiveBodies) removeDebris(debrisBodies[0]);
      let debris = debrisPool.pop();
      if (!debris && allDebrisRecords.length < maxDebrisBodies) debris = createDebrisRecord();
      if (!debris) {
        removeDebris(debrisBodies[0]);
        debris = debrisPool.pop();
      }
      if (!debris) break;
      const angle = (i / count) * Math.PI * 2 + seed;
      const maxPiece = Math.min(.24, Math.max(.12, largestExtent * .14));
      const hx = Math.max(.035, Math.min(maxPiece, extents[0] * (.26 + (i % 3) * .08)));
      const hy = Math.max(.035, Math.min(maxPiece, extents[1] * (.18 + ((i + 1) % 3) * .07)));
      const hz = Math.max(.035, Math.min(maxPiece, extents[2] * (.25 + ((i + 2) % 3) * .07)));
      const pos = [base[0] + Math.cos(angle) * extents[0] * .36,
        Math.max(.12, base[1] + (i % 3) * .075),
        base[2] + Math.sin(angle) * extents[2] * .36];
      const half = angle * .5;
      const mass = Math.max(.06, Math.min(.8, materialProfile.mass.densityKgM3 * 8 * hx * hy * hz));
      debris.scale.setValue(hx / .12, hy / .12, hz / .12);
      debris.shape.setLocalScaling(debris.scale);
      debris.transform.setIdentity();
      const startOrigin = vector(pos[0], pos[1], pos[2]);
      debris.transform.setOrigin(startOrigin);
      const rotation = own(new Ammo.btQuaternion(0, Math.sin(half), 0, Math.cos(half)));
      debris.transform.setRotation(rotation);
      Ammo.destroy(rotation);
      Ammo.destroy(startOrigin);
      owned.splice(owned.lastIndexOf(rotation), 1);
      owned.splice(owned.lastIndexOf(startOrigin), 1);
      debris.motionState.setWorldTransform(debris.transform);
      debris.body.setWorldTransform(debris.transform);
      debris.body.setInterpolationWorldTransform?.(debris.transform);
      debris.inertia.setValue(0, 0, 0);
      debris.shape.calculateLocalInertia(mass, debris.inertia);
      debris.body.setMassProps(mass, debris.inertia);
      debris.body.updateInertiaTensor?.();
      debris.body.setFriction(materialProfile.friction);
      debris.body.setRestitution(materialProfile.restitution);
      debris.body.setDamping(materialProfile.damping.linear, materialProfile.damping.angular);
      debris.body.clearForces();
      debris.body.activate(true);
      world.addRigidBody(debris.body);
      debris.inWorld = true;
      world.updateSingleAabb?.(debris.body);
      debris.visual.render.material = material;
      debris.visual.enabled = true;
      debris.visual.setLocalScale(hx * 2, hy * 2, hz * 2);
      debris.visual.setPosition(...pos);
      debris.rotation.set(0, Math.sin(half), 0, Math.cos(half));
      debris.visual.setRotation(debris.rotation);
      const radialX = Math.cos(angle), radialZ = Math.sin(angle);
      debris.velocity.setValue(radialX * .42 + dx * .34, .56 + Math.abs(dy) * .16, radialZ * .42 + dz * .34);
      debris.angularVelocity.setValue(Math.sin(angle) * .8, .6 + (i % 2) * .35, Math.cos(angle) * .75);
      debris.scale.setValue(0, 0, 0);
      debris.body.setLinearVelocity(debris.scale);
      debris.body.setAngularVelocity(debris.angularVelocity);
      debris.body.applyCentralImpulse(debris.velocity);
      debris.size[0] = hx * 2; debris.size[1] = hy * 2; debris.size[2] = hz * 2;
      debris.age = 0; debris.lifetime = 3.1; debris.pooled = false;
      debris.lease = leases[i] ?? null;
      debris.propId = record.breakableId || null;
      debris.materialFamily = materialFamily;
      debrisBodies.push(debris);
      spawned++;
    }
    return spawned;
  }

  function updateBreakableDebris(dt) {
    for (let i = debrisBodies.length - 1; i >= 0; i--) {
      const record = debrisBodies[i];
      record.age += dt;
      if (record.age >= record.lifetime) { removeDebris(record); continue; }
      const transform = record.body.getWorldTransform();
      const pos = transform.getOrigin(), q = transform.getRotation();
      record.visual.setPosition(pos.x(), pos.y(), pos.z());
      record.rotation.set(q.x(), q.y(), q.z(), q.w());
      record.visual.setRotation(record.rotation);
      const fade = Math.max(.06, 1 - record.age / record.lifetime);
      record.visual.setLocalScale(record.size[0] * fade, record.size[1] * fade, record.size[2] * fade);
    }
  }

  const weatheredMaterials = new Map();
  const originalPropMaterials = new Map();
  function applyWeatheredVisual(record) {
    const instances = record.visualEntity?.render?.meshInstances || [];
    if (!instances.length) return;
    if (!originalPropMaterials.has(record.breakableId)) {
      originalPropMaterials.set(record.breakableId, instances.map(instance => instance.material));
    }
    const tint = getMaterialPhysicsProfile(record.materialFamily).breakStates.damaged.tint;
    const damagedColor = new pc.Color(
      parseInt(tint.slice(1, 3), 16) / 255,
      parseInt(tint.slice(3, 5), 16) / 255,
      parseInt(tint.slice(5, 7), 16) / 255
    );
    const originals = originalPropMaterials.get(record.breakableId);
    for (let i = 0; i < instances.length; i++) {
      const instance = instances[i];
      const source = originals[i];
      if (!weatheredMaterials.has(source)) {
        const material = source.clone();
        material.diffuse.lerp(source.diffuse, damagedColor, 0.18);
        material.update();
        weatheredMaterials.set(source, material);
      }
      instance.material = weatheredMaterials.get(source);
    }
  }

  function restorePropMaterials(id, record) {
    const originals = originalPropMaterials.get(id);
    const instances = record?.visualEntity?.render?.meshInstances || [];
    if (originals && originals.length === instances.length) {
      for (let i = 0; i < instances.length; i++) instances[i].material = originals[i];
    }
    originalPropMaterials.delete(id);
  }

  function applyEnvironmentalWear(id, amount, options = {}) {
    const record = destructibleProps.get(String(id));
    if (!record || record.removed) return { changed: false, reason: 'prop-unavailable' };
    const vehiclePosition = car?.getPosition?.();
    const propPosition = record.visualEntity?.getPosition?.();
    const distance = options.distance ?? (vehiclePosition && propPosition
      ? Math.hypot(vehiclePosition.x - propPosition.x, vehiclePosition.y - propPosition.y, vehiclePosition.z - propPosition.z)
      : 0);
    const visible = options.visible ?? (record.visualEntity?.enabled !== false && Boolean(record.visualEntity?.parent));
    const result = destructibility.addWear(id, amount, { distance, visible });
    if (result.state === 'damaged') applyWeatheredVisual(record);
    return result;
  }

  function restoreBreakableProp(id) {
    const key = String(id);
    const record = restoredBreakables.get(key);
    if (!record) return false;
    for (let i = debrisBodies.length - 1; i >= 0; i--) {
      if (debrisBodies[i].propId === key) removeDebris(debrisBodies[i]);
    }
    if (!destructibility.restoreProp(key)) return false;
    const restored = addEnvironmentBox(record.position, record.halfExtents, record.rotationY, record.ownerId, {
      id: record.breakableId,
      breakable: true,
      breakableKind: record.breakableKind,
      environmentClass: record.environmentClass,
      materialFamily: record.materialFamily,
      visualEntity: record.visualEntity
    });
    restoredBreakables.delete(key);
    restored.removed = false;
    restored.visualEntity.enabled = true;
    restorePropMaterials(key, restored);
    const ownerRecords = environmentOwners.get(restored.ownerId) || [];
    ownerRecords.push(restored);
    environmentOwners.set(restored.ownerId, ownerRecords);
    return true;
  }

  function destroyBreakableRecord(record, contact = {}, source = 'vehicle-impact', pulseDirection = null) {
    if (!record || record.removed) return null;
    let fallback = record.position?.slice() || [0, 0, 0];
    try {
      const p = record.visualEntity?.getPosition?.();
      if (p) fallback = [p.x, p.y, p.z];
    } catch {}
    const eventPosition = (contact.position || fallback).map(value => Number(value) || 0);
    const cameraPosition = cameraEntity?.getPosition?.() || car?.getPosition?.();
    const distance = cameraPosition
      ? Math.hypot(cameraPosition.x - eventPosition[0], cameraPosition.y - eventPosition[1], cameraPosition.z - eventPosition[2])
      : 0;
    const entityVisible = record.visualEntity?.enabled !== false && Boolean(record.visualEntity?.parent);
    effectSphere.center.set(eventPosition[0], eventPosition[1], eventPosition[2]);
    effectSphere.radius = Math.max(record.halfExtents[0], record.halfExtents[1], record.halfExtents[2]);
    const inFrustum = !cameraEntity?.camera?.frustum || cameraEntity.camera.frustum.containsSphere(effectSphere) > 0;
    const lod = !inFrustum || distance > 45 ? 'low' : distance > 22 ? 'medium' : 'high';
    const transition = destructibility.breakProp(record.breakableId, {
      cause: source,
      visible: entityVisible,
      distance,
      lod
    });
    if (!transition.changed) return null;
    if (!removeEnvironmentRecord(record, false)) {
      for (const token of transition.fragments) destructibility.releaseFragment(token);
      return null;
    }
    record.visualEntity.enabled = false;
    restoredBreakables.set(record.breakableId, record);
    const debrisCount = spawnBreakableDebris(record, eventPosition, pulseDirection, transition.fragments.length, transition.fragments);
    if (debrisCount < transition.fragments.length) {
      for (let i = debrisCount; i < transition.fragments.length; i++) destructibility.releaseFragment(transition.fragments[i]);
    }
    destroyedBreakableCount++;
    const event = {
      id: record.breakableId, kind: record.breakableKind, position: eventPosition,
      impulse: Number((Number(contact.impulse) || 0).toFixed(2)),
      threshold: BREAKABLE_PROP_IMPACT_THRESHOLD, oneShot: true, source, debrisCount,
      materialFamily: record.materialFamily, visualState: transition.visualState, lod
    };
    breakageEvents.push(event);
    if (breakageEvents.length > 16) breakageEvents.shift();
    lastBreakageEvent = event;
    return event;
  }

  function pulseBreakableProp(origin, direction, maxDistance = 26) {
    if (!Array.isArray(origin) || !Array.isArray(direction) ||
        [...origin.slice(0, 3), ...direction.slice(0, 3)].length !== 6 ||
        ![...origin.slice(0, 3), ...direction.slice(0, 3)].every(Number.isFinite)) {
      return { hit: false, reason: 'invalid-aim' };
    }
    if (!Ammo.ClosestRayResultCallback || typeof world.rayTest !== 'function') return { hit: false, reason: 'raycast-unavailable' };
    const length = Math.hypot(direction[0], direction[1], direction[2]);
    if (length < .0001) return { hit: false, reason: 'invalid-direction' };
    const d = direction.slice(0, 3).map(value => value / length);
    const distance = Math.max(4, Math.min(32, Number(maxDistance) || 26));
    const start = own(new Ammo.btVector3(origin[0], origin[1], origin[2]));
    const end = own(new Ammo.btVector3(origin[0] + d[0] * distance, origin[1] + d[1] * distance, origin[2] + d[2] * distance));
    const callback = own(new Ammo.ClosestRayResultCallback(start, end));
    try {
      world.rayTest(start, end, callback);
      if (!callback.hasHit()) return { hit: false, reason: 'no-hit' };
      const body = callback.get_m_collisionObject?.();
      const index = body?.getUserIndex?.() || 0;
      const record = breakableBodies.get(index);
      if (!record || record.removed) return { hit: false, reason: 'not-breakable' };
      const point = callback.get_m_hitPointWorld?.();
      const event = destroyBreakableRecord(record, { position: point ? [point.x(), point.y(), point.z()] : record.position, impulse: 0 }, 'nova-pulse', d);
      if (!event) return { hit: false, reason: 'already-destroyed' };
      pulseCount++;
      return { hit: true, event, debrisCount: event.debrisCount };
    } finally {
      releaseOwnedResources([callback, end, start]);
    }
  }

  function spawnPulseDebris(position, direction, halfExtents = [1.04, .48, 1.72]) {
    if (!Array.isArray(position) || !Array.isArray(direction) ||
        ![...position.slice(0,3),...direction.slice(0,3)].every(Number.isFinite)) return 0;
    const synthetic = { breakableId:'pulse-car-fragments-' + (pulseCount + debrisBodies.length),
      halfExtents:halfExtents.slice(0,3), position:position.slice(0,3) };
    return spawnBreakableDebris(synthetic, position, direction, 8);
  }

  function pulseBreakablePropById(id, direction = [0, 0.15, 1]) {
    const record = [...breakableBodies.values()].find(item => item.breakableId === id && !item.removed);
    if (!record) return { hit: false, reason: 'breakable-object-not-registered' };
    const position = record.visualEntity?.getPosition?.();
    const point = position ? [position.x, position.y, position.z] : record.position;
    const event = destroyBreakableRecord(record, { position: point, impulse: 0 }, 'nova-pulse', direction);
    if (!event) return { hit: false, reason: 'already-destroyed' };
    pulseCount++;
    return { hit: true, event, debrisCount: event.debrisCount };
  }

  const trafficBodies = traffic.map(item => {
    const shape = own(new Ammo.btBoxShape(vector(0.86, 0.55, 1.62)));
    const p = item.entity.getPosition();
    return { item, collisionEnabled: true, ...addBody({
      shape, mass: 0, kinematic: true,
      position: { x: p.x, y: 0.88, z: p.z },
      yaw: item.entity.getEulerAngles().y,
      friction: vehicleProfile.friction,
      restitution: vehicleProfile.restitution
    }) };
  });

  const writeKinematicTransform = record => {
    const p = record.item.entity.getPosition();
    const yaw = record.item.entity.getEulerAngles().y;
    const half = yaw * Math.PI / 360;
    record.transform.setIdentity();
    record.origin.setValue(p.x, 0.88, p.z);
    record.rotation.setValue(0, Math.sin(half), 0, Math.cos(half));
    record.transform.setOrigin(record.origin);
    record.transform.setRotation(record.rotation);
    record.body.setWorldTransform(record.transform);
    record.motionState.setWorldTransform(record.transform);
  };
  const updateKinematic = record => {
    if (!record.collisionEnabled) return;
    writeKinematicTransform(record);
    world.updateSingleAabb(record.body);
  };

  // A player-controlled traffic car uses the player's dynamic chassis as its
  // sole collider. Remove the parked AI kinematic proxy during that handoff so
  // the two bodies cannot overlap and pin the player's vehicle in place.
  function setTrafficVehicleCollisionEnabled(recordOrId, enabled = true) {
    let record = trafficBodies.find(item => item.item === recordOrId ||
      item.item?.id === recordOrId || item.item?.id === recordOrId?.id);
    // District vehicles are streamed after the vehicle physics world is created,
    // so they need a collision proxy the first time one is handed to the player.
    if (!record && recordOrId && typeof recordOrId === 'object' &&
        recordOrId.entity?.getPosition && recordOrId.entity?.getEulerAngles) {
      const profile = DISTRICT_VEHICLE_PROFILES[recordOrId.type] || {};
      const halfExtents = [
        Math.max(.86, (Number(profile.width) || 1.72) * .5),
        Math.max(.55, Math.max(Number(profile.body) || 0, Number(profile.cabin) || 0) * .5),
        Math.max(1.62, (Number(profile.length) || 3.24) * .5)
      ];
      const shape = own(new Ammo.btBoxShape(vector(...halfExtents)));
      const p = recordOrId.entity.getPosition();
      record = {
        item: recordOrId,
        collisionEnabled: true,
        ...addBody({
          shape, mass: 0, kinematic: true,
          position: { x: p.x, y: .88, z: p.z },
          yaw: recordOrId.entity.getEulerAngles().y,
          friction: .7
        })
      };
      trafficBodies.push(record);
    }
    if (!record) return false;
    const next = enabled === true;
    if (record.collisionEnabled === next) return true;
    if (!next) {
      world.removeRigidBody(record.body);
      record.collisionEnabled = false;
      return true;
    }
    writeKinematicTransform(record);
    record.collisionEnabled = true;
    world.addRigidBody(record.body);
    world.updateSingleAabb(record.body);
    return true;
  }

  function syncPlayer() {
    const t = chassis.body.getWorldTransform();
    const p = t.getOrigin(), q = t.getRotation();
    car.setPosition(p.x(), p.y(), p.z());
    car.setRotation(new pc.Quat(q.x(), q.y(), q.z(), q.w()));
    for (let i = 0; i < 4; i++) {
      vehicle.updateWheelTransform(i, true);
      const wt = vehicle.getWheelTransformWS(i);
      const wp = wt.getOrigin(), wq = wt.getRotation();
      wheelRoots[i].setPosition(wp.x(), wp.y(), wp.z());
      wheelRoots[i].setRotation(new pc.Quat(wq.x(), wq.y(), wq.z(), wq.w()));
    }
  }

  function restoreUpright() {
    const t = chassis.body.getWorldTransform();
    const p = t.getOrigin();
    const q = t.getRotation();
    const yaw = Math.atan2(2 * (q.w() * q.y() + q.x() * q.z()), 1 - 2 * (q.y() * q.y() + q.x() * q.x()));
    const half = yaw * .5;
    chassis.rotation.setValue(0, Math.sin(half), 0, Math.cos(half));
    chassis.transform.setIdentity();
    chassis.transform.setOrigin(p);
    chassis.transform.setRotation(chassis.rotation);
    chassis.body.setWorldTransform(chassis.transform);
    chassis.motionState.setWorldTransform(chassis.transform);
    chassis.body.setAngularFactor(uprightAngularFactor);
    steeringTorqueVector.setValue(0, 0, 0);
    chassis.body.setAngularVelocity(steeringTorqueVector);
    world.updateSingleAabb(chassis.body);
  }

  function setPerformance({
    maxSpeedKmh = 85, boostMaxSpeedKmh = maxSpeedKmh,
    accelerationMps2: acceleration = 10.5, boostAccelerationMps2: boostAcceleration = acceleration,
    brakingMps2: braking = 22
  } = {}) {
    maxSpeedMps = Math.max(5, Math.min(250, Number(maxSpeedKmh) / 3.6 || 85 / 3.6));
    boostMaxSpeedMps = Math.max(maxSpeedMps, Math.min(250, Number(boostMaxSpeedKmh) / 3.6 || maxSpeedMps));
    accelerationMps2 = Math.max(1, Math.min(80, Number(acceleration) || 10.5));
    boostAccelerationMps2 = Math.max(1, Math.min(80, Number(boostAcceleration) || accelerationMps2));
    brakingMps2 = Math.max(1, Math.min(50, Number(braking) || 22));
    const activeLimit = flightMode ? boostMaxSpeedMps : maxSpeedMps;
    controlledSpeedMps = Math.max(-5.5, Math.min(activeLimit, controlledSpeedMps));
    return {
      maxSpeedKmh: maxSpeedMps * 3.6,
      boostMaxSpeedKmh: boostMaxSpeedMps * 3.6,
      accelerationMps2, boostAccelerationMps2, brakingMps2
    };
  }

  function activateFlightBoost({
    durationSeconds = 2.65, verticalImpulseMps = 5.6,
    forwardImpulseMps = 4.6, cooldownSeconds = 5.5
  } = {}) {
    if (flightMode || boostCooldownRemaining > 0) return false;
    const q = chassis.body.getWorldTransform().getRotation();
    const fx0 = -2 * (q.x() * q.z() + q.w() * q.y());
    const fz0 = -(1 - 2 * (q.x() * q.x() + q.y() * q.y()));
    const length = Math.hypot(fx0, fz0) || 1;
    const fx = fx0 / length, fz = fz0 / length;
    const mass = chassisMassKg;
    const impulse = vector(fx * mass * forwardImpulseMps, mass * verticalImpulseMps, fz * mass * forwardImpulseMps);
    chassis.body.applyCentralImpulse(impulse);
    chassis.body.setAngularFactor(flightAngularFactor);
    steeringTorqueVector.setValue(2.1, 0, 0);
    chassis.body.setAngularVelocity(steeringTorqueVector);
    chassis.body.activate(true);
    world.setGravity(flightGravity);
    flightMode = true;
    jumpMode = false;
    jumpTimeRemaining = 0;
    flightTimeRemaining = Math.max(.6, Math.min(5, Number(durationSeconds) || 2.65));
    boostCooldownRemaining = Math.max(1, Math.min(12, Number(cooldownSeconds) || 5.5));
    barrelRollRemaining = 0;
    return true;
  }

  function activateJump({ verticalImpulseMps = 7.4 } = {}) {
    if (flightMode || jumpMode || jumpCooldownRemaining > 0) return false;
    const velocity = chassis.body.getLinearVelocity();
    if (velocity.y() > 1.25) return false;
    const impulse = vector(0, chassisMassKg * Math.max(3.5, Math.min(12, Number(verticalImpulseMps) || 7.4)), 0);
    chassis.body.applyCentralImpulse(impulse);
    chassis.body.setAngularFactor(flightAngularFactor);
    chassis.body.activate(true);
    jumpMode = true;
    jumpTimeRemaining = 1.15;
    jumpCooldownRemaining = 1.15;
    barrelRollRemaining = 0;
    return true;
  }

  function activateBarrelRoll(direction = 1) {
    if (!flightMode && !jumpMode) return false;
    barrelRollDirection = Number(direction) < 0 ? -1 : 1;
    barrelRollRemaining = 1.02;
    chassis.body.setAngularFactor(flightAngularFactor);
    chassis.body.activate(true);
    return true;
  }

  function cancelFlight() {
    if (!flightMode && !jumpMode) return false;
    flightMode = false; flightTimeRemaining = 0;
    jumpMode = false; jumpTimeRemaining = 0;
    barrelRollRemaining = 0;
    world.setGravity(normalGravity);
    restoreUpright();
    return true;
  }

  function setPositionForSmoke(position, yaw = 0) {
    if (!Array.isArray(position) || position.length < 3 || !position.slice(0, 3).every(Number.isFinite)) return false;
    const angle = (Number(yaw) || 0) * Math.PI / 360;
    chassis.origin.setValue(position[0], position[1], position[2]);
    chassis.rotation.setValue(0, Math.sin(angle), 0, Math.cos(angle));
    chassis.transform.setIdentity();
    chassis.transform.setOrigin(chassis.origin);
    chassis.transform.setRotation(chassis.rotation);
    chassis.body.setWorldTransform(chassis.transform);
    chassis.motionState.setWorldTransform(chassis.transform);
    driveForceVector.setValue(0, 0, 0);
    lateralForceVector.setValue(0, 0, 0);
    steeringTorqueVector.setValue(0, 0, 0);
    chassis.body.setLinearVelocity(driveForceVector);
    chassis.body.setAngularVelocity(steeringTorqueVector);
    chassis.body.clearForces();
    chassis.body.activate(true);
    controlledSpeedMps = 0;
    flightMode = false; flightTimeRemaining = 0; boostCooldownRemaining = 0;
    jumpMode = false; jumpTimeRemaining = 0; jumpCooldownRemaining = 0; barrelRollRemaining = 0;
    world.setGravity(normalGravity);
    chassis.body.setAngularFactor(uprightAngularFactor);
    world.updateSingleAabb(chassis.body);
    vehicle.resetSuspension?.();
    syncPlayer();
    return true;
  }

  function step(dt, controls) {
    const h=Math.max(0,Math.min(.05,Number(dt)||0));
    if(!h)return;
    boostCooldownRemaining = Math.max(0, boostCooldownRemaining - h);
    jumpCooldownRemaining = Math.max(0, jumpCooldownRemaining - h);
    if (flightMode) {
      flightTimeRemaining = Math.max(0, flightTimeRemaining - h);
      if (flightTimeRemaining <= 0) {
        flightMode = false;
        world.setGravity(normalGravity);
        if (!jumpMode) restoreUpright();
      }
    }
    if (jumpMode) {
      jumpTimeRemaining = Math.max(0, jumpTimeRemaining - h);
      if (jumpTimeRemaining <= 0) {
        jumpMode = false;
        if (!flightMode) restoreUpright();
      }
    }
    barrelRollRemaining = Math.max(0, barrelRollRemaining - h);
    const activeSpeedLimitMps = flightMode ? boostMaxSpeedMps : maxSpeedMps;
    const activeAccelerationMps2 = flightMode ? boostAccelerationMps2 : accelerationMps2;
    const transform=chassis.body.getWorldTransform();
    const rotation=transform.getRotation();
    const forwardX=-2*(rotation.x()*rotation.z()+rotation.w()*rotation.y());
    const forwardZ=-(1-2*(rotation.x()*rotation.x()+rotation.y()*rotation.y()));
    const forwardLength=Math.hypot(forwardX,forwardZ)||1;
    const fx=forwardX/forwardLength,fz=forwardZ/forwardLength;
    const linear=chassis.body.getLinearVelocity();
    const actualForwardSpeed=linear.x()*fx+linear.z()*fz;
    // Use post-collision rigid-body velocity as the next frame's speed. This
    // lets wall/vehicle impacts naturally slow the car without fake teleporting.
    if(Math.abs(actualForwardSpeed)<Math.abs(controlledSpeedMps)+1.5 || Math.abs(controlledSpeedMps)<.25) {
      controlledSpeedMps=actualForwardSpeed;
    }
    const accelerating=Boolean(controls.accelerate),braking=Boolean(controls.brake);
    const steeringInput=Math.max(-1,Math.min(1,Number(controls.steering)||0));
    if(controls.enabled===false) {
      controlledSpeedMps=approach(controlledSpeedMps,0,20*h);
    } else if(accelerating&&!braking) {
      if(controlledSpeedMps<-.4) controlledSpeedMps=approach(controlledSpeedMps,0,14*h);
      else if (!flightMode && controlledSpeedMps > maxSpeedMps) {
        controlledSpeedMps = Math.max(maxSpeedMps, controlledSpeedMps - brakingMps2*h);
      } else {
        controlledSpeedMps = Math.min(activeSpeedLimitMps, controlledSpeedMps + activeAccelerationMps2*h);
      }
    } else if(braking) {
      if(controlledSpeedMps>.3) controlledSpeedMps=Math.max(0,controlledSpeedMps-brakingMps2*h);
      else controlledSpeedMps=Math.max(-5.5,controlledSpeedMps-5.0*h);
    } else {
      controlledSpeedMps=approach(controlledSpeedMps,0,(.7+Math.abs(controlledSpeedMps)*.10)*h);
      if (!flightMode && controlledSpeedMps > maxSpeedMps) {
        controlledSpeedMps = Math.max(maxSpeedMps, controlledSpeedMps - brakingMps2*h);
      }
    }

    // Vehicle dynamics: v = v + a*dt, yaw-rate follows steering and speed.
    // The Bullet rigid body still resolves chassis impacts against city proxies.
    const speedSign=controlledSpeedMps<-.05?-1:1;
    // Keep low-speed parking turns responsive while capping high-speed yaw.
    const yawRate=-steeringInput*Math.min(1.25,.84+Math.abs(controlledSpeedMps)*.055)*speedSign;
    // setAngularVelocity expects radians/second. Multiplying this by chassis
    // mass (820 kg) was the source of the violent spin/tumble on throttle.
    if (flightMode || jumpMode) {
      const angular = chassis.body.getAngularVelocity();
      const pitchInput = Math.max(-1, Math.min(1, Number(controls.airPitch) || 0));
      const rollInput = Math.max(-1, Math.min(1, Number(controls.airRoll) || 0));
      const pitchRate = Math.max(-5.2, Math.min(5.2, angular.x() + pitchInput * 3.2 * h)) * Math.exp(-.10 * h);
      const rollRate = Math.max(-5.2, Math.min(5.2, angular.z() + rollInput * 3.2 * h)) * Math.exp(-.10 * h);
      if (barrelRollRemaining > 0) {
        const q = chassis.body.getWorldTransform().getRotation();
        const axisY = 2 * (q.w() * q.x() - q.y() * q.z());
        steeringTorqueVector.setValue(fx * barrelRollDirection * 6.18, yawRate + axisY * barrelRollDirection * 6.18, fz * barrelRollDirection * 6.18);
      } else {
        steeringTorqueVector.setValue(pitchRate, yawRate, rollRate);
      }
    } else {
      steeringTorqueVector.setValue(0,yawRate,0);
      chassis.body.setAngularFactor(uprightAngularFactor);
    }
    chassis.body.setAngularVelocity(steeringTorqueVector);
    driveForceVector.setValue(fx*controlledSpeedMps,linear.y(),fz*controlledSpeedMps);
    chassis.body.setLinearVelocity(driveForceVector);
    chassis.body.activate(true);

    const speedKmh=Math.abs(controlledSpeedMps*3.6);
    const steerAngle=-steeringInput*.64*Math.max(.48,1-speedKmh/155);
    vehicle.setSteeringValue(steerAngle,0);
    vehicle.setSteeringValue(steerAngle,1);
    vehicle.applyEngineForce(0,2);
    vehicle.applyEngineForce(0,3);
    const parkBrake=0; // Longitudinal braking is already applied through controlledSpeedMps; avoid stacking Bullet wheel torque.
    for(let i=0;i<4;i++)vehicle.setBrake(parkBrake,i);
    world.stepSimulation(h,4,1/60);
    processBreakableContacts();
    updateBreakableDebris(h);
    simulationSteps++;
    simulationTimeSeconds += h;
    const postTransform=chassis.body.getWorldTransform();
    const postRotation=postTransform.getRotation();
    const postForwardX=-2*(postRotation.x()*postRotation.z()+postRotation.w()*postRotation.y());
    const postForwardZ=-(1-2*(postRotation.x()*postRotation.x()+postRotation.y()*postRotation.y()));
    const postLength=Math.hypot(postForwardX,postForwardZ)||1;
    const postVelocity=chassis.body.getLinearVelocity();
    const postSpeed=postVelocity.x()*postForwardX/postLength+postVelocity.z()*postForwardZ/postLength;
    controlledSpeedMps=postSpeed;
    if (!flightMode && controlledSpeedMps > maxSpeedMps) {
      controlledSpeedMps = Math.max(maxSpeedMps, controlledSpeedMps - brakingMps2*h);
    } else if (flightMode) {
      controlledSpeedMps = Math.min(boostMaxSpeedMps, controlledSpeedMps);
    }
    syncPlayer();
  }

  function approach(value,target,delta) {
    if(value<target)return Math.min(target,value+delta);
    return Math.max(target,value-delta);
  }

  function syncTraffic() {
    for (const record of trafficBodies) updateKinematic(record);
  }

  function cleanup() {
    for (let i = debrisBodies.length - 1; i >= 0; i--) removeDebris(debrisBodies[i]);
    for (const debris of allDebrisRecords) {
      if (debris.inWorld) {
        try { world.removeRigidBody(debris.body); } catch {}
        debris.inWorld = false;
      }
      try { debris.visual?.destroy?.(); } catch {}
      releaseOwnedResources(debris.resources);
    }
    for (const [id, record] of destructibleProps) restorePropMaterials(id, record);
    for (const material of debrisMaterials.values()) {
      try { material.destroy?.(); } catch {}
    }
    for (const material of weatheredMaterials.values()) {
      try { material.destroy?.(); } catch {}
    }
    destructibility.dispose();
    try { world.removeAction(vehicle); } catch {}
    for (const record of trafficBodies) {
      try { world.removeRigidBody(record.body); } catch {}
    }
    try { world.removeRigidBody(chassis.body); } catch {}
    try { world.removeRigidBody(ground.body); } catch {}
    for (const record of environmentBodies) { try { world.removeRigidBody(record.body); } catch {} }
    // Destroy in reverse allocation order after detaching everything from Bullet.
    for (let i = owned.length - 1; i >= 0; i--) {
      try { Ammo.destroy(owned[i]); } catch {}
    }
  }

  syncPlayer();
  syncTraffic();
  return {
    step,
    syncTraffic,
    setTrafficVehicleCollisionEnabled,
    syncPlayer,
    getSpeedKmh: () => controlledSpeedMps*3.6,
    getStepCount: () => simulationSteps,
    getSimulationTime: () => simulationTimeSeconds,
    getPosition: () => { const p=car.getPosition(); return [p.x,p.y,p.z]; },
    getYaw: () => {
      const q=chassis.body.getWorldTransform().getRotation();
      return Math.atan2(2*(q.w()*q.y()+q.x()*q.z()),1-2*(q.y()*q.y()+q.x()*q.x()))*180/Math.PI;
    },
    getEnvironmentColliderCount: () => environmentBodies.length,
    addStaticColliders,
    removeStaticColliders,
    consumeBreakableEvents,
    getBreakableState,
    restoreBreakableProp,
    applyEnvironmentalWear,
    pulseBreakableProp,
    pulseBreakablePropById,
    spawnPulseDebris,
    setPositionForSmoke,
    activateFlightBoost,
    activateJump,
    activateBarrelRoll,
    setPerformance,
    getPerformance: () => ({
      maxSpeedKmh: Number((maxSpeedMps * 3.6).toFixed(1)),
      boostMaxSpeedKmh: Number((boostMaxSpeedMps * 3.6).toFixed(1)),
      accelerationMps2, boostAccelerationMps2, brakingMps2
    }),
    cancelFlight,
    getFlightState: () => ({
      active: flightMode, remaining: flightTimeRemaining, cooldown: boostCooldownRemaining,
      jumpActive: jumpMode, jumpRemaining: jumpTimeRemaining, jumpCooldown: jumpCooldownRemaining,
      barrelRollRemaining
    }),
    getWheelPositions: () => {
      const positions = [];
      for (let i = 0; i < 4; i++) {
        vehicle.updateWheelTransform(i, true);
        const origin = vehicle.getWheelTransformWS(i).getOrigin();
        positions.push([origin.x(), origin.y(), origin.z()]);
      }
      return positions;
    },
    getDynamicsState: () => {
      const velocity = chassis.body.getLinearVelocity();
      const angularVelocity=chassis.body.getAngularVelocity();
      const orientation=chassis.body.getWorldTransform().getRotation();
      const qx=orientation.x(),qy=orientation.y(),qz=orientation.z(),qw=orientation.w();
      // Measure upright tilt from the transformed local up axis; Euler roll
      // is ambiguous at a 180-degree yaw and falsely reports 180° for upright cars.
      const uprightTilt=Math.acos(Math.max(-1,Math.min(1,1-2*(qx*qx+qz*qz))))*180/Math.PI;
      // In this Y-up scene, heading is rotation about Y. Measure nose-up/down
      // from the car's local forward axis, not the yaw quaternion component.
      const forwardY=2*(qw*qx-qy*qz);
      const pitch=Math.asin(Math.max(-1,Math.min(1,forwardY)))*180/Math.PI;
      const forward=[-2*(qx*qz+qw*qy),0,-(1-2*(qx*qx+qy*qy))];
      const wheels = [];
      for (let i=0;i<4;i++) {
        try {
          const info=vehicle.getWheelInfo(i);
          const ray=info.get_m_raycastInfo?.();
          const wheelTransform=vehicle.getWheelTransformWS(i);
          const wheelOrigin=wheelTransform.getOrigin();
          const probeFrom=vector(wheelOrigin.x(),wheelOrigin.y()+.5,wheelOrigin.z());
          const probeTo=vector(wheelOrigin.x(),wheelOrigin.y()-1.4,wheelOrigin.z());
          const callback=own(new Ammo.ClosestRayResultCallback(probeFrom,probeTo));
          world.rayTest(probeFrom,probeTo,callback);
          const rayHit=callback.hasHit()?callback.get_m_hitPointWorld():null;
          const result={
            inContact: ray?.get_m_isInContact?.() ?? ray?.m_isInContact ?? null,
            suspensionLength: info.get_m_raycastInfo?.()?.get_m_suspensionLength?.() ?? info.get_m_suspensionLength?.() ?? null,
            engineForce: info.get_m_engineForce?.() ?? null,
            rotation: info.get_m_rotation?.() ?? null,
            wheelPosition:[wheelOrigin.x(),wheelOrigin.y(),wheelOrigin.z()],
            groundRayHit:Boolean(rayHit),
            contactMeasured:Boolean(rayHit && rayHit.y() < wheelOrigin.y() + .1 && rayHit.y() > wheelOrigin.y()-1.4),
            groundRayY:rayHit?rayHit.y():null
          };
          Ammo.destroy(callback);Ammo.destroy(probeFrom);Ammo.destroy(probeTo);
          owned.splice(owned.indexOf(callback),1);owned.splice(owned.indexOf(probeFrom),1);owned.splice(owned.indexOf(probeTo),1);
          wheels.push(result);
        } catch { wheels.push({inContact:null,suspensionLength:null,groundRayHit:false}); }
      }
      return {velocity:[velocity.x(),velocity.y(),velocity.z()],angularVelocity:[angularVelocity.x(),angularVelocity.y(),angularVelocity.z()],orientation:[qx,qy,qz,qw],uprightTiltDegrees:uprightTilt,pitchDegrees:pitch,forward,simulationSteps,wheels,measuredWheelContacts:wheels.filter(w=>w.contactMeasured).length};
    },
    cleanup,
    vehicle,
    world,
    trafficBodies
  };
}
