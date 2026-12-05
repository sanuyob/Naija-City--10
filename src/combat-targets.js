/** Adapts a scene character to the small handle the combat system drives. */
export function createTargetHandle({ id, kind, root, readPosition, writePosition, setHeld, animate }) {
  let yaw = 0, gait = 0;
  const handle = {
    id, kind,
    position: () => readPosition(),
    setPosition: p => writePosition(p),
    yaw: () => {
      const f = root.forward;
      // Character meshes face +Z, the opposite of entity.forward.
      return Math.atan2(f.x, f.z) * 180 / Math.PI;
    },
    face: degrees => { yaw = degrees + 180; root.setEulerAngles(0, yaw, 0); },
    hold: value => setHeld(Boolean(value)),
    pose: (name, dt = 0) => {
      if (name === 'down') { root.setEulerAngles(0, yaw, 0); root.rotateLocal(-86, 0, 0); }
      else if (name === 'hit') { root.setEulerAngles(0, yaw, 0); root.rotateLocal(-16, 0, 0); }
      else if (name === 'windup') { root.setEulerAngles(0, yaw, 0); root.rotateLocal(14, 0, 0); }
      else if (name === 'run') { gait += dt * 11; root.setEulerAngles(0, yaw, 0); root.rotateLocal(6 + Math.sin(gait) * 3, 0, 0); }
      else root.setEulerAngles(0, yaw, 0);
      animate?.(name, gait);
    }
  };
  return handle;
}
