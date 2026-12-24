import { randomInt, randomUUID } from "node:crypto";
import {
  artistPoints,
  bluffMs,
  cleanTitle,
  display,
  foundPoints,
  langs,
  laughPoints,
  maxDouble,
  maxPoints,
  maxStrokes,
  minPlayers,
  palettes,
  pointsOf,
  readStroke,
  rushMs,
  times,
  titleKey,
  tooClose,
  trapPoints,
  voteMs,
  type DrawBeat,
  type DrawLang,
  type DrawPhase,
  type DrawRejection,
  type DrawSetup,
  type DrawStroke,
  type DrawTime,
  type DrawView,
} from "../../shared/draw.ts";
import { cryptoRng, shuffle } from "../tavern/rng.ts";
import {
  deal,
  defaultPack,
  houseLies,
  loadCustom,
  packs,
  packsFor,
  type Pack,
  type Prompt,
} from "./prompts.ts";

type Candidate = { seat: number; name: string; character: number };
type Player = Candidate & { points: number; laughs: number };
type Picture = {
  artist: number;
  prompt: Prompt;
  palette: number;
  strokes: DrawStroke[];
  undone: boolean;
  done: boolean;
};
// Ohne Autoren und nicht echt = Haus-Lüge.
type Option = { id: string; text: string; real: boolean; authors: number[] };
type Beat = { beat: DrawBeat; option?: string };

// Was eine Revanche übernimmt: Optionen und bereits ausgeteilte Prompts.
export type DrawCarry = { setup: DrawSetup; used: Set<string> };

const tickMs = 250;
export const overrunMs = 1000; // so lange kommen nach Ablauf der Uhr noch Eingaben an
export const graceMs = 15_000; // so lange wartet eine Phase auf ein getrenntes Handy
export const minOptions = 4; // so viele Titel stehen mindestens zur Wahl

// Kritzel-Bluff: setup → draw → (bluff → vote → reveal) je Bild → … → finished.
export class Draw {
  readonly id = randomUUID();
  phase: DrawPhase = "setup";
  private setup: DrawSetup;
  private readonly packs: Pack[];
  private readonly used: Set<string>;
  private readonly candidates: Candidate[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private players: Player[] = [];
  private prompts: Prompt[] = []; // Vorrat der ganzen Partie, beim Start gezogen
  private round = 0;
  private rounds: 1 | 2 = 1;
  private step = 0;
  // Entwürfe je Platz. Verlassen den Server in draw nur Richtung Eigentümer, siehe view().
  private readonly drafts = new Map<number, Picture>();
  private queue: Picture[] = [];
  private index = 0;
  private readonly gallery: Picture[] = []; // alle Bilder der Partie in Reihenfolge der Ausstellung
  private readonly lies = new Map<number, string>();
  private readonly rejected = new Map<number, { n: number; reason: DrawRejection }>();
  private readonly dealt = new Set<string>(); // Prompt-IDs dieser Partie
  private readonly housed = new Set<string>(); // Haus-Lügen dieser Partie
  private options: Option[] = [];
  private readonly votes = new Map<number, string>(); // Platz → Options-ID
  private readonly laughs = new Map<number, string>(); // ebenso
  private beats: Beat[] = [];
  private at = 0;
  private gains = new Map<number, number>();
  private left = 0; // Restzeit der Phase bzw. des Takts, läuft bis −overrunMs
  private total = 0;
  private readonly away = new Map<number, number>(); // Offline-Dauer je Platz in ms
  private timer?: NodeJS.Timeout;

  constructor(
    players: Candidate[],
    notify: () => void,
    online: (seat: number) => boolean,
    previous?: DrawCarry,
  ) {
    this.candidates = players.map(({ seat, name, character }) => ({ seat, name, character }));
    this.notify = notify;
    this.online = online;
    const custom = loadCustom();
    this.packs = custom ? [...packs, custom] : [...packs];
    this.setup = previous?.setup ?? {
      lang: "de",
      rounds: 1,
      seconds: 60,
      packs: [defaultPack.de],
      laughs: true,
    };
    // Das eigene Pack kann seit der letzten Partie verschwunden sein.
    const { lang } = this.setup;
    const chosen = this.setup.packs.filter((id) => this.available(lang).some((p) => p.id === id));
    this.setup = { ...this.setup, packs: chosen.length ? chosen : [defaultPack[lang]] };
    this.used = previous?.used ?? new Set();
  }

  carry(): DrawCarry {
    return { setup: { ...this.setup, packs: [...this.setup.packs] }, used: new Set(this.used) };
  }

  dispose() {
    clearInterval(this.timer);
  }

  private get picture(): Picture | undefined {
    return this.phase === "bluff" || this.phase === "vote" || this.phase === "reveal"
      ? this.queue[this.index]
      : undefined;
  }

  // Ohne Fernseher sieht niemand das Geschehen: Dann ruht die Partie.
  private get paused() {
    return this.phase !== "setup" && this.phase !== "finished" && !this.online(0);
  }

  // Ohne ein einziges Handy stehen Uhren und Takte. Mit nur einem beginnt kein neues Bild von selbst.
  private get waiting() {
    if (this.phase === "setup" || this.phase === "finished") return false;
    const here = this.players.filter((p) => this.online(p.seat)).length;
    const more = this.index + 1 < this.queue.length || this.round < this.rounds;
    const last = this.phase === "reveal" && this.beats[this.at].beat === "scores";
    return !here || (here < 2 && more && last);
  }

  // Einziger Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object" || step !== this.step) return;
    const a = action as Record<string, unknown>;
    const host = seat === 0;
    // In der Pause zählt nur noch der Strich, der beim Abbruch gerade entstand.
    if (this.paused && a.type !== "strokes") return;
    if (host && a.type === "close") return this.closePhase();
    switch (this.phase) {
      case "setup":
        if (host && a.type === "setup") this.configure(a.setup);
        else if (host && a.type === "begin") this.begin();
        return;
      case "draw":
        if (a.type === "strokes") this.addStrokes(seat, a.from, a.strokes);
        else if (a.type === "undo") this.undo(seat);
        else if (a.type === "done") this.finishDrawing(seat);
        return;
      case "bluff":
        if (a.type === "lie") this.lie(seat, a.text);
        return;
      case "vote":
        if (a.type === "vote") this.vote(seat, a.option, a.laugh);
        return;
      case "reveal":
        if (host && a.type === "next") this.nextBeat();
    }
  }

  private available(lang: DrawLang) {
    return packsFor(this.packs, lang);
  }

  private configure(input: unknown) {
    if (!input || typeof input !== "object") return;
    const s = input as Record<string, unknown>;
    const lang = s.lang as DrawLang;
    if (
      !langs.includes(lang) ||
      (s.rounds !== 1 && s.rounds !== 2) ||
      !times.includes(s.seconds as DrawTime) ||
      typeof s.laughs !== "boolean" ||
      !Array.isArray(s.packs)
    )
      return;
    // Ein Sprachwechsel setzt die Packs auf den Standard der Sprache.
    let chosen = [defaultPack[lang]];
    if (lang === this.setup.lang) {
      const ids = s.packs as unknown[];
      chosen = this.available(lang)
        .map((p) => p.id)
        .filter((id) => ids.includes(id));
      if (!chosen.length || chosen.length !== ids.length) return;
    }
    this.setup = {
      lang,
      rounds: s.rounds,
      seconds: s.seconds as DrawTime,
      packs: chosen,
      laughs: s.laughs,
    };
    this.notify();
  }

  private pool() {
    return this.available(this.setup.lang)
      .filter((p) => this.setup.packs.includes(p.id))
      .flatMap((p) => p.prompts);
  }

  private roundsFor(count: number): 1 | 2 {
    return count <= maxDouble ? this.setup.rounds : 1;
  }

  // Warum die Partie noch nicht beginnen kann.
  private problem() {
    const count = this.candidates.filter((c) => this.online(c.seat)).length;
    const en = this.setup.lang === "en";
    if (count < minPlayers)
      return en
        ? "At least three phones must be connected."
        : "Es müssen mindestens drei Handys verbunden sein.";
    if (this.pool().length < count * this.roundsFor(count))
      return en
        ? "Not enough picture titles for this group. Enable another pack."
        : "Zu wenige Bildtitel für diese Gruppe. Wählt ein weiteres Pack.";
  }

  private begin() {
    if (this.problem()) return;
    this.players = this.candidates
      .filter((c) => this.online(c.seat))
      .map((c) => ({ ...c, points: 0, laughs: 0 }));
    this.rounds = this.roundsFor(this.players.length);
    this.prompts = deal(this.pool(), this.players.length * this.rounds, this.used);
    for (const { id } of this.prompts) this.dealt.add(id);
    this.timer = setInterval(() => this.tick(), tickMs);
    this.timer.unref();
    this.startRound();
  }

  private enter(phase: DrawPhase, ms: number) {
    this.phase = phase;
    this.step++;
    this.left = this.total = ms;
    this.notify();
  }

  // ---------- Zeichnen ----------
  private startRound() {
    this.round++;
    this.queue = [];
    this.index = 0;
    this.drafts.clear();
    for (const { seat } of this.players)
      this.drafts.set(seat, {
        artist: seat,
        prompt: this.prompts.pop()!,
        palette: randomInt(palettes.length),
        strokes: [],
        undone: false,
        done: false,
      });
    this.enter("draw", this.setup.seconds * 1000);
  }

  // Hängt fertige Striche an den Entwurf an. Schon Bekanntes wird übersprungen, eine Lücke ignoriert.
  // Kein notify(): Außer der zeichnenden Person darf davon niemand etwas erfahren.
  private addStrokes(seat: number, from: unknown, input: unknown) {
    const draft = this.drafts.get(seat);
    if (
      !draft ||
      draft.done ||
      typeof from !== "number" ||
      !Number.isInteger(from) ||
      from < 0 ||
      from > draft.strokes.length ||
      !Array.isArray(input) ||
      input.length > maxStrokes
    )
      return;
    const fresh: DrawStroke[] = [];
    for (const item of input.slice(draft.strokes.length - from)) {
      const stroke = readStroke(item);
      if (!stroke) return;
      fresh.push(stroke);
    }
    if (
      draft.strokes.length + fresh.length > maxStrokes ||
      pointsOf(draft.strokes) + pointsOf(fresh) > maxPoints
    )
      return;
    draft.strokes.push(...fresh);
  }

  private undo(seat: number) {
    const draft = this.drafts.get(seat);
    if (!draft || draft.done || draft.undone || !draft.strokes.length) return;
    draft.strokes.pop();
    draft.undone = true;
    this.notify();
  }

  private finishDrawing(seat: number) {
    const draft = this.drafts.get(seat);
    if (!draft || draft.done || !draft.strokes.length) return;
    draft.done = true;
    if (!this.closeIfDone()) this.notify();
  }

  // Beendet draw, bluff oder vote mit dem, was da ist: alle fertig, Zeit um oder Host-Knopf.
  private closePhase() {
    if (this.phase === "draw") this.closeDrawing();
    else if (this.phase === "bluff") this.startVote();
    else if (this.phase === "vote") this.startReveal();
  }

  // Schließt die Phase, sobald niemand mehr fehlt. Wer länger als die Schonfrist weg ist, hält niemanden auf.
  private closeIfDone(): boolean {
    const { phase, picture } = this;
    if (phase !== "draw" && phase !== "bluff" && phase !== "vote") return false;
    const missing = this.players.some(({ seat }) => {
      if (seat === picture?.artist) return false;
      if (phase === "draw" ? this.drafts.get(seat)?.done : (phase === "bluff" ? this.lies : this.votes).has(seat))
        return false;
      return this.online(seat) || (this.away.get(seat) ?? 0) < graceMs;
    });
    if (!missing) this.closePhase();
    return !missing;
  }

  // Auch unbestätigte Entwürfe zählen; ohne Strich entfällt das Bild.
  private closeDrawing() {
    this.queue = shuffle(
      cryptoRng,
      [...this.drafts.values()].filter((d) => d.strokes.length),
    );
    this.gallery.push(...this.queue);
    if (this.queue.length) this.startBluff();
    else this.afterPictures();
  }

  // ---------- Lügen und Abstimmen ----------
  private startBluff() {
    this.lies.clear();
    this.rejected.clear();
    this.votes.clear();
    this.laughs.clear();
    this.options = [];
    this.beats = [];
    this.gains = new Map();
    this.enter("bluff", bluffMs);
  }

  // Wer lügt und abstimmt: alle außer dem Künstler des aktuellen Bildes.
  private guesses(seat: number) {
    return this.players.some((p) => p.seat === seat) && this.picture?.artist !== seat;
  }

  private lie(seat: number, input: unknown) {
    const text = cleanTitle(input);
    if (text === undefined || !this.guesses(seat) || this.lies.has(seat)) return;
    // Zwei gleiche oder fast gleiche Titel verrieten das Original. Davon erfährt nur dieses Handy.
    const reason: DrawRejection | undefined = tooClose(text, this.picture!.prompt.text)
      ? "original"
      : [...this.lies.values()].some((other) => titleKey(other) === titleKey(text))
        ? "taken"
        : undefined;
    if (reason) {
      this.rejected.set(seat, { n: (this.rejected.get(seat)?.n ?? 0) + 1, reason });
      this.notify();
      return;
    }
    this.lies.set(seat, text);
    if (!this.closeIfDone()) this.notify();
  }

  // Füllt auf mindestens vier Titel auf: eigene Haus-Lügen des Bildes, dann die noch nicht ausgeteilter
  // Prompts der aktiven Packs, zuletzt das Standard-Pack der Sprache.
  private houseOptions({ text, decoys = [] }: Prompt) {
    const taken = [text, ...this.lies.values()];
    const spare = (prompts: readonly Prompt[], gone: Set<string>) =>
      prompts.filter((p) => !gone.has(p.id)).flatMap((p) => p.decoys ?? []);
    const standard = packs.find((p) => p.id === defaultPack[this.setup.lang])!;
    return houseLies(
      minOptions - taken.length,
      taken,
      [decoys, spare(this.pool(), this.used), spare(standard.prompts, this.dealt)],
      this.housed,
    );
  }

  // Erst mischen, dann IDs vergeben: Reihenfolge und Kennung verraten keine Herkunft.
  private startVote() {
    const { prompt } = this.queue[this.index];
    this.options = shuffle(cryptoRng, [
      { text: prompt.text, real: true, authors: [] as number[] },
      ...[...this.lies].map(([seat, text]) => ({ text, real: false, authors: [seat] })),
      ...this.houseOptions(prompt).map((text) => ({ text, real: false, authors: [] })),
    ]).map((option) => ({ ...option, id: randomUUID() }));
    this.enter("vote", voteMs);
  }

  // Stimme und Lacher kommen in einer Aktion, damit die Phase nicht vor dem Lacher schließt.
  private vote(seat: number, input: unknown, laugh: unknown) {
    if (!this.guesses(seat) || this.votes.has(seat)) return;
    const allowed = (id: unknown) =>
      this.options.find((o) => o.id === id && !o.authors.includes(seat));
    const chosen = allowed(input);
    const funny = this.setup.laughs && laugh !== undefined ? allowed(laugh) : undefined;
    if (!chosen || (this.setup.laughs && laugh !== undefined && !funny)) return;
    this.votes.set(seat, chosen.id);
    if (funny) this.laughs.set(seat, funny.id);
    if (!this.closeIfDone()) this.notify();
  }

  private voters(option: Option) {
    return [...this.votes].filter(([, id]) => id === option.id).map(([seat]) => seat);
  }

  private laughsFor(option: Option) {
    return [...this.laughs.values()].filter((id) => id === option.id).length;
  }

  // ---------- Enthüllung ----------
  private startReveal() {
    const { artist } = this.queue[this.index];
    const add = (seat: number, points: number) =>
      this.gains.set(seat, (this.gains.get(seat) ?? 0) + points);
    for (const option of this.options) {
      for (const seat of this.voters(option))
        if (option.real) {
          add(seat, foundPoints);
          add(artist, artistPoints);
        } else for (const author of option.authors) add(author, trapPoints);
      // Lacher auf das Original oder eine Haus-Lüge zählen für niemanden, beide haben hier keine Autoren.
      const laughs = this.laughsFor(option);
      if (laughs) for (const author of option.authors) add(author, laughs * laughPoints);
    }
    const traps = this.options
      .filter((o) => !o.real && this.voters(o).length)
      .sort((a, b) => this.voters(a).length - this.voters(b).length);
    this.beats = [
      ...traps.map((o): Beat => ({ beat: "trap", option: o.id })),
      { beat: "truth", option: this.options.find((o) => o.real)!.id },
      ...(this.laughs.size ? [{ beat: "laughs" } as const] : []),
      { beat: "scores" },
    ];
    this.at = -1;
    this.nextBeat();
  }

  private nextBeat() {
    this.at++;
    const current = this.beats[this.at];
    if (!current) {
      if (this.index + 1 < this.queue.length) {
        this.index++;
        this.startBluff();
      } else this.afterPictures();
      return;
    }
    // Der Punktestand ändert sich erst mit diesem Takt, vorher verriete er das Ergebnis.
    if (current.beat === "scores")
      for (const player of this.players) {
        player.points += this.gains.get(player.seat) ?? 0;
        for (const option of this.options)
          if (option.authors.includes(player.seat)) player.laughs += this.laughsFor(option);
      }
    const traps = this.beats.filter((b) => b.beat === "trap").length;
    const length = { trap: traps > 3 ? 2200 : 3000, truth: 4000, laughs: 2500, scores: 8000 };
    this.enter("reveal", length[current.beat]);
  }

  private afterPictures() {
    if (this.round < this.rounds) return this.startRound();
    this.dispose();
    this.enter("finished", 0);
  }

  private tick() {
    if (this.paused || !this.players.some((p) => this.online(p.seat))) return;
    for (const { seat } of this.players)
      if (this.online(seat)) this.away.delete(seat);
      else this.away.set(seat, (this.away.get(seat) ?? 0) + tickMs);
    if (this.waiting || this.closeIfDone()) return;
    this.left -= tickMs;
    if (this.phase === "reveal") {
      if (this.left <= 0) this.nextBeat();
    } else if (this.left <= -overrunMs) this.closePhase();
    else if (this.left <= rushMs && this.left + tickMs > rushMs) this.notify(); // einmal, für die Musik am TV
  }

  // Einzige Stelle für Ansichten. Felder werden einzeln aufgebaut, damit nichts Geheimes mitrutscht:
  // In draw gehen Prompt und Striche nur an den eigenen Platz, nie an TV, Mitspieler oder Zuschauer.
  // In bluff und vote steht nirgends, wer gezeichnet oder gelogen hat; das gibt erst der passende Takt frei.
  view(seat: number): DrawView {
    const { phase, picture } = this;
    const beat = phase === "reveal" ? this.beats[this.at] : undefined;
    const solved = !!beat && beat.beat !== "trap"; // ab „truth“ ist alles bis auf Lacher und Punkte offen
    const laughed = beat?.beat === "laughs" || beat?.beat === "scores";
    const opened = new Set(
      phase === "reveal" ? this.beats.slice(0, this.at + 1).map((b) => b.option) : [],
    );
    const list: (Candidate & { points?: number })[] =
      phase === "setup" ? this.candidates : this.players;
    const view: DrawView = {
      id: this.id,
      lang: this.setup.lang,
      phase,
      step: this.step,
      paused: this.paused,
      waiting: this.waiting,
      round: this.round,
      rounds: this.rounds,
      laughs: this.setup.laughs,
      clock:
        phase === "draw" || phase === "bluff" || phase === "vote"
          ? { left: Math.max(0, this.left), total: this.total }
          : undefined,
      seats: list.map((p) => ({
        seat: p.seat,
        name: p.name,
        character: p.character,
        online: this.online(p.seat),
        points: p.points ?? 0,
        drawn: phase === "draw" ? !!this.drafts.get(p.seat)?.done : undefined,
      })),
      // Nur Zahlen, und `total` bleibt fest: Wer nie abgibt, wäre sonst als Künstler erkennbar.
      progress:
        phase === "bluff" || phase === "vote"
          ? {
              done: phase === "bluff" ? this.lies.size : this.votes.size,
              total: this.players.length - 1,
            }
          : undefined,
      picture: picture && {
        index: this.index + 1,
        count: this.queue.length,
        palette: picture.palette,
        strokes: seat === 0 ? picture.strokes : undefined,
        artist: solved ? picture.artist : undefined,
      },
      options:
        phase === "vote" || phase === "reveal"
          ? this.options.map((o) =>
              solved || opened.has(o.id)
                ? {
                    id: o.id,
                    text: o.real ? o.text : display(o.text, this.setup.lang),
                    isReal: o.real,
                    authors: o.real || o.authors.length ? [...o.authors] : ["house" as const],
                    voters: this.voters(o),
                    laughs: laughed ? this.laughsFor(o) : undefined,
                  }
                : { id: o.id, text: display(o.text, this.setup.lang) },
            )
          : undefined,
      reveal: beat && {
        beat: beat.beat,
        option: beat.option,
        gains:
          beat.beat === "scores"
            ? [...this.gains].map(([seat, points]) => ({ seat, points }))
            : undefined,
      },
    };
    if (phase === "finished") {
      const most = Math.max(...this.players.map((p) => p.points));
      view.champions = this.players.filter((p) => p.points === most).map((p) => p.seat);
      const laughs = Math.max(...this.players.map((p) => p.laughs));
      if (laughs)
        view.jokers = {
          seats: this.players.filter((p) => p.laughs === laughs).map((p) => p.seat),
          laughs,
        };
      if (seat === 0)
        view.gallery = this.gallery.map((p) => ({
          title: p.prompt.text,
          artist: p.artist,
          palette: p.palette,
          strokes: p.strokes,
        }));
    }
    if (phase === "setup")
      view.setup = {
        lang: this.setup.lang,
        rounds: this.setup.rounds,
        seconds: this.setup.seconds,
        packs: [...this.setup.packs],
        laughs: this.setup.laughs,
        available: this.available(this.setup.lang).map((p) => ({
          id: p.id,
          title: p.title,
          note: p.note,
          count: p.prompts.length,
        })),
        problem: this.problem(),
      };
    // Zuschauer sehen, was am Fernseher schon aufgelöst wurde: Titel und Künstler, nie Striche. Das laufende Bild
    // zählt erst ab „truth“ dazu, alle späteren fehlen ganz.
    if (seat > 0 && phase !== "setup" && !list.some((p) => p.seat === seat)) {
      const open = picture
        ? this.gallery.length - this.queue.length + this.index + Number(solved)
        : this.gallery.length;
      view.exhibited = this.gallery
        .slice(0, open)
        .map((p) => ({ title: p.prompt.text, artist: p.artist }));
    }
    if (seat > 0 && list.some((p) => p.seat === seat)) {
      const draft = phase === "draw" ? this.drafts.get(seat) : undefined;
      const artist = picture?.artist === seat;
      view.me = {
        role: picture && (artist ? "artist" : "guesser"),
        prompt: draft ? draft.prompt.text : artist ? picture.prompt.text : undefined,
        palette: draft?.palette,
        strokes: draft?.strokes,
        undo: draft && !draft.undone,
        done: draft?.done,
        lie: picture && this.lies.get(seat),
        rejected: phase === "bluff" ? this.rejected.get(seat) : undefined,
        own: picture && this.options.find((o) => o.authors.includes(seat))?.id,
        voted: picture && this.votes.get(seat),
        laughed: picture && this.laughs.get(seat),
      };
    }
    return view;
  }
}
