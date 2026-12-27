import { isCharacter, type Player, type View } from "../shared/protocol.ts";
import type { MiiConfig } from "../shared/mii.ts";

type Person = { seat: number; character: number };
type Pad = Extract<View, { role: "player" }>;

export function publicMiiSeats(pad: Pad, players: Player[]): Pad["miis"] {
  if (pad.remote || !players.some((player) => player.seat !== pad.player.seat && player.mii)) return;
  // Nur Personen aus der bereits für dieses Handy gefilterten Ansicht. Spielobjekte,
  // Antwortmotive, Handkarten und Rollen sind keine Quellen für die Zuordnung.
  const lists: (readonly Person[] | undefined)[] = [
    pad.hunt?.members, pad.heist?.members, pad.heist?.board, pad.mansion?.members,
    pad.tavern?.seats, pad.tavern?.setup?.candidates, pad.kniffel?.seats, pad.kniffel?.candidates,
    pad.casino?.accounts, pad.cah?.seats, pad.scale?.seats, pad.draw?.seats, pad.scribble?.seats,
    pad.ice?.seats, pad.ice?.role === "tv" ? pad.ice.guests : undefined,
    pad.eyes?.seats, pad.potato?.seats, pad.pinpoint?.seats, pad.stopwatch?.seats, pad.blast?.seats,
    pad.slice?.seats, pad.monopoly?.seats, pad.flags?.seats, pad.lookaway?.seats, pad.balloon?.seats,
    pad.party?.seats, pad.party?.candidates, pad.uno?.seats,
  ];
  let miis: Partial<Record<number, MiiConfig>> | undefined;
  for (const list of lists) {
    for (const person of list ?? []) {
      const { seat, character } = person;
      if (seat < 1 || seat > 8 || seat === pad.player.seat || !isCharacter(character)) continue;
      const player = players[seat - 1];
      if (player?.seat === seat && player.character === character && player.mii) {
        (miis ??= {})[seat] = player.mii;
      }
    }
  }
  return miis;
}
