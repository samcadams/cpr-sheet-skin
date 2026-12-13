/**
 * Skin sheet: the Immunoblockers box on the Life tab (2077 ruleset, T395). The rules and the state belong to cpr-2070s
 * (flags["cpr-2070s"].immuno, read through its api.immuno). A dose is the drug item's own snort(), which cpr-2070s replaces.
 */
import { is2077 } from "../ruleset.js";
import { ROUND_SECONDS } from "./chrome-rules.js";

const L = (key, data) => game.i18n.format(`CPRSKIN.lab.immuno.${key}`, data);
const DAY = 24 * 3600;

/** cpr-2070s's Immunoblockers api: only in 2077 with that module on. */
function api() {
  const module = is2077() ? game.modules.get("cpr-2070s") : null;
  return (module?.active && module.api?.immuno) || null;
}

const drugs = (actor, immuno) => actor.itemTypes.drug.filter((item) => immuno.isDrug(item.name));

/** Humanity that Immunoblockers lent and a failed wear-off roll takes back; 0 when there is none. */
export function borrowedHumanity(actor) {
  const state = api()?.state(actor);
  return state && !state.off ? Number(state.gain) || 0 : 0;
}

/** The box, or null when the character has no Immunoblockers and none in their system. */
export function immunoContext(sheet) {
  const immuno = api();
  if (!immuno) return null;
  const actor = sheet.actor;
  const state = immuno.state(actor);
  const items = drugs(actor, immuno);
  if (!state && !items.length) return null;
  const doses = items.reduce((n, item) => n + (Number(item.system.amount) || 0), 0);
  const { value, max } = actor.system.derivedStats.humanity;
  const left = immuno.left(actor);
  const taken = state?.off?.doses ?? 0;
  let text;
  if (state?.off) {
    const rounds = Math.max(0, Math.ceil(left / ROUND_SECONDS));
    text = L(taken >= immuno.redose ? "crashSafe" : "crash", { rounds, taken, need: immuno.redose });
  } else if (state) {
    const days = Math.ceil(left / DAY);
    text = L(days <= 0 ? "monthUp" : days === 1 ? "lastDay" : "borrowed", { gain: Number(state.gain) || 0, value, days });
  } else text = L("none", { max });
  return {
    text,
    doses: L("doses", { doses }),
    crash: !!state?.off,
    editable: sheet.isEditable,
    inject: doses > 0 && !(state?.off && taken >= immuno.redose),
    injectTip: L(state?.off ? "injectCrashTip" : "injectTip", { need: immuno.redose, max }),
    wearOff: !!state && !state.off
  };
}

export function activateImmuno(sheet, root) {
  const actor = sheet.actor;
  root.querySelector('[data-lab-immuno="inject"]:not(.disabled)')?.addEventListener("click", (event) => {
    event.preventDefault();
    const immuno = api();
    if (immuno) drugs(actor, immuno).find((item) => item.system.amount > 0)?.snort();
  });
  root.querySelector('[data-lab-immuno="wearOff"]')?.addEventListener("click", (event) => {
    event.preventDefault();
    api()?.wearOff(actor, event);
  });
}

/* ---------------------------------------------------------------- Time passing */

/** The countdowns move with the clock and with combat Rounds, without the actor changing: redraw open boxes. */
const onTime = foundry.utils.debounce(() => {
  const immuno = api();
  if (!immuno) return;
  for (const app of foundry.applications.instances.values()) {
    if (app.element?.querySelector(".cprlab-immuno") && immuno.state(app.actor)) app.render(false);
  }
}, 200);
Hooks.on("updateWorldTime", () => onTime());
Hooks.on("updateCombat", (_combat, change) => { if ("round" in change) onTime(); });
