import assert from "node:assert/strict";
import test from "node:test";
import { bandDvs, magazineShots } from "../scripts/lab/weapon-card.js";

test("DV table: bands in table order whatever the result order, N/A and blanks are null", () => {
  const results = [
    { range: [0, 6], text: "30" }, { range: [7, 12], text: "25" }, { range: [13, 25], text: "25" },
    { range: [51, 100], text: "15" }, { range: [101, 200], text: "16" }, { range: [201, 400], text: "N/A" },
    { range: [401, 800], text: "" }, { range: [26, 50], text: "20" }
  ];
  assert.deepEqual(bandDvs(results), [30, 25, 25, 20, 15, 16, null, null]);
  assert.deepEqual(bandDvs([]), [null, null, null, null, null, null, null, null]);
});

test("1 round a shot: one group per round, the first one next", () => {
  const { groups, shots, part } = magazineShots(7, 9, 1);
  assert.equal(groups.length, 9);
  assert.deepEqual(groups.map(g => g.full), [1, 1, 1, 1, 1, 1, 1, 0, 0]);
  assert.ok(groups[0].next && !groups[1].next);
  assert.equal(shots, 7);
  assert.equal(part, false);
});

test("3-round shots: 17 of 24 is five shots and a short one", () => {
  const { groups, shots, part } = magazineShots(17, 24, 3);
  assert.equal(groups.length, 8);
  assert.deepEqual(groups.map(g => g.full), [3, 3, 3, 3, 3, 2, 0, 0]);
  assert.deepEqual(groups.map(g => g.empty), [0, 0, 0, 0, 0, 1, 3, 3]);
  assert.equal(groups.findIndex(g => g.part), 5);
  assert.equal(shots, 6);
  assert.equal(part, true);
});

test("a magazine that doesn't divide: the last group is smaller, and a short shot", () => {
  const { groups } = magazineShots(10, 10, 3);
  assert.deepEqual(groups.map(g => g.full + g.empty), [3, 3, 3, 1]);
  assert.ok(groups[3].part);
});

test("empty and only a short shot left", () => {
  assert.equal(magazineShots(0, 24, 3).shots, 0);
  assert.ok(!magazineShots(0, 24, 3).groups[0].next);
  const one = magazineShots(2, 24, 3);
  assert.ok(one.groups[0].part && !one.groups[0].next);
});
