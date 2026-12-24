import type { Rng } from "../tavern/rng.ts";

// Höchstens 8 Zeichen: Mit Namen dieser Länge sind die Regeltexte der Bombe geprüft (`sampleName`).
// Der Vorsatz macht Bots auch dort kenntlich, wo kein BOT-Badge hinpasst (3D-Schilder).
const names = [
  "Mia", "Ben", "Ida", "Tom", "Eva", "Max", "Leo", "Uwe",
  "Kai", "Ute", "Ole", "Pia", "Udo", "Lea", "Tim", "Ina",
].map((name) => "Robo-" + name);

// Höchstens acht Namen sind im Raum vergeben, es bleibt also immer einer frei.
export function botName(taken: readonly string[], rng: Rng) {
  const free = names.filter((name) => !taken.includes(name));
  return free[rng.int(free.length)];
}
