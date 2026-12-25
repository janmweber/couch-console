import { gameCatalog } from "../../shared/gameCatalog.ts";
import { dirs, type LookDir, type LookMode, type LookView } from "../../shared/lookaway.ts";
import type { Beat } from "./timeline.ts";

export const title = gameCatalog.find((g) => g.kind === "lookaway")!.title;
export const rules: Record<LookMode, string> = {
  caller: "Wähle geheim eine Richtung. Wer bei „3!“ dahin schaut wie der Ansager, ist raus.",
  catcher: "Jeden Takt fängt jemand anderes. Wer bei „3!“ in dieselbe Richtung schaut, ist raus.",
};
export const dirNames: Record<LookDir, string> = { up: "Oben", down: "Unten", left: "Links", right: "Rechts" };

const listed = new Intl.ListFormat("de", { type: "conjunction" });
export const namesOf = (game: LookView, seats: readonly number[] = []) =>
  listed.format(seats.map((seat) => game.seats.find((s) => s.seat === seat)?.name ?? "?"));

export function verdict(game: LookView) {
  const { winners = [] } = game;
  return namesOf(game, winners) + (winners.length > 1 ? " teilen sich den Sieg!" : " gewinnt!");
}

// Eine Zeile am Handy: was in diesem Takt zu tun ist.
export function task(game: LookView, seat: number) {
  const { catcher } = game;
  if (catcher === undefined) return "Wohin schaust du?";
  if (catcher === seat) return "Du bist der Fänger! Wohin schauen die anderen?";
  return `Schau nicht dahin, wo ${namesOf(game, [catcher])} hinschaut!`;
}

// Eine Zeile am Fernseher: was gerade passiert.
export function news(game: LookView, beat: Beat): string {
  const { look, seats, blocked, catcher } = game;
  if (game.paused === "players") return "Warten auf Mitspieler …";
  if (game.phase === "choose") {
    const name = catcher !== undefined && namesOf(game, [catcher]);
    if (beat !== "lead") return name ? `Schaut nicht dahin, wo ${name} hinschaut!` : "Wohin schaust du?";
    const facts = [
      name && `${name} ist der Fänger!`,
      blocked.length > 0 && `Nur ${dirs.length - blocked.length} Richtungen sind offen!`,
    ].filter(Boolean);
    return facts.join(" ") || "Gleich geht’s los …";
  }
  if (!look || beat === "snap") return "";
  if (look.spared) return "Alle erwischt – Stechen!";
  const caught = look.seats.filter((l) => l.caught).map((l) => l.seat);
  if (!caught.length) return "Niemand erwischt!";
  const left = seats.filter((s) => s.alive).length;
  return `Erwischt: ${namesOf(game, caught)}` + (left > 1 ? ` · noch ${left}` : "");
}
