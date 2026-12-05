// node --test tests/network.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { routes, sidesFor, sockets, wayIn } from "../scripts/lab/network-rules.js";

test("systems go to their side; neuralware is the hub; unknown types fill the shorter side", () => {
  const s = sidesFor(["neuralWare", "cyberEye", "cyberArm", "cyberLeg", "borgware", "homebrewThing"]);
  assert.deepEqual(s.L, ["cyberEye", "homebrewThing"]);
  assert.deepEqual(s.R, ["cyberArm", "cyberLeg", "borgware"]);
});

test("a two-slot option spans two sockets and free ones fill the row", () => {
  const { cells, more } = sockets(4, [{ id: "mantis", size: 2 }], 4);
  assert.deepEqual(cells, [{ id: "mantis", span: 2 }, { free: true, span: 1 }, { free: true, span: 1 }]);
  assert.equal(more, 0);
});

test("the Neuroport: five sockets in one row", () => {
  const { cells } = sockets(5, [{ id: "b", size: 1 }, { id: "ice", size: 1 }], 5);
  assert.equal(cells.length, 5);
  assert.equal(cells.filter((c) => c.free).length, 3);
});

test("seven core slots with nothing in them: one row drawn, the rest counted", () => {
  const { cells, more } = sockets(7, [], 4);
  assert.equal(cells.length, 4);
  assert.equal(more, 3);
});

test("options wider than a row are capped; sizes missing count as 1", () => {
  const { cells, more } = sockets(7, [{ id: "a", size: 6 }, { id: "b" }], 4);
  assert.deepEqual(cells.map((c) => c.span), [4, 1]);
  assert.equal(more, 0);
  const one = sockets(7, [{ id: "a", size: 6 }], 4);
  assert.deepEqual(one.cells.map((c) => c.span), [4]);
  assert.equal(one.more, 1);
});

test("wires: ports spread down the hub side, traces turn in the gap without crossing", () => {
  const hub = { left: 300, right: 600, top: 100, bottom: 300 };
  const nodes = [{ side: "L", x: 200, y: 20 }, { side: "L", x: 200, y: 120 }, { side: "L", x: 200, y: 360 }, { side: "R", x: 700, y: 50 }];
  const r = routes(hub, nodes);
  assert.deepEqual(r[0].port, [300, 150]);
  assert.deepEqual(r[1].port, [300, 200]);
  assert.deepEqual(r[2].port, [300, 250]);
  assert.deepEqual(r[3].port, [600, 200]);
  const vx = r.slice(0, 3).map((w) => Number(w.d.split(" H ")[1].split(" ")[0]));
  assert.ok(vx[0] > vx[1] && vx[1] > vx[2], `turns ${vx}`);
  assert.ok(vx.every((x) => x > 200 && x < 300));
  assert.equal(r[3].d, "M 600 200 H 650 V 50 H 700");
});

test("way in: red down to where the Netrunner is", () => {
  assert.deepEqual(wayIn(2, -1), { gates: [{ done: false, here: false, bad: false }, { done: false, here: false, bad: false }], cn: { bad: false }, into: false });
  const mid = wayIn(2, 1);
  assert.deepEqual(mid.gates.map((g) => [g.done, g.here, g.bad]), [[true, false, true], [false, true, true]]);
  assert.equal(mid.into, false);
  const through = wayIn(1, 1);
  assert.ok(through.cn.bad && through.into && through.gates[0].done);
  assert.ok(wayIn(0, 0).into);
});
