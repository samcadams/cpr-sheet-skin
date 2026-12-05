/** The world's "Ruleset" setting: "2045" (Cyberpunk RED) or "2077" (Edgerunners Mission Kit). */
export const RULESETS = ["2045", "2077"];
export const is2077 = () => game.settings.get("cpr-sheet-skin", "ruleset") === "2077";
