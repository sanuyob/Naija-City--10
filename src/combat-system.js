/** Unarmed street fighting: combos, block, dodge, grabs, takedowns, hit reactions and a wanted level. */
export const COMBO = Object.freeze([
  Object.freeze({ name: 'jab', damage: 12, windup: .12, duration: .34, knockback: .25, stagger: .45 }),
  Object.freeze({ name: 'cross', damage: 16, windup: .15, duration: .38, knockback: .4, stagger: .55 }),
  Object.freeze({ name: 'kick', damage: 28, windup: .24, duration: .58, knockback: 1.1, stagger: .9, knockdown: true })
]);
const MAX_HEALTH = { civilian: 55, resident: 65, police: 100 };
const rad = d => d * Math.PI / 180;
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const yawTo = (a, b) => Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])) * 180 / Math.PI;
const angleBetween = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

export function createCombatSystem({ player, getTargets, canMove = () => true, police = null, onMessage = () => {}, onEffect = () => {} } = {}) {
  if (!player || !getTargets) throw new Error('Combat requires a player and a target provider');
  const foes = new Map();
  let combo = 0, comboWindow = 0, action = null, blocking = false, dodgeTimer = 0, dodgeCooldown = 0;
  let wanted = 0, escapeClock = 0, calmClock = 10, downClock = 0;
  const stats = { hits: 0, knockdowns: 0, takedowns: 0, blocked: 0, dodged: 0, playerHits: 0 };

  function targets() {
    const list = getTargets();
    for (const handle of list) {
      let foe = foes.get(handle.id);
      if (!foe) foes.set(handle.id, foe = { health: MAX_HEALTH[handle.kind] || 60, stagger: 0, down: 0, flee: 0, windup: 0, cooldown: .8, aggro: false });
      foe.handle = handle;
    }
    return list.map(h => foes.get(h.id));
  }
  function inFront(range, arc) {
    const s = player.getState();
    let best = null, bestDistance = Infinity;
    for (const foe of targets()) {
      const p = foe.handle.position(), d = flat(s.position, p);
      if (foe.down > 0 || d > range || Math.abs(p[1] - s.position[1]) > 1.3) continue;
      if (d > .5 && angleBetween(yawTo(s.position, p), s.facingYaw) > arc) continue;
      if (!canMove(s.position, p)) continue;
      if (d < bestDistance) { best = foe; bestDistance = d; }
    }
    return best;
  }
  function raiseWanted(level) {
    const next = Math.min(5, Math.max(wanted, level));
    if (next > wanted) onMessage('WANTED ' + '★'.repeat(next));
    wanted = next;
    escapeClock = 0;
  }
  function crime(foe, takedown) {
    if (foe.handle.kind === 'police') { foe.aggro = true; raiseWanted(Math.max(takedown ? 3 : 2, wanted + (takedown ? 1 : 0))); }
    else raiseWanted(takedown ? Math.max(2, wanted + 1) : Math.max(1, wanted));
  }
  function push(foe, from, distance) {
    const p = foe.handle.position(), d = flat(from, p) || 1;
    const to = [p[0] + (p[0] - from[0]) / d * distance, p[1], p[2] + (p[2] - from[2]) / d * distance];
    if (canMove(p, to)) foe.handle.setPosition(to);
  }
  function knockDown(foe, seconds) {
    foe.down = seconds; foe.stagger = 0; foe.windup = 0;
    foe.handle.hold(true);
    foe.handle.pose('down');
    stats.knockdowns++;
  }
  function strike(move) {
    const foe = inFront(1.95, 70);
    if (!foe) return false;
    const origin = player.getState().position;
    foe.health -= move.damage;
    foe.stagger = move.stagger;
    foe.windup = 0;
    foe.handle.hold(true);
    foe.handle.pose('hit');
    push(foe, origin, move.knockback);
    stats.hits++;
    const p = foe.handle.position();
    onEffect('hit-reaction', [p[0], p[1] + 1.1, p[2]]);
    if (foe.health <= 0) { knockDown(foe, 14); crime(foe, true); }
    else { if (move.knockdown) knockDown(foe, 3.2); crime(foe, false); }
    return true;
  }

  const busy = () => Boolean(action) || dodgeTimer > 0 || player.getState().downed;
  function punch() {
    if (busy() || blocking || !player.canAct()) return false;
    const index = comboWindow > 0 ? combo : 0;
    const move = COMBO[index];
    const near = inFront(2.4, 110);
    if (near) player.face(yawTo(player.getState().position, near.handle.position()));
    action = { type: move.name, move, t: 0, done: false };
    combo = (index + 1) % COMBO.length;
    comboWindow = move.duration + .45;
    player.pose(move.name, move.duration);
    return true;
  }
  function setBlocking(value) {
    blocking = Boolean(value) && !player.getState().downed && player.canAct();
    player.pose(blocking ? 'block' : null, blocking ? Infinity : 0);
    return blocking;
  }
  function dodge(side = 0) {
    if (player.getState().downed || dodgeCooldown > 0 || !player.canAct()) return false;
    action = null; blocking = false; player.pose(null, 0);
    dodgeTimer = .45; dodgeCooldown = .75;
    player.dodge(side);
    return true;
  }
  /** Takedown if the target is open (staggered, weak, or unaware from behind); otherwise a shove. */
  function grab() {
    if (busy() || !player.canAct()) return null;
    const foe = inFront(1.6, 75);
    if (!foe) { onMessage('Move closer to grab'); return null; }
    const s = player.getState(), p = foe.handle.position();
    player.face(yawTo(s.position, p));
    const behind = !foe.aggro && angleBetween(foe.handle.yaw(), s.facingYaw) < 60;
    action = { type: 'grab', t: 0, done: true, move: { duration: .7 } };
    player.pose('grab', .7);
    if (foe.stagger > 0 || behind || foe.health <= MAX_HEALTH[foe.handle.kind] * .4) {
      foe.health = 0;
      knockDown(foe, 16);
      stats.takedowns++;
      crime(foe, true);
      onMessage('Takedown');
      return 'takedown';
    }
    foe.stagger = 1.1; foe.handle.hold(true); foe.handle.pose('hit');
    push(foe, s.position, .9);
    crime(foe, false);
    onMessage('Shoved · grab again while they stagger');
    return 'shove';
  }

  function officerAttack(foe, s) {
    const p = foe.handle.position();
    if (dodgeTimer > 0) { stats.dodged++; return; }
    if (flat(p, s.position) > 1.75 || Math.abs(p[1] - s.position[1]) > 1.2) return;
    const guarded = blocking && angleBetween(yawTo(s.position, p), s.facingYaw) < 85;
    if (guarded) { stats.blocked++; foe.stagger = .7; foe.handle.pose('hit'); }
    const dx = s.position[0] - p[0], dz = s.position[2] - p[2];
    const result = player.damage(guarded ? 2 : 8 + wanted, { source: 'police', direction: [dx, 0, dz], knockback: guarded ? .2 : .9 });
    if (result?.applied) { stats.playerHits++; calmClock = 0; }
  }

  function updateFoe(foe, dt, s) {
    const h = foe.handle, p = h.position();
    const chasing = h.kind === 'police' && (wanted > 0 || foe.aggro) && !s.downed;
    if (foe.down > 0) {
      foe.down -= dt;
      if (foe.down <= 0) {
        foe.health = MAX_HEALTH[h.kind] || 60;
        foe.flee = h.kind === 'police' ? 0 : 4.5;
        h.pose('stand');
        if (!foe.flee) h.hold(false);
      }
      return;
    }
    if (foe.stagger > 0) {
      foe.stagger -= dt;
      if (foe.stagger <= 0) {
        h.pose('stand');
        if (h.kind !== 'police') foe.flee = 4.5;
      }
      return;
    }
    if (foe.flee > 0) {
      foe.flee -= dt;
      const d = flat(p, s.position) || 1;
      const to = [p[0] + (p[0] - s.position[0]) / d * 3.1 * dt, p[1], p[2] + (p[2] - s.position[2]) / d * 3.1 * dt];
      if (canMove(p, to)) h.setPosition(to);
      h.face(yawTo(s.position, p));
      h.pose('run', dt);
      if (foe.flee <= 0) { h.pose('stand'); h.hold(false); }
      return;
    }
    if (!chasing) { if (foe.engaged) { foe.engaged = false; h.pose('stand'); h.hold(false); } return; }
    const d = flat(p, s.position);
    if (d > 45) { foe.aggro = false; if (foe.engaged) { foe.engaged = false; h.hold(false); } return; }
    foe.engaged = true;
    h.hold(true);
    h.face(yawTo(p, s.position));
    foe.cooldown -= dt;
    if (foe.windup > 0) {
      foe.windup -= dt;
      if (foe.windup <= 0) { officerAttack(foe, s); foe.cooldown = Math.max(.7, 1.6 - wanted * .18); h.pose('stand'); }
      return;
    }
    if (d > 1.35) {
      const speed = Math.min(5.4, 2.8 + wanted * .55) * dt;
      const to = [p[0] + (s.position[0] - p[0]) / d * speed, p[1], p[2] + (s.position[2] - p[2]) / d * speed];
      if (canMove(p, to)) h.setPosition(to);
      h.pose('run', dt);
    } else if (foe.cooldown <= 0 && Math.abs(p[1] - s.position[1]) < 1.2) {
      foe.windup = .55;
      h.pose('windup');
    }
  }

  function update(dt) {
    const step = Math.max(0, Math.min(.05, dt));
    const s = player.getState();
    comboWindow = Math.max(0, comboWindow - step);
    dodgeTimer = Math.max(0, dodgeTimer - step);
    dodgeCooldown = Math.max(0, dodgeCooldown - step);
    calmClock += step;
    if (action) {
      action.t += step;
      if (!action.done && action.t >= action.move.windup) { action.done = true; strike(action.move); }
      if (action.t >= action.move.duration) action = null;
    }
    police?.setBackup(wanted >= 3 ? Math.min(2, wanted - 2) : 0, s.position);
    const list = targets();
    for (const foe of list) updateFoe(foe, step, s);
    if (s.downed) {
      blocking = false; action = null;
      downClock += step;
      if (downClock > 4) {
        downClock = 0;
        player.recover();
        clearWanted();
        onMessage('You were knocked out · wanted level cleared');
      }
      return;
    }
    downClock = 0;
    if (calmClock > 8) player.regenerate(4 * step);
    if (wanted > 0) {
      const seen = list.some(f => f.handle.kind === 'police' && f.down <= 0 && flat(f.handle.position(), s.position) < 22 && Math.abs(f.handle.position()[1] - s.position[1]) < 3);
      escapeClock = seen ? 0 : escapeClock + step;
      if (escapeClock >= 9) {
        wanted--; escapeClock = 0;
        if (!wanted) { clearWanted(); onMessage('You lost the police'); }
      }
    }
  }
  function clearWanted() {
    wanted = 0; escapeClock = 0;
    for (const foe of foes.values()) { foe.aggro = false; foe.windup = 0; }
  }

  return {
    punch, grab, dodge, setBlocking, update, clearWanted,
    getState: () => ({ ...stats, wanted, blocking, dodging: dodgeTimer > 0, action: action?.type || null, combo, escapeProgress: wanted ? Math.min(1, escapeClock / 9) : 0 })
  };
}
