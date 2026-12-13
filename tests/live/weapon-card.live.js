// Live check for the Fight tab's range picker and magazine in shots (T383).
// Run as a GM: fpw eval gm -f tests/live/weapon-card.live.js
// Makes the actor "<prefix>T383 Guns" (removed again in world 77, left elsewhere). Outside world 77 it also runs both
// rulesets; in 77 it leaves the world's ruleset alone. The 3-round check runs where cpr-2070s is on.
const MODULE_ID = "cpr-sheet-skin";
const SYS = "cyberpunk-red-core";
const prefix = game.user.name.replace(/^ClaudeGM(\d+)$/, "Claude$1 ");
const results = [];
const check = (name, ok, detail = "") => results.push(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const api = game.modules.get(MODULE_ID).api;
const savedRanges = api.getUI().ranges;
const savedRuleset = game.settings.get(MODULE_ID, "ruleset");
const guns = game.modules.get("cpr-2070s")?.active;
const name = `${prefix}T383 Guns`;
let actor;
let sheet;

const weapon = (itemName, system, flags = {}) => ({
  name: itemName, type: "weapon", flags,
  system: { equipped: "equipped", isRanged: true, ...system }
});

try {
  actor = game.actors.getName(name)
    ?? await Actor.create({ name, type: "character", flags: { core: { sheetClass: `${MODULE_ID}.CPRLabSheet` } } });
  await actor.deleteEmbeddedDocuments("Item", actor.itemTypes.weapon.map((w) => w.id));
  const [rifle, pistol, power] = await actor.createEmbeddedDocuments("Item", [
    weapon(`${prefix}T383 Rifle`, { weaponType: "assaultRifle", weaponSkill: "Shoulder Arms", dvTable: "DV Assault Rifle",
      magazine: { value: 17, max: 25 }, fireModes: { autoFire: 4, suppressiveFire: true } }),
    weapon(`${prefix}T383 Pistol`, { weaponType: "heavyPistol", weaponSkill: "Handgun", dvTable: "DV Pistol", magazine: { value: 7, max: 9 } }),
    weapon(`${prefix}T383 Power`, { weaponType: "assaultRifle", weaponSkill: "Shoulder Arms", dvTable: "DV Assault Rifle",
      magazine: { value: 17, max: 24 } }, { "cpr-2070s": { gun: { type: "power", rounds: 3, short: "4d6" } } })
  ]);
  await api.setUI("ranges", {});
  sheet = actor.sheet;
  await sheet.render({ force: true });
  sheet.activateTab?.("fight");

  const card = (item) => sheet.element.querySelector(`.cprlab-fweapon[data-item-id="${item.id}"]`);
  const bands = (item) => [...card(item).querySelectorAll(".cprlab-frange button")];
  const dvs = (item) => bands(item).map((b) => b.querySelector("b").textContent).join();
  const shots = (item) => [...card(item).querySelectorAll(".cprlab-fmag-shot")];
  const full = (item) => shots(item).map((s) => s.querySelectorAll("i.full").length).join();
  const rerender = async () => { await sheet.render({ force: true }); await wait(200); };

  const rulesets = game.world.id === "77" ? [savedRuleset] : ["2045", "2077"];
  for (const ruleset of rulesets) {
    if (ruleset !== game.settings.get(MODULE_ID, "ruleset")) await game.settings.set(MODULE_ID, "ruleset", ruleset);
    await rerender();
    check(`${ruleset}: rifle bands`, dvs(rifle) === "17,16,15,13,15,20,25,30", dvs(rifle));
    check(`${ruleset}: pistol out of range`, dvs(pistol) === "13,15,20,25,30,30,–,–" && bands(pistol).filter((b) => b.disabled).length === 2, dvs(pistol));
    check(`${ruleset}: rifle magazine`, shots(rifle).length === 25 && full(rifle).split(",").filter((n) => n === "1").length === 17
      && shots(rifle)[0].classList.contains("next"), full(rifle));
    check(`${ruleset}: count`, card(rifle).querySelector(".cprlab-fmag-count").textContent.trim() === "17/25");
    check(`${ruleset}: strip is laid out`, getComputedStyle(card(rifle).querySelector(".cprlab-frange")).display === "grid"
      && bands(rifle)[0].getBoundingClientRect().width < card(rifle).getBoundingClientRect().width / 6);
  }

  // Pick, keep across a render, clear.
  bands(rifle)[3].click();
  await wait(300);
  check("pick: pressed", bands(rifle)[3].getAttribute("aria-pressed") === "true" && bands(rifle).filter((b) => b.ariaPressed === "true").length === 1);
  check("pick: stored", api.getUI().ranges?.[rifle.id] === 3, JSON.stringify(api.getUI().ranges));
  await rerender();
  check("pick: survives a render", bands(rifle)[3].getAttribute("aria-pressed") === "true");
  bands(rifle)[3].click();
  await wait(300);
  check("pick: second click clears", !bands(rifle).some((b) => b.ariaPressed === "true") && api.getUI().ranges?.[rifle.id] === undefined);
  bands(pistol)[7].click();
  await wait(300);
  check("out of range can't be picked", api.getUI().ranges?.[pistol.id] === undefined);

  // Autofire: the Autofire table and bursts of 10.
  await actor.setFlag(SYS, `firetype-${rifle.id}`, "autofire");
  await rerender();
  check("autofire bands", dvs(rifle) === "22,20,17,20,25,–,–,–", dvs(rifle));
  check("autofire bursts", full(rifle) === "10,7,0" && shots(rifle)[1].classList.contains("part"), full(rifle));
  check("autofire tooltip", card(rifle).querySelector(".cprlab-fmag").dataset.tooltip === "Bursts left: 1 (10 rounds each).");
  await actor.unsetFlag(SYS, `firetype-${rifle.id}`);

  // 2070s guns: rounds per shot from cpr-2070s, only while it is on.
  await rerender();
  const pill = [...card(power).querySelectorAll(".cprlab-fcard-stats .text-pill")].some((p) => p.textContent === "3 per shot");
  if (guns) {
    check("2070s: 3-round shots", full(power) === "3,3,3,3,3,2,0,0" && shots(power)[5].classList.contains("part"), full(power));
    check("2070s: pill", pill);
    check("2070s: tooltip", card(power).querySelector(".cprlab-fmag").dataset.tooltip
      === "Shots left: 6 (3 rounds each). The last one is short: 4d6 damage.", card(power).querySelector(".cprlab-fmag").dataset.tooltip);
  } else {
    check("cpr-2070s off: 1 round a shot", shots(power).length === 24 && !pill, `${shots(power).length} ${pill}`);
  }
} catch (err) {
  check("no exception", false, `${err.message}\n${err.stack}`);
} finally {
  await sheet?.close();
  await api.setUI("ranges", savedRanges ?? {});
  if (game.settings.get(MODULE_ID, "ruleset") !== savedRuleset) await game.settings.set(MODULE_ID, "ruleset", savedRuleset);
  if (game.world.id === "77") await actor?.delete();
}
return results;
