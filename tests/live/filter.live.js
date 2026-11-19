// Live check for the sheet's search box (T342): one render per typing pause, none for keys that don't change the
// text, focus and caret kept in this sheet, typing during a render not lost, clear button still works.
// Run as a GM in the test world: fpw eval gm -f tests/live/filter.live.js
// Uses (and leaves) the actor "<prefix>T342 Search".
const MODULE_ID = "cpr-sheet-skin";
const prefix = game.user.name.replace(/^ClaudeGM(\d+)$/, "Claude$1 ");
const results = [];
const check = (name, ok, detail = "") => results.push(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const name = `${prefix}T342 Search`;
const actor = game.actors.getName(name)
  ?? await Actor.create({ name, type: "character", flags: { core: { sheetClass: `${MODULE_ID}.CPRLabSheet` } } });
if (!actor.itemTypes.skill.length) {
  await actor.createEmbeddedDocuments("Item", ["Athletics", "Brawling"].map((n) => ({ name: n, type: "skill", system: { level: 2 } })));
}
const sheet = actor.sheet;
sheet.options.cprContentFilter = "";
await sheet._render(true);
sheet._tabs[0].activate("skills");

let renders = 0;
const render = sheet._render;
sheet._render = function (...args) { renders++; return render.apply(this, args); };
const box = () => sheet.element[0].querySelector("input.filter-contents");
const key = (k = "a") => box().dispatchEvent(new KeyboardEvent("keyup", { key: k, bubbles: true }));
const type = async (text, gap = 40) => {
  for (const ch of text) { box().focus(); box().value += ch; key(ch); await wait(gap); }
};

try {
  // Typing "athl" quickly: one render, filter applied, rows match.
  await type("athl");
  await wait(400);
  check("one render for a burst", renders === 1, `renders=${renders}`);
  check("filter applied", sheet.options.cprContentFilter === "athl", sheet.options.cprContentFilter);
  const rows = [...sheet.element[0].querySelectorAll(".cprlab-skill .sk-name")].map((a) => a.textContent.trim().toLowerCase());
  check("rows filtered", rows.length > 0 && rows.every((r) => r.includes("athl")), rows.join());
  check("focus kept", document.activeElement === box());
  check("caret at end", box().selectionStart === 4, box().selectionStart);

  // Arrow / Shift keyups don't change the text: no render.
  renders = 0;
  key("ArrowLeft"); key("Shift");
  await wait(400);
  check("no render for arrows", renders === 0, `renders=${renders}`);

  // Edit in the middle: caret stays where it was.
  renders = 0;
  box().focus();
  box().value = "atXhl";
  box().setSelectionRange(3, 3);
  key("X");
  await wait(400);
  check("caret kept mid-text", document.activeElement === box() && box().selectionStart === 3, box().selectionStart);

  // Keys typed while a render runs reach the filter.
  renders = 0;
  box().focus();
  box().value = "ath";
  key("Backspace");
  await wait(210);                      // debounce fired, render in flight
  box().value += "l"; key("l");
  await wait(800);
  check("typing during render kept", sheet.options.cprContentFilter === "athl" && box().value === "athl",
    `${sheet.options.cprContentFilter}/${box().value}`);

  // Clear button empties the filter.
  sheet.element[0].querySelector(".reset-content-filter").click();
  await wait(400);
  check("clear filter", sheet.options.cprContentFilter === "" && box().value === "", sheet.options.cprContentFilter);
} finally {
  delete sheet._render;
  sheet.options.cprContentFilter = "";
  await sheet.close();
}
return results;
