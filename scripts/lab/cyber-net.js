/**
 * Cyber tab, network view (2077 ruleset, T385; templates/lab/cyber-net.hbs). In the 2070s nothing but medical chrome
 * runs without a Neuroport, so the port is the hub in the middle and every cyberware system is a node wired to it.
 * Above the hub is the way in for a Netrunner: a Passwall per Self-ICE, then the holophone's Control Node.
 *
 * networkContext() builds the template data from the Cyber tab's groups (gear.js) and lab.net (neuroport.js).
 * activateCyberNet() draws the wires in an SVG from the laid-out boxes (redrawn on resize) and handles hover,
 * selection and the readout. Rows and readouts keep the system's classes, so its listeners still work.
 * The rules (sides, sockets, routes, the way in) are in network-rules.js.
 */
import { HUB_TYPE, routes, sidesFor, sockets, wayIn } from "./network-rules.js";

const L = (key, data) => (data ? game.i18n.format(`CPRSKIN.lab.net.map.${key}`, data) : game.i18n.localize(`CPRSKIN.lab.net.map.${key}`));
const SVG = "http://www.w3.org/2000/svg";

/** One installed item as a part of a node: its header and its options as sockets. */
function part(actor, row, offline, cols) {
  const item = actor.items.get(row.id);
  const kids = (item?.system.installedItems?.list ?? []).map((id) => actor.items.get(id)).filter(Boolean);
  const s = row.slots ? sockets(row.slots.max, kids.map((k) => ({ id: k.id, size: k.system.size })), cols) : { cells: kids.map((k) => ({ id: k.id, span: 1 })), more: 0 };
  return {
    id: row.id, name: row.name, img: row.img, slots: row.slots, tags: row.tags,
    off: offline[row.id] ?? 0,
    cells: s.cells.map((c) => {
      if (c.free) return { free: true, span: 1 };
      const k = actor.items.get(c.id);
      return { id: c.id, name: k.name, img: k.img, span: c.span, off: offline[c.id] ?? 0 };
    }),
    more: s.more
  };
}

/**
 * @param {ActorSheet} sheet
 * @param {object} cyber  data.lab.gear.cyber (groups of rows, see gear.js cyberTab)
 * @param {object} net    data.lab.net (neuroport.js)
 */
export function networkContext(sheet, cyber, net) {
  const actor = sheet.actor, offline = net.offline ?? {};
  const types = Handlebars.helpers.cprFindConfigObj("cyberwareTypes", { hash: {} }) ?? {};
  const byType = new Map(cyber.groups.map((g) => [g.type, g]));
  const sides = sidesFor([...new Set([...Object.keys(types), ...byType.keys()])]);

  // A node per system: the foundational items in it (two cyberarms, say), or a core group's options.
  const node = (type, side) => {
    const g = byType.get(type), label = g?.label ?? game.i18n.localize(types[type] ?? type);
    if (!g) {
      // The Cyber tab drops empty groups; an installed placeholder (Internal, External, Fashionware) still has free slots.
      const holder = actor.itemTypes.cyberware.find((i) => i.system.core && i.system.isInstalled && i.system.type === type);
      const max = Number(holder?.system.installedItems?.slots) || 0;
      return max ? { type, side, label, state: "idle", slots: { used: 0, max } } : { type, side, label, state: "none" };
    }
    let parts;
    if (g.core) {
      const holder = { id: null, slots: g.slots };
      const opts = g.rows.filter((r) => r.depth === 0);
      const s = sockets(g.slots?.max ?? opts.length, opts.map((r) => ({ id: r.id, size: actor.items.get(r.id)?.system.size })), 4);
      parts = [{ ...holder, core: true, cells: s.cells.map((c) => (c.free ? { free: true, span: 1 } : { id: c.id, name: actor.items.get(c.id).name, img: actor.items.get(c.id).img, span: c.span, off: offline[c.id] ?? 0 })), more: s.more }];
      if (!opts.length) return { type, side, label, state: "idle", slots: g.slots };
    } else {
      parts = g.rows.filter((r) => r.depth === 0).map((r) => part(actor, r, offline, 4));
    }
    const ids = parts.flatMap((p) => [p.id, ...p.cells.map((c) => c.id)]).filter(Boolean);
    const off = ids.some((id) => offline[id]);
    return { type, side, label, parts, ids: ids.join(" "), state: off ? "bad" : "lit" };
  };
  const nodes = { L: sides.L.map((t) => node(t, "L")), R: sides.R.map((t) => node(t, "R")) };

  // The hub: the Neuroport, or failing that whatever neuralware foundation there is.
  const hubGroup = byType.get(HUB_TYPE);
  const hubRow = (net.port && hubGroup?.rows.find((r) => r.id === net.port)) ?? hubGroup?.rows.find((r) => r.depth === 0) ?? null;
  const h = net.intrusion, seen = !!h?.seen, at = seen ? h.at : -1;
  const shardIds = new Set((net.shards ?? []).map((s) => s.id).filter(Boolean));
  let hub = null;
  if (hubRow) {
    const p = part(actor, hubRow, offline, 5);
    p.cells = p.cells.filter((c) => !shardIds.has(c.id));
    hub = { ...p, port: hubRow.id === net.port, bad: seen && !!h.through, who: seen };
  }
  const way = net.port ? { ...wayIn(net.passwalls, at), dv: net.passwallDv, seen, iface: h?.iface } : null;

  // Readouts: every installed row, as in the body view, without the body's spot.
  const readouts = [];
  for (const g of cyber.groups) for (const row of g.rows) {
    const item = actor.items.get(row.id), parent = actor.items.get(row.installationId);
    if (!item) continue;
    const hl = item.system.humanityLoss;
    readouts.push({
      id: row.id, img: row.img, name: row.name, desc: row.desc, actions: row.actions, tags: row.tags,
      np: row.id === net.port, group: g.label,
      role: row.foundational && row.depth === 0 && !g.core ? game.i18n.localize("CPRSKIN.lab.cyberBody.foundational")
        : parent && !parent.system.core ? game.i18n.format("CPRSKIN.lab.cyberBody.optionIn", { name: parent.name }) : "",
      hl: hl ? `${hl.roll ?? ""}${hl.static ? ` (${hl.static})` : ""}` : ""
    });
  }

  return { nodes, hub, way, readouts, focus: seen ? net.port : null };
}

/* ============================================================ Listeners */

export function activateCyberNet(sheet, root) {
  sheet._cyberNet?.destroy();
  sheet._cyberNet = null;
  const stage = root.querySelector("[data-cn-stage]");
  if (stage) sheet._cyberNet = new NetView(sheet, root, stage);
}

class NetView {
  constructor(sheet, root, stage) {
    this.sheet = sheet;
    this.root = root;
    this.stage = stage;
    this.svg = stage.querySelector("svg.cprlab-cn-wires");
    this.focus = stage.dataset.cnFocus || null;
    const ids = new Set([...stage.querySelectorAll("[data-cb-id]")].map((e) => e.dataset.cbId));
    this.hover = null;
    this.selected = ids.has(sheet._cyberSelected) ? sheet._cyberSelected : null;
    this._bind();
    this.observer = new ResizeObserver(() => this.wires());
    this.observer.observe(stage);
    this.wires();
    this.show();
  }

  destroy() {
    this.observer?.disconnect();
  }

  _bind() {
    const s = this.stage;
    const idOf = (e) => e.target.closest?.("[data-cb-id]")?.dataset.cbId ?? null;
    s.addEventListener("mouseover", (e) => { const id = idOf(e); if (id !== this.hover) { this.hover = id; this.show(); } });
    s.addEventListener("mouseleave", () => { this.hover = null; this.show(); });
    s.addEventListener("focusin", (e) => { this.hover = idOf(e); this.show(); });
    s.addEventListener("focusout", () => { this.hover = null; this.show(); });
    s.addEventListener("click", (e) => {
      const id = idOf(e);
      if (!id || e.target.closest("button")) return;
      this.selected = this.selected === id ? null : id;
      this.sheet._cyberSelected = this.selected;
      this.show();
    });
    s.addEventListener("dblclick", (e) => { const id = idOf(e); if (id) this.sheet.actor.items.get(id)?.sheet.render(true); });
    s.addEventListener("keydown", (e) => {
      const id = idOf(e);
      if (id && e.key === "Enter") { e.preventDefault(); this.sheet.actor.items.get(id)?.sheet.render(true); }
      if (id && e.key === " ") { e.preventDefault(); this.selected = this.selected === id ? null : id; this.sheet._cyberSelected = this.selected; this.show(); }
    });
  }

  /** Light the hovered (else selected) item, its node and wire; show its readout, else the hacked Neuroport's. */
  show() {
    const id = this.hover ?? this.selected;
    for (const el of this.stage.querySelectorAll("[data-cb-id]")) {
      el.classList.toggle("hot", el.dataset.cbId === id);
      el.classList.toggle("selected", el.dataset.cbId === this.selected);
    }
    for (const el of this.stage.querySelectorAll("[data-cn-ids]")) {
      el.classList.toggle("hot", !!id && el.dataset.cnIds.split(" ").includes(id));
    }
    const read = id ?? this.focus ?? "";
    for (const r of this.root.querySelectorAll(".cprlab-cn [data-cb-read]")) r.hidden = r.dataset.cbRead !== read;
  }

  /** Wires from the hub's sides to each node, from where the boxes are now. */
  wires() {
    const hubEl = this.stage.querySelector("[data-cn-hub]");
    if (!hubEl || !this.svg) return;
    const s = this.stage.getBoundingClientRect(), r = (el) => el.getBoundingClientRect();
    const hb = r(hubEl);
    const hub = { left: hb.left - s.left, right: hb.right - s.left, top: hb.top - s.top, bottom: hb.bottom - s.top };
    const els = [...this.stage.querySelectorAll("[data-cn-node]")];
    const nodes = els.map((el) => {
      const b = r(el), side = el.dataset.cnNode;
      return { side, x: (side === "L" ? b.right : b.left) - s.left, y: b.top - s.top + b.height / 2 };
    });
    const paths = routes(hub, nodes);
    this.svg.setAttribute("viewBox", `0 0 ${Math.round(s.width)} ${Math.round(s.height)}`);
    this.svg.replaceChildren();
    paths.forEach((w, k) => {
      const el = els[k], state = el.dataset.cnState;
      const g = document.createElementNS(SVG, "g");
      if (el.dataset.cnIds) g.dataset.cnIds = el.dataset.cnIds;
      const path = (cls) => { const p = document.createElementNS(SVG, "path"); p.setAttribute("d", w.d); p.setAttribute("class", cls); g.append(p); };
      path(`w ${state}`);
      if (state === "lit" || state === "bad") path(`pulse ${state}`);
      for (const [x, y] of [w.port, w.end]) {
        const q = document.createElementNS(SVG, "rect");
        Object.entries({ x: x - 3, y: y - 3, width: 6, height: 6, class: `port ${state}` }).forEach(([a, v]) => q.setAttribute(a, v));
        g.append(q);
      }
      this.svg.append(g);
    });
    this.show();
  }
}
