// Live check: an open sheet's Downtime tab redraws when the round changes (paint In Mission, cancel, open downtime),
// with no reopen. Those live in pclife's world setting, not on the actor, so only `cpr-sam-pclife.downtimeChanged`
// tells the sheet. A control run with that hook swallowed must stay stale (proves the check sees the bug).
// Run as a GM in the test world: fpw eval gm -f tests/live/downtime-redraw.live.js
// Needs an open (or planning) round. Uses "<prefix>Ben "Bosco" Rosco" (a character with a Lifestyle); the round is
// restored exactly.
const PCLIFE = "cpr-sam-pclife";
const prefix = game.user.name.replace(/^ClaudeGM(\d+)$/, "Claude$1 ");
const results = [];
const check = (name, ok, detail = "") => results.push(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const actor = game.actors.getName(`${prefix}Ben "Bosco" Rosco`);
const orig = foundry.utils.deepClone(game.settings.get(PCLIFE, "downtimeRound"));
if (!actor || !orig) return ["SKIP needs the actor and an open round"];
const sheet = actor.sheet;
await sheet.render({ force: true });
await wait(500);
const panel = () => sheet.element?.querySelector('[data-lab-hq="downtime"]');
const mark = () => { if (panel()) panel().dataset.claudeMark = "1"; };
const redrawn = () => !!panel() && !panel().dataset.claudeMark;
const setRound = async (round) => { mark(); await game.settings.set(PCLIFE, "downtimeRound", round); await wait(600); return redrawn(); };
const painted = { ...orig, mission: [...(orig.mission ?? []), { id: "claudeRedrawTest", activity: "mission", start: 30, length: 2 }] };

const callAll = Hooks.callAll;
try {
  check("Downtime tab shown", !!panel());
  check("paint In Mission redraws", await setRound(painted));
  check("cancel redraws", await setRound(null));
  check("Open downtime button shown", !!panel()?.querySelector('[data-dt-action="start"]'));
  check("open downtime redraws", await setRound(orig));
  check("Open downtime button gone", !panel()?.querySelector('[data-dt-action="start"]'));
  // Control: without the hook the sheet stays stale.
  Hooks.callAll = function (hook, ...args) { return (hook === `${PCLIFE}.downtimeChanged`) || callAll.call(this, hook, ...args); };
  check("control: no hook, no redraw", !(await setRound(painted)));
} finally {
  Hooks.callAll = callAll;
  await game.settings.set(PCLIFE, "downtimeRound", orig);
  check("round restored", JSON.stringify(game.settings.get(PCLIFE, "downtimeRound")) === JSON.stringify(orig));
  await sheet.close();
}
return results;
