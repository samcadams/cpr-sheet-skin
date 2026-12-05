/**
 * The Neuroport when someone hacks it (2077 ruleset; Mission Kit Rule Book p.35-36 and the 2070s netrunning rules),
 * without Foundry, so node tests can import it. now = { time, combat, round }, as in chrome-rules.js.
 */
import { ROUND_SECONDS } from "./chrome-rules.js";

export const MALFUNCTION_ROUNDS = 20;
export const LOCKOUT_SECONDS = 3600;
export const SHARD_SLOTS = 2;
export const MALFUNCTION_DV = 10;
export const EJECTION_DV = 12;
/** Each Self-ICE adds a Passwall, and all of them get this DV. */
const PASSWALL_DV = [0, 6, 8, 10];

export const isNeuroport = (item) => item.type === "neuralWare" && !!item.foundational && /neuroport|neural link/i.test(item.name);
export const isSelfIce = (name) => /self[\s-]?ice/i.test(name);
/** Chipware and memory chips that sit in the shard slots (not the socket itself). */
export const isShard = (name) => /chip|shard/i.test(name) && !/socket/i.test(name);

/** The Neuroport as a NET Architecture, floors from the top: a Passwall per Self-ICE (up to 3), then the holophone. */
export function floors(selfIce) {
  const ice = Math.max(0, Math.min(3, selfIce));
  return [...Array(ice)].map(() => ({ kind: "passwall", dv: PASSWALL_DV[ice] })).concat([{ kind: "holophone", dv: 10 }]);
}

/** Rounds of Cyberware Malfunction left, 0 once it's over. Rounds count in the combat it started in. */
export function offlineRounds(start, now) {
  if (!start) return 0;
  const clock = Math.max(0, now.time - start.time);
  const rounds = start.combat && start.combat === now.combat ? (now.round - start.round) * ROUND_SECONDS : 0;
  const left = MALFUNCTION_ROUNDS * ROUND_SECONDS - Math.max(clock, rounds);
  return left > 0 ? Math.ceil(left / ROUND_SECONDS) : 0;
}

/** Minutes until a Netrunner who was thrown out can jack in again, 0 once they can. */
export function lockoutMinutes(since, now) {
  if (since === undefined || since === null) return 0;
  const left = since + LOCKOUT_SECONDS - now.time;
  return left > 0 ? Math.ceil(left / 60) : 0;
}

/** Contested and DV checks: the higher total wins, ties go to the defender. */
export const beats = (total, against) => total > against;
