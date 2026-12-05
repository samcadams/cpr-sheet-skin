// Live check for the 2077 Cyber tab: the Neuroport network, its readout and the hacked view (T385).
// Run as a GM in the test world: fpw eval gm -f tests/live/neuroport.live.js
// Uses (and leaves) "<prefix>T385 Neuroport", a copy of Hardpoint (Neuroport with Berserk, Cyberarm with Mantis Blade).
// Sets the intrusion flags directly (the GM's jack-in and turn buttons open dialogs); restores the Ruleset setting.
const MODULE_ID = "cpr-sheet-skin";
const prefix = game.user.name.replace(/^ClaudeGM(\d+)$/, "Claude$1 ");
const results = [];
const check = (name, ok, detail = "") => results.push(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const saved = { ruleset: game.settings.get(MODULE_ID, "ruleset"), prefs: game.settings.get(MODULE_ID, "prefs") };
const api = game.modules.get(MODULE_ID).api;
let sheet;

try {
  await game.settings.set(MODULE_ID, "ruleset", "2077");
  await api.setPref("cyberView", "body");
  await api.setPref("effectsBar", "on");
  const name = `${prefix}T385 Neuroport`;
  let actor = game.actors.getName(name);
  if (!actor) {
    const src = game.actors.getName("Hardpoint");
    actor = await Actor.create({ ...src.toObject(), _id: undefined, name, folder: null, ownership: { default: 0 } });
  }
  await actor.update({ [`flags.${MODULE_ID}.-=intrusion`]: null, [`flags.${MODULE_ID}.-=offline`]: null, [`flags.${MODULE_ID}.-=netLock`]: null });
  const port = actor.itemTypes.cyberware.find((i) => /neuroport/i.test(i.name));
  const arm = actor.itemTypes.cyberware.find((i) => i.name === "Cyberarm");
  const blade = actor.itemTypes.cyberware.find((i) => i.name === "Mantis Blade");
  await port.unsetFlag(MODULE_ID, "neuroport");

  sheet = actor.sheet;
  await sheet._render(true);
  sheet.activateTab("cyberware");
  await wait(400);
  let el = sheet.element[0];
  const q = (s) => el.querySelector(s);
  const read = () => q(`[data-cb-read="${port.id}"]`);
  check("2077 shows the network, not the body", !!q(".cprlab-cn-stage") && !q(".cprlab-cb-stage"));
  check("view switch reads Network and List, no Rows/Tiles", [...q(".cprlab-cyber-toolbar").querySelectorAll('[data-lab-pref]')].map((p) => p.textContent.trim()).join() === "Network,List");
  check("Neuroport is the hub, Berserk in a socket", q(`.cn-hub-t[data-cb-id="${port.id}"]`) && !!q(`.cn-hub .cn-sock[data-cb-id="${actor.itemTypes.cyberware.find((i) => /berserk/i.test(i.name)).id}"]`));
  check("five Neuralware sockets", q(".cn-hub .cn-socks.five")?.children.length === 5);
  check("Mantis Blade spans two of the arm's four sockets", q(`.cn-sock[data-cb-id="${blade.id}"]`)?.style.gridColumn.includes("span 2") && q(`.cn-sock[data-cb-id="${blade.id}"]`).parentElement.children.length === 3);
  check("a wire per system, the arm lit", sheet.element[0].querySelectorAll(".cprlab-cn-wires g").length === q(".cprlab-cn-stage").querySelectorAll("[data-cn-node]").length && !!q(`.cprlab-cn-wires g[data-cn-ids~="${arm.id}"] .pulse`));
  check("empty placeholder systems are idle, not missing", q('[data-cn-state="idle"]') !== null);
  check("no Self-ICE: no gates, straight to the holophone", !q(".cn-gate") && !!q(".cn-nogate") && !!q(".cn-cn"));
  check("two shard slots, empty", q(".cn-socks.shards").querySelectorAll(".cn-sock.free").length === 2);
  check("readout: built in and getting in", read().querySelectorAll(".np-built li").length === 5 && /WILL \+ Concentration \(\+10\)/.test(read().textContent));
  check("GM jack-in button", !!read().querySelector('[data-lab-net="jackIn"]'));
  check("no strip while nobody's in", !q(".cprlab-intrusion"));
  // Hover the arm: its readout shows and its wire lights up.
  q(`.cn-part-h[data-cb-id="${arm.id}"]`).dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
  check("hover shows the readout and lights the wire", !q(`[data-cb-read="${arm.id}"]`).hidden && q(`.cprlab-cn-wires g[data-cn-ids~="${arm.id}"]`).classList.contains("hot"));
  q(".cprlab-cn-stage").dispatchEvent(new MouseEvent("mouseleave"));

  // Tape over the slots from the hub.
  q('.cn-hub [data-lab-net="tape"]').click();
  await wait(700);
  el = sheet.element[0];
  check("tape sets the flag and stripes the slots", port.getFlag(MODULE_ID, "neuroport")?.taped === true && !!el.querySelector(".cn-socks.shards.taped"));

  // Jacked in, not noticed: the GM sees it, marked unnoticed, with no eject button.
  await actor.setFlag(MODULE_ID, "intrusion", { iface: 6, at: 0, noticed: false });
  await wait(700);
  el = sheet.element[0];
  check("GM sees an unnoticed intrusion", !!el.querySelector(".cprlab-intrusion .unseen") && !el.querySelector(".cprlab-eject"));
  check("hub red with the intruder, no Self-ICE", el.querySelector(".cn-hub")?.classList.contains("bad") && !!el.querySelector(".cn-hub .cn-who") && !!el.querySelector(".cn-air.bad"));
  check("readout shows the Neuroport by default", el.querySelector(`[data-cb-read="${port.id}"]`)?.hidden === false);
  check("chip in the Active bar", [...el.querySelectorAll("[data-lab-net-chip]")].some((c) => /jacked in/i.test(c.textContent)));
  check("GM turn and jack-out buttons", !!el.querySelector('[data-lab-net="turn"]') && !!el.querySelector('[data-lab-net="jackOut"]'));

  // Malfunction on the arm, noticed: the arm and the Mantis Blade go down, the dock follows.
  await actor.update({ [`flags.${MODULE_ID}.intrusion.noticed`]: true, [`flags.${MODULE_ID}.offline.${arm.id}`]: { time: game.time.worldTime, combat: null, round: 0 } });
  await wait(700);
  el = sheet.element[0];
  check("eject button with WILL + Concentration", /\+10/.test(el.querySelector(".cprlab-eject")?.textContent ?? ""), el.querySelector(".cprlab-eject")?.textContent);
  check("arm node, wire and blade socket red", el.querySelector(".cn-node.bad .cn-part.bad .cprlab-off-tag") && !!el.querySelector(`.cn-sock.bad[data-cb-id="${blade.id}"]`) && !!el.querySelector(`.cprlab-cn-wires g[data-cn-ids~="${arm.id}"] .w.bad`));
  const chromeRow = el.querySelector(`.cprlab-chrome-row[data-item-id="${blade.id}"]`);
  check("dock chrome row off with a disabled button", chromeRow?.classList.contains("off") && chromeRow.querySelector("button")?.disabled, chromeRow?.outerHTML.slice(0, 200));
  const weapon = el.querySelector(`.cprlab-dock-weapon[data-item-id="${blade.id}"]`);
  check("dock weapon off (if equipped)", !weapon || weapon.classList.contains("off"));
  check("offline chip with 20 rd", [...el.querySelectorAll("[data-lab-net-chip]")].some((c) => /Cyberarm offline, 20 rd/.test(c.textContent)));
  check("strip names the arm", /Cyberarm is down for 20 Rounds/.test(el.querySelector(".cprlab-intrusion .w")?.textContent ?? ""));

  // Time passes: 10 rounds' worth of clock.
  await game.time.advance(30);
  await wait(900);
  el = sheet.element[0];
  check("countdown follows the clock", [...el.querySelectorAll("[data-lab-net-chip]")].some((c) => /10 rd/.test(c.textContent)));

  // Throw them out (dice are random: try until it works, at most 15 times).
  let tries = 0;
  while (actor.getFlag(MODULE_ID, "intrusion") && tries++ < 15) {
    sheet.element[0].querySelector(".cprlab-eject")?.click();
    await wait(1200);
  }
  el = sheet.element[0];
  check("eject clears the intrusion and locks them out", !actor.getFlag(MODULE_ID, "intrusion") && !!actor.getFlag(MODULE_ID, "netLock") && !el.querySelector(".cprlab-intrusion"), `tries ${tries}`);
  check("lockout chip", [...el.querySelectorAll("[data-lab-net-chip]")].some((c) => /locked out, 60 min/.test(c.textContent)));

  // Malfunction runs out on the clock; the active GM drops the flag.
  await game.time.advance(40);
  await wait(1500);
  check("offline entry dropped after 20 rounds", !Object.keys(actor.getFlag(MODULE_ID, "offline") ?? {}).length, JSON.stringify(actor.getFlag(MODULE_ID, "offline")));

  // A Self-ICE adds a Passwall gate; the Netrunner at it shows there, the hub stays clear until they're through.
  const ice = await actor.createEmbeddedDocuments("Item", [{ name: "Self-ICE", type: "cyberware", system: { type: "neuralWare", isInstalled: true, size: 1 } }]);
  await port.update({ "system.installedItems.list": [...port.system.installedItems.list, ice[0].id], "system.installedItems.usedSlots": port.system.installedItems.usedSlots + 1 });
  await ice[0].update({ "system.installedIn": [port.id] });
  await actor.setFlag(MODULE_ID, "intrusion", { iface: 6, at: 0, noticed: true });
  await wait(900);
  el = sheet.element[0];
  check("one gate at DV 6, the Netrunner at it", el.querySelectorAll(".cn-gate").length === 1 && el.querySelector(".cn-gate.here") && /DV 6/.test(el.querySelector(".cn-gate").textContent));
  check("hub not red before they're through", !el.querySelector(".cn-hub").classList.contains("bad"));
  check("Self-ICE in a socket", !!el.querySelector(`.cn-hub .cn-sock[data-cb-id="${ice[0].id}"]`));
  await actor.setFlag(MODULE_ID, "intrusion", { iface: 6, at: 1, noticed: true });
  await wait(900);
  el = sheet.element[0];
  check("through: gate breached, hub red", el.querySelector(".cn-gate.done") && el.querySelector(".cn-hub").classList.contains("bad"));
  await actor.unsetFlag(MODULE_ID, "intrusion");
  await port.update({ "system.installedItems.list": port.system.installedItems.list.filter((id) => id !== ice[0].id), "system.installedItems.usedSlots": port.system.installedItems.usedSlots - 1 });
  await ice[0].delete();

  // 2045 keeps the body.
  await game.settings.set(MODULE_ID, "ruleset", "2045");
  await wait(900);
  el = sheet.element[0];
  check("2045: the body view, Body pill", !!el.querySelector(".cprlab-cb-stage") && !el.querySelector(".cprlab-cn-stage") && /Body/.test(el.querySelector('[data-lab-value="body"]')?.textContent ?? ""));
} catch (err) {
  check("no exception", false, err.stack);
} finally {
  await sheet?.close();
  await game.settings.set(MODULE_ID, "ruleset", saved.ruleset);
  await game.settings.set(MODULE_ID, "prefs", saved.prefs);
}
return results;
