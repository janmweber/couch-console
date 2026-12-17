// Rollen-Rotation des Museums-Einbruchs (Spec 1.9): Jeder Spieler der Serie ist genau einmal Dieb,
// Zuschauer rotieren fair in die Besetzung. Rein funktional und deterministisch (nur Sitzreihenfolge).
import { maxPlayers } from "../shared/heist.ts";

export type RoundPlan = { thief: number; cast: number[]; watchers: number[] };
export type RotationInput = {
  pool: number[]; // alle Sitze der Serie (Spieler und Zuschauer)
  online: (seat: number) => boolean;
  cast: number[]; // Besetzung der zuletzt gespielten Runde
  thieves: number[]; // Sitze, die in dieser Serie schon Dieb waren
  idle: (seat: number) => number; // Runden, die jemand in Folge zugeschaut hat
  max?: number;
};

const asc = (a: number, b: number) => a - b;

// Wer noch nicht Dieb war und online ist, ist offen. Gibt es niemanden mehr, endet die Serie.
export function pendingThieves(input: Pick<RotationInput, "pool" | "online" | "thieves">) {
  return input.pool.filter((s) => input.online(s) && !input.thieves.includes(s)).sort(asc);
}

// Plant die nächste Runde:
// 1. Dieb ist, wer noch nicht dran war und am längsten zugeschaut hat (bei Gleichstand der kleinere Sitz).
// 2. Wird ein Zuschauer Dieb, räumt der kleinste Sitz unter den bisherigen Dieben seinen Platz.
// 3. Freie Plätze füllen die Zuschauer mit der längsten Wartezeit.
// 4. Übrige Zuschauer ersetzen – wieder nach Wartezeit – Sicherheitsspieler, die schon Dieb waren (kleinster Sitz zuerst).
export function planRound(input: RotationInput): RoundPlan | undefined {
  const max = input.max ?? maxPlayers;
  const up = input.pool.filter(input.online).sort(asc);
  const pending = pendingThieves(input);
  if (!pending.length || up.length < 2) return undefined;
  const longest = (a: number, b: number) => input.idle(b) - input.idle(a) || a - b;
  const thief = [...pending].sort(longest)[0];
  let team = input.cast.filter((s) => up.includes(s));
  let waiting = up.filter((s) => !team.includes(s) && s !== thief).sort(longest);
  if (!team.includes(thief)) {
    if (team.length >= max) {
      const gone =
        team.filter((s) => input.thieves.includes(s)).sort(asc)[0] ??
        [...team].sort(asc).at(-1)!;
      team = team.filter((s) => s !== gone);
      waiting.push(gone);
      waiting.sort(longest);
    }
    team.push(thief);
  }
  while (team.length < max && waiting.length) team.push(waiting.shift()!);
  const incoming = waiting;
  waiting = [];
  for (const into of incoming) {
    const gone = team.filter((s) => s !== thief && input.thieves.includes(s)).sort(asc)[0];
    if (gone === undefined || input.thieves.includes(into)) waiting.push(into);
    else {
      team[team.indexOf(gone)] = into;
      waiting.push(gone);
    }
  }
  const cast = [...team].sort(asc);
  return { thief, cast, watchers: up.filter((s) => !cast.includes(s)) };
}
