import type { CahLang, CahReaction } from "../../shared/cah.ts";

// Beschriftung der Reaktionsknöpfe am Handy und der aufsteigenden Zeichen am TV.
export const reactionLabel: Record<CahReaction, string> = {
  bodenlos: "🕳️ Bodenlos",
  autsch: "🩹 Autsch",
  hahaha: "😂 Hahaha",
};

const enReactionLabel: Record<CahReaction, string> = {
  bodenlos: "🕳️ Unhinged",
  autsch: "🩹 Ouch",
  hahaha: "😂 Lmao",
};

export const reactionLabels = (lang: CahLang = "de"): Record<CahReaction, string> =>
  lang === "en" ? enReactionLabel : reactionLabel;
