// Ebbe & Flut: Welche Klänge gehören zu einem Übergang der Host-Ansicht? Reine Funktion ohne Web Audio (Spec 4.5).
import { flyMs, hopMs, rollMs, secondMs, shiftMs, whirlMs, type PartyView } from "../../shared/party.ts";

export type PartySound =
  | "round"
  | "rush"
  | "yours" // die nächste Person ist dran
  | "kick" // Fass angestoßen, es rollt `length` lang und kommt dumpf zur Ruhe
  | "hop"
  | "gain"
  | "loss"
  | "pearl"
  | "invest"
  | "build"
  | "conquer"
  | "tide"
  | "rumble"
  | "glide"
  | "shop"
  | "buy"
  | "item"
  | "whirl"
  | "swap"
  | "curse"
  | "shield"
  | "block"
  | "steal"
  | "raid"
  | "event"
  | "duel"
  | "ready"
  | "clash"
  | "draw"
  | "toss"
  | "prize"
  | "award"
  | "finale";
export type PartyCue = { sound: PartySound; at: number; length?: number; n?: number }; // ms ab jetzt, n: Tonstufe oder Menge

const once = (sound: PartySound, at = 0): PartyCue[] => [{ sound, at }];

// Geld klingt nach dem, was auf den Konten passiert, nicht nach dem Anlass. So fehlt keine Quelle.
function coinCues(last: PartyView, game: PartyView, at: number): PartyCue[] {
  const changes = game.seats.map((s) => s.coins - (last.seats.find((o) => o.seat === s.seat)?.coins ?? s.coins));
  const most = Math.max(0, ...changes),
    least = Math.min(0, ...changes);
  if (most) return [{ sound: "gain", at, n: most }];
  return least ? [{ sound: "loss", at, n: -least }] : [];
}

function effectCues({ effect }: PartyView): PartyCue[] {
  if (!effect) return [];
  if ("blocked" in effect && effect.blocked) return once("block", 150);
  switch (effect.kind) {
    case "curse":
    case "swap":
    case "shield":
    case "steal":
    case "raid":
      return once(effect.kind);
    case "whirl":
      return [{ sound: "whirl", at: 0, length: whirlMs }];
    case "rain":
    case "gift":
    case "tariff":
    case "price":
    case "dues":
      return once("event");
    default:
      return [];
  }
}

export function partyCues(last: PartyView, game: PartyView): PartyCue[] {
  if (last.id !== game.id || game.paused) return [];
  // Im Duell und vor dem Minispiel bleibt `step` gleich, während nach und nach alle bereit sind.
  const prepared = (view: PartyView) => (view.duel?.ready.length ?? 0) + (view.ready?.length ?? 0);
  if (last.step === game.step) return prepared(game) > prepared(last) ? once("ready") : [];
  const { phase, effect } = game;
  switch (phase) {
    case "round":
      return once(game.rush && !last.rush ? "rush" : "round");
    case "turn":
      return last.phase === "item" ? [] : once("yours");
    case "roll":
      return (game.dice ?? []).map((_, i) => ({ sound: "kick", at: 60 + i * secondMs, length: rollMs - 360 }));
    case "move": {
      const steps = game.walk?.path.length ?? 0;
      const hops = Array.from({ length: steps }, (_, i): PartyCue => ({ sound: "hop", at: i * hopMs + hopMs * 0.85, n: i }));
      return [...coinCues(last, game, 0), ...hops];
    }
    case "ask":
      // Die Muschelbank zahlt beim Ankommen, auch wenn gleich danach eine Frage kommt.
      return [...coinCues(last, game, 0), ...(game.asking === "shop" ? once("shop") : game.asking === "toll" || game.asking === "grant" ? once("event") : [])];
    case "pearl":
      return once("pearl", 150);
    case "tower": {
      if (effect?.kind !== "tower") return [];
      const grown = effect.taken && effect.level ? once("conquer", 620) : effect.level > effect.was ? once("build", 620) : [];
      return [...once("invest"), ...grown];
    }
    case "shop":
      return once("buy");
    case "item":
      return once("item").concat(effectCues(game));
    case "field":
      return [...effectCues(game), ...coinCues(last, game, effect?.kind === "coins" ? 0 : 450)];
    case "fly":
      return [{ sound: "glide", at: 200, length: flyMs - 500 }];
    case "shift":
      return [{ sound: effect?.kind === "rumble" ? "rumble" : "tide", at: 0, length: shiftMs, n: game.board.id === "island" && game.board.tide === "ebb" ? 0 : 1 }];
    case "duel":
      return once("duel");
    case "clash":
      return [{ sound: "kick", at: 0, length: 600 }, ...(game.duel?.winner === undefined ? once("draw", 750) : [...once("clash", 750), ...coinCues(last, game, 1_050)])];
    case "ready":
      return once("toss");
    case "payout":
      return once("prize").concat(coinCues(last, game, 350));
    case "awards":
      return once("award");
    case "finished":
      return once("finale");
    default:
      return [];
  }
}
