import assert from "node:assert/strict";
import test from "node:test";
import { humanityAfter, humanitySteps } from "../scripts/lab/humanity-steps.js";

const now = (steps) => steps.findIndex((s) => s.now);

test("22 of 38 with EMP 5: third step, cap cuts the fourth and all of the fifth", () => {
  const steps = humanitySteps(22, 38, 5);
  assert.equal(steps.length, 5);
  assert.deepEqual(steps.map((s) => s.fill), [100, 100, 20, 0, 0]);
  assert.deepEqual(steps.map((s) => s.cut), [0, 0, 0, 20, 100]);
  assert.equal(now(steps), 2);
});

test("ranges: the top step takes the last point", () => {
  const steps = humanitySteps(50, 50, 5);
  assert.deepEqual([steps[0].low, steps[0].high, steps[0].empTo], [0, 9, null]);
  assert.deepEqual([steps[4].low, steps[4].high, steps[4].empTo], [40, 50, 5]);
  assert.equal(now(steps), 4);
  assert.ok(steps.every((s) => s.fill === 100 && s.cut === 0));
});

test("the step changes where EMP does", () => {
  assert.equal(now(humanitySteps(30, 60, 6)), 3);
  assert.equal(now(humanitySteps(29, 60, 6)), 2);
  assert.equal(now(humanitySteps(0, 60, 6)), 0);
});

test("negative Humanity is on no step and fills nothing", () => {
  const steps = humanitySteps(-4, 38, 5);
  assert.equal(now(steps), -1);
  assert.ok(steps.every((s) => s.fill === 0));
});

test("max above EMP x 10 (bonuses) adds steps, and max 0 keeps one", () => {
  assert.equal(humanitySteps(52, 54, 5).length, 6);
  assert.equal(humanitySteps(0, 0, 0).length, 1);
});

test("borrowed Humanity: the top points of the fill, never below 0", () => {
  const steps = humanitySteps(27, 38, 5, 9);
  assert.deepEqual(steps.map((s) => s.fill), [100, 100, 70, 0, 0]);
  assert.deepEqual(steps.map((s) => s.solid), [100, 80, 0, 0, 0]);
  assert.deepEqual(humanitySteps(4, 38, 5, 9).map((s) => s.solid), [0, 0, 0, 0, 0]);
  assert.deepEqual(humanitySteps(22, 38, 5).map((s) => s.solid), [100, 100, 20, 0, 0]);
});

test("incidents: a gain stops at max, a loss has no floor", () => {
  assert.equal(humanityAfter(22, 38, 7), 29);
  assert.equal(humanityAfter(35, 38, 9), 38);
  assert.equal(humanityAfter(40, 38, 4), 40);
  assert.equal(humanityAfter(22, 38, -9), 13);
  assert.equal(humanityAfter(5, 38, -12), -7);
});
