// Ebbe & Flut: Entscheidungen auf dem Brett. Bots und abgelaufene Fristen nutzen dieselbe Stelle, und beide sehen nur
// die Ansicht des eigenen Platzes.
import type { PartyAction, PartyPath, PartyView } from "../../shared/party.ts";

const tollWeight = 3; // so viele Felder Umweg ist der Zoll wert, wenn er die nächste Perle kosten würde
const riskWeight = 6; // mehr, als jeder Risiko-Pfad an Feldern spart

export function suggest({ me, seats, active, price, board, left = 0 }: PartyView): PartyAction | undefined {
  const ask = me?.ask;
  if (!ask) return;
  if (ask.kind === "roll") return { type: "roll" };
  if (ask.kind === "pearl") return { type: "pearl", buy: true };
  const coins = seats.find((s) => s.seat === active)?.coins ?? 0;
  // Der Risiko-Pfad lohnt sich, solange der Berg nach dieser Runde ruhig bleibt. Sonst nur mit genug Münzen für den
  // Gipfel und genug Schritten, um noch in diesem Zug drüben anzukommen.
  const daring = (risk: number) => board.id !== "volcano" || board.rumbleLeft > 1 || (coins >= price && left > risk);
  const cost = ({ toll = 0, risk = 0, distance }: PartyPath) =>
    distance + (toll && coins - toll < price ? tollWeight : 0) + (risk && !daring(risk) ? riskWeight : 0);
  const best = ask.options.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  return { type: "path", to: best.to };
}
