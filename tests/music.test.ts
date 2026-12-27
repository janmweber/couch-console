import test from "node:test";
import assert from "node:assert/strict";
import type { View } from "../src/shared/protocol.ts";
import {
  musicTracks,
  resolveMusic,
  type MusicTrackId,
} from "../src/client/music.ts";
import { miniKinds } from "../src/shared/party.ts";

function hostView(extra: Partial<View> = {}): View {
  return {
    role: "host",
    code: "ABCDE",
    link: "https://play.rawda.gay/join/ABCDE",
    players: [],
    ...extra,
  } as View;
}

function playerView(extra: Partial<View> = {}): View {
  return {
    role: "player",
    code: "ABCDE",
    count: 2,
    player: { seat: 1, name: "Ada", character: 0, online: true },
    ...extra,
  } as View;
}

test("Smartphones und leere Ansichten bleiben immer stumm", () => {
  assert.equal(resolveMusic(undefined), null);
  assert.equal(resolveMusic(playerView()), null);
  assert.equal(
    resolveMusic(
      playerView({
        duel: { id: "d1", round: 1, phase: "go", scores: [] },
      }),
    ),
    null,
  );
});

test("Host-Lobby und alle Spielmodi erhalten passende Musikzustände", () => {
  assert.deepEqual(resolveMusic(hostView()), {
    track: "lobby",
    intensity: "normal",
    active: true,
  });

  // Lampionjagd: übergibt in `chase` an die eigene Jagd-Musik, spielt aber im Setup/Brief
  assert.deepEqual(
    resolveMusic(
      hostView({
        hunt: { phase: "setup", seconds: 0 } as unknown as View["hunt"],
      }),
    ),
    { track: "hunt", intensity: "calm", active: true },
  );
  assert.deepEqual(
    resolveMusic(
      hostView({
        hunt: { phase: "chase", seconds: 45 } as unknown as View["hunt"],
      }),
    ),
    { track: "hunt", intensity: "normal", active: false },
  );

  // Museums-Einbruch
  assert.deepEqual(
    resolveMusic(
      hostView({
        heist: { phase: "heist", seconds: 90 } as unknown as View["heist"],
      }),
    ),
    { track: "heist", intensity: "normal", active: true },
  );
  assert.deepEqual(
    resolveMusic(
      hostView({
        heist: {
          phase: "heist",
          seconds: 90,
          alarm: { text: "Alarm", ticks: 20 },
        } as unknown as View["heist"],
      }),
    ),
    { track: "heist", intensity: "rush", active: true },
  );

  // Spukvilla
  assert.deepEqual(
    resolveMusic(
      hostView({
        mansion: { phase: "hunt", seconds: 20 } as unknown as View["mansion"],
      }),
    ),
    { track: "mansion", intensity: "rush", active: true },
  );

  // Bombenentschärfung
  assert.deepEqual(
    resolveMusic(
      hostView({
        bomb: { phase: "armed", paused: false, seconds: 25 } as unknown as View["bomb"],
      }),
    ),
    { track: "bomb", intensity: "normal", active: true },
  );
  assert.deepEqual(
    resolveMusic(
      hostView({
        bomb: { phase: "armed", paused: false, seconds: 8 } as unknown as View["bomb"],
      }),
    ),
    { track: "bomb", intensity: "rush", active: true },
  );

  // Zur letzten Kugel
  assert.deepEqual(
    resolveMusic(
      hostView({
        tavern: { phase: "turn", paused: false } as unknown as View["tavern"],
      }),
    ),
    { track: "tavern", intensity: "normal", active: true },
  );
  assert.deepEqual(
    resolveMusic(
      hostView({
        tavern: { phase: "trigger", paused: false } as unknown as View["tavern"],
      }),
    ),
    { track: "tavern", intensity: "rush", active: true },
  );

  // Kein Anstand: eigener Track statt Lobby-Musik, beim Aufdecken und Küren leise
  const cah = (phase: string, extra: object = {}) =>
    resolveMusic(hostView({ cah: { phase, paused: false, ...extra } as unknown as View["cah"] }));
  assert.deepEqual(cah("select"), { track: "cah", intensity: "normal", active: true });
  assert.deepEqual(cah("select", { clock: { left: 4, total: 45 } }), { track: "cah", intensity: "rush", active: true });
  assert.deepEqual(cah("reveal"), { track: "cah", intensity: "calm", active: true });
  assert.deepEqual(cah("judge"), { track: "cah", intensity: "calm", active: true });
  assert.deepEqual(cah("result"), { track: "cah", intensity: "normal", active: true });
  assert.deepEqual(
    resolveMusic(hostView({ cah: { phase: "select", paused: true } as unknown as View["cah"] })),
    { track: "cah", intensity: "calm", active: false },
  );

  // Kritzel-Bluff: beim Zeichnen und Abstimmen lebhafter, ab zehn Sekunden Rest drängend
  const draw = (phase: string, left?: number) =>
    resolveMusic(
      hostView({
        draw: { phase, clock: left && { left, total: 60_000 } } as unknown as View["draw"],
      }),
    );
  assert.deepEqual(draw("setup"), { track: "draw", intensity: "calm", active: true });
  assert.deepEqual(draw("draw", 40_000), { track: "draw", intensity: "normal", active: true });
  assert.deepEqual(draw("draw", 10_000), { track: "draw", intensity: "rush", active: true });
  assert.deepEqual(draw("bluff", 40_000), { track: "draw", intensity: "calm", active: true });
  assert.deepEqual(draw("vote", 25_000), { track: "draw", intensity: "normal", active: true });
  assert.deepEqual(draw("reveal"), { track: "draw", intensity: "calm", active: true });
  assert.deepEqual(draw("finished"), { track: "draw", intensity: "calm", active: true });
  assert.deepEqual(
    resolveMusic(hostView({ draw: { phase: "draw", paused: true } as unknown as View["draw"] })),
    { track: "draw", intensity: "calm", active: false },
  );

  // skribbl.io: nur beim Zeichnen lebhaft, ab zehn Sekunden Rest drängend
  const scribble = (phase: string, left?: number, paused = false) =>
    resolveMusic(
      hostView({
        scribble: { phase, paused, clock: left && { left, total: 80_000 } } as unknown as View["scribble"],
      }),
    );
  assert.deepEqual(scribble("choose", 8_000), { track: "scribble", intensity: "calm", active: true });
  assert.deepEqual(scribble("paint", 40_000), { track: "scribble", intensity: "normal", active: true });
  assert.deepEqual(scribble("paint", 10_000), { track: "scribble", intensity: "rush", active: true });
  assert.deepEqual(scribble("reveal"), { track: "scribble", intensity: "calm", active: true });
  assert.deepEqual(scribble("paint", 40_000, true), { track: "scribble", intensity: "calm", active: false });

  // Eisschollen-Arena: treibt an, sobald nur noch die Restscholle steht
  const ice = (phase: string, safe?: number, paused = false) =>
    resolveMusic(
      hostView({
        ice: { role: "tv", phase, paused, floe: safe && { start: 6, safe } } as unknown as View["ice"],
      }),
    );
  assert.deepEqual(ice("setup"), { track: "ice", intensity: "calm", active: true });
  assert.deepEqual(ice("roundIntro", 6), { track: "ice", intensity: "normal", active: true });
  assert.deepEqual(ice("play", 2.4), { track: "ice", intensity: "normal", active: true });
  assert.deepEqual(ice("play", 1.4), { track: "ice", intensity: "rush", active: true });
  assert.deepEqual(ice("roundEnd", 1.4), { track: "ice", intensity: "calm", active: true });
  assert.deepEqual(ice("finished", 1.4), { track: "ice", intensity: "calm", active: true });
  assert.deepEqual(ice("play", 6, true), { track: "ice", intensity: "calm", active: false });

  // Augen auf!: beim Hinschauen und Antworten lebhaft, ab fünf Sekunden Rest drängend
  const eyes = (phase: string, left?: number, paused?: string) =>
    resolveMusic(
      hostView({
        eyes: { phase, paused, clock: left !== undefined ? { left, total: 12_000 } : undefined } as unknown as View["eyes"],
      }),
    );
  assert.deepEqual(eyes("setup"), { track: "eyes", intensity: "calm", active: true });
  assert.deepEqual(eyes("intro"), { track: "eyes", intensity: "calm", active: true });
  assert.deepEqual(eyes("watch"), { track: "eyes", intensity: "normal", active: true });
  assert.deepEqual(eyes("answer", 9_000), { track: "eyes", intensity: "normal", active: true });
  assert.deepEqual(eyes("answer", 5_000), { track: "eyes", intensity: "rush", active: true });
  assert.deepEqual(eyes("reveal"), { track: "eyes", intensity: "calm", active: true });
  assert.deepEqual(eyes("finished"), { track: "eyes", intensity: "calm", active: true });
  assert.deepEqual(eyes("answer", 4_000, "tv"), { track: "eyes", intensity: "calm", active: false });

  // Heiße Kartoffel: hängt nur an Phase und Hitzestufe
  const potato = (phase: string, heat = 0, paused?: string) =>
    resolveMusic(hostView({ potato: { phase, heat, paused } as unknown as View["potato"] }));
  assert.deepEqual(potato("setup"), { track: "potato", intensity: "calm", active: true });
  assert.deepEqual(potato("countdown"), { track: "potato", intensity: "normal", active: true });
  assert.deepEqual(potato("solve", 1), { track: "potato", intensity: "normal", active: true });
  assert.deepEqual(potato("flight", 2), { track: "potato", intensity: "rush", active: true });
  assert.deepEqual(potato("boom", 3), { track: "potato", intensity: "calm", active: true });
  assert.deepEqual(potato("finished", 3), { track: "potato", intensity: "calm", active: true });
  assert.deepEqual(potato("aim", 3, "tv"), { track: "potato", intensity: "calm", active: false });
  // Punktlandung: drängt beim Tippen und schweigt beim Halten, sonst wäre der Takt eine Stoppuhr
  const blast = (phase: string, open = 5, paused?: string) => {
    const plungers = Array.from({ length: 5 }, (_, look) => ({ look, used: look >= open }));
    return resolveMusic(hostView({ blast: { phase, plungers, paused } as unknown as View["blast"] }));
  };
  assert.deepEqual(blast("setup"), { track: "blast", intensity: "calm", active: true });
  assert.deepEqual(blast("pick"), { track: "blast", intensity: "normal", active: true });
  assert.deepEqual(blast("safe", 3), { track: "blast", intensity: "normal", active: true });
  assert.deepEqual(blast("pick", 2), { track: "blast", intensity: "rush", active: true });
  assert.deepEqual(blast("suspense", 4), { track: "blast", intensity: "rush", active: false });
  assert.deepEqual(blast("explode", 4), { track: "blast", intensity: "rush", active: false });
  assert.deepEqual(blast("roundEnd", 0), { track: "blast", intensity: "calm", active: true });
  assert.deepEqual(blast("finished", 0), { track: "blast", intensity: "calm", active: true });
  assert.deepEqual(blast("pick", 2, "tv"), { track: "blast", intensity: "calm", active: false });

  const pinpoint = (phase: string, discipline?: string, paused?: string) =>
    resolveMusic(hostView({ pinpoint: { phase, discipline, paused } as unknown as View["pinpoint"] }));
  assert.deepEqual(pinpoint("setup"), { track: "pinpoint", intensity: "calm", active: true });
  assert.deepEqual(pinpoint("intro", "glass"), { track: "pinpoint", intensity: "normal", active: true });
  for (const d of ["cliff", "parachute"])
    assert.deepEqual(pinpoint("play", d), { track: "pinpoint", intensity: "rush", active: true });
  for (const d of ["glass", "bowling", "catapult"])
    assert.deepEqual(pinpoint("play", d), { track: "pinpoint", intensity: "calm", active: false });
  assert.deepEqual(pinpoint("reveal", "glass"), { track: "pinpoint", intensity: "calm", active: true });
  assert.deepEqual(pinpoint("finished"), { track: "pinpoint", intensity: "calm", active: true });
  assert.deepEqual(pinpoint("reveal", "cliff", "tv"), { track: "pinpoint", intensity: "calm", active: false });
  // Perfect Slice: drängt nur beim Schneiden und nur zum Schluss
  const slice = (phase: string, left?: number, paused?: string) =>
    resolveMusic(hostView({ slice: { phase, clock: left && { left, total: 10_000 }, paused } as unknown as View["slice"] }));
  assert.deepEqual(slice("setup"), { track: "slice", intensity: "calm", active: true });
  assert.deepEqual(slice("countdown", 3000), { track: "slice", intensity: "calm", active: true });
  assert.deepEqual(slice("cut", 9000), { track: "slice", intensity: "normal", active: true });
  assert.deepEqual(slice("cut", 3000), { track: "slice", intensity: "rush", active: true });
  assert.deepEqual(slice("reveal"), { track: "slice", intensity: "calm", active: true });
  assert.deepEqual(slice("cut", 9000, "tv"), { track: "slice", intensity: "calm", active: false });
  const monopoly = (phase: string, paused = false) =>
    resolveMusic(hostView({ monopoly: { phase, paused } as unknown as View["monopoly"] }));
  for (const phase of ["setup", "trade", "finished"])
    assert.deepEqual(monopoly(phase), { track: "monopoly", intensity: "calm", active: true });
  for (const phase of ["intro", "turn", "moving", "buy", "manage"])
    assert.deepEqual(monopoly(phase), { track: "monopoly", intensity: "normal", active: true });
  for (const phase of ["auction", "debt"])
    assert.deepEqual(monopoly(phase), { track: "monopoly", intensity: "rush", active: true });
  assert.deepEqual(monopoly("auction", true), { track: "monopoly", intensity: "calm", active: false });

  // Blinde Stoppuhr: schweigt, solange gezählt wird
  const stopwatch = (phase: string, paused?: string) =>
    resolveMusic(hostView({ stopwatch: { phase, paused } as unknown as View["stopwatch"] }));
  for (const phase of ["setup", "reveal", "finished"])
    assert.deepEqual(stopwatch(phase), { track: "stopwatch", intensity: "calm", active: true });
  assert.deepEqual(stopwatch("roundEnd"), { track: "stopwatch", intensity: "normal", active: true });
  for (const phase of ["countdown", "run"])
    assert.deepEqual(stopwatch(phase), { track: "stopwatch", intensity: "calm", active: false });
  assert.deepEqual(stopwatch("reveal", "tv"), { track: "stopwatch", intensity: "calm", active: false });

  // Shy Guy Says: drängt ab Stufe 4 und im Stechen
  const flags = (phase: string, tempo = 1, sudden?: boolean, paused?: string) =>
    resolveMusic(hostView({ flags: { phase, tempo, sudden, paused } as unknown as View["flags"] }));
  assert.deepEqual(flags("setup"), { track: "flags", intensity: "calm", active: true });
  assert.deepEqual(flags("countdown"), { track: "flags", intensity: "normal", active: true });
  assert.deepEqual(flags("play", 3), { track: "flags", intensity: "normal", active: true });
  assert.deepEqual(flags("play", 4), { track: "flags", intensity: "rush", active: true });
  assert.deepEqual(flags("play", 1, true), { track: "flags", intensity: "rush", active: true });
  assert.deepEqual(flags("roundEnd", 7), { track: "flags", intensity: "calm", active: true });
  assert.deepEqual(flags("finished", 7), { track: "flags", intensity: "calm", active: true });
  assert.deepEqual(flags("play", 7, true, "tv"), { track: "flags", intensity: "calm", active: false });

  // Look Away: mit gesperrten Richtungen dringlicher, in der Pause still
  const lookaway = (phase: string, blocked: string[] = [], paused?: string) =>
    resolveMusic(hostView({ lookaway: { phase, blocked, paused } as unknown as View["lookaway"] }));
  assert.deepEqual(lookaway("setup"), { track: "lookaway", intensity: "calm", active: true });
  for (const phase of ["choose", "reveal"]) {
    assert.deepEqual(lookaway(phase), { track: "lookaway", intensity: "normal", active: true });
    assert.deepEqual(lookaway(phase, ["up", "left"]), { track: "lookaway", intensity: "rush", active: true });
  }
  for (const phase of ["roundEnd", "finished"])
    assert.deepEqual(lookaway(phase, ["up", "left"]), { track: "lookaway", intensity: "calm", active: true });
  assert.deepEqual(lookaway("choose", ["up", "left"], "tv"), { track: "lookaway", intensity: "calm", active: false });
  assert.equal(musicTracks.lookaway.rushBpm, musicTracks.lookaway.bpm, "Das Tempo passt zum Zähler");

  // Balloon Burst: drängt beim Pumpen und schweigt in der Auflösung
  const balloon = (phase: string, paused?: string) =>
    resolveMusic(hostView({ balloon: { phase, paused } as unknown as View["balloon"] }));
  for (const phase of ["setup", "roundEnd", "finished"])
    assert.deepEqual(balloon(phase), { track: "balloon", intensity: "calm", active: true });
  assert.deepEqual(balloon("countdown"), { track: "balloon", intensity: "normal", active: true });
  assert.deepEqual(balloon("pump"), { track: "balloon", intensity: "rush", active: true });
  assert.deepEqual(balloon("reveal"), { track: "balloon", intensity: "calm", active: false });
  assert.deepEqual(balloon("pump", "tv"), { track: "balloon", intensity: "calm", active: false });

  // Ebbe & Flut: im Endspurt etwas schneller, bei Vorbereitung und Siegerehrung ruhig
  const party = (phase: string, rush = false, paused?: true) =>
    resolveMusic(hostView({ party: { phase, rush, paused } as unknown as View["party"] }));
  assert.deepEqual(party("setup"), { track: "party", intensity: "calm", active: true });
  assert.deepEqual(party("turn"), { track: "party", intensity: "normal", active: true });
  assert.deepEqual(party("move", true), { track: "party", intensity: "rush", active: true });
  assert.deepEqual(party("awards", true), { track: "party", intensity: "calm", active: true });
  assert.deepEqual(party("finished"), { track: "party", intensity: "calm", active: true });
  assert.deepEqual(party("turn", true, true), { track: "party", intensity: "calm", active: false });
  // Von der Regelseite bis zur Abrechnung gehört der Ton dem Minispiel, während des Spiels samt dessen Stille.
  const bonus = (phase: string, kind: string, view?: object) =>
    resolveMusic(hostView({ party: { phase, rush: false, bonus: { game: { kind, view } } } as unknown as View["party"] }));
  for (const kind of miniKinds) {
    assert.deepEqual(bonus("ready", kind), { track: kind, intensity: "calm", active: true });
    assert.deepEqual(bonus("payout", kind, {}), { track: kind, intensity: "calm", active: true });
  }
  assert.deepEqual(bonus("bonus", "ice", { role: "tv", phase: "play" }), { track: "ice", intensity: "normal", active: true });
  assert.deepEqual(bonus("bonus", "potato", { phase: "hot", heat: 2 }), { track: "potato", intensity: "rush", active: true });
  assert.deepEqual(bonus("bonus", "stopwatch", { phase: "run" }), { track: "stopwatch", intensity: "calm", active: false });

  // Sofa-Casino: am Tisch lebhaft, im Raketenflug aus, sonst ruhig
  const casino = (phase: string, stage?: string, beat?: string) =>
    resolveMusic(
      hostView({
        casino: {
          phase,
          table: stage && { stage, game: { beat: beat && { name: beat } } },
        } as unknown as View["casino"],
      }),
    );
  assert.deepEqual(casino("setup"), { track: "casino", intensity: "calm", active: true });
  assert.deepEqual(casino("lounge"), { track: "casino", intensity: "normal", active: true });
  assert.deepEqual(casino("table", "bet"), { track: "casino", intensity: "normal", active: true });
  assert.deepEqual(casino("table", "play", "spin"), { track: "casino", intensity: "rush", active: true });
  assert.deepEqual(casino("table", "play", "flight"), { track: "casino", intensity: "rush", active: false });
  assert.deepEqual(casino("table", "payout"), { track: "casino", intensity: "calm", active: true });
  assert.deepEqual(casino("summary"), { track: "casino", intensity: "calm", active: true });

  // Quizduell & Schätzspiel
  assert.deepEqual(
    resolveMusic(
      hostView({
        quiz: { mode: "quiz", phase: "question", seconds: 4 } as unknown as View["quiz"],
      }),
    ),
    { track: "quiz", intensity: "rush", active: true },
  );
  assert.deepEqual(
    resolveMusic(
      hostView({
        quiz: { mode: "estimate", phase: "question", seconds: 12 } as unknown as View["quiz"],
      }),
    ),
    { track: "estimate", intensity: "normal", active: true },
  );

  // Reaktionsduell
  assert.deepEqual(
    resolveMusic(
      hostView({
        duel: { id: "d1", round: 1, phase: "waiting", scores: [] },
      }),
    ),
    { track: "duel", intensity: "calm", active: true },
  );
  assert.deepEqual(
    resolveMusic(
      hostView({
        duel: { id: "d1", round: 1, phase: "go", scores: [] },
      }),
    ),
    { track: "duel", intensity: "rush", active: true },
  );
});

test("UNO: locker im Spiel, drängt bei der letzten Karte, Ruhe vor und nach der Partie", () => {
  const uno = (phase: string, hands = [5, 7], paused = false) =>
    resolveMusic(hostView({ uno: { phase, paused, seats: hands.map((handCount) => ({ handCount })) } as unknown as View["uno"] }));
  for (const phase of ["setup", "finished"]) assert.deepEqual(uno(phase), { track: "uno", intensity: "calm", active: true });
  for (const phase of ["deal", "turn", "settle"]) assert.deepEqual(uno(phase), { track: "uno", intensity: "normal", active: true });
  assert.deepEqual(uno("turn", [1, 7]), { track: "uno", intensity: "rush", active: true });
  assert.deepEqual(uno("turn", [1, 7], true), { track: "uno", intensity: "calm", active: false });
});

test("Jeder Track besitzt vollständige 32-Schritt-Kompositionsdaten", () => {
  const expected: MusicTrackId[] = [
    "lobby",
    "hunt",
    "heist",
    "mansion",
    "bomb",
    "tavern",
    "cah",
    "draw",
    "scribble",
    "ice",
    "eyes",
    "potato",
    "pinpoint",
    "stopwatch",
    "blast",
    "slice",
    "monopoly",
    "uno",
    "flags",
    "lookaway",
    "balloon",
    "party",
    "casino",
    "quiz",
    "estimate",
    "duel",
  ];
  assert.deepEqual(Object.keys(musicTracks).sort(), [...expected].sort());
  for (const id of expected) {
    const t = musicTracks[id];
    assert(t.bpm >= 60 && t.bpm <= 180, `BPM-Bereich bei ${id}`);
    assert(t.rushBpm >= t.bpm, `rushBpm >= bpm bei ${id}`);
    assert.equal(t.lead.length, 32, `lead-Länge bei ${id}`);
    assert.equal(t.bass.length, 32, `bass-Länge bei ${id}`);
    assert.equal(t.chords.length, 4, `chords-Länge bei ${id}`);
  }
});
