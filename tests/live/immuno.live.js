// Live check for the Immunoblockers box on the Life tab and the hatched borrowed Humanity (T395).
// Run as a GM in world 77 (cpr-2070s on): fpw eval gm --max 0 -f tests/live/immuno.live.js
// Makes "<prefix>T395 Immuno" and removes it and its chat messages at the end; restores the ruleset setting.
const MODULE_ID = "cpr-sheet-skin", M = "cpr-2070s";
const prefix = game.user.name.replace(/^ClaudeGM(\d+)$/, "Claude$1 ");
const results = [];
const check = (name, ok, detail = "") => results.push(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, tries = 40) => { for (let i = 0; i < tries; i++) { const v = fn(); if (v) return v; await wait(150); } return null; };
const made = [], hook = Hooks.on("createChatMessage", (m) => made.push(m));
const savedRuleset = game.settings.get(MODULE_ID, "ruleset");
let actor, sheet;

try {
  check("cpr-2070s api", !!game.modules.get(M)?.api?.immuno);
  await game.settings.set(MODULE_ID, "ruleset", "2077");
  const drug = game.items.find((i) => /^immunoblockers$/i.test(i.name) && i.folder)?.toObject();
  actor = await Actor.create({ name: `${prefix}T395 Immuno`, type: "character", flags: { core: { sheetClass: `${MODULE_ID}.CPRLabSheet` } } });
  await actor.update({ "system.stats.emp": { value: 2, max: 5 }, "system.derivedStats.humanity": { value: 22, max: 38 } });
  delete drug._id;
  drug.system.amount = 3;
  const [ib] = await actor.createEmbeddedDocuments("Item", [drug]);
  ib._confirmSnort = async () => true;
  const state = () => foundry.utils.getProperty(actor, `flags.${M}.immuno`) ?? null;
  const setState = async (patch) => { await actor.update({ [`flags.${M}.immuno`]: { ...state(), ...patch } }); await wait(500); };

  sheet = actor.sheet;
  await sheet.render({ force: true });
  sheet.activateTab("lifepath");
  const $ = (css) => sheet.element.querySelector(css);
  const $$ = (css) => [...sheet.element.querySelectorAll(css)];
  const box = () => $(".cprlab-immuno");
  const text = () => box()?.querySelector("p")?.textContent.trim() ?? "";
  const widths = (css) => $$(css).map((e) => parseInt(e.style.width, 10)).join();

  check("box shows with the drug", !!box() && box().querySelector("h4 small").textContent === "3 left", box()?.innerText);
  check("nothing in the system", /^Nothing in your system/.test(text()) && text().includes("max of 38"), text());
  check("no wear-off button yet", !$('[data-lab-immuno="wearOff"]'));
  check("no hatching yet", !$$(".cprlab-bar div.borrowed").length);

  // Inject: the drug item's snort, replaced by cpr-2070s (2d6, capped at max).
  let k = made.length;
  $('[data-lab-immuno="inject"]').click();
  await until(() => state() && made.length > k);
  await wait(600);
  const gain = state()?.gain ?? 0, hum = actor.system.derivedStats.humanity.value;
  check("inject: dose taken", ib.system.amount === 2 && gain >= 2 && hum === 22 + gain, `${ib.system.amount} ${gain} ${hum}`);
  check("inject: borrowed text", text() === `${gain} of your ${hum} Humanity is borrowed. It runs out in 30 days.`, text());
  check("inject: 2 left", box().querySelector("h4 small").textContent === "2 left");
  check("inject: wear-off button", !!$('[data-lab-immuno="wearOff"]'));
  // Header and Life tab: the hatched part spans the whole fill, the solid part stops before the borrowed points.
  const fill = widths(".cprlab-bar.steps span > div.borrowed"), solid = widths(".cprlab-bar.steps span > div:not(.borrowed)");
  check("header: solid is the old 22", solid === "100,100,20,0,0", solid);
  check("header: hatched up to the new value", $$(".cprlab-bar.steps span > div.borrowed").length >= 1 && $$(".cprlab-bar.steps span > div.borrowed").at(-1).style.width === `${((hum % 10) || 10) * 10}%`, fill);
  check("Life steps hatched too", $$(".cprlab-humanity-steps .cprlab-bar div.borrowed").length === $$(".cprlab-bar.steps span > div.borrowed").length);
  check("header tooltip names the hatching", /borrowed/.test($(".cprlab-bar.steps").dataset.tooltip), $(".cprlab-bar.steps").dataset.tooltip);

  await setState({ until: game.time.worldTime + 3600 });
  check("last day", /runs out within a day\.$/.test(text()), text());
  await setState({ until: game.time.worldTime - 1, told: true });
  check("month up", /the month is up/.test(text()), text());
  await setState({ until: game.time.worldTime + 30 * 86400, told: false });

  // "They wear off now" calls cpr-2070s's wearOff (its roll dialog is cpr-2070s's own test).
  const api = game.modules.get(M).api.immuno, wearOff = api.wearOff;
  let called = null;
  api.wearOff = (a) => { called = a; };
  $('[data-lab-immuno="wearOff"]').click();
  api.wearOff = wearOff;
  check("wear off calls cpr-2070s", called === actor);

  // Withdrawal, as wearOff leaves it after a fail: no hatching, a Round countdown, the dose button counts toward 2.
  await setState({ gain: 0, off: { time: game.time.worldTime, combat: null, round: 0, doses: 0 } });
  check("crash: countdown", text() === "Withdrawal: −2 to all Checks. Take 2 doses in the next 20 Rounds or lose 4d6 Humanity. Taken so far: 0.", text());
  check("crash: red box, no wear-off", box().classList.contains("crash") && !$('[data-lab-immuno="wearOff"]'));
  check("crash: no hatching", !$$(".cprlab-bar div.borrowed").length);
  k = made.length;
  $('[data-lab-immuno="inject"]').click();
  await until(() => state()?.off?.doses === 1 && made.length > k);
  await wait(600);
  check("crash: one dose counted", /Taken so far: 1\.$/.test(text()) && ib.system.amount === 1, `${text()} ${ib.system.amount}`);

  // The clock moves without the actor changing: the box redraws (local clock only, nothing written to the world).
  const time = game.time._time;
  const real = time.worldTime;
  time.worldTime = real + 30;
  Hooks.callAll("updateWorldTime", time.worldTime, 30);
  await wait(800);
  const moved = text();
  time.worldTime = real;
  check("countdown follows the clock", /next 10 Rounds/.test(moved), moved);

  await setState({ off: { ...state().off, doses: 2 } });
  check("crash: safe after 2", /^Withdrawal: −2 to all Checks for \d+ more Rounds\. You took 2 doses in time/.test(text()), text());
  check("crash: inject off after 2", $('[data-lab-immuno="inject"]').classList.contains("disabled"));

  // 2045: no box, no hatching.
  await setState({ gain: 5, off: null });
  await actor.update({ [`flags.${M}.immuno.-=off`]: null });
  await wait(500);
  check("hatching back with a gain", $$(".cprlab-bar div.borrowed").length > 0);
  await game.settings.set(MODULE_ID, "ruleset", "2045");
  await sheet.render({ force: true });
  await wait(500);
  check("2045: no box", !box());
  check("2045: no hatching", !$$(".cprlab-bar div.borrowed").length);
} catch (err) {
  check("no exception", false, `${err.message}\n${err.stack}`);
} finally {
  Hooks.off("createChatMessage", hook);
  await sheet?.close();
  await game.settings.set(MODULE_ID, "ruleset", savedRuleset);
  if (made.length) await ChatMessage.deleteDocuments(made.map((m) => m.id).filter((id) => game.messages.has(id)));
  await actor?.delete();
}
return results;
