/** Wires free-running, street fighting and the open-world HUD into the running game. */
import './game-hud.css';
import { createFreeRunSystem } from './free-run-system.js';
import { createCombatSystem } from './combat-system.js';
import { createHeroFightPoses } from './hero-fight-poses.js';
import { mountGameHud } from './game-hud.js';

export function createActionLayer({ app, camera, playerController, heroCharacter, buildings, targetSources, police, canMove, isOnFoot, getWaypoint, onMessage, onEffect, combatEnabled = true }) {
  const freeRun = createFreeRunSystem({
    colliders: buildings, onEffect, onMessage,
    playClip: (name, seconds) => playerController.playAnimation(name, seconds),
    damage: amount => playerController.applyDamage(amount, { source: 'fall', knockback: 0 })
  });
  const poses = createHeroFightPoses({ app, root: heroCharacter?.root });
  const getTargets = () => targetSources.flatMap(source => source?.getCombatTargets?.() || []);
  const combat = combatEnabled ? createCombatSystem({
    getTargets, police, canMove, onMessage, onEffect,
    player: {
      getState: playerController.getState,
      canAct: () => { const s = playerController.getState(); return isOnFoot() && s.controlEnabled && !s.traversing && !window.__NAIJA_RPG_PAUSED__; },
      face: yaw => playerController.faceYaw(yaw),
      pose: (name, seconds) => poses.set(name, seconds),
      dodge: side => {
        const input = playerController.getState();
        const direction = side || (input.inputX < 0 ? -1 : 1);
        playerController.dash(direction, .42);
        playerController.playAnimation(direction < 0 ? 'Ara_DodgeLeft' : 'Ara_DodgeRight', .45);
      },
      damage: (amount, options) => playerController.applyDamage(amount, options),
      recover: () => playerController.recoverFromDowned({ health: 60 }),
      regenerate: amount => playerController.heal(amount)
    }
  }) : null;

  playerController.setActionHooks({
    jump: state => freeRun.tryJump(state),
    grab: (state, pushing) => freeRun.tryGrab(state, pushing),
    leap: state => freeRun.tryLeap(state),
    active: () => freeRun.isActive(),
    step: (dt, input) => freeRun.step(dt, input),
    cancel: () => freeRun.cancel(),
    landed: (speed, state) => freeRun.landed(speed, state)
  });

  const hud = mountGameHud({ combat });
  const rooftops = buildings.filter(b => b.position[1] + b.halfExtents[1] > 2.4);
  let hudClock = 0, reachedRoof = false;

  function objective(position) {
    const waypoint = getWaypoint();
    if (waypoint) return { text: waypoint.name, target: waypoint.position };
    if (!reachedRoof && position[1] > 2.4) { reachedRoof = true; onMessage('Rooftop reached · sprint at an edge to leap'); }
    if (reachedRoof) return { text: 'Free roam · tap the map to set a destination', target: null };
    let best = null, distance = Infinity;
    for (const b of rooftops) {
      const d = Math.hypot(b.position[0] - position[0], b.position[2] - position[2]);
      if (d < distance) { best = b; distance = d; }
    }
    return { text: 'Climb to a rooftop', target: best?.position || null };
  }
  function update(dt) {
    freeRun.update(dt);
    poses.update(dt);
    combat?.update(dt);
    hudClock += dt;
    if (hudClock < .1) return;
    hudClock = 0;
    const onFoot = isOnFoot();
    hud?.setVisible(onFoot);
    const s = playerController.getState(), goal = objective(s.position), state = combat?.getState();
    hud?.update({
      position: s.position, heading: Math.atan2(camera.forward.x, -camera.forward.z) * 180 / Math.PI,
      buildings, contacts: getTargets().map(t => ({ kind: t.kind, position: t.position() })),
      target: goal.target, objectiveText: goal.text, combatState: state,
      status: freeRun.getState().mode?.toUpperCase() || (state?.blocking ? 'GUARD UP' : state?.action?.toUpperCase()) || 'READY'
    });
  }
  return { update, combat, freeRun, buildings, getState: () => ({ combat: combat?.getState() || null, freeRun: freeRun.getState(), poses: poses.getState(), targetCount: getTargets().length }) };
}
