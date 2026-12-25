import { gameCatalog } from "../../shared/gameCatalog.ts";
import type { LookDir, LookView } from "../../shared/lookaway.ts";
import type { Beat } from "./timeline.ts";

export const title = gameCatalog.find((g) => g.kind === "lookaway")!.title;
export const rule = "Wähle geheim eine Richtung. Wer bei „3!“ dahin schaut wie der Ansager, ist raus.";
export const dirNames: Record<LookDir, string> = { up: "Oben", down: "Unten", left: "Links", right: "Rechts" };

const listed = new Intl.ListFormat("de", { type: "conjunction" });
export const namesOf = (game: LookView, seats: readonly number[] = []) =>
  listed.format(seats.map((seat) => game.seats.find((s) => s.seat === seat)?.name ?? "?"));

export function verdict(game: LookView) {
  const { winners = [] } = game;
  return namesOf(game, winners) + (winners.length > 1 ? " teilen sich den Sieg!" : " gewinnt!");
}

// Eine Zeile am Fernseher: was gerade passiert.
export function news(game: LookView, beat: Beat): string {
  const { look, seats } = game;
  if (game.paused === "players") return "Warten auf Mitspieler …";
  if (game.phase === "choose") return beat === "lead" ? "Gleich geht’s los …" : "Wohin schaust du?";
  if (!look || beat === "snap") return "";
  if (look.spared) return "Alle erwischt – Stechen!";
  const caught = look.seats.filter((l) => l.caught).map((l) => l.seat);
  if (!caught.length) return "Niemand erwischt!";
  const left = seats.filter((s) => s.alive).length;
  return `Erwischt: ${namesOf(game, caught)}` + (left > 1 ? ` · noch ${left}` : "");
}
