import * as pc from 'playcanvas';
import { raySphereDistance } from './pulse-targeting.js';
import { hasClearLineOfSight } from './character-perception.js';

const BASE = import.meta.env.BASE_URL || '/';

/**
 * Fictional Astra Nova Pulse Caster.
 * Its arcade pulse produces temporary, non-graphic NPC stagger/recovery,
 * car displacement, or breakable-prop debris. It never changes NPC health.
 */
export function createPulseCasterSystem({
  app, camera, heroCharacter, districtNpcSystem, pedestrianSystem,
  companionSystem, policePatrolSystem, districtVehicleTraffic,
  stage08C, vehicleSystem, navigationColliders = [],
  playerController, vfxSystem, audioSystem,
  getVehicleState = () => null, getDroneState = () => null,
  onStatus = () => {}
} = {}) {
  if (!app || !camera || !playerController) {
    throw new Error('Nova Pulse Caster requires app, camera and player controller.');
  }

  const MAX_RANGE = 28;
  const COOLDOWN_SECONDS = .58;
  const MAX_DEBRIS = 36;
  let cooldown = 0;
  let shots = 0;
  let hits = 0;
  let lastHit = null;
  let lastError = null;
  let weaponAsset = null;
  let weaponRoot = null;
  let weaponReady = false;
  let destroyed = false;

  function syncWeaponMount() {
    if (!weaponRoot) return false;
    const firstPerson = playerController.getState?.()?.cameraMode === 'first-person';
    const parent = firstPerson
      ? camera
      : heroCharacter?.getHandBones?.()?.right;

    if (!parent) {
      weaponRoot.enabled = false;
      return false;
    }

    if (weaponRoot.parent !== parent) parent.addChild(weaponRoot);
    weaponRoot.name = 'ASTRA_NOVA_PULSE_CASTER';
    const scale = firstPerson ? .88 : 1;
    weaponRoot.setLocalScale(scale, scale, scale);
    weaponRoot.setLocalPosition(
      ...(firstPerson ? [.28, -.22, -.48] : [.035, .018, .045])
    );
    weaponRoot.setLocalEulerAngles(0, 90, 90);
    weaponRoot.enabled = true;
    return true;
  }

  let weaponObjectUrl = null;
  async function loadWeapon() {
    try {
      const url = new URL(
        'assets/weapons/astra-nova-pulse-caster.glb.packed',
        new URL(BASE, window.location.origin)
      ).href;
      const response = await fetch(url, { cache: 'force-cache' });
      if (!response.ok) throw new Error('weapon asset returned HTTP ' + response.status);
      if (typeof DecompressionStream !== 'function') {
        throw new Error('This browser does not support gzip streaming for the Nova Pulse Caster asset.');
      }
      const compressed = await response.blob();
      const decompressed = compressed.stream().pipeThrough(new DecompressionStream('gzip'));
      const glb = await new Response(decompressed).arrayBuffer();
      if (destroyed) return;
      weaponObjectUrl = URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
      const asset = new pc.Asset('astra-nova-pulse-caster', 'container', { url: weaponObjectUrl });
      weaponAsset = asset;
      app.assets.add(asset);

      asset.once('load', () => {
        if (destroyed || !asset.resource) return;
        try {
          weaponRoot = asset.resource.instantiateRenderEntity({ castShadows: false });
          app.root.addChild(weaponRoot);
          weaponReady = syncWeaponMount();
        } catch (error) {
          lastError = String(error?.message || error);
          console.warn('Nova Pulse Caster model could not be attached:', error);
        }
      });

      asset.once('error', error => {
        lastError = String(error?.message || error || 'weapon GLB failed to load');
        console.warn('Nova Pulse Caster model failed to load:', error);
      });

      app.assets.load(asset);
    } catch (error) {
      lastError = String(error?.message || error);
      console.warn('Nova Pulse Caster model failed to load:', error);
    }
  }

  loadWeapon();

  function getAimRay() {
    const position = camera.getPosition();
    const forward = camera.forward;
    const length = Math.hypot(forward.x, forward.y, forward.z) || 1;
    return {
      origin: [position.x, position.y, position.z],
      direction: [forward.x / length, forward.y / length, forward.z / length]
    };
  }

  function hasClearShot(origin, point, targetObjectId = null) {
    const occluders = targetObjectId
      ? navigationColliders.filter(item => item?.id !== targetObjectId)
      : navigationColliders;
    return hasClearLineOfSight(origin, point, occluders, .035);
  }

  function pointOnRay(origin, direction, distance) {
    return [
      origin[0] + direction[0] * distance,
      origin[1] + direction[1] * distance,
      origin[2] + direction[2] * distance
    ];
  }

  function gatherCandidates(origin, direction) {
    const candidates = [];
    // The fictional pulse is limited to registered breakable environment props.
    // NPCs and vehicles are deliberately excluded from the target registry.
    for (const prop of stage08C?.collisionProxies || []) {
      if (prop.breakable !== true || !prop.id || !Array.isArray(prop.position)) continue;
      const half = prop.halfExtents || [.25, .25, .25];
      const radius = Math.max(...half.map(value => Math.abs(value))) + .12;
      const distance = raySphereDistance(origin, direction, prop.position, radius, MAX_RANGE);
      if (distance === null) continue;
      const point = pointOnRay(origin, direction, distance);
      if (!hasClearShot(origin, point, prop.id)) continue;
      candidates.push({
        id: prop.id,
        kind: 'breakable-object',
        label: prop.breakableKind || 'street prop',
        position: prop.position,
        radius,
        distance,
        point,
        prop
      });
    }
    return candidates.sort((a, b) => a.distance - b.distance);
  }

  function update(dt) {
    cooldown = Math.max(0, cooldown - Math.max(0, Math.min(.1, Number(dt) || 0)));
    if (weaponRoot) weaponReady = syncWeaponMount();
  }

  function fire(originOverride = null, directionOverride = null) {
    if (destroyed || cooldown > 0 || window.__NAIJA_RPG_PAUSED__) {
      return { ok: false, reason: 'cooldown-or-paused' };
    }
    if (getVehicleState()?.occupied || getDroneState()?.active) {
      onStatus('Exit the vehicle or drone before using the Nova Pulse Caster.');
      return { ok: false, reason: 'not-on-foot' };
    }

    const aim = getAimRay();
    const origin = Array.isArray(originOverride) &&
      originOverride.length >= 3 && originOverride.slice(0, 3).every(Number.isFinite)
      ? originOverride.slice(0, 3) : aim.origin;
    const rawDirection = Array.isArray(directionOverride) &&
      directionOverride.length >= 3 && directionOverride.slice(0, 3).every(Number.isFinite)
      ? directionOverride.slice(0, 3) : aim.direction;
    const directionLength = Math.hypot(...rawDirection) || 1;
    const direction = rawDirection.slice(0, 3).map(value => value / directionLength);

    cooldown = COOLDOWN_SECONDS;
    shots++;
    vfxSystem?.emit?.('scan', origin, 1.2, 'metal');

    const target = gatherCandidates(origin, direction)[0];
    if (!target) {
      lastHit = null;
      audioSystem?.play?.('utilityPing');
      onStatus('Nova pulse discharged · no eligible target in range.');
      return { ok: true, hit: false, shots };
    }

    let result = false;
    if (target.kind === 'breakable-object') {
      result = vehicleSystem?.pulseBreakablePropById?.(target.id, direction);
      if (result?.hit) {
        vfxSystem?.emit?.('collision', target.point, 1.35, 'metal');
      }
    }

    if (!result || result.hit === false) {
      lastHit = null;
      onStatus('Nova pulse · target could not be affected.');
      return { ok: true, hit: false, target: target.id, shots };
    }

    hits++;
    lastHit = {
      id: target.id,
      kind: target.kind,
      label: target.label,
      distance: Number(target.distance.toFixed(2))
    };
    audioSystem?.play?.('utilityPing');

    const message = 'Nova pulse · ' + target.label + ' fractured.';
    onStatus(message);

    return {
      ok: true, hit: true, ...lastHit, shots, hits,
      debris: result.debrisCount || 0
    };
  }

  const pulseButton = document.getElementById('pulse-button');
  const onPulsePointer = event => {
    event.preventDefault?.();
    event.stopPropagation?.();
    fire();
  };
  const onKeyDown = event => {
    if (event.repeat || event.key?.toLowerCase() !== 'g') return;
    const tag = event.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || event.target?.isContentEditable) return;
    event.preventDefault();
    fire();
  };
  pulseButton?.addEventListener('pointerdown', onPulsePointer);
  window.addEventListener('keydown', onKeyDown);

  function destroy() {
    destroyed = true;
    pulseButton?.removeEventListener('pointerdown', onPulsePointer);
    window.removeEventListener('keydown', onKeyDown);
    weaponRoot?.destroy?.();
    if (weaponAsset) {
      try { weaponAsset.unload?.(); app.assets.remove(weaponAsset); } catch {}
    }
    if (weaponObjectUrl) URL.revokeObjectURL(weaponObjectUrl);
  }

  return {
    fire, update, destroy,
    getState: () => {
      const targetCounts = { object: (stage08C?.collisionProxies || []).filter(item => item.breakable === true).length };
      return {
        name: 'ASTRA NOVA · Pulse Caster',
        weaponReady,
        targetTypes: ['breakable-object'],
        targetCounts,
        rangeMetres: MAX_RANGE,
        cooldownSeconds: COOLDOWN_SECONDS,
        cooldownRemaining: Number(cooldown.toFixed(2)),
        shots, hits, debrisCap: MAX_DEBRIS, lastHit, assetError: lastError,
        mode: 'environment-only prop physics and temporary debris'
      };
    }
  };
}
