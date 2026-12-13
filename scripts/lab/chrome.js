/**
 * Skin sheet: the dock's Chrome section (2077 ruleset). Berserk, David's Experimental Sandevistan and the pop-up arm
 * weapons get a button; the rules are in chrome-rules.js. State is on the item (flags.cpr-sheet-skin.chrome).
 * A running Berserk also has an Active Effect, so it shows in the Active bar and on the system's sheet.
 */
import CPRActor from "../../../../systems/cyberpunk-red-core/modules/actor/cpr-actor.js";
import { CPRHumanityLossRoll } from "../../../../systems/cyberpunk-red-core/modules/rolls/cpr-rolls.js";
import CPRChat from "../../../../systems/cyberpunk-red-core/modules/chat/cpr-chat.js";
import { BERSERK_SECONDS, ROUND_SECONDS, berserkState, chromeKind, sandevistanCost } from "./chrome-rules.js";

const MODULE_ID = "cpr-sheet-skin";
const L = (key, data) => (data ? game.i18n.format(`CPRSKIN.lab.chrome.${key}`, data) : game.i18n.localize(`CPRSKIN.lab.chrome.${key}`));
const esc = (text) => Handlebars.escapeExpression(text);
const stateOf = (item) => item.getFlag(MODULE_ID, "chrome");

export function now() {
  const combat = game.combat?.started ? game.combat : null;
  return { time: game.time.worldTime, combat: combat?.id ?? null, round: combat?.round ?? 0 };
}

const berserkEffects = (actor) => actor.effects.filter((e) => e.getFlag(MODULE_ID, "berserk"));

// The system's pain suppression only covers Seriously Wounded; Berserk also cancels Mortally Wounded's penalty.
const woundStateMods = CPRActor.prototype.getWoundStateMods;
CPRActor.prototype.getWoundStateMods = function getWoundStateMods() {
  return berserkEffects(this).some((e) => !e.disabled) ? 0 : woundStateMods.call(this);
};

/* ---------------------------------------------------------------- Context */

const VIEWS = {
  berserk(item) {
    const b = berserkState(stateOf(item), now());
    if (b.state === "on") return { state: "on", action: "berserkEnd", label: L("end"), tip: L("berserk.endTip"), status: L("berserk.on", b), bar: b.rounds * 5 };
    if (b.state === "cooling") return { state: "cooling", action: "berserkReset", label: L("reset"), tip: L("berserk.resetTip"), status: L("berserk.cooling", b) };
    return { state: "ready", action: "berserk", label: L("activate"), tip: L("berserk.tip"), status: L("berserk.ready") };
  },
  sandevistan: () => ({ state: "ready", action: "sandevistan", label: L("activate"), tip: L("sandevistan.tip"), status: L("sandevistan.ready") }),
  popup(item) {
    const out = !!stateOf(item)?.out;
    return { state: out ? "on" : "ready", action: "popup", label: L(out ? "stow" : "draw"), tip: L("popup.tip"), status: L(out ? "popup.out" : "popup.stowed") };
  }
};

/**
 * The character's installed cyberware with something to switch on. offline = id -> rounds (neuroport.js): chrome a
 * Netrunner shut down can't be used until it's back.
 */
export function chromeContext(sheet, offline = {}) {
  return sheet.actor.itemTypes.cyberware.filter((i) => i.system.isInstalled && chromeKind(i.name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((item) => ({ id: item.id, name: item.name, img: item.img, ...(offline[item.id]
      ? { state: "off", off: true, label: L("offline"), tip: L("offlineTip"), status: L("offlineStatus", { rounds: offline[item.id] }) }
      : VIEWS[chromeKind(item.name)](item)) }));
}

/* ---------------------------------------------------------------- Actions */

const say = (actor, content) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${content}</p>` });

async function endBerserk(item) {
  const effects = berserkEffects(item.actor).filter((e) => e.getFlag(MODULE_ID, "berserk") === item.id);
  await item.update({ [`flags.${MODULE_ID}.chrome.ended`]: game.time.worldTime });
  if (effects.length) await item.actor.deleteEmbeddedDocuments("ActiveEffect", effects.map((e) => e.id));
}

const ACTIONS = {
  async berserk(item) {
    const start = now();
    await item.update({ [`flags.${MODULE_ID}.chrome`]: { ...start, "-=ended": null } });
    await item.actor.createEmbeddedDocuments("ActiveEffect", [{
      name: L("berserk.effect"),
      img: item.img,
      origin: item.uuid,
      changes: [{ key: "bonuses.hasPainSuppression", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "1" }],
      duration: start.combat
        ? { combat: start.combat, rounds: BERSERK_SECONDS / ROUND_SECONDS, startRound: start.round, startTurn: game.combat.turn ?? 0 }
        : { seconds: BERSERK_SECONDS, startTime: start.time },
      // The system's sheets can't render an effect without its category.
      flags: { [MODULE_ID]: { berserk: item.id }, "cyberpunk-red-core": { changes: { cats: { 0: "combat" } } } }
    }]);
    await say(item.actor, L("berserk.chat", { name: esc(item.actor.name) }));
  },
  berserkEnd: endBerserk,
  berserkReset: (item) => item.update({ [`flags.${MODULE_ID}.-=chrome`]: null }),

  /** Free to activate: pay 2d6 Humanity (and that much HP when Humanity is negative), go to the top of the queue. */
  async sandevistan(item) {
    const actor = item.actor;
    const from = Number(actor.system.derivedStats.humanity.value) || 0;
    const warn = from < 0 ? L("sandevistan.warnHp") : from < 12 ? L("sandevistan.warnPsycho") : "";
    const go = await foundry.applications.api.DialogV2.confirm({
      window: { title: item.name },
      position: { width: 380 },
      content: `<p>${L("sandevistan.confirm", { from, low: from - 12, high: from - 2 })}</p>${warn ? `<p><strong>${warn}</strong></p>` : ""}`,
      yes: { label: L("sandevistan.go"), icon: "fa-solid fa-forward" },
      no: { label: game.i18n.localize("Cancel") },
      rejectClose: false
    });
    if (!go) return;
    const roll = CPRHumanityLossRoll.create(item.name, "2d6");
    await roll.roll();
    roll.entityData = { actor: actor.id, static: false };
    await CPRChat.RenderRollCard(roll);
    // Read again: the dice animation takes seconds, and Humanity or HP can change meanwhile.
    const hp = Number(actor.system.derivedStats.hp.value) || 0;
    const cost = sandevistanCost(Number(actor.system.derivedStats.humanity.value) || 0, roll.resultTotal);
    await actor.update({
      "system.derivedStats.humanity.value": cost.humanity,
      "system.stats.emp.value": Math.max(0, Math.floor(cost.humanity / 10)),
      ...(cost.hp ? { "system.derivedStats.hp.value": hp - cost.hp } : {})
    });
    const combat = game.combat?.started ? game.combat : null;
    const combatant = combat?.combatants.find((c) => c.actor === actor && c.isOwner);
    if (combatant) {
      const top = Math.max(...combat.combatants.filter((c) => c !== combatant).map((c) => Number(c.initiative) || 0), 0);
      if ((Number(combatant.initiative) || 0) <= top) await combat.setInitiative(combatant.id, top + 1);
    }
    const name = esc(actor.name);
    await say(actor, [L("sandevistan.chat", { name }), cost.hp ? L("sandevistan.chatHp", { name, hp: cost.hp }) : "",
      cost.humanity < 0 ? L("sandevistan.chatPsycho", { name }) : ""].filter(Boolean).join(" "));
  },

  popup: (item) => item.setFlag(MODULE_ID, "chrome", { out: !stateOf(item)?.out })
};

export function activateChrome(sheet, root) {
  for (const button of root.querySelectorAll("[data-lab-chrome]")) {
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      const item = sheet.actor.items.get(button.closest("[data-item-id]").dataset.itemId);
      button.disabled = true;
      try {
        await ACTIONS[button.dataset.labChrome](item);
      } finally {
        button.disabled = false;
      }
    });
  }
}

/* ---------------------------------------------------------------- Time passing */

/** The active GM ends Berserks that ran out; every client redraws open sheets whose countdown moved. */
const onTime = foundry.utils.debounce(async () => {
  if (game.users.activeGM?.isSelf) {
    const unlinked = (canvas.tokens?.placeables ?? []).filter((t) => !t.document.actorLink && t.actor).map((t) => t.actor);
    for (const actor of [...game.actors, ...unlinked]) {
      for (const effect of berserkEffects(actor)) {
        const item = actor.items.get(effect.getFlag(MODULE_ID, "berserk"));
        if (!item) await effect.delete();
        else if (berserkState(stateOf(item), now()).state !== "on") await endBerserk(item);
      }
    }
  }
  for (const app of foundry.applications.instances.values()) {
    if (!app.element?.querySelector(".cprlab-chrome")) continue;
    if (app.actor.itemTypes.cyberware.some((i) => chromeKind(i.name) === "berserk" && stateOf(i))) app.render(false);
  }
}, 200);
Hooks.on("updateWorldTime", () => onTime());
Hooks.on("updateCombat", (_combat, change) => { if ("round" in change) onTime(); });
