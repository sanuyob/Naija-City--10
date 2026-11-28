/** Contact-impulse threshold for one-shot roadside prop breakage. */
export const BREAKABLE_PROP_IMPACT_THRESHOLD = 1600;

export function isBreakablePropImpact(impulse) {
  return Number.isFinite(Number(impulse)) &&
    Math.abs(Number(impulse)) >= BREAKABLE_PROP_IMPACT_THRESHOLD;
}
