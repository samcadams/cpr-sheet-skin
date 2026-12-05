/**
 * The 2077 Cyber tab's network view (cyber-net.js), the parts that need no Foundry, so node tests can import them:
 * which side each cyberware system sits on, how option slots become sockets, and how the wires run.
 */

/** Systems around the Neuroport: head and soft systems left, limbs and body right. Neuralware is the hub itself. */
export const SIDES = {
  L: ["cyberEye", "cyberAudioSuite", "cyberwareInternal", "fashionware"],
  R: ["cyberArm", "cyberLeg", "cyberwareExternal", "borgware"]
};
export const HUB_TYPE = "neuralWare";

/** The sides for every type in the system's list: unknown types go to the shorter side. */
export function sidesFor(types) {
  const out = { L: SIDES.L.filter((t) => types.includes(t)), R: SIDES.R.filter((t) => types.includes(t)) };
  for (const t of types) {
    if (t === HUB_TYPE || out.L.includes(t) || out.R.includes(t)) continue;
    (out.L.length <= out.R.length ? out.L : out.R).push(t);
  }
  return out;
}

/**
 * Sockets for an item with `max` option slots: each option spans its size (at most a row), then free sockets fill
 * the rows the options started. More free slots than that are counted in `more`, not drawn.
 * options = [{ id, size }]; returns { cells: [{ id, span } | { free: true }], more }.
 */
export function sockets(max, options, cols) {
  const cells = options.map((o) => ({ id: o.id, span: Math.max(1, Math.min(cols, Number(o.size) || 1)) }));
  const usedSlots = options.reduce((n, o) => n + Math.max(1, Number(o.size) || 1), 0);
  const free = Math.max(0, max - usedSlots);
  const drawn = cells.reduce((n, c) => n + c.span, 0);
  const room = Math.max(1, Math.ceil(drawn / cols)) * cols - drawn;
  const shown = Math.min(free, room);
  for (let k = 0; k < shown; k++) cells.push({ free: true, span: 1 });
  return { cells, more: free - shown };
}

/**
 * Wires from the hub to the system nodes, as orthogonal traces. hub = { left, right, top, bottom }, nodes =
 * [{ side: "L"|"R", x, y }] with x the node's inner edge and y its middle, in order from the top on each side.
 * Ports are spread down the hub's side in the same order. Each trace turns at its own x in the gap: the top node's
 * nearest the hub, so traces never cross. Returns [{ d, port: [x, y], end: [x, y] }] in the nodes' order.
 */
export function routes(hub, nodes) {
  const out = new Array(nodes.length);
  for (const side of ["L", "R"]) {
    const list = nodes.map((n, k) => ({ ...n, k })).filter((n) => n.side === side);
    const hx = side === "L" ? hub.left : hub.right, h = hub.bottom - hub.top;
    list.forEach((n, j) => {
      const py = Math.round(hub.top + (h * (j + 1)) / (list.length + 1));
      const gap = hx - n.x, vx = Math.round(n.x + (gap * (list.length - j)) / (list.length + 1));
      out[n.k] = { d: `M ${hx} ${py} H ${vx} V ${Math.round(n.y)} H ${Math.round(n.x)}`, port: [hx, py], end: [Math.round(n.x), Math.round(n.y)] };
    });
  }
  return out;
}

/**
 * The way in, top to bottom: a gate per Passwall, then the holophone's Control Node. at = floors breached (-1 with
 * nobody in). Each step is red from the top down to where the Netrunner is; `into` is the last stretch to the hub.
 */
export function wayIn(passwalls, at) {
  const gates = [...Array(passwalls)].map((_, k) => ({ done: at > k, here: at === k, bad: at >= k }));
  return { gates, cn: { bad: at >= passwalls }, into: at >= passwalls };
}
