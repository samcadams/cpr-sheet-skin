// Live check for the Ruleset setting, the 2077 theme, SP shown twice and the Chrome actions (T382).
// Run as a GM in the test world: fpw eval gm -f tests/live/ruleset.live.js
// Uses (and leaves) the actor "<prefix>T382 Chrome"; deletes its Combat and restores every setting it changes.
const MODULE_ID = "cpr-sheet-skin";
const prefix = game.user.name.replace(/^ClaudeGM(\d+)$/, "Claude$1 ");
const results = [];
const check = (name, ok, detail = "") => results.push(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const api = game.modules.get(MODULE_ID).api;
const get = (key) => game.settings.get(MODULE_ID, key);
const set = (key, value) => game.settings.set(MODULE_ID, key, value);
const saved = { ruleset: get("ruleset"), prefs: get("prefs") };
const viewed = game.combat;
let combat;
let sheet;

try {
  // The setting sits above the module's menu buttons.
  const config = new SettingsConfig();
  await config._render(true);
  const row = config.element[0].querySelector(`[name="${MODULE_ID}.ruleset"]`)?.closest(".form-group");
  const menu = config.element[0].querySelector(`[data-key="${MODULE_ID}.sheetOptions"]`)?.closest(".form-group");
  check("Ruleset first in the module's settings", !!row && row.nextElementSibling === menu, row?.nextElementSibling?.outerHTML?.slice(0, 120));
  await config.close();

  // 2077 has one theme and leaves the 2045 choice alone.
  await set("ruleset", "2045");
  await api.setPref("theme", "gold");
  check("2045 themes", api.choices("theme").map((c) => c.value).join() === "hq,gold" && api.getPrefs().theme === "gold");
  await set("ruleset", "2077");
  await api.setPref("scale", api.getPrefs().scale === "115" ? "100" : "115");
  check("2077 theme", api.choices("theme").map((c) => c.value).join() === "edge" && api.getPrefs().theme === "edge");
  await set("ruleset", "2045");
  check("2045 theme kept", api.getPrefs().theme === "gold", api.getPrefs().theme);

  const name = `${prefix}T382 Chrome`;
  let actor = game.actors.getName(name);
  if (!actor) {
    actor = await Actor.create({ name, type: "character", flags: { core: { sheetClass: `${MODULE_ID}.CPRLabSheet` } } });
    await actor.createEmbeddedDocuments("Item", [
      { name: `${prefix}T382 Vest`, type: "armor", system: { isBodyLocation: true, bodyLocation: { sp: 11 }, equipped: "carried" } },
      ...["Berserk Implant", "David's Experimental Sandevistan", "Mantis Blade", "Chipware Socket"]
        .map((n) => ({ name: n, type: "cyberware" })),
      { name: "Berserk Implant (spare)", type: "cyberware" }
    ]);
    await actor.items.getName(`${prefix}T382 Vest`).update({ "system.equipped": "equipped" });
  }
  const item = (n) => actor.items.getName(n);
  // The system reads "installed" off the actor's list.
  await actor.update({ "system.installedItems.list": actor.itemTypes.cyberware.filter((i) => !i.name.includes("spare")).map((i) => i.id) });
  await item("Berserk Implant").unsetFlag(MODULE_ID, "chrome");
  await item("Mantis Blade").unsetFlag(MODULE_ID, "chrome");
  await actor.deleteEmbeddedDocuments("ActiveEffect", actor.effects.filter((e) => e.getFlag(MODULE_ID, "berserk")).map((e) => e.id));
  await actor.update({ "system.derivedStats.hp": { value: 1, max: 40 }, "system.derivedStats.humanity.value": 30 });
  sheet = actor.sheet;
  const $$ = (css) => [...sheet.element[0].querySelectorAll(css)];
  const button = (n) => $$(".cprlab-chrome-row").find((r) => r.querySelector(".cprlab-chrome-name").textContent === n)?.querySelector("button");
  const click = async (n) => { button(n).click(); await wait(1200); };

  await sheet._render(true);
  check("2045: no chrome, one SP", !$$(".cprlab-chrome").length && !$$(".cprlab-sp-half").length);
  await set("ruleset", "2077");
  await wait(800);
  check("2077: theme class", sheet.element[0].classList.contains("cprskin-theme-edge") && !$$(".cprlab-theme-switch").length, sheet.element[0].className);
  const shown = $$(".cprlab-chrome-name").map((a) => a.textContent).join();
  check("2077: only installed chrome", shown === "Berserk Implant,David's Experimental Sandevistan,Mantis Blade", shown);
  check("2077: half SP of 11 is 6", $$(".cprlab-sp-half").some((b) => b.textContent === "6"), $$(".cprlab-sp-half").map((b) => b.textContent).join());

  // Pop-up weapon.
  await click("Mantis Blade");
  check("Mantis Blade drawn", item("Mantis Blade").getFlag(MODULE_ID, "chrome")?.out === true);
  await click("Mantis Blade");
  check("Mantis Blade stowed", item("Mantis Blade").getFlag(MODULE_ID, "chrome")?.out === false);

  // Berserk outside combat: no wound penalty, then the hour's wait.
  const effects = () => actor.effects.filter((e) => e.getFlag(MODULE_ID, "berserk"));
  check("wounded before Berserk", actor.getWoundStateMods() < 0, actor.getWoundStateMods());
  await click("Berserk Implant");
  check("sheet still renders with Berserk on", sheet._state === Application.RENDER_STATES.RENDERED, sheet._state);
  check("Berserk effect on", effects().length === 1 && actor.getWoundStateMods() === 0, `${effects().length} ${actor.getWoundStateMods()}`);
  await click("Berserk Implant");
  check("Berserk ended", !effects().length && actor.getWoundStateMods() < 0);
  check("Berserk cooling", button("Berserk Implant")?.dataset.labChrome === "berserkReset", button("Berserk Implant")?.dataset.labChrome);
  await click("Berserk Implant");
  check("Berserk reset", button("Berserk Implant")?.dataset.labChrome === "berserk");

  // In a Combat: Berserk runs out by Round, the Sandevistan jumps the queue without moving the Turn.
  combat = await Combat.create({ scene: null, active: false });
  await combat.createEmbeddedDocuments("Combatant", [
    { actorId: actor.id, name: actor.name, initiative: 5 },
    { name: `${prefix}T382 Other`, initiative: 17 }
  ]);
  ui.combat.initialize({ combat, render: false });
  await combat.startCombat();
  check("test Combat in view", game.combat === combat);
  await click("Berserk Implant");
  check("Berserk counts Rounds", item("Berserk Implant").getFlag(MODULE_ID, "chrome")?.combat === combat.id);
  // Another GM may be the active one, with an older copy of the module: this client takes the job for the check.
  Object.defineProperty(game.users, "activeGM", { get: () => game.user, configurable: true });
  await combat.update({ round: 21 }, { advanceTime: 0 });
  await wait(2500);
  delete game.users.activeGM;
  check("Berserk gone after 20 Rounds", !effects().length, effects().length);

  const sandevistan = async () => {
    button("David's Experimental Sandevistan").click();
    await wait(800);
    const from = actor.system.derivedStats.humanity.value;
    document.querySelector("dialog button[data-action=yes]").click();
    for (let i = 0; i < 60 && actor.system.derivedStats.humanity.value === from; i++) await wait(250); // the dice animation
    await wait(1500);
  };
  const turnOf = combat.combatant?.id;
  const before = actor.system.derivedStats.hp.value;
  await sandevistan();
  let hum = actor.system.derivedStats.humanity.value;
  check("Sandevistan costs 2d6 Humanity", hum <= 28 && hum >= 18, hum);
  check("Sandevistan: EMP follows, HP kept", actor.system.stats.emp.value === Math.floor(hum / 10) && actor.system.derivedStats.hp.value === before, `${actor.system.stats.emp.value} ${actor.system.derivedStats.hp.value}`);
  check("Sandevistan: top of the queue", combat.turns[0].actor === actor, combat.turns.map((c) => `${c.name} ${c.initiative}`).join());
  check("Sandevistan: same combatant's Turn", combat.combatant?.id === turnOf, combat.combatant?.name);
  await actor.update({ "system.derivedStats.humanity.value": -1, "system.derivedStats.hp.value": 30 });
  await wait(500);
  await sandevistan();
  hum = actor.system.derivedStats.humanity.value;
  check("negative Humanity: HP too", hum <= -3 && 30 - actor.system.derivedStats.hp.value === -1 - hum, `${hum} ${actor.system.derivedStats.hp.value}`);
} catch (err) {
  check("no exception", false, `${err.message}\n${err.stack}`);
} finally {
  await sheet?.close();
  await combat?.delete();
  if (viewed) ui.combat.initialize({ combat: viewed });
  await set("ruleset", saved.ruleset);
  await set("prefs", saved.prefs);
}
return results;
