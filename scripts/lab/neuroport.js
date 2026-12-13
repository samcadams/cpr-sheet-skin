/**
 * Skin sheet: the Neuroport and getting hacked (2077 ruleset, T385). The rules are in neuroport-rules.js.
 *
 * State, all set from the sheet:
 *   actor  flags.cpr-sheet-skin.intrusion  { iface, at, noticed }: a Netrunner is in the Neuroport (the GM sets it;
 *                                           T372 can drive the same flag later). at = floors breached.
 *   actor  flags.cpr-sheet-skin.offline    { [itemId]: { time, combat, round } }: Cyberware Malfunction start.
 *   actor  flags.cpr-sheet-skin.netLock    { time }: when the player threw a Netrunner out (60 min lockout).
 *   item   flags.cpr-sheet-skin.neuroport  { taped }: tape over the shard slots.
 * Until the player notices the jack-in, only the GM sees the intrusion.
 */
import { now } from "./chrome.js";
import { EJECTION_DV, MALFUNCTION_DV, SHARD_SLOTS, beats, floors, isNeuroport, isSelfIce, isShard, lockoutMinutes, offlineRounds } from "./neuroport-rules.js";

const MODULE_ID = "cpr-sheet-skin";
const L = (key, data) => (data ? game.i18n.format(`CPRSKIN.lab.net.${key}`, data) : game.i18n.localize(`CPRSKIN.lab.net.${key}`));
const esc = (text) => Handlebars.escapeExpression(text);

const portOf = (actor) => actor.itemTypes.cyberware.find((i) => i.system.isInstalled
  && isNeuroport({ name: i.name, type: i.system.type, foundational: i.system.isFoundational }));
const optionsOf = (actor, item) => (item.system.installedItems?.list ?? []).map((id) => actor.items.get(id)).filter(Boolean);
const statOf = (actor, key) => Number(actor.system.stats[key]?.value) || 0;
const skillOf = (actor, name) => Number(actor.itemTypes.skill.find((s) => s.name === name)?.system.level) || 0;

/** Offline cyberware, with its options (a Mantis Blade goes down with its arm): id -> rounds left. */
export function offlineMap(actor) {
  const out = {}, t = now();
  const mark = (item, rounds) => {
    if (!item || out[item.id] >= rounds) return;
    out[item.id] = rounds;
    for (const child of optionsOf(actor, item)) mark(child, rounds);
  };
  for (const [id, start] of Object.entries(actor.getFlag(MODULE_ID, "offline") ?? {})) {
    const rounds = offlineRounds(start, t);
    if (rounds) mark(actor.items.get(id), rounds);
  }
  return out;
}

/* ---------------------------------------------------------------- Context */

/** Everything the Cyber tab, dock and Active bar need, or null without a Neuroport (or outside 2077). */
export function neuroportContext(sheet) {
  const actor = sheet.actor, port = portOf(actor);
  const offline = offlineMap(actor);
  const lock = lockoutMinutes(actor.getFlag(MODULE_ID, "netLock")?.time, now());
  const gm = game.user.isGM;
  const chips = [];
  // What a Quickhack shut down (its options aren't listed: they go down with it).
  const down = Object.entries(actor.getFlag(MODULE_ID, "offline") ?? {})
    .map(([id, start]) => ({ item: actor.items.get(id), rounds: offlineRounds(start, now()) }))
    .filter((o) => o.item && o.rounds);
  const offlineChips = down.map((o) => ({ net: true, injury: true, icon: "fa-solid fa-plug-circle-xmark", name: L("chip.offline", { name: o.item.name, rounds: o.rounds }), tooltip: esc(L("chip.offlineTip")) }));
  if (!port) return { offline, chips: offlineChips, port: null };

  const options = optionsOf(actor, port);
  const ice = options.filter((i) => isSelfIce(i.name)).length;
  const shardItems = options.filter((i) => isShard(i.name));
  const taped = !!port.getFlag(MODULE_ID, "neuroport")?.taped;
  const h = actor.getFlag(MODULE_ID, "intrusion") ?? null;
  const seen = !!h && (h.noticed || gm);
  const fl = floors(ice);
  const through = !!h && h.at >= ice;
  const hp = actor.system.derivedStats.hp;

  if (seen) chips.push({ net: true, injury: true, icon: "fa-solid fa-user-secret", name: L("chip.in"), tooltip: esc(L("chip.inTip")) });
  chips.push(...offlineChips);
  if (lock) chips.push({ net: true, good: true, icon: "fa-solid fa-lock", name: L("chip.lock", { minutes: lock }), tooltip: esc(L("chip.lockTip")) });

  return {
    port: port.id,
    gm,
    offline,
    chips,
    built: [
      { icon: "fa-mobile-screen", name: L("built.holophone"), short: L("built.holophoneShort"), tip: L("built.holophoneTip") },
      { icon: "fa-heart-pulse", name: L("built.biomonitor"), short: L("built.biomonitorShort"), tip: L("built.biomonitorTip", { hp: hp.value, max: hp.max }) },
      { icon: "fa-eye", name: L("built.hud"), short: L("built.hudShort"), tip: L("built.hudTip") },
      { icon: "fa-vr-cardboard", name: L("built.virtu"), short: L("built.virtuShort"), tip: L("built.virtuTip") },
      { icon: "fa-plug", name: L("built.link"), short: L("built.linkShort"), tip: L("built.linkTip") }
    ],
    shards: Array.from({ length: SHARD_SLOTS }, (_, k) => ({ n: k + 1, name: shardItems[k]?.name ?? null, id: shardItems[k]?.id ?? null })),
    shardsUsed: Math.min(SHARD_SLOTS, shardItems.length),
    taped,
    passwalls: ice,
    passwallDv: fl[0].dv,
    cap: ice ? L("cap.ice", { n: ice, dv: fl[0].dv }) : L("cap.none"),
    intrusion: h ? {
      seen,
      noticed: !!h.noticed,
      iface: h.iface,
      at: h.at,
      through,
      where: [through ? L("strip.through") : L("strip.at", { at: h.at + 1, n: fl.length }), ...down.map((o) => L("strip.offline", { name: o.item.name, rounds: o.rounds }))].join(" "),
      unseen: L("unseen", { name: actor.name })
    } : null,
    eject: statOf(actor, "will") + skillOf(actor, "Concentration")
  };
}

/* ---------------------------------------------------------------- Rolls and chat */

const rollPlus = (mod) => new Roll(`1d10 + ${mod}`).evaluate();

/** One chat card for a step: the text and its dice. Whispered to the GM while the player hasn't noticed. */
async function post(actor, text, rolls, secret) {
  return ChatMessage.create({
    speaker: secret ? { alias: L("chat.netrunner") } : ChatMessage.getSpeaker({ actor }),
    content: `<p>${text}</p>`,
    rolls,
    sound: CONFIG.sounds.dice,
    ...(secret ? { whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id) } : {})
  });
}

async function setIntrusion(actor, change) {
  return actor.setFlag(MODULE_ID, "intrusion", { ...actor.getFlag(MODULE_ID, "intrusion"), ...change });
}

/* ---------------------------------------------------------------- Actions */

const ACTIONS = {
  async tape(actor) {
    const port = portOf(actor);
    await port?.setFlag(MODULE_ID, "neuroport", { taped: !port.getFlag(MODULE_ID, "neuroport")?.taped });
  },

  /** GM: a Netrunner jacks in. Interface against the character's WILL decides whether they notice. */
  async jackIn(actor) {
    const iface = await foundry.applications.api.DialogV2.prompt({
      window: { title: L("gm.jackIn") },
      position: { width: 320 },
      content: `<div class="form-group"><label>${L("dialog.interface")}</label><input type="number" name="iface" value="${actor.getFlag(MODULE_ID, "lastIface") ?? 6}" min="0" max="10" autofocus></div>`,
      ok: { label: L("dialog.roll"), icon: "fa-solid fa-dice-d10", callback: (_e, button) => Number(button.form.elements.iface.value) || 0 },
      rejectClose: false
    });
    if (iface === null || iface === undefined) return;
    const them = await rollPlus(iface), me = await rollPlus(statOf(actor, "will"));
    const noticed = !beats(them.total, me.total);
    await actor.update({ [`flags.${MODULE_ID}.intrusion`]: { iface, at: 0, noticed }, [`flags.${MODULE_ID}.lastIface`]: iface });
    const name = esc(actor.name);
    await post(actor, L("chat.jackIn", { name, them: them.total, me: me.total, result: L(noticed ? "chat.noticed" : "chat.unnoticed", { name }) }), [them, me], !noticed);
  },

  /** GM: the Netrunner's turn. Breach the next Passwall, or once through, a Quickhack. */
  async turn(actor) {
    const h = actor.getFlag(MODULE_ID, "intrusion");
    if (!h) return;
    const port = portOf(actor), name = esc(actor.name);
    const fl = floors(optionsOf(actor, port).filter((i) => isSelfIce(i.name)).length);
    if (h.at < fl.length - 1) {
      const r = await rollPlus(h.iface), dv = fl[h.at].dv, ok = beats(r.total, dv);
      if (ok) await setIntrusion(actor, { at: h.at + 1 });
      return post(actor, L(ok ? "chat.breach" : "chat.breachFail", { name, total: r.total, dv }), [r], !h.noticed);
    }
    const targets = actor.itemTypes.cyberware.filter((i) => i.system.isInstalled && !i.system.core)
      .sort((a, b) => a.name.localeCompare(b.name));
    const pick = await foundry.applications.api.DialogV2.prompt({
      window: { title: L("dialog.quickhack") },
      position: { width: 380 },
      content: `<div class="form-group"><label><input type="radio" name="hack" value="malfunction" checked> ${L("dialog.malfunction", { dv: MALFUNCTION_DV })}</label>
        <select name="target">${targets.map((i) => `<option value="${i.id}">${esc(i.name)}</option>`).join("")}</select></div>
        <div class="form-group"><label><input type="radio" name="hack" value="ejection"> ${L("dialog.ejection", { dv: EJECTION_DV })}</label></div>`,
      ok: { label: L("dialog.roll"), icon: "fa-solid fa-dice-d10", callback: (_e, button) => ({ hack: button.form.elements.hack.value, target: button.form.elements.target.value }) },
      rejectClose: false
    });
    if (!pick) return;
    const r = await rollPlus(h.iface);
    if (pick.hack === "malfunction") {
      const item = actor.items.get(pick.target), ok = beats(r.total, MALFUNCTION_DV), data = { name, item: esc(item?.name ?? "?"), total: r.total, dv: MALFUNCTION_DV };
      if (ok && item) await actor.update({ [`flags.${MODULE_ID}.offline.${item.id}`]: now(), [`flags.${MODULE_ID}.intrusion.noticed`]: true });
      return post(actor, L(ok ? "chat.malfunction" : "chat.malfunctionFail", data), [r], !h.noticed && !ok);
    }
    const ok = beats(r.total, EJECTION_DV), data = { name, total: r.total, dv: EJECTION_DV };
    if (!ok) return post(actor, L("chat.ejectionFail", data), [r], !h.noticed);
    await setIntrusion(actor, { noticed: true });
    const chip = optionsOf(actor, port).find((i) => isShard(i.name));
    const key = port.getFlag(MODULE_ID, "neuroport")?.taped ? "chat.ejectionTaped" : chip ? "chat.ejection" : "chat.ejectionEmpty";
    return post(actor, L(key, { ...data, chip: esc(chip?.name ?? "") }), [r], false);
  },

  /** GM: the Netrunner leaves. */
  async jackOut(actor) {
    const h = actor.getFlag(MODULE_ID, "intrusion");
    await actor.unsetFlag(MODULE_ID, "intrusion");
    await post(actor, L("chat.jackOut", { name: esc(actor.name) }), [], !h?.noticed);
  },

  /** Player: WILL + Concentration against the Netrunner's Interface, 1 Action. A win locks them out for an hour. */
  async eject(actor) {
    const h = actor.getFlag(MODULE_ID, "intrusion");
    if (!h) return;
    const me = await rollPlus(statOf(actor, "will") + skillOf(actor, "Concentration")), them = await rollPlus(h.iface);
    const ok = beats(me.total, them.total), name = esc(actor.name);
    if (ok) await actor.update({ [`flags.${MODULE_ID}.-=intrusion`]: null, [`flags.${MODULE_ID}.netLock`]: { time: game.time.worldTime } });
    await post(actor, L(ok ? "chat.out" : "chat.still", { name, me: me.total, them: them.total }), [me, them], false);
  }
};

export function activateNeuroport(sheet, root) {
  for (const chip of root.querySelectorAll("[data-lab-net-chip]")) {
    chip.addEventListener("click", (event) => { event.preventDefault(); sheet.activateTab("cyberware"); });
  }
  for (const button of root.querySelectorAll("[data-lab-net]")) {
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();
      button.disabled = true;
      try {
        await ACTIONS[button.dataset.labNet](sheet.actor);
      } finally {
        button.disabled = false;
      }
    });
  }
}

/* ---------------------------------------------------------------- Time passing */

/** Countdowns move with the clock and combat rounds: redraw open sheets; the active GM drops what ran out. */
const onTime = foundry.utils.debounce(async () => {
  for (const app of foundry.applications.instances.values()) {
    const actor = app.actor;
    if (!actor || !app.element?.querySelector(".cprlab-sheet")) continue;
    const offline = actor.getFlag(MODULE_ID, "offline"), lock = actor.getFlag(MODULE_ID, "netLock");
    if (!offline && !lock) continue;
    if (game.users.activeGM?.isSelf) {
      const t = now(), gone = Object.entries(offline ?? {}).filter(([, start]) => !offlineRounds(start, t)).map(([id]) => `flags.${MODULE_ID}.offline.-=${id}`);
      const change = Object.fromEntries(gone.map((k) => [k, null]));
      if (lock && !lockoutMinutes(lock.time, t)) change[`flags.${MODULE_ID}.-=netLock`] = null;
      if (Object.keys(change).length) { await actor.update(change); continue; }
    }
    app.render(false);
  }
}, 200);
Hooks.on("updateWorldTime", () => onTime());
Hooks.on("updateCombat", (_combat, change) => { if ("round" in change) onTime(); });
