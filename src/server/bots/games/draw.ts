import { grid, type DrawAction, type DrawLang, type DrawStroke, type DrawView } from "../../../shared/draw.ts";
import type { Rng } from "../../tavern/rng.ts";
import type { TurnAdapter, GameAction } from "../types.ts";

type Memory = { step: number; plan: DrawStroke[]; tried: Set<string> };

const titles: Record<DrawLang, readonly string[]> = {
  de: [
    "Oma auf dem Einrad",
    "Pinguin beim Vorstellungsgespräch",
    "Toaster mit Heimweh",
    "Kaktus im Schwimmkurs",
    "Dackel verpasst den Bus",
    "Gespenst beim Bügeln",
    "Kartoffel vor Gericht",
    "Wikinger im Baumarkt",
    "Schnecke mit Blaulicht",
    "Yeti im Solarium",
    "Zwei Socken auf der Flucht",
    "Roboter lernt Blockflöte",
    "Giraffe im Kleinwagen",
    "Vampir beim Zahnarzt",
    "Käsebrot auf Weltreise",
    "Hamster gründet eine Firma",
    "Mond mit Schlafmütze",
    "Pirat ohne Schwimmflügel",
    "Huhn gewinnt im Lotto",
    "Regenschirm hat Höhenangst",
    "Wurst im Fahrstuhl",
    "Drache mit Schnupfen",
    "Zwerg am Zehnmeterbrett",
    "Krake sortiert Handschuhe",
  ],
  en: [
    "Grandma on a unicycle",
    "Penguin at a job interview",
    "Homesick toaster",
    "Cactus learning to swim",
    "Sausage dog missing the bus",
    "Ghost doing the ironing",
    "Potato on trial",
    "Viking in a hardware store",
    "Snail with a siren",
    "Yeti on a sunbed",
    "Two socks on the run",
    "Robot learning the recorder",
    "Giraffe in a tiny car",
    "Vampire at the dentist",
    "Cheese sandwich travelling the world",
    "Hamster founding a company",
    "Moon wearing a nightcap",
    "Pirate without armbands",
    "Chicken winning the lottery",
    "Umbrella afraid of heights",
    "Sausage in a lift",
    "Dragon with a cold",
    "Gnome on the high board",
    "Octopus sorting gloves",
  ],
};

// Ein Kringel, Zickzack, eine Welle oder ein Kasten. Alle Punkte bleiben ganzzahlig auf dem Papier.
function stroke(rng: Rng): DrawStroke {
  const size = 90 + rng.int(200);
  const x = size + rng.int(grid - 2 * size);
  const y = size + rng.int(grid - 2 * size);
  const at = (dx: number, dy: number) => [Math.round(x + dx * size), Math.round(y + dy * size)];
  const steps = (n: number, point: (t: number, i: number) => number[]) =>
    Array.from({ length: n + 1 }, (_, i) => point(i / n, i)).flat();
  const shapes = [
    () => steps(28, (t) => at(Math.cos(t * 2 * Math.PI), Math.sin(t * 2 * Math.PI))),
    () => steps(7, (t, i) => at(2 * t - 1, i % 2 ? 0.5 : -0.5)),
    () => steps(28, (t) => at(2 * t - 1, Math.sin(t * 4 * Math.PI) / 2)),
    () => [at(-1, -0.7), at(1, -0.7), at(1, 0.7), at(-1, 0.7), at(-1, -0.7)].flat(),
  ];
  return {
    c: rng.int(4) as DrawStroke["c"],
    w: rng.int(2) as DrawStroke["w"],
    p: shapes[rng.int(shapes.length)](),
  };
}

// Kritzel-Bluff: ein paar Formen, ein ausgedachter Titel, eine zufällige Stimme.
export const draw: TurnAdapter<DrawView, Memory> = {
  memory: () => ({ step: -1, plan: [], tried: new Set() }),
  cue({ game }) {
    const { me, phase } = game;
    if (!me || game.paused) return;
    if (phase === "draw" && !me.done) return { key: game.step + "/" + (me.strokes?.length ?? 0), delay: "think" };
    if (me.role !== "guesser") return;
    if (phase === "bluff" && !me.lie) return { key: game.step + "/" + (me.rejected?.n ?? 0), delay: "think" };
    if (phase === "vote" && !me.voted) return { key: String(game.step), delay: "think" };
  },
  act({ game, memory, rng }) {
    const { me, phase } = game;
    if (!me) return;
    const send = (action: DrawAction): GameAction => ["draw", game.id, game.step, action];
    if (phase === "draw") {
      if (memory.step !== game.step) {
        memory.step = game.step;
        memory.plan = Array.from({ length: 2 + rng.int(3) }, () => stroke(rng));
      }
      const from = me.strokes?.length ?? 0;
      const next = memory.plan[from];
      return send(next ? { type: "strokes", from, strokes: [next] } : { type: "done" });
    }
    if (phase === "bluff") {
      let left = titles[game.lang].filter((title) => !memory.tried.has(title));
      if (!left.length) {
        memory.tried.clear();
        left = [...titles[game.lang]];
      }
      const text = left[rng.int(left.length)];
      memory.tried.add(text);
      return send({ type: "lie", text });
    }
    const options = game.options?.filter((o) => o.id !== me.own) ?? [];
    if (phase === "vote" && options.length)
      return send({ type: "vote", option: options[rng.int(options.length)].id });
  },
};
