// node --test tests/neuroport.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { beats, floors, isNeuroport, isSelfIce, isShard, lockoutMinutes, offlineRounds } from "../scripts/lab/neuroport-rules.js";

const fight = (round, time = 1000) => ({ time, combat: "c1", round });
const calm = (time) => ({ time, combat: null, round: 0 });

test("the Neuroport is the foundational neuralware, by name", () => {
  assert.ok(isNeuroport({ name: "Neuroport (Character Generation)", type: "neuralWare", foundational: true }));
  assert.ok(isNeuroport({ name: "Neural Link", type: "neuralWare", foundational: true }));
  assert.ok(!isNeuroport({ name: "Neuroport", type: "neuralWare", foundational: false }));
  assert.ok(!isNeuroport({ name: "Berserk Implant", type: "neuralWare", foundational: true }));
});

test("Self-ICE and shards go by name", () => {
  for (const name of ["Self-ICE", "Self ICE", "SelfICE"]) assert.ok(isSelfIce(name), name);
  assert.ok(!isSelfIce("Iceberg"));
  assert.ok(isShard("Memory Chip"));
  assert.ok(isShard("Skill Shard (Handgun)"));
  assert.ok(!isShard("Chipware Socket"));
});

test("floors: a Passwall per Self-ICE at one DV, then the holophone", () => {
  assert.deepEqual(floors(0), [{ kind: "holophone", dv: 10 }]);
  assert.deepEqual(floors(1).map((f) => f.dv), [6, 10]);
  assert.deepEqual(floors(2).map((f) => f.dv), [8, 8, 10]);
  assert.deepEqual(floors(5).map((f) => f.dv), [10, 10, 10, 10]);
});

test("Cyberware Malfunction lasts 20 rounds, in rounds or on the clock", () => {
  assert.equal(offlineRounds(undefined, fight(1)), 0);
  assert.equal(offlineRounds(fight(2), fight(2)), 20);
  assert.equal(offlineRounds(fight(2), fight(21)), 1);
  assert.equal(offlineRounds(fight(2), fight(22)), 0);
  assert.equal(offlineRounds(calm(1000), calm(1030)), 10);
  assert.equal(offlineRounds(fight(2), { time: 1000, combat: "c2", round: 30 }), 20);
});

test("a Netrunner thrown out is locked out for an hour", () => {
  assert.equal(lockoutMinutes(undefined, calm(0)), 0);
  assert.equal(lockoutMinutes(1000, calm(1000)), 60);
  assert.equal(lockoutMinutes(1000, calm(1000 + 3599)), 1);
  assert.equal(lockoutMinutes(1000, calm(1000 + 3600)), 0);
});

test("ties go to the defender", () => {
  assert.ok(beats(11, 10));
  assert.ok(!beats(10, 10));
});
