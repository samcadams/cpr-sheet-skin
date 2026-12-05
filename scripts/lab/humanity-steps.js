/**
 * Humanity as steps of 10, one per point of EMP (EMP is Humanity / 10, rounded down), without Foundry, so node tests
 * can import it. There are as many steps as the character's best EMP, and the top one includes its last point:
 * 40 to 50 for EMP 5. Per step: fill = how much is left of it, cut = how much is above max Humanity (both in %).
 * borrowed = the top points that Immunoblockers lent (2077); solid = fill without them.
 */
export function humanitySteps(value, max, empMax, borrowed = 0) {
  const count = Math.max(1, empMax, Math.ceil(max / 10));
  const pct = (points) => Math.max(0, Math.min(10, points)) * 10;
  const now = value < 0 ? -1 : Math.min(count - 1, Math.floor(value / 10));
  return Array.from({ length: count }, (_, emp) => {
    const low = emp * 10;
    const top = emp === count - 1;
    return {
      emp,
      empTo: top ? count : null,
      low,
      high: top ? count * 10 : low + 9,
      fill: pct(value - low),
      solid: pct(value - Math.max(0, borrowed) - low),
      cut: pct(low + 10 - max),
      now: emp === now
    };
  });
}

/** Humanity after an incident: a gain stops at max Humanity (the therapy cap), a loss has no floor. */
export function humanityAfter(value, max, change) {
  return change > 0 ? Math.max(value, Math.min(max, value + change)) : value + change;
}
