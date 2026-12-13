// Live check for the Humanity display: the header's bar, the Life tab's steps and incident dice, in both rulesets (T384).
// Run as a GM in the test world: fpw eval gm -f tests/live/humanity.live.js
// Uses (and leaves) the actor "<prefix>T384 Humanity"; restores every setting it changes.
const MODULE_ID = "cpr-sheet-skin";
const prefix = game.user.name.replace(/^ClaudeGM(\d+)$/, "Claude$1 ");
const results = [];
const check = (name, ok, detail = "") => results.push(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// A roll card can take seconds with dice animations: wait for the chat message count to reach n.
const messages = async (n) => { for (let i = 0; i < 60 && game.messages.size < n; i++) await wait(250); await wait(400); };
const get = (key) => game.settings.get(MODULE_ID, key);
const set = (key, value) => game.settings.set(MODULE_ID, key, value);
const saved = Object.fromEntries(["ruleset", "humanityStrip", "humanityLabels", "humanityIncidents"].map((key) => [key, get(key)]));
let sheet;

try {
  await set("humanityStrip", true);
  await set("humanityLabels", {});
  const name = `${prefix}T384 Humanity`;
  const actor = game.actors.getName(name)
    ?? await Actor.create({ name, type: "character", flags: { core: { sheetClass: `${MODULE_ID}.CPRLabSheet` } } });
  await actor.update({ "system.stats.emp": { value: 2, max: 5 }, "system.derivedStats.humanity": { value: 22, max: 38 } });
  sheet = actor.sheet;
  const $$ = (css) => [...sheet.element.querySelectorAll(css)];
  const widths = (css) => $$(css).map((e) => parseInt(e.style.width, 10)).join();
  const steps = () => $$(".cprlab-humanity-steps li");
  const now = () => steps().findIndex((li) => li.classList.contains("now"));
  const humanity = async (value) => { await actor.update({ "system.derivedStats.humanity.value": value }); await wait(600); };

  for (const ruleset of ["2045", "2077"]) {
    await set("ruleset", ruleset);
    await humanity(22);
    await sheet.render({ force: true });
    check(`${ruleset}: header blocks`, widths(".cprlab-bar.steps span > div") === "100,100,20,0,0", widths(".cprlab-bar.steps span > div"));
    check(`${ruleset}: header cut`, widths(".cprlab-bar.steps span > i") === "20,100", widths(".cprlab-bar.steps span > i"));
    check(`${ruleset}: Life steps`, steps().length === 5 && now() === 2, `${steps().length} ${now()}`);
    const text = steps().map((li) => li.innerText.replace(/\s+/g, " ").trim());
    check(`${ruleset}: step text`, /^20 to 29 EMP 2 Mild/.test(text[2]) && /^40 to 50 EMP 4 or 5 Above your max of 38/.test(text[4]), text.join(" | "));
    await humanity(19);
    check(`${ruleset}: follows Humanity`, now() === 1, now());
  }

  await set("humanityLabels", { danger: "Claude T384 label" });
  await wait(600);
  check("custom state label", steps()[1].innerText.includes("Claude T384 label"), steps()[1].innerText);
  await set("humanityStrip", false);
  await wait(600);
  check("labels off", !steps()[1].querySelector("small") && !!steps()[4].querySelector("small"));
  await set("humanityStrip", true);
  await humanity(-4);
  check("negative: no step, state in the heading", now() === -1 && !!$$(".cprlab-humanity h3 strong")[0]?.textContent, now());

  // Incident dice (setting humanityIncidents, off by default).
  check("incidents off by default", game.settings.settings.get(`${MODULE_ID}.humanityIncidents`).default === false && !$$("[data-lab-incident]").length);
  await set("humanityIncidents", true);
  await humanity(22);
  const incidents = $$("[data-lab-incident]");
  check("incidents: 3 loss + 3 gain", incidents.map((a) => `${a.dataset.labIncident}:${a.dataset.formula}`).join() === "loss:1d6,loss:2d6,loss:3d6,gain:1d6,gain:2d6,gain:3d6",
    incidents.map((a) => a.dataset.formula).join());
  const before = game.messages.size;
  $$('[data-lab-incident="loss"][data-formula="2d6"]')[0].click();
  await messages(before + 1);
  const lost = actor.system.derivedStats.humanity.value;
  check("loss 2d6 lowers Humanity by 2-12", lost <= 20 && lost >= 10, lost);
  check("loss moves EMP", actor.system.stats.emp.value === Math.floor(lost / 10), actor.system.stats.emp.value);
  check("loss posts a roll card", game.messages.size === before + 1 && game.messages.contents.at(-1).content.includes(`22 → ${lost}/38`),
    game.messages.contents.at(-1)?.content.slice(0, 200));
  await humanity(35);
  $$('[data-lab-incident="gain"][data-formula="3d6"]')[0].click();
  await messages(before + 2);
  check("gain 3d6 stops at max", actor.system.derivedStats.humanity.value === 38, actor.system.derivedStats.humanity.value);
  await set("ruleset", "2045");
  await wait(600);
  check("incidents in 2045 too", $$("[data-lab-incident]").length === 6);
} catch (err) {
  check("no exception", false, `${err.message}\n${err.stack}`);
} finally {
  await sheet?.close();
  for (const [key, value] of Object.entries(saved)) await set(key, value);
}
return results;
