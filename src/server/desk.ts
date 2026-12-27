// Steuerung für das Handy mit den Host-Rechten: je Spiel dieselben Einstellungen und Knöpfe wie am Fernseher.
// Liest nur die fertige Host-Ansicht und gibt ausschließlich Knöpfe weiter, nie Spieldaten: Der Fernseher bekommt in
// einigen Spielen mehr zu sehen, als ein Mitspieler wissen darf.
import { roundOptions as blastRounds } from "../shared/blast.ts";
import { roundOptions as balloonRounds } from "../shared/balloon.ts";
import { targets } from "../shared/cah.ts";
import { credits, type TableKind } from "../shared/casino/types.ts";
import { roundOptions as eyesRounds } from "../shared/eyes.ts";
import { roundOptions as flagsRounds } from "../shared/flags.ts";
import { gameCatalog, type GameKind } from "../shared/gameCatalog.ts";
import { mapKeys as heistMaps, mapNames as heistNames } from "../shared/heistMaps.ts";
import { maxPlayers as heistMax } from "../shared/heist.ts";
import { grid as huntGrid, maxPlayers as huntMax } from "../shared/hunt.ts";
import { mapKeys as huntMaps } from "../shared/huntMaps.ts";
import { roundOptions as iceRounds } from "../shared/ice.ts";
import { modeNames as lookModeNames, modes as lookModes, roundOptions as lookRounds } from "../shared/lookaway.ts";
import {
  lengths,
  maxSeats,
  minSeats,
  minutesFor,
  modes as kniffelModes,
  type KniffelSetup,
} from "../shared/kniffel.ts";
import { maxPlayers as mansionMax } from "../shared/mansion.ts";
import { mapKeys as mansionMaps, mapNames as mansionNames } from "../shared/mansionMaps.ts";
import { modes as monopolyModes } from "../shared/monopoly.ts";
import {
  boardIds as partyBoards,
  boards as partyLayouts,
  maxPlayers as partyMax,
  minPlayers as partyMin,
  roundOptions as partyRounds,
} from "../shared/party.ts";
import { roundOptions as pinRounds } from "../shared/pinpoint.ts";
import { modes as potatoModes } from "../shared/potato.ts";
import { categories, minPlayers, type Desk, type DeskButton, type View } from "../shared/protocol.ts";
import { roundOptions as scaleRounds } from "../shared/scale.ts";
import { roundOptions as stopwatchRounds } from "../shared/stopwatch.ts";
import { roundOptions as sliceRounds } from "../shared/slice.ts";
import { modeNames as unoModeNames, modes as unoModes } from "../shared/uno.ts";
import { modes as tavernModes } from "../shared/tavern/text.ts";
import { isPlayable, tableLimit, type TavernSetup } from "../shared/tavern/types.ts";

type HostView = Extract<View, { role: "host" }>;
type Group = Desk["groups"][number];
type Person = { seat: number; name: string; online: boolean };
// Was die einzelnen Spiele beisteuern. Titel und „Spiel beenden“ kommen für alle gleich dazu.
type Part = Partial<Pick<Desk, "open" | "groups" | "problem" | "main" | "more">> & { over?: boolean };

const titleOf = (kind: GameKind) => gameCatalog.find((g) => g.kind === kind)!.title;
const missing = "Es müssen mindestens zwei Handys verbunden sein.";
const languages = [
  ["de", "Deutsch"],
  ["en", "English"],
] as const;
const tableNames: Record<TableKind, string> = {
  roulette: "Roulette",
  blackjack: "Blackjack",
  crash: "Crash-Rakete",
  derby: "Derby",
};

// Mehrfachauswahl, bei der mindestens eines gewählt bleibt.
const toggled = (all: readonly string[], id: string) =>
  all.includes(id) ? all.filter((x) => x !== id) : [...all, id];

export function deskOf(view: HostView): Desk | undefined {
  const { players } = view;
  const online = players.filter((p) => p.online).length;
  const isOnline = (seat: number) => !!players.find((p) => p.seat === seat)?.online;
  const nameOf = (seat: number) => players.find((p) => p.seat === seat)?.name ?? "?";
  const crowd = online >= minPlayers ? undefined : missing;

  const again = (id: string, kind: GameKind, label: string, off = online < minPlayers): DeskButton => ({
    label,
    off,
    order: ["start", id, kind],
  });
  const desk = (id: string, kind: GameKind, { over, ...part }: Part): Desk => ({
    id,
    title: titleOf(kind),
    groups: [],
    more: [],
    ...part,
    // In der Vorphase und im Endstand geht nichts verloren, sonst fragt das Handy nach.
    leave:
      over || part.open
        ? { label: "Zur Spielauswahl", order: ["leave", id] }
        : { label: "Spiel beenden", ask: "Spiel für alle beenden?", order: ["leave", id] },
  });

  if (view.quiz) {
    const { id, mode, phase, topics = [] } = view.quiz;
    const kind = mode === "estimate" ? "estimate" : "quiz";
    if (phase === "finished") return desk(id, kind, { over: true, main: again(id, kind, "Revanche") });
    if (phase !== "setup") return desk(id, kind, {});
    const pick = (next: typeof topics): DeskButton["order"] => ["quiz", id, { type: "setup", topics: [...next] }];
    return desk(id, kind, {
      open: true,
      groups:
        kind === "estimate"
          ? []
          : [
              {
                title: "Themen",
                options: [
                  { label: "Alles gemischt", on: !topics.length, order: pick([]) },
                  ...categories.map((topic) => ({
                    label: topic,
                    on: topics.includes(topic),
                    order: pick(topics.includes(topic) ? topics.filter((t) => t !== topic) : [...topics, topic]),
                  })),
                ],
              },
            ],
      problem: crowd,
      main: { label: "Los geht’s", off: !!crowd, order: ["quiz", id, { type: "begin" }] },
    });
  }

  if (view.duel) {
    const { id, phase } = view.duel;
    if (phase === "finished") return desk(id, "duel", { over: true, main: again(id, "duel", "Nochmal") });
    if (phase !== "setup") return desk(id, "duel", {});
    return desk(id, "duel", {
      open: true,
      problem: crowd,
      main: { label: "Los geht’s", off: !!crowd, order: ["duel", id, { type: "begin" }] },
    });
  }

  if (view.bomb) {
    const { id, phase, hard } = view.bomb;
    if (phase === "finished") return desk(id, "bomb", { over: true, main: again(id, "bomb", "Neue Bombe") });
    if (phase !== "setup") return desk(id, "bomb", {});
    return desk(id, "bomb", {
      open: true,
      groups: [
        {
          title: "Regeln",
          options: [false, true].map((value) => ({
            label: value ? "Mit Merkmalen" : "Mit Namen",
            note: value ? "Schwerer: Symbole und Zahlen statt Namen" : undefined,
            on: hard === value,
            order: ["bomb", id, { type: "setup", hard: value }],
          })),
        },
      ],
      problem: crowd,
      main: { label: "Los geht’s", off: !!crowd, order: ["bomb", id, { type: "begin" }] },
    });
  }

  if (view.eyes) {
    const { id, step, phase, rounds, problem } = view.eyes;
    if (phase === "finished") return desk(id, "eyes", { over: true, main: again(id, "eyes", "Nochmal") });
    if (phase !== "setup") return desk(id, "eyes", {});
    return desk(id, "eyes", {
      open: true,
      groups: [
        {
          title: "Länge",
          options: eyesRounds.map((n) => ({
            label: n + " Runden",
            on: rounds === n,
            order: ["eyes", id, step, { type: "setup", rounds: n }],
          })),
        },
      ],
      problem,
      main: { label: "Los geht’s", off: !!problem, order: ["eyes", id, step, { type: "begin" }] },
    });
  }

  if (view.flags) {
    const { id, step, phase, rounds } = view.flags;
    if (phase === "finished") return desk(id, "flags", { over: true, main: again(id, "flags", "Revanche") });
    if (phase !== "setup") return desk(id, "flags", {});
    return desk(id, "flags", {
      open: true,
      groups: [
        {
          title: "Runden",
          options: flagsRounds.map((n) => ({
            label: String(n),
            on: rounds === n,
            order: ["flags", id, step, { type: "setup", rounds: n }],
          })),
        },
      ],
      problem: crowd,
      main: { label: "Los geht’s", off: !!crowd, order: ["flags", id, step, { type: "begin" }] },
    });
  }

  if (view.pinpoint) {
    const { id, step, phase, rounds } = view.pinpoint;
    if (phase === "finished") return desk(id, "pinpoint", { over: true, main: again(id, "pinpoint", "Revanche") });
    if (phase !== "setup") return desk(id, "pinpoint", {});
    return desk(id, "pinpoint", {
      open: true,
      groups: [
        {
          title: "Disziplinen",
          options: pinRounds.map((n) => ({
            label: String(n),
            on: rounds === n,
            order: ["pinpoint", id, step, { type: "setup", rounds: n }],
          })),
        },
      ],
      problem: crowd,
      main: { label: "Los geht’s", off: !!crowd, order: ["pinpoint", id, step, { type: "begin" }] },
    });
  }

  if (view.stopwatch) {
    const { id, step, phase, rounds } = view.stopwatch;
    if (phase === "finished") return desk(id, "stopwatch", { over: true, main: again(id, "stopwatch", "Revanche") });
    if (phase !== "setup") return desk(id, "stopwatch", {});
    return desk(id, "stopwatch", {
      open: true,
      groups: [
        {
          title: "Runden",
          options: stopwatchRounds.map((n) => ({
            label: String(n),
            on: rounds === n,
            order: ["stopwatch", id, step, { type: "setup", rounds: n }],
          })),
        },
      ],
      problem: crowd,
      main: { label: "Los geht’s", off: !!crowd, order: ["stopwatch", id, step, { type: "begin" }] },
    });
  }

  if (view.blast) {
    const { id, step, phase, rounds } = view.blast;
    if (phase === "finished") return desk(id, "blast", { over: true, main: again(id, "blast", "Revanche") });
    if (phase !== "setup") return desk(id, "blast", {});
    return desk(id, "blast", {
      open: true,
      groups: [
        {
          title: "Runden",
          options: blastRounds.map((n) => ({
            label: String(n),
            on: rounds === n,
            order: ["blast", id, step, { type: "setup", rounds: n }],
          })),
        },
      ],
      problem: crowd,
      main: { label: "Los geht’s", off: !!crowd, order: ["blast", id, step, { type: "begin" }] },
    });
  }

  if (view.slice) {
    const { id, step, phase, rounds, problem } = view.slice;
    if (phase === "finished") return desk(id, "slice", { over: true, main: again(id, "slice", "Revanche") });
    if (phase !== "setup") return desk(id, "slice", {});
    return desk(id, "slice", {
      open: true,
      groups: [
        {
          title: "Länge",
          options: sliceRounds.map((n) => ({
            label: n === 1 ? "1 Runde" : n + " Runden",
            on: rounds === n,
            order: ["slice", id, step, { type: "setup", rounds: n }],
          })),
        },
      ],
      problem,
      main: { label: "Los geht’s", off: !!problem, order: ["slice", id, step, { type: "begin" }] },
    });
  }

  if (view.monopoly) {
    const { id, step, phase, setup, editions = [], edition } = view.monopoly;
    if (phase === "finished") return desk(id, "monopoly", { over: true, main: again(id, "monopoly", "Revanche") });
    if (phase !== "setup")
      return desk(id, "monopoly", {
        more: [
          {
            label: "Partie auswerten",
            ask: "Jetzt auswerten? Es gewinnt das größte Vermögen.",
            order: ["monopoly", id, step, { type: "evaluate" }],
          },
        ],
      });
    const change = (patch: Partial<typeof setup>): DeskButton["order"] => ["monopoly", id, step, { type: "setup", ...setup, ...patch }];
    return desk(id, "monopoly", {
      open: true,
      groups: [
        ...(editions.length > 1
          ? [
              {
                title: "Edition",
                options: editions.map((e) => ({
                  label: e.title,
                  note: e.note || undefined,
                  on: setup.edition === e.id,
                  order: change({ edition: e.id }),
                })),
              },
            ]
          : []),
        {
          title: "Modus",
          options: monopolyModes.map((mode) => ({
            label: mode === "turbo" ? "Turbo" : "Klassik",
            note:
              mode === "turbo" && edition.rules.turboRoundLimit
                ? `Mit Startstraßen, Auswertung nach ${edition.rules.turboRoundLimit} Runden`
                : "Bis nur noch eine Person übrig ist",
            on: setup.mode === mode,
            order: change({ mode }),
          })),
        },
      ],
      problem: crowd,
      main: { label: "Los geht’s", off: !!crowd, order: ["monopoly", id, step, { type: "begin" }] },
    });
  }

  if (view.uno) {
    const { id, step, phase, setup, editions = [] } = view.uno;
    if (phase === "finished") return desk(id, "uno", { over: true, main: again(id, "uno", "Nochmal") });
    if (phase !== "setup") return desk(id, "uno", {});
    const change = (patch: Partial<typeof setup>): DeskButton["order"] => ["uno", id, step, { type: "setup", ...setup, ...patch }];
    return desk(id, "uno", {
      open: true,
      groups: [
        ...(editions.length > 1
          ? [
              {
                title: "Edition",
                options: editions.map((e) => ({
                  label: e.name,
                  note: e.subtitle || undefined,
                  on: setup.edition === e.id,
                  order: change({ edition: e.id }),
                })),
              },
            ]
          : []),
        {
          title: "Modus",
          options: unoModes.map((mode) => ({ label: unoModeNames[mode], on: setup.mode === mode, order: change({ mode }) })),
        },
      ],
      problem: crowd,
      main: { label: "Los geht’s", off: !!crowd, order: ["uno", id, step, { type: "begin" }] },
    });
  }

  if (view.lookaway) {
    const { id, step, phase, mode, rounds } = view.lookaway;
    if (phase === "finished") return desk(id, "lookaway", { over: true, main: again(id, "lookaway", "Revanche") });
    if (phase !== "setup") return desk(id, "lookaway", {});
    return desk(id, "lookaway", {
      open: true,
      groups: [
        {
          title: "Modus",
          options: lookModes.map((m) => ({
            label: lookModeNames[m],
            note: m === "catcher" ? "Jeden Takt fängt jemand anderes" : "Der Ansager zieht zufällig",
            on: mode === m,
            order: ["lookaway", id, step, { type: "setup", mode: m }],
          })),
        },
        {
          title: "Runden",
          options: lookRounds.map((n) => ({
            label: String(n),
            on: rounds === n,
            order: ["lookaway", id, step, { type: "setup", rounds: n }],
          })),
        },
      ],
      problem: crowd,
      main: { label: "Los geht’s", off: !!crowd, order: ["lookaway", id, step, { type: "begin" }] },
    });
  }

  if (view.balloon) {
    const { id, step, phase, rounds } = view.balloon;
    if (phase === "finished") return desk(id, "balloon", { over: true, main: again(id, "balloon", "Revanche") });
    if (phase !== "setup") return desk(id, "balloon", {});
    return desk(id, "balloon", {
      open: true,
      groups: [
        {
          title: "Runden",
          options: balloonRounds.map((n) => ({
            label: String(n),
            on: rounds === n,
            order: ["balloon", id, step, { type: "setup", rounds: n }],
          })),
        },
      ],
      problem: crowd,
      main: { label: "Los geht’s", off: !!crowd, order: ["balloon", id, step, { type: "begin" }] },
    });
  }

  if (view.party) {
    const { id, step, phase, board, rounds, candidates = [], picked = [] } = view.party;
    if (phase === "finished") return desk(id, "party", { over: true, main: again(id, "party", "Nochmal") });
    const send = (action: Extract<DeskButton["order"], ["party", ...unknown[]]>[3]): DeskButton["order"] => ["party", id, step, action];
    if (phase === "ready") return desk(id, "party", { main: { label: "Jetzt starten", order: send({ type: "start" }) } });
    if (phase !== "setup") return desk(id, "party", {});
    const table = seating(candidates, picked, { min: partyMin, max: partyMax }, (seats) => send({ type: "setup", seats }));
    return desk(id, "party", {
      open: true,
      groups: [
        {
          title: "Brett",
          options: partyBoards.map((b) => ({
            label: partyLayouts[b].name,
            on: board.id === b,
            order: send({ type: "setup", board: b }),
          })),
        },
        {
          title: "Runden",
          options: partyRounds.map((n) => ({ label: String(n), on: rounds === n, order: send({ type: "setup", rounds: n }) })),
        },
        ...table.groups,
      ],
      problem: table.problem,
      main: { label: "Los geht’s", off: !!table.problem, order: send({ type: "begin" }) },
    });
  }

  if (view.potato) {
    const { id, step, phase, mode } = view.potato;
    if (phase === "finished") return desk(id, "potato", { over: true, main: again(id, "potato", "Nochmal") });
    if (phase !== "setup") return desk(id, "potato", {});
    return desk(id, "potato", {
      open: true,
      groups: [
        {
          title: "Modus",
          options: potatoModes.map((m) => ({
            label: m === "ko" ? "K.O." : "1 Runde",
            note: m === "ko" ? "Wen es erwischt, der ist raus" : "Eine Explosion entscheidet alles",
            on: mode === m,
            order: ["potato", id, step, { type: "setup", mode: m }],
          })),
        },
      ],
      problem: crowd,
      main: { label: "Los geht’s", off: !!crowd, order: ["potato", id, step, { type: "begin" }] },
    });
  }

  if (view.ice) {
    const { id, round, phase, rounds, setup, waiting } = view.ice;
    if (phase === "finished")
      return desk(id, "ice", { over: true, main: again(id, "ice", rounds === 1 ? "Nochmal" : "Revanche") });
    if (phase !== "setup" || !setup)
      return desk(id, "ice", {
        more: waiting ? [{ label: "Partie werten", order: ["ice", id, round, { type: "finish" }] }] : [],
      });
    const { mods, problem } = setup;
    return desk(id, "ice", {
      open: true,
      groups: [
        {
          title: "Länge",
          options: iceRounds.map((n) => ({
            label: n === 1 ? "1 Runde" : n + " Runden",
            on: setup.rounds === n,
            order: ["ice", id, round, { type: "setup", setup: { rounds: n, mods } }],
          })),
        },
      ],
      problem,
      main: { label: "Los geht’s", off: !!problem, order: ["ice", id, round, { type: "begin" }] },
    });
  }

  if (view.scale) {
    const { id, step, phase, rounds, seats } = view.scale;
    if (phase === "finished")
      return desk(id, "scale-guess", { over: true, main: again(id, "scale-guess", "Revanche", !online) });
    if (phase !== "setup") return desk(id, "scale-guess", {});
    return desk(id, "scale-guess", {
      open: true,
      groups: [
        {
          title: "Länge",
          options: scaleRounds.map((n) => ({
            label: n === 1 ? "1 Runde" : n + " Runden",
            on: rounds === n,
            order: ["scale", id, step, { type: "setup", rounds: n }],
          })),
        },
      ],
      main: {
        label: "Los geht’s",
        off: !seats.some((s) => s.online),
        order: ["scale", id, step, { type: "begin" }],
      },
    });
  }

  if (view.draw) {
    const { id, step, phase, setup } = view.draw;
    if (phase === "finished") return desk(id, "draw", { over: true, main: again(id, "draw", "Revanche", online < 3) });
    if (phase === "reveal")
      return desk(id, "draw", { main: { label: "Weiter", order: ["draw", id, step, { type: "next" }] } });
    if (phase !== "setup" || !setup)
      return desk(id, "draw", {
        more: [
          { label: "Ohne Nachzügler weiter", ask: "Wirklich weiter?", order: ["draw", id, step, { type: "close" }] },
        ],
      });
    const { lang, rounds, seconds, packs, available, problem } = setup;
    const change = (patch: Partial<typeof setup>): DeskButton["order"] => [
      "draw",
      id,
      step,
      { type: "setup", setup: { lang, rounds, seconds, packs, ...patch } },
    ];
    return desk(id, "draw", {
      open: true,
      groups: [
        { title: "Sprache", options: languages.map(([l, label]) => ({ label, on: lang === l, order: change({ lang: l }) })) },
        {
          title: "Bildtitel",
          options: available.map((pack) => ({
            label: pack.title,
            note: pack.count + " Titel",
            on: packs.includes(pack.id),
            off: packs.length === 1 && packs[0] === pack.id,
            order: change({ packs: toggled(packs, pack.id) }),
          })),
        },
      ],
      problem,
      main: { label: "Los geht’s", off: !!problem, order: ["draw", id, step, { type: "begin" }] },
    });
  }

  if (view.scribble) {
    const { id, step, phase, setup } = view.scribble;
    if (phase === "finished") return desk(id, "scribble", { over: true, main: again(id, "scribble", "Revanche") });
    const skip: DeskButton["order"] = ["scribble", id, step, { type: "skip" }];
    if (phase === "reveal") return desk(id, "scribble", { main: { label: "Weiter", order: skip } });
    if (phase !== "setup" || !setup)
      return desk(id, "scribble", {
        more: [{ label: "Zug überspringen", ask: phase === "paint" ? "Wirklich überspringen?" : undefined, order: skip }],
      });
    const { lang, packs, rounds, available, problem } = setup;
    const change = (patch: Partial<typeof setup>): DeskButton["order"] => [
      "scribble",
      id,
      step,
      { type: "setup", setup: { lang, packs, rounds, ...patch } },
    ];
    return desk(id, "scribble", {
      open: true,
      groups: [
        { title: "Sprache", options: languages.map(([l, label]) => ({ label, on: lang === l, order: change({ lang: l }) })) },
        {
          title: "Wörter",
          options: available.map((pack) => ({
            label: pack.title,
            note: pack.count + " Wörter",
            on: packs.includes(pack.id),
            off: packs.length === 1 && packs[0] === pack.id,
            order: change({ packs: toggled(packs, pack.id) }),
          })),
        },
        {
          title: "Bilder je Person",
          options: ([1, 2] as const).map((n) => ({ label: String(n), on: rounds === n, order: change({ rounds: n }) })),
        },
      ],
      problem: problem && (problem === "players" ? missing : "Zu wenige Wörter für diese Gruppe. Wählt ein weiteres Pack."),
      main: { label: "Los geht’s", off: !!problem, order: ["scribble", id, step, { type: "begin" }] },
    });
  }

  if (view.cah) {
    const { id, step, phase, setup, mode, czar, seats, submissions, waiting } = view.cah;
    const send = (type: "begin" | "close" | "reveal" | "skip" | "next"): DeskButton["order"] => ["cah", id, step, { type }];
    if (phase === "finished") return desk(id, "cah", { over: true, main: again(id, "cah", "Revanche", online < 3) });
    if (phase === "setup" && setup) {
      const { packs, insiderCount: _, problem, ...current } = setup;
      const { decks, lang } = current;
      const change = (patch: Partial<typeof current>): DeskButton["order"] => [
        "cah",
        id,
        step,
        { type: "setup", setup: { ...current, ...patch } },
      ];
      return desk(id, "cah", {
        open: true,
        groups: [
          { title: "Sprache", options: languages.map(([l, label]) => ({ label, on: lang === l, order: change({ lang: l }) })) },
          {
            title: "Punkte zum Sieg",
            options: targets.map((n) => ({ label: String(n), on: setup.target === n, order: change({ target: n }) })),
          },
          {
            title: "Decks",
            options: packs.map((pack) => ({
              label: pack.title,
              note: pack.black + " schwarze, " + pack.white + " weiße Karten",
              on: decks.includes(pack.id),
              off: decks.length === 1 && decks[0] === pack.id,
              order: change({ decks: toggled(decks, pack.id) }),
            })),
          },
        ],
        problem,
        main: { label: "Los geht’s", off: !!problem, order: send("begin") },
      });
    }
    // Dieselben Fälle wie in client/cah/Screen.tsx: Der Host springt nur für einen fehlenden Zaren ein.
    const vote = mode === "vote";
    const away = seats.find((s) => s.seat === czar)?.online === false;
    const done = seats.some((s) => s.done);
    const open = submissions.every((s) => s.texts);
    return desk(id, "cah", {
      main:
        phase === "reveal" && (vote || away)
          ? { label: open ? (vote ? "Zur Abstimmung" : "Zur Kür") : "Nächste Antwort", order: send("reveal") }
          : phase === "judge" && !vote && away
            ? { label: "Runde ohne Wertung beenden", order: send("skip") }
            : phase === "result" && !waiting
              ? { label: "Weiter", order: send("next") }
              : undefined,
      more:
        phase === "select" && done
          ? [{ label: "Nachzügler überspringen", ask: "Wirklich weiter?", order: send("close") }]
          : phase === "judge" && vote && done
            ? [{ label: "Abstimmung schließen", ask: "Wirklich schließen?", order: send("close") }]
            : [],
    });
  }

  if (view.kniffel) {
    const { id, step, phase, setup, candidates = [] } = view.kniffel;
    if (phase === "finished") return desk(id, "kniffel", { over: true, main: again(id, "kniffel", "Revanche") });
    if (phase !== "setup") return desk(id, "kniffel", {});
    const change = (patch: Partial<KniffelSetup>): DeskButton["order"] => [
      "kniffel",
      id,
      step,
      { type: "setup", setup: { ...setup, ...patch } },
    ];
    const table = seating(candidates, setup.seats, { min: minSeats, max: maxSeats }, (seats) => change({ seats }));
    return desk(id, "kniffel", {
      open: true,
      groups: [
        {
          title: "Spiel",
          options: kniffelModes.map((m) => ({
            label: m === "steal" ? "Klau-Kniffel" : "Klassik",
            note: m === "steal" ? "Ein Block für alle. Felder klauen." : "Jeder füllt seinen eigenen Block.",
            on: setup.mode === m,
            order: change({ mode: m }),
          })),
        },
        {
          title: "Länge",
          options: lengths.map((l) => ({
            label: l === "short" ? "Kurz" : "Standard",
            note: "ca. " + minutesFor(setup.mode, l, table.seated) + " Min.",
            on: setup.length === l,
            order: change({ length: l }),
          })),
        },
        ...table.groups,
      ],
      problem: table.problem,
      main: { label: "Los geht’s", off: !!table.problem, order: ["kniffel", id, step, { type: "begin" }] },
    });
  }

  if (view.tavern) {
    const { id, turn, phase, setup, forfeitable = [], seats } = view.tavern;
    if (phase === "finished") return desk(id, "tavern", { over: true, main: again(id, "tavern", "Revanche") });
    if (phase !== "setup" || !setup)
      return desk(id, "tavern", {
        more: forfeitable.map((seat) => {
          const name = seats.find((s) => s.seat === seat)?.name ?? nameOf(seat);
          return {
            label: name + " aufgeben lassen",
            ask: name + " scheidet aus. Sicher?",
            order: ["tavern", id, turn, { type: "forfeit", seat }],
          };
        }),
      });
    const { candidates, ...current } = setup;
    // Passt die Runde nicht mehr an den Tisch, schauen die Überzähligen zu.
    const change = (patch: Partial<TavernSetup>): DeskButton["order"] => {
      const next = { ...current, ...patch };
      return [
        "tavern",
        id,
        turn,
        { type: "setup", setup: { ...next, seats: next.seats.slice(0, tableLimit(next).max) } },
      ];
    };
    const table = seating(candidates, setup.seats, tableLimit(setup), (seats) => change({ seats }));
    const open = tavernModes
      .map((m) => ({ ...m, variants: m.variants.filter((v) => isPlayable(m.mode, v.id)) }))
      .filter((m) => m.variants.length);
    return desk(id, "tavern", {
      open: true,
      groups: [
        {
          title: "Spiel",
          options: open.map((m) => ({
            label: m.name,
            note: m.info,
            on: setup.mode === m.mode,
            order: change({ mode: m.mode, variant: m.variants[0].id as TavernSetup["variant"] }),
          })),
        },
        {
          title: "Variante",
          options: (open.find((m) => m.mode === setup.mode)?.variants ?? []).map((v) => ({
            label: v.name,
            note: v.info,
            on: setup.variant === v.id,
            order: change({ variant: v.id as TavernSetup["variant"] }),
          })),
        },
        ...table.groups,
      ],
      problem: table.problem,
      main: { label: "Runde geben", off: !!table.problem, order: ["tavern", id, turn, { type: "begin" }] },
    });
  }

  if (view.casino) {
    const { id, step, phase, setup, table } = view.casino;
    const close: DeskButton = {
      label: "Abend beenden",
      ask: "Jetzt kommt der Kassensturz. Sicher?",
      order: ["casino", id, step, { type: "exit", to: "summary" }],
    };
    if (phase === "summary")
      return desk(id, "casino", { over: true, main: again(id, "casino", "Neuer Casino-Abend", !online) });
    if (phase === "setup")
      return desk(id, "casino", {
        open: true,
        groups: [
          {
            title: "Startkredit",
            options: credits.map((credit) => ({
              label: credit.toLocaleString("de-DE"),
              on: setup.credit === credit,
              order: ["casino", id, step, { type: "setup", setup: { ...setup, credit } }],
            })),
          },
        ],
        main: { label: "Casino öffnen", off: !online, order: ["casino", id, step, { type: "open" }] },
      });
    if (!table) {
      const lounge = desk(id, "casino", {
        open: true,
        groups: [
          {
            title: "An welchen Tisch?",
            options: (Object.keys(tableNames) as TableKind[]).map((kind) => ({
              label: tableNames[kind],
              order: ["casino", id, step, { type: "table", table: kind }],
            })),
          },
        ],
        more: [close],
      });
      return { ...lounge, leave: desk(id, "casino", {}).leave }; // hier läuft der Abend schon
    }
    const { stage, exit, voidable, clock } = table;
    const playing = stage === "play";
    const leaving = (to: "lounge" | "summary", label: string): DeskButton => ({
      label: exit === to || playing ? "Danach: " + label : label,
      on: exit === to,
      order: ["casino", id, step, { type: "exit", to: exit === to ? null : to }],
    });
    return desk(id, "casino", {
      main:
        stage === "payout"
          ? {
              label: exit ? "Sofort weiter" : clock ? "Nächste Runde jetzt" : "Nächste Runde",
              order: ["casino", id, step, exit ? { type: "exit", to: exit } : { type: "next" }],
            }
          : undefined,
      more: [
        ...(voidable
          ? [{ label: "Runde abbrechen", ask: "Alle Einsätze gehen zurück. Sicher?", order: ["casino", id, step, { type: "void" }] } satisfies DeskButton]
          : []),
        leaving("lounge", "Tisch wechseln"),
        playing || exit === "summary" ? leaving("summary", "Abend beenden") : close,
      ],
    });
  }

  if (view.heist && view.heist.role === "host") {
    const { id, round, phase, map, members, setup, board, ready, next, paused } = view.heist;
    const send = (cmd: Extract<DeskButton["order"], ["heist", ...unknown[]]>[3]): DeskButton["order"] => ["heist", id, round, cmd];
    if (phase === "finished") return desk(id, "heist", { over: true, main: again(id, "heist", "Revanche") });
    if (phase !== "setup") return desk(id, "heist", series(phase === "result", ready, !!next, !!paused, send));
    const all = members.every((m) => isOnline(m.seat));
    return desk(id, "heist", {
      open: true,
      groups: [
        { title: "Museum", options: heistMaps.map((m) => ({ label: heistNames[m], on: map === m, order: send({ type: "map", map: m }) })) },
        {
          title: "Wer ist der Dieb?",
          options: [
            ...members.map((m) => ({
              label: m.name,
              on: !setup.random && setup.thief === m.seat,
              order: send({ type: "thief", seat: m.seat }),
            })),
            // `random` schaltet hier um: Wer schon lost, würde es sonst wieder abwählen.
            { label: "Zufall", on: setup.random, off: setup.random, order: send({ type: "random" }) },
          ],
        },
        ...bench(
          board.map((b) => b.seat),
          members.map((m) => m.seat),
          setup.thief,
          heistMax,
          (seat, on) => send({ type: "watch", seat, on }),
        ),
      ],
      problem: all ? undefined : "Warte auf Verbindung …",
      main: { label: "Einbruch starten", off: !all, order: send({ type: "begin" }) },
    });
  }

  if (view.hunt && view.hunt.role === "host") {
    const { id, round, phase, arena, members, setup, board, ready, next, paused } = view.hunt;
    const send = (cmd: Extract<DeskButton["order"], ["hunt", ...unknown[]]>[3]): DeskButton["order"] => ["hunt", id, round, cmd];
    if (phase === "finished") return desk(id, "hunt", { over: true, main: again(id, "hunt", "Revanche") });
    if (phase !== "setup") {
      const part = series(phase === "result", ready, !!next, !!paused, send);
      if (paused === "laeufer" && phase !== "result") part.more.unshift({ label: "Weiter warten", order: send({ type: "wait" }) });
      return desk(id, "hunt", part);
    }
    const all = members.length >= 2 && members.every((m) => isOnline(m.seat));
    return desk(id, "hunt", {
      open: true,
      groups: [
        {
          title: "Arena",
          options: huntMaps.map((a) => ({ label: huntGrid(a).def.name, on: arena === a, order: send({ type: "arena", arena: a }) })),
        },
        {
          title: "Wer läuft davon?",
          options: [
            ...members.map((m) => ({ label: m.name, on: setup.runner === m.seat, order: send({ type: "runner", seat: m.seat }) })),
            { label: "Zufall", on: setup.random, order: send({ type: "random" }) },
          ],
        },
        ...bench(
          board.map((b) => b.seat),
          members.map((m) => m.seat),
          setup.runner,
          huntMax,
          (seat, on) => send({ type: "watch", seat, on }),
        ),
      ],
      problem: all ? undefined : "Warte auf Verbindung …",
      main: { label: "Jagd beginnen", off: !all, order: send({ type: "begin" }) },
    });
  }

  if (view.mansion && view.mansion.role === "host") {
    const { id, round, phase, map, members, setup, board, ready, next, paused } = view.mansion;
    const send = (cmd: Extract<DeskButton["order"], ["mansion", ...unknown[]]>[3]): DeskButton["order"] => ["mansion", id, round, cmd];
    if (phase === "finished")
      return desk(id, "ghost-mansion", { over: true, main: again(id, "ghost-mansion", "Revanche") });
    if (phase !== "setup") return desk(id, "ghost-mansion", series(phase === "result", ready, !!next, !!paused, send));
    const all = members.length >= 2 && members.every((m) => isOnline(m.seat));
    return desk(id, "ghost-mansion", {
      open: true,
      groups: [
        { title: "Villa", options: mansionMaps.map((m) => ({ label: mansionNames[m], on: map === m, order: send({ type: "map", map: m }) })) },
        {
          title: "Wer ist der Geist?",
          options: [
            ...members.map((m) => ({
              label: m.name,
              on: !setup.random && setup.ghost === m.seat,
              order: send({ type: "ghost", seat: m.seat }),
            })),
            { label: "Zufall", on: setup.random, order: send({ type: "random" }) },
          ],
        },
        ...bench(
          board.map((b) => b.seat),
          members.map((m) => m.seat),
          setup.ghost,
          mansionMax,
          (seat, on) => send({ type: "watch", seat, on }),
        ),
      ],
      problem: all ? undefined : "Warte auf Verbindung …",
      main: { label: "Spuk beginnen", off: !all, order: send({ type: "begin" }) },
    });
  }

  // Jagd, Einbruch und Villa: Wer spielt mit? Nur, wenn mehr Leute da sind als Plätze.
  function bench(
    pool: number[],
    playing: number[],
    star: number | undefined,
    max: number,
    order: (seat: number, watch: boolean) => DeskButton["order"],
  ): Group[] {
    if (pool.length <= max) return [];
    return [
      {
        title: `Wer spielt mit? ${playing.length}/${max}`,
        options: pool.map((seat) => {
          const on = playing.includes(seat);
          return {
            label: nameOf(seat),
            on,
            off: on ? seat === star || playing.length <= 2 : playing.length >= max || !isOnline(seat),
            order: order(seat, on),
          };
        }),
      },
    ];
  }
}

// Jagd, Einbruch und Villa: Pause und die Serie zwischen zwei Runden.
function series(
  result: boolean,
  ready: boolean,
  next: boolean,
  paused: boolean,
  send: (cmd: { type: "next" | "end" | "abort" }) => DeskButton["order"],
): { main?: DeskButton; more: DeskButton[] } {
  if (result)
    return ready && next
      ? {
          main: { label: "Nächste Runde", order: send({ type: "next" }) },
          more: [{ label: "Serie beenden", order: send({ type: "end" }) }],
        }
      : { more: [] };
  return {
    more: paused ? [{ label: "Runde abbrechen", ask: "Es gibt dann keine Punkte. Sicher?", order: send({ type: "abort" }) }] : [],
  };
}

// Liar's Bar und Kniffel: Plätze wählt nur, wer mehr Leute als Stühle hat. Sonst setzt der Fernseher alle an den Tisch
// (client/useAutoSeats.ts).
function seating(
  people: readonly Person[],
  seats: readonly number[],
  { min, max }: { min: number; max: number },
  order: (seats: number[]) => DeskButton["order"],
): { groups: Group[]; seated: number; problem?: string } {
  const seated = people.filter((c) => seats.includes(c.seat));
  return {
    seated: seated.length,
    groups:
      people.length > max
        ? [
            {
              title: `Am Tisch ${seated.length}/${max}`,
              options: people.map((c) => {
                const on = seats.includes(c.seat);
                return {
                  label: c.name,
                  note: c.online ? undefined : "offline",
                  on,
                  off: !on && seats.length >= max,
                  order: order(on ? seats.filter((s) => s !== c.seat) : [...seats, c.seat]),
                };
              }),
            },
          ]
        : [],
    problem:
      seated.length < min
        ? "Es müssen mindestens zwei am Tisch sitzen."
        : seated.some((c) => !c.online)
          ? "Warte auf Verbindung …"
          : undefined,
  };
}
