import { randomInt, randomUUID } from "node:crypto";
import {
  clocks,
  cleanText,
  handSize,
  langs,
  maxInsider,
  minPlayers,
  reactionMs,
  reactions,
  targets,
  type CahAuthor,
  type CahBlack,
  type CahCard,
  type CahClock,
  type CahLang,
  type CahMode,
  type CahPhase,
  type CahReaction,
  type CahSetup,
  type CahTarget,
  type CahView,
} from "../../shared/cah.ts";
import { cryptoRng, shuffle } from "../tavern/rng.ts";
import { decks, defaultDecks, loadCustom, packMatchesLang, Pile, type Deck } from "./decks.ts";

type Candidate = { seat: number; name: string; character: number };
type Player = Candidate & { points: number; hand: CahCard[]; blanks: number; reset: boolean };
type Submission = { id: string; author: CahAuthor; cards: CahCard[] };

// Was eine Revanche übernimmt: Optionen und eingeworfene Insider-Karten.
export type CahCarry = { setup: CahSetup; insiders: Map<number, string[]> };

const tickMs = 500;
export const graceMs = 15_000; // Schonfrist für gesperrte Handys
export const resultMs = 10_000;
const reactionKeep = 8;
const jokers = new WeakSet<CahCard>(); // Blanko-Karten: kommen nie auf den Ablagestapel

// Kein Anstand / No Decency: Zustandsautomat setup → select → reveal → judge → result → … → finished.
export class Cah {
  readonly id = randomUUID();
  phase: CahPhase = "setup";
  setup: CahSetup;
  private readonly candidates: Candidate[];
  private readonly packs: Deck[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly insiders = new Map<number, string[]>();
  private players: Player[] = [];
  private round = 0;
  private step = 0;
  private czar?: number;
  private black?: CahBlack;
  private blacks?: Pile<CahBlack>;
  private whites?: Pile<CahCard>;
  private submissions: Submission[] = [];
  private votes = new Map<number, string>(); // Platz → Einreichungs-ID
  private open = 0; // so viele Einreichungen liegen offen
  private winners: Submission[] = [];
  private botPoints = 0;
  private left = 0; // Restzeit der Enthüllung
  private clockLeft?: number; // Restzeit von Auswahl bzw. Abstimmung in ms
  private time = 0; // eigene Uhr, läuft mit dem Takt
  private readonly cooldown = new Map<number, number>();
  private feed: { n: number; kind: CahReaction }[] = [];
  private reacted = 0;
  private readonly away = new Map<number, number>(); // Offline-Dauer je Platz
  private timer?: NodeJS.Timeout;

  constructor(
    players: Candidate[],
    notify: () => void,
    online: (seat: number) => boolean,
    previous?: CahCarry,
  ) {
    this.candidates = players.map(({ seat, name, character }) => ({ seat, name, character }));
    this.notify = notify;
    this.online = online;
    const custom = loadCustom();
    this.packs = custom ? [...decks, custom] : [...decks];
    const initialLang: CahLang =
      previous && langs.includes(previous.setup.lang) ? previous.setup.lang : "de";
    this.setup = {
      lang: initialLang,
      mode: "czar",
      target: 5,
      clock: 0,
      decks: this.defaultSelection(initialLang),
      blanks: 1,
      rando: this.candidates.length === 3,
      pairs: true,
      mulligan: false,
      insider: false,
    };
    if (previous) {
      const available = this.packsFor(initialLang);
      const chosen = previous.setup.decks.filter((id) => available.some((d) => d.id === id));
      this.setup = {
        ...previous.setup,
        lang: initialLang,
        rando: this.candidates.length === 3, // folgt immer der aktuellen Runde
        decks: chosen.length ? chosen : this.defaultSelection(initialLang),
      };
      for (const [seat, texts] of previous.insiders)
        if (this.candidates.some((c) => c.seat === seat)) this.insiders.set(seat, [...texts]);
    }
  }

  private packsFor(lang: CahLang): Deck[] {
    const matching = this.packs.filter((d) => packMatchesLang(d, lang));
    return matching.length ? matching : this.packs;
  }

  private defaultSelection(lang: CahLang): string[] {
    const available = this.packsFor(lang);
    const chosen = defaultDecks[lang].filter((id) => available.some((d) => d.id === id));
    return chosen.length ? chosen : [available[0].id];
  }

  carry(): CahCarry {
    return {
      setup: { ...this.setup, decks: [...this.setup.decks] },
      insiders: new Map([...this.insiders].map(([seat, texts]) => [seat, [...texts]])),
    };
  }

  dispose() {
    clearInterval(this.timer);
  }

  // Ohne Fernseher sieht niemand das Geschehen: Dann ruht die Partie.
  private get paused() {
    return this.phase !== "setup" && this.phase !== "finished" && !this.online(0);
  }

  private get vote() {
    return this.setup.mode === "vote";
  }

  // Einziger Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object" || step !== this.step || this.paused) return;
    const a = action as Record<string, unknown>;
    const host = seat === 0;
    const czar = seat === this.czar;
    const czarAway = this.czar !== undefined && !this.online(this.czar);
    if (a.type === "react") {
      this.react(seat, a.kind);
      return;
    }
    switch (this.phase) {
      case "setup":
        if (host && a.type === "setup") this.configure(a.setup);
        else if (host && a.type === "begin") this.begin();
        else if (a.type === "insider") this.insider(seat, a.texts);
        return;
      case "select":
        if (a.type === "submit") this.submit(seat, a.cards);
        else if (a.type === "mulligan") this.mulligan(seat);
        else if (host && a.type === "close" && this.submissions.length) this.startReveal();
        return;
      case "reveal":
        if (a.type === "reveal" && (this.vote || czarAway ? host : czar)) this.revealNext();
        return;
      case "judge":
        if (this.vote) {
          if (a.type === "pick") this.castVote(seat, a.submission);
          else if (host && a.type === "close" && this.votes.size) this.tally();
        } else if (czar && a.type === "pick") {
          const chosen = this.submissions.find((s) => s.id === a.submission);
          if (chosen) this.finishRound([chosen]);
        } else if (host && czarAway && a.type === "skip") this.finishRound([], true);
        return;
      case "result":
        if (a.type === "next" && (host || czar)) this.advance();
    }
  }

  private configure(input: unknown) {
    if (!input || typeof input !== "object") return;
    const s = input as Record<string, unknown>;
    const lang: CahLang = s.lang === undefined ? this.setup.lang : (s.lang as CahLang);
    if (
      !langs.includes(lang) ||
      (s.mode !== "czar" && s.mode !== "vote") ||
      !targets.includes(s.target as CahTarget) ||
      !clocks.includes(s.clock as CahClock) ||
      (s.blanks !== 0 && s.blanks !== 1 && s.blanks !== 2) ||
      typeof s.rando !== "boolean" ||
      typeof s.pairs !== "boolean" ||
      typeof s.mulligan !== "boolean" ||
      typeof s.insider !== "boolean" ||
      !Array.isArray(s.decks)
    )
      return;
    const available = this.packsFor(lang);
    const switched = lang !== this.setup.lang;
    const validDecks =
      s.decks.length > 0 &&
      new Set(s.decks).size === s.decks.length &&
      s.decks.every((id) => available.some((d) => d.id === id));
    if (!validDecks && !switched) return;
    const nextDecks = validDecks ? [...(s.decks as string[])] : this.defaultSelection(lang);
    this.setup = {
      lang,
      mode: s.mode as CahMode,
      target: s.target as CahTarget,
      clock: s.clock as CahClock,
      decks: nextDecks,
      blanks: s.blanks,
      rando: s.rando,
      pairs: s.pairs,
      mulligan: s.mulligan,
      insider: s.insider,
    };
    this.notify();
  }

  // Insider-Karten im Setup: ersetzen die eigenen, nur mit eingeschalteter Option.
  private insider(seat: number, input: unknown) {
    if (
      !this.setup.insider ||
      !this.candidates.some((c) => c.seat === seat) ||
      !Array.isArray(input) ||
      input.length > maxInsider
    )
      return;
    const texts: string[] = [];
    for (const item of input) {
      const text = cleanText(item);
      if (text === undefined) return;
      if (!texts.some((t) => t.toLowerCase() === text.toLowerCase())) texts.push(text);
    }
    if (texts.length) this.insiders.set(seat, texts);
    else this.insiders.delete(seat);
    this.notify();
  }

  private cards() {
    const chosen = this.packsFor(this.setup.lang).filter((d) => this.setup.decks.includes(d.id));
    const insider = this.setup.insider
      ? this.candidates
          .filter((c) => this.online(c.seat))
          .flatMap((c) => this.insiders.get(c.seat) ?? [])
          .map((text, i) => ({ id: "insider-" + (i + 1), text }))
      : [];
    return {
      black: chosen.flatMap((d) => d.black).filter((c) => this.setup.pairs || c.pick === 1),
      white: [...chosen.flatMap((d) => d.white), ...insider],
      insider: insider.length,
    };
  }

  // Warum die Partie noch nicht beginnen kann.
  private problem() {
    const en = this.setup.lang === "en";
    const count = this.candidates.filter((c) => this.online(c.seat)).length;
    if (count < minPlayers)
      return en
        ? "At least three phones must be connected."
        : "Es müssen mindestens drei Handys verbunden sein.";
    const { black, white } = this.cards();
    if (black.length < 10 || white.length < 10 * count + 2)
      return en
        ? "Not enough cards for this group. Enable another deck."
        : "Zu wenige Karten für diese Runde. Wählt ein weiteres Deck.";
  }

  private begin() {
    if (this.problem()) return;
    const { black, white } = this.cards();
    this.blacks = new Pile(black);
    this.whites = new Pile(white);
    this.players = this.candidates
      .filter((c) => this.online(c.seat))
      .map((c) => ({ ...c, points: 0, hand: [], blanks: this.setup.blanks, reset: false }));
    this.botPoints = 0;
    this.czar = this.vote ? undefined : this.players[randomInt(this.players.length)].seat;
    this.timer = setInterval(() => this.tick(), tickMs);
    this.timer.unref();
    this.startRound();
  }

  private deal(player: Player) {
    while (player.hand.length < handSize) {
      const card = this.whites!.take();
      if (!card) break;
      player.hand.push(card);
    }
  }

  private startRound() {
    for (const player of this.players) this.deal(player);
    this.round++;
    this.black = this.blacks!.take();
    this.submissions = [];
    this.votes.clear();
    this.open = 0;
    this.winners = [];
    this.enter("select");
  }

  private enter(phase: CahPhase) {
    this.phase = phase;
    this.step++;
    const timed = phase === "select" || (phase === "judge" && this.vote);
    this.clockLeft = timed && this.setup.clock ? this.setup.clock * 1000 : undefined;
    this.notify();
  }

  private submit(seat: number, input: unknown) {
    const player = this.players.find((p) => p.seat === seat);
    if (
      !player ||
      seat === this.czar ||
      this.submissions.some((s) => s.author === seat) ||
      !Array.isArray(input) ||
      input.length !== this.black!.pick
    )
      return;
    const picked: CahCard[] = [];
    let blanks = 0;
    for (const item of input) {
      if (!item || typeof item !== "object") return;
      const pick = item as Record<string, unknown>;
      if (typeof pick.card === "string") {
        const card = player.hand.find((c) => c.id === pick.card);
        if (!card || picked.includes(card)) return;
        picked.push(card);
      } else {
        // Blanko-Joker: höchstens einer je Abgabe, nur mit Restguthaben.
        const text = cleanText(pick.blank);
        if (text === undefined || ++blanks > 1 || blanks > player.blanks) return;
        const card = { id: "blank-" + randomUUID(), text };
        jokers.add(card);
        picked.push(card);
      }
    }
    player.hand = player.hand.filter((c) => !picked.includes(c));
    player.blanks -= blanks;
    this.submissions.push({ id: randomUUID(), author: seat, cards: picked });
    if (!this.closeIfDone()) this.notify();
  }

  private mulligan(seat: number) {
    const player = this.players.find((p) => p.seat === seat);
    if (
      !this.setup.mulligan ||
      !player ||
      player.reset ||
      seat === this.czar ||
      this.submissions.some((s) => s.author === seat)
    )
      return;
    player.reset = true;
    this.whites!.discard(...player.hand);
    player.hand = [];
    this.deal(player);
    this.notify();
  }

  // Alle abgegeben? Wer länger als die Schonfrist offline ist, hält niemanden auf.
  private closeIfDone() {
    const missing = this.players.some(
      (p) =>
        p.seat !== this.czar &&
        !this.submissions.some((s) => s.author === p.seat) &&
        (this.away.get(p.seat) ?? 0) < graceMs,
    );
    if (missing || !this.submissions.length) return false;
    this.startReveal();
    return true;
  }

  private startReveal() {
    // Der Bot legt erst jetzt nach, und nur, wenn ein Mensch mitspielt: davor ist er nirgends zu sehen.
    if (this.setup.rando) {
      const cards: CahCard[] = [];
      for (let i = 0; i < this.black!.pick; i++) {
        const card = this.whites!.take();
        if (card) cards.push(card);
      }
      if (cards.length === this.black!.pick)
        this.submissions.push({ id: randomUUID(), author: "rando", cards });
      else this.whites!.discard(...cards);
    }
    // Mischen und neue IDs: Reihenfolge und Kennung verraten keinen Autor.
    this.submissions = shuffle(cryptoRng, this.submissions).map((s) => ({
      ...s,
      id: randomUUID(),
    }));
    this.enter("reveal");
  }

  // Jede Antwort bleibt groß stehen, bis weitergeschaltet wird, auch die letzte: Erst der Druck danach wertet.
  private revealNext() {
    if (this.open < this.submissions.length) {
      this.open++;
      this.enter("reveal");
    } else if (this.submissions.length === 1) this.finishRound([this.submissions[0]]); // kampflos
    else this.enter("judge");
  }

  // Abstimmung: stimmt jeder, der noch mitzieht, ab? Mindestens eine Stimme ist nötig.
  private closeIfVoted() {
    const missing = this.players.some(
      (p) => !this.votes.has(p.seat) && (this.away.get(p.seat) ?? 0) < graceMs,
    );
    if (missing || !this.votes.size) return false;
    this.tally();
    return true;
  }

  private castVote(seat: number, input: unknown) {
    const chosen = this.submissions.find((s) => s.id === input);
    if (!chosen || chosen.author === seat || this.votes.has(seat)) return;
    if (!this.players.some((p) => p.seat === seat)) return;
    this.votes.set(seat, chosen.id);
    if (!this.closeIfVoted()) this.notify();
  }

  private count(submission: Submission) {
    let n = 0;
    for (const id of this.votes.values()) if (id === submission.id) n++;
    return n;
  }

  // Gleichstand: alle mit den meisten Stimmen punkten. Ohne Stimmen gibt es keinen Punkt.
  private tally() {
    const most = Math.max(0, ...this.submissions.map((s) => this.count(s)));
    this.finishRound(most ? this.submissions.filter((s) => this.count(s) === most) : []);
  }

  // Ohne Wertung (`refund`) bekommen alle ihren Blanko-Joker zurück.
  private finishRound(winners: Submission[] = [], refund = false) {
    this.winners = winners;
    for (const { author } of winners) {
      if (author === "rando") this.botPoints++;
      else {
        const player = this.players.find((p) => p.seat === author);
        if (player) player.points++;
      }
    }
    if (refund)
      for (const s of this.submissions) {
        const player = this.players.find((p) => p.seat === s.author);
        if (player) player.blanks += s.cards.filter((c) => jokers.has(c)).length;
      }
    this.left = resultMs;
    this.enter("result");
  }

  private champions(): CahAuthor[] {
    const list: CahAuthor[] = this.players
      .filter((p) => p.points >= this.setup.target)
      .map((p) => p.seat);
    if (this.setup.rando && this.botPoints >= this.setup.target) list.push("rando");
    return list;
  }

  private get waiting() {
    return (
      this.phase === "result" &&
      !this.champions().length &&
      this.players.filter((p) => this.online(p.seat)).length < 2
    );
  }

  private advance() {
    if (this.champions().length) {
      this.dispose();
      this.enter("finished");
      return;
    }
    if (this.waiting) return;
    this.whites!.discard(
      ...this.submissions.flatMap((s) => s.cards).filter((c) => !jokers.has(c)),
    );
    this.blacks!.discard(this.black!);
    if (!this.vote) {
      // Nächster verbundener Platz; `waiting` garantiert, dass es einen gibt.
      const from = this.players.findIndex((p) => p.seat === this.czar);
      for (let i = 1; i <= this.players.length; i++) {
        const next = this.players[(from + i) % this.players.length];
        if (!this.online(next.seat)) continue;
        this.czar = next.seat;
        break;
      }
    }
    this.startRound();
  }

  // Reaktionen: nur ab Aufdecken, 2 s Pause je Platz, ohne Namen am TV.
  private react(seat: number, kind: unknown) {
    if (
      (this.phase !== "reveal" && this.phase !== "judge" && this.phase !== "result") ||
      !reactions.includes(kind as CahReaction) ||
      !this.players.some((p) => p.seat === seat) ||
      this.time < (this.cooldown.get(seat) ?? 0)
    )
      return;
    this.cooldown.set(seat, this.time + reactionMs);
    this.feed = [...this.feed, { n: ++this.reacted, kind: kind as CahReaction }].slice(-reactionKeep);
    this.notify();
  }

  private tick() {
    this.time += tickMs;
    if (this.paused) return;
    for (const { seat } of this.players)
      if (this.online(seat)) this.away.delete(seat);
      else this.away.set(seat, (this.away.get(seat) ?? 0) + tickMs);
    if (this.phase === "select" && this.closeIfDone()) return;
    if (this.phase === "judge" && this.vote && this.closeIfVoted()) return;
    if (this.phase === "result" && !this.waiting) {
      this.left -= tickMs;
      if (this.left <= 0) this.advance();
      return;
    }
    // Ist niemand mehr online, wartet auch die Uhr; es gibt keine Leerrunden.
    if (this.clockLeft === undefined || !this.players.some((p) => this.online(p.seat))) return;
    const before = Math.ceil(this.clockLeft / 1000);
    this.clockLeft = Math.max(0, this.clockLeft - tickMs);
    if (this.clockLeft > 0) {
      if (Math.ceil(this.clockLeft / 1000) !== before) this.notify();
    } else if (this.phase === "select") {
      // Wer nicht abgegeben hat, setzt aus. Ohne Einreichung: betretenes Schweigen.
      if (this.submissions.length) this.startReveal();
      else this.finishRound();
    } else this.tally();
  }

  // Einzige Stelle für Ansichten. Felder werden einzeln aufgebaut, damit nichts Geheimes mitrutscht.
  view(seat: number): CahView {
    const solved = this.phase === "result" || this.phase === "finished";
    const voting = this.phase === "judge" && this.vote;
    const list: (Candidate & { points?: number })[] =
      this.phase === "setup" ? this.candidates : this.players;
    const view: CahView = {
      id: this.id,
      lang: this.setup.lang,
      phase: this.phase,
      round: this.round,
      step: this.step,
      paused: this.paused,
      waiting: this.waiting,
      mode: this.setup.mode,
      target: this.setup.target,
      czar: this.czar,
      black: this.black && { text: this.black.text, pick: this.black.pick },
      clock:
        this.clockLeft === undefined
          ? undefined
          : { left: Math.ceil(this.clockLeft / 1000), total: this.setup.clock },
      seats: list.map((p) => ({
        seat: p.seat,
        name: p.name,
        character: p.character,
        online: this.online(p.seat),
        points: p.points ?? 0,
        done: voting
          ? this.votes.has(p.seat)
          : this.submissions.some((s) => s.author === p.seat),
      })),
      rando:
        this.setup.rando && this.phase !== "setup" ? { points: this.botPoints } : undefined,
      // Während der Auswahl nur die Anzahl über `done`, nie die Abgabereihenfolge.
      submissions:
        this.phase === "select"
          ? []
          : this.submissions.map((s, i) =>
              i < this.open
                ? {
                    id: s.id,
                    texts: s.cards.map((c) => c.text),
                    author: solved ? s.author : undefined,
                    votes: solved && this.vote ? this.count(s) : undefined,
                  }
                : {},
            ),
      winners: solved ? this.winners.map((s) => s.id) : undefined,
      champions: this.phase === "finished" ? this.champions() : undefined,
      reactions: seat === 0 ? this.feed.map((r) => ({ n: r.n, kind: r.kind })) : undefined,
    };
    if (this.phase === "setup") {
      const { insider } = this.cards();
      view.setup = {
        lang: this.setup.lang,
        mode: this.setup.mode,
        target: this.setup.target,
        clock: this.setup.clock,
        decks: [...this.setup.decks],
        blanks: this.setup.blanks,
        rando: this.setup.rando,
        pairs: this.setup.pairs,
        mulligan: this.setup.mulligan,
        insider: this.setup.insider,
        insiderCount: insider,
        packs: this.packsFor(this.setup.lang).map((d) => ({
          id: d.id,
          lang: d.lang,
          title: d.title,
          note: d.note,
          black: d.black.length,
          white: d.white.length,
        })),
        problem: this.problem(),
      };
    }
    const own = seat > 0 && list.some((p) => p.seat === seat);
    if (own) {
      const player = this.players.find((p) => p.seat === seat);
      const mine = this.submissions.findIndex((s) => s.author === seat);
      view.me = {
        hand: player?.hand.map(({ id, text }) => ({ id, text })) ?? [],
        blanks: player?.blanks ?? 0,
        mulligan:
          this.phase === "select" &&
          this.setup.mulligan &&
          !!player &&
          !player.reset &&
          seat !== this.czar &&
          mine < 0,
        insider:
          this.phase === "setup" && this.setup.insider
            ? [...(this.insiders.get(seat) ?? [])]
            : undefined,
        submitted: this.submissions.find((s) => s.author === seat)?.cards.map((c) => c.text),
        own: mine >= 0 && mine < this.open ? this.submissions[mine].id : undefined,
        voted: this.votes.get(seat),
      };
    }
    return view;
  }
}
