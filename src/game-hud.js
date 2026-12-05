/** Open-world HUD layer: radar minimap and compass, wanted stars, objective marker, fists, combat buttons. */
const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const headingLabel = degrees => CARDINALS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];

export function mountGameHud({ combat = null } = {}) {
  const root = document.getElementById('rpg-interface');
  if (!root) return null;
  const make = (tag, className, html, parent = root) => {
    const el = document.createElement(tag);
    el.className = className;
    el.innerHTML = html;
    parent.appendChild(el);
    return el;
  };
  const map = root.querySelector('.mini-map');
  const canvas = document.createElement('canvas');
  canvas.className = 'hud-radar';
  canvas.width = canvas.height = 192;
  map?.replaceChildren(canvas);
  const context = canvas.getContext('2d');
  const compass = root.querySelector('.compass');
  const wanted = make('div', 'hud-wanted', '');
  wanted.setAttribute('role', 'status');
  const objective = make('div', 'hud-objective', '<i>▲</i><span></span>');
  const stance = make('div', 'hud-stance', '✊ <b>FISTS</b><small></small>');
  const listeners = [];
  if (combat) {
    const pad = make('div', 'hud-fight', '<button type="button" data-fight="punch" aria-label="Punch">✊<small>PUNCH</small></button><button type="button" data-fight="block" aria-label="Hold to block">🛡<small>BLOCK</small></button><button type="button" data-fight="dodge" aria-label="Dodge">↔<small>DODGE</small></button><button type="button" data-fight="grab" aria-label="Grab or take down">✋<small>GRAB</small></button>');
    for (const button of pad.querySelectorAll('button')) {
      const kind = button.dataset.fight;
      button.addEventListener('pointerdown', event => {
        event.preventDefault(); event.stopPropagation();
        button.setPointerCapture?.(event.pointerId);
        button.classList.add('is-pressed');
        if (kind === 'block') combat.setBlocking(true); else combat[kind]();
      });
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, () => {
        button.classList.remove('is-pressed');
        if (kind === 'block') combat.setBlocking(false);
      });
    }
    const keys = { f: 'punch', q: 'block', x: 'dodge', g: 'grab' };
    const onKey = down => event => {
      const kind = keys[event.key?.toLowerCase()];
      if (!kind || event.repeat || window.__NAIJA_RPG_PAUSED__) return;
      if (kind === 'block') combat.setBlocking(down); else if (down) combat[kind]();
    };
    for (const [name, fn] of [['keydown', onKey(true)], ['keyup', onKey(false)]]) { window.addEventListener(name, fn); listeners.push([name, fn]); }
  }

  function drawRadar({ position, heading, buildings, contacts, target }) {
    if (!context) return;
    const size = canvas.width, half = size / 2, scale = half / 45, a = heading * Math.PI / 180;
    // Heading-up radar: "forward" is the top of the map.
    const project = (x, z) => {
      const dx = x - position[0], dz = z - position[2];
      return [half + (dx * Math.cos(a) + dz * Math.sin(a)) * scale, half + (-dx * Math.sin(a) + dz * Math.cos(a)) * scale];
    };
    context.clearRect(0, 0, size, size);
    context.fillStyle = '#0b1714'; context.fillRect(0, 0, size, size);
    context.fillStyle = '#5d6f66';
    for (const b of buildings) {
      if (Math.hypot(b.position[0] - position[0], b.position[2] - position[2]) > 75) continue;
      const [hx, , hz] = b.halfExtents, r = (b.rotationY || 0) * Math.PI / 180;
      context.beginPath();
      [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].forEach(([lx, lz], i) => {
        const [px, py] = project(b.position[0] + lx * Math.cos(r) + lz * Math.sin(r), b.position[2] - lx * Math.sin(r) + lz * Math.cos(r));
        if (i) context.lineTo(px, py); else context.moveTo(px, py);
      });
      context.fill();
    }
    const dot = (x, z, color, radius) => {
      let [px, py] = project(x, z);
      const d = Math.hypot(px - half, py - half), max = half - 8;
      if (d > max) { px = half + (px - half) / d * max; py = half + (py - half) / d * max; }
      context.fillStyle = color; context.beginPath(); context.arc(px, py, radius, 0, Math.PI * 2); context.fill();
    };
    for (const c of contacts) if (Math.hypot(c.position[0] - position[0], c.position[2] - position[2]) < 45) dot(c.position[0], c.position[2], c.kind === 'police' ? '#4aa3ff' : '#e9e4d4', c.kind === 'police' ? 6 : 4);
    if (target) dot(target[0], target[2], '#ffcf4a', 8);
    context.fillStyle = '#35e08f'; context.beginPath(); context.moveTo(half, half - 11); context.lineTo(half + 8, half + 8); context.lineTo(half - 8, half + 8); context.fill();
  }

  function update(view) {
    const { position, heading, target, objectiveText, combatState, status } = view;
    drawRadar(view);
    if (compass) compass.textContent = headingLabel(heading - 45) + '　·　▲ ' + headingLabel(heading) + '　·　' + headingLabel(heading + 45);
    const level = combatState?.wanted || 0;
    wanted.hidden = !level;
    wanted.textContent = '★'.repeat(level) + '☆'.repeat(5 - level);
    wanted.classList.toggle('is-escaping', (combatState?.escapeProgress || 0) > .1);
    let text = objectiveText || '', turn = 0;
    if (target) {
      const dx = target[0] - position[0], dz = target[2] - position[2], d = Math.hypot(dx, dz);
      // Heading is clockwise from north (-Z).
      turn = Math.atan2(dx, -dz) * 180 / Math.PI - heading;
      text += ' · ' + (d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m');
    }
    objective.querySelector('span').textContent = text;
    objective.querySelector('i').style.transform = 'rotate(' + turn + 'deg)';
    objective.querySelector('i').hidden = !target;
    stance.querySelector('small').textContent = status || '';
  }

  return {
    update,
    setVisible(visible) { root.classList.toggle('hud-on-foot', visible); },
    destroy() { for (const [name, fn] of listeners) window.removeEventListener(name, fn); }
  };
}
