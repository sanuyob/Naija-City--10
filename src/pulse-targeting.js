/** Lightweight ray/sphere query for registered, breakable environment props. */
export function raySphereDistance(origin, direction, position, radius = 0.5, maxDistance = 28) {
  if (![...origin, ...direction, ...position].every(Number.isFinite)) return null;
  const projection = (position[0]-origin[0])*direction[0] +
    (position[1]-origin[1])*direction[1] + (position[2]-origin[2])*direction[2];
  if (projection < 0 || projection > maxDistance) return null;
  const dx = origin[0] + direction[0]*projection - position[0];
  const dy = origin[1] + direction[1]*projection - position[1];
  const dz = origin[2] + direction[2]*projection - position[2];
  const perpendicularSq = dx*dx + dy*dy + dz*dz;
  const radiusSq = Math.max(.01, radius*radius);
  return perpendicularSq <= radiusSq ? Math.max(0, projection - Math.sqrt(radiusSq - perpendicularSq)) : null;
}
