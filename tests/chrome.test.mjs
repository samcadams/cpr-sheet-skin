// node --test tests/chrome.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { berserkState, chromeKind, sandevistanCost } from "../scripts/lab/chrome-rules.js";

const fight = (round, time = 1000) => ({ time, combat: "c1", round });
const calm = (time) => ({ time, combat: null, round: 0 });

test("chromeKind goes by item name", () => {
  assert.equal(chromeKind("Berserk Implant"), "berserk");
  assert.equal(chromeKind("David’s Experimental Sandevistan"), "sandevistan");
  assert.equal(chromeKind("Mantis Blade"), "popup");
  assert.equal(chromeKind("Projectile Launch System (Rocket)"), "popup");
  for (const name of ["Sandevistan", "Neuroport", "Cyberarm", "Gorilla Arm"]) assert.equal(chromeKind(name), null, name);
});

test("Berserk lasts 20 rounds, counted in rounds while the clock stands still", () => {
  const use = fight(2);
  assert.deepEqual(berserkState(undefined, fight(2)), { state: "ready" });
  assert.deepEqual(berserkState(use, fight(2)), { state: "on", rounds: 20 });
  assert.deepEqual(berserkState(use, fight(21)), { state: "on", rounds: 1 });
  assert.equal(berserkState(use, fight(22)).state, "cooling");
});

test("the clock counts too, and rounds aren't added on top of it", () => {
  assert.deepEqual(berserkState(fight(1), fight(6, 1015)), { state: "on", rounds: 15 });
  assert.deepEqual(berserkState(calm(1000), calm(1030)), { state: "on", rounds: 10 });
});

test("rounds of another combat don't count", () => {
  assert.deepEqual(berserkState(fight(1), { time: 1000, combat: "c2", round: 40 }), { state: "on", rounds: 20 });
});

test("an hour of cooldown after it ends, or after it was stopped", () => {
  assert.deepEqual(berserkState(calm(1000), calm(1060)), { state: "cooling", minutes: 60 });
  assert.deepEqual(berserkState(calm(1000), calm(1060 + 3599)), { state: "cooling", minutes: 1 });
  assert.deepEqual(berserkState(calm(1000), calm(1060 + 3600)), { state: "ready" });
  assert.deepEqual(berserkState({ ...calm(1000), ended: 1010 }, calm(1010)), { state: "cooling", minutes: 60 });
});

test("a clock moved back doesn't lengthen it", () => {
  assert.deepEqual(berserkState(calm(1000), calm(0)), { state: "on", rounds: 20 });
});

test("the Sandevistan takes HP only when Humanity was negative already", () => {
  assert.deepEqual(sandevistanCost(5, 9), { humanity: -4, hp: 0 });
  assert.deepEqual(sandevistanCost(0, 2), { humanity: -2, hp: 0 });
  assert.deepEqual(sandevistanCost(-1, 7), { humanity: -8, hp: 7 });
});
