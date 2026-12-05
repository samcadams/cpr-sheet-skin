/**
 * 2070s cyberware you switch on (Mission Kit Rule Book p.34-36), without Foundry, so node tests can import it.
 * now = { time, combat, round }, combat null outside of a started Combat.
 */

export const ROUND_SECONDS = 3;
export const BERSERK_SECONDS = 60;
export const BERSERK_COOLDOWN = 3600;

/** What a piece of cyberware does on the sheet, by item name; null for the rest. */
export function chromeKind(name) {
  if (/\bberserk\b/i.test(name)) return "berserk";
  if (/experimental sandevistan/i.test(name)) return "sandevistan";
  if (/mantis blade|projectile launch system/i.test(name)) return "popup";
  return null;
}

/**
 * Where a Berserk Implant stands. use = { time, combat, round, ended? }: when it was switched on, and when it was
 * stopped, if it was. In the combat it was used in, rounds count even when the world clock stands still.
 */
export function berserkState(use, now) {
  if (!use) return { state: "ready" };
  if (use.ended === undefined) {
    const clock = Math.max(0, now.time - use.time);
    const rounds = use.combat && use.combat === now.combat ? (now.round - use.round) * ROUND_SECONDS : 0;
    const left = BERSERK_SECONDS - Math.max(clock, rounds);
    if (left > 0) return { state: "on", rounds: Math.ceil(left / ROUND_SECONDS) };
  }
  const cooling = (use.ended ?? use.time + BERSERK_SECONDS) + BERSERK_COOLDOWN - now.time;
  return cooling > 0 ? { state: "cooling", minutes: Math.ceil(cooling / 60) } : { state: "ready" };
}

/** The Experimental Sandevistan's price: new Humanity, and the HP it costs when Humanity was negative already. */
export function sandevistanCost(humanity, rolled) {
  return { humanity: humanity - rolled, hp: humanity < 0 ? rolled : 0 };
}
