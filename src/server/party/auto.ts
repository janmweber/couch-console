// Ebbe & Flut: Entscheidungen auf dem Brett. Bots und abgelaufene Fristen nutzen dieselbe Stelle, und beide sehen nur
// die Ansicht des eigenen Platzes.
import { pearlPrice, type PartyAction, type PartyPath, type PartyView } from "../../shared/party.ts";

const tollWeight = 3; // so viele Felder Umweg ist der Zoll wert, wenn er die nächste Perle kosten würde

export function suggest({ me, seats, active }: PartyView): PartyAction | undefined {
  const ask = me?.ask;
  if (!ask) return;
  if (ask.kind === "roll") return { type: "roll" };
  if (ask.kind === "pearl") return { type: "pearl", buy: true };
  const coins = seats.find((s) => s.seat === active)?.coins ?? 0;
  const cost = ({ toll = 0, distance }: PartyPath) => distance + (toll && coins - toll < pearlPrice ? tollWeight : 0);
  const best = ask.options.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  return { type: "path", to: best.to };
}
