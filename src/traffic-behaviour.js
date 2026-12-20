/** Pure traffic behaviour helpers: spacing, yielding, braking – no rendering. */
export const ACCEL = 2.6, BRAKE = 7.5, MIN_GAP = 6, SAFE_GAP = 16;

/**
 * Decide the speed a vehicle wants right now.
 * gapAhead: metres to the next vehicle ahead on the same lane (Infinity if none).
 * pedestrianGap: metres to a person in the lane ahead (Infinity if none).
 */
export function desiredSpeed({ cruise, gapAhead = Infinity, aheadSpeed = cruise, pedestrianGap = Infinity, yieldToEmergency = false, rain = 0, night = 0, redStopGap = Infinity }) {
  let speed = cruise * (1 - 0.18 * rain - 0.08 * night);
  if (yieldToEmergency) speed = Math.min(speed, cruise * 0.35);
  if (gapAhead < SAFE_GAP) {
    const t = Math.max(0, (gapAhead - MIN_GAP) / (SAFE_GAP - MIN_GAP));
    speed = Math.min(speed, aheadSpeed * t);
  }
  if (pedestrianGap < 14) speed = Math.min(speed, Math.max(0, (pedestrianGap - 4) / 10) * cruise);
  if (redStopGap < 20) speed = Math.min(speed, Math.max(0, (redStopGap - 3) / 17) * cruise);
  return Math.max(0, speed);
}

export function stepSpeed(current, target, dt) {
  if (target > current) return Math.min(target, current + ACCEL * dt);
  return Math.max(target, current - BRAKE * dt);
}

/** Light state from motion + environment. Used for AI cars and the player's car. */
export function lightState({ speed = 0, acceleration = 0, steer = 0, reversing = false, night = 0, rain = 0, parked = false, time = 0 } = {}) {
  const braking = !parked && (acceleration < -0.8 || (speed < 0.2 && !parked));
  const blink = Math.floor(time * 3) % 2 === 0;
  const turning = Math.abs(steer) > 0.25;
  return {
    head: !parked && (night > 0.3 || rain > 0.45),
    park: parked && night > 0.5,
    brake: braking && !reversing,
    reverse: reversing,
    indicatorLeft: turning && steer > 0 && blink,
    indicatorRight: turning && steer < 0 && blink
  };
}
