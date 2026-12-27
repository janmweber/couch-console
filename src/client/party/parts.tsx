// Ebbe & Flut: Farben, Zeichen und Texte, gleich auf Fernseher und Handy.
import type { CSSProperties } from "react";
import {
  boards,
  prizes,
  rainCoins,
  rushRounds,
  zoneOf,
  type AwardKind,
  type BoardId,
  type FieldKind,
  type PartyInvest,
  type PartyItem,
  type PartyNode,
  type PartyRaid,
  type PartyView,
  type MiniKind,
} from "../../shared/party.ts";
import { gameCatalog } from "../../shared/gameCatalog.ts";
import { topStake, type HarborTower } from "../../shared/partyBoards/harbor.ts";
import { priceSteps } from "../../shared/partyBoards/volcano.ts";
import { colors } from "../duel/Booths.tsx";
import { itemName } from "./items.tsx";

export const seatColor = (seat: number) => colors[(seat - 1) % colors.length];
export const seatStyle = (seat: number) => ({ "--hue": seatColor(seat) }) as CSSProperties;
export const seatOf = (game: PartyView, seat?: number) => game.seats.find((s) => s.seat === seat);

// Jeder Feldtyp hat Farbe und Zeichen, jedes Brett seine eigenen: Strand auf der Insel, Glut und Gold am Vulkan, Anker und
// Dublonen am Hafen. Pfade liegen in einem Quadrat von 100 × 100, gezeichnet als Linie. ink: Farbe des Zeichens, sonst Weiß.
export type FieldLook = { color: string; ink?: string; text?: string; path?: string };
const beach: Record<FieldKind, FieldLook> = {
  blue: { color: "#2a78dc", path: "M18 44q16-18 32 0t32 0M18 64q16-18 32 0t32 0" },
  red: { color: "#e2463f", path: "M32 62a18 14 0 0 0 36 0a18 14 0 0 0-36 0M34 52L22 40m0 0q-6-14 8-16m36 28 12-12m0 0q6-14-8-16M36 74l-8 8m36-8 8 8" },
  event: { color: "#2a9d57", text: "?" },
  shop: { color: "#f5901c", path: "M26 42h48l-5 38H31zM38 42q0-20 12-20t12 20" },
  steal: { color: "#7646c4", text: "K" },
  versus: { color: "#cf3f8c", text: "VS" },
  bank: { color: "#ecb524", path: "M50 78L20 46q2-22 30-24 28 2 30 24zM50 78V24M50 78L34 27M50 78l16-51" },
  summit: { color: "#e8a417", path: "M50 20l9 20 22 2-17 14 5 22-19-12-19 12 5-22-17-14 22-2z" },
  tower: { color: "#e8a417", path: "M32 80V44h-6V22h12v9h6v-9h12v9h6v-9h12v22h-6v36zM43 80V65q7-9 14 0v15" },
};
export const fieldLooks: Record<BoardId, Record<FieldKind, FieldLook>> = {
  island: beach,
  volcano: {
    ...beach,
    // Vulkan mit Rauchfahne
    blue: { color: "#2f66a8", ink: "#ffd35c", path: "M10 80l28-38 6 8 6-8 6 8 6-8 28 38zM48 29a7 7 0 1 0-.1 0M64 16a4 4 0 1 0-.1 0" },
    // Flamme
    red: { color: "#c8321c", ink: "#ffe0a8", path: "M52 14q4 18 18 30 8 9 8 21a28 20 0 0 1-56 0q0-12 9-22 1 9 9 12-4-23 12-41zM50 82q-11-3-8-13l8-10 8 10q3 10-8 13z" },
    // Ausbruch: Funkenkranz um das Fragezeichen
    event: { color: "#2f8a55", ink: "#ffe6a3", text: "?", path: "M50 8v10M20 20l8 8M80 20l-8 8M8 50h10M82 50h10M20 80l8-8M80 80l-8-8M50 82v10" },
    // Tonkrug
    shop: { color: "#d9741a", path: "M37 20h26M42 20q3 11-6 19-13 12-7 27 5 16 21 16t21-16q6-15-7-27-9-8-6-19M33 45q-13-2-9 11M67 45q13-2 9 11" },
    // Diebesmaske
    steal: { color: "#6a3aa8", ink: "#ffe6a3", path: "M14 40q20-10 36 3 16-13 36-3-1 26-20 26-11 0-16-11-5 11-16 11-19 0-20-26zM27 48h11M62 48h11" },
    versus: { color: "#b53a70", ink: "#ffe6a3", text: "VS" },
    // Feuerkristall im Gipfel-Tempel
    summit: { color: "#e8a417", path: "M50 10l13 20v52H37V30zM37 82L17 70l4-28 16 18M63 82l20-16-7-30-13 20" },
  },
  harbor: {
    ...beach,
    // Golddublone mit Anker
    blue: { color: "#2a62a8", ink: "#ffd978", path: "M50 34v44M38 44h24M50 34a8 8 0 1 0-.1 0M24 60q5 18 26 18t26-18M24 60l-6 8M76 60l6 8M50 8a42 42 0 1 0 .1 0" },
    // Zoll: Warnkreuz im Achteck
    red: { color: "#c8452f", ink: "#fff2dc", path: "M33 12h34l21 21v34L67 88H33L12 67V33zM36 36l28 28M64 36L36 64" },
    // Steuerrad um das Fragezeichen
    event: { color: "#2f8a5f", ink: "#fff2dc", text: "?", path: "M50 22a28 28 0 1 0 .1 0M50 6v16M50 78v16M6 50h16M78 50h16M19 19l11 11M70 70l11 11M81 19L70 30M30 70L19 81" },
    // Marktstand mit Markise
    shop: { color: "#d67c1f", path: "M16 42l9-22h50l9 22q-8 11-17 0-9 11-17 0-8 11-17 0-9 11-17 0zM25 50v30h50V50M42 80V64h16v16" },
    // Enterhaken
    steal: { color: "#6a45a0", ink: "#ffd978", path: "M50 22v46M50 68q-2 16-18 14-11-2-12-16M50 68q2 16 18 14 11-2 12-16M20 66l-6 8M80 66l6 8M50 8a7 7 0 1 0 .1 0" },
    versus: { color: "#b53d78", ink: "#fff2dc", text: "VS" },
    tower: { color: "#d9981c", path: beach.tower.path },
  },
};

const listed = new Intl.ListFormat("de", { type: "conjunction" });
export const coinText = (n: number) => n + (n === 1 ? " Münze" : " Münzen");
// Was man auf jedem Brett sammelt (intern überall „pearl“): Leuchtperlen am Strand, Feuerkristalle am Vulkan und
// Schatztruhen im Hafen. a, the, this, dat, to: die Wörter davor im passenden Fall.
export const treasures: Record<BoardId, { name: string; one: string; many: string; a: string; the: string; this: string; dat: string; to: string }> = {
  island: { name: "Leuchtperle", one: "Perle", many: "Perlen", a: "eine", the: "die", this: "Diese", dat: "der", to: "zur" },
  volcano: { name: "Feuerkristall", one: "Kristall", many: "Kristalle", a: "einen", the: "der", this: "Diesen", dat: "dem", to: "zum" },
  harbor: { name: "Schatztruhe", one: "Truhe", many: "Truhen", a: "eine", the: "die", this: "Diese", dat: "der", to: "zur" },
};
export const pearlText = (n: number, board: BoardId) => `${n} ${n === 1 ? treasures[board].one : treasures[board].many}`;
// Umriss eines Felds: Muschelrand am Strand. Faktor auf den Radius, für die 3D-Platten und die Karte.
export const shellEdge = (angle: number) => 0.955 + 0.085 * Math.abs(Math.sin(6 * angle));
export const tideName = { ebb: "Ebbe", flood: "Flut" } as const;
export const gameTitle = gameCatalog.find((g) => g.kind === "party")!.title;
export const miniTitle = (kind: MiniKind) => gameCatalog.find((g) => g.kind === kind)!.title;
// Was am Handy zu tun ist, für die Bereit-Phase vor dem Minispiel
export const miniRules: Record<MiniKind, readonly [string, string]> = {
  flags: ["Tippe Rot oder Blau, je nachdem, welche Flagge der Ansager hebt.", "Bei Finten nichts drücken. Wer patzt, ist raus."],
  lookaway: ["Wähle am Handy geheim eine Richtung.", "Schaut der Ansager bei „3!“ dorthin, bist du raus."],
  balloon: ["Halte den Knopf gedrückt, um zu pumpen.", "Lass vor dem Platzen los: je später, desto mehr Punkte."],
  stopwatch: ["Merk dir die Zielzeit, die Uhr verschwindet gleich.", "Zähl im Kopf weiter und stopp genau dort."],
  blast: ["Reihum drückt jeder am Handy einen Zünder.", "Genau einer ist scharf. Wer übrig bleibt, gewinnt."],
  slice: ["Zieh mit dem Finger einen Strich durch die Figur.", "Je gleicher die Hälften, desto besser."],
  ice: ["Links steuern, rechts rammen: Schubs die anderen ins Wasser.", "Punkte gibt es fürs Rausschubsen und Übrigbleiben."],
  potato: ["Hast du die Kartoffel, löse die Aufgabe und wirf sie weiter.", "Explodiert sie bei dir, bist du raus. Wer übrig bleibt, gewinnt."],
};

export function Prizes() {
  return (
    <p className="mp-stake">
      {prizes.map((coins, i) => (
        <span key={coins}>
          {i + 1}. +{coins} <Coin />
        </span>
      ))}
    </p>
  );
}

export const boardTaglines: Record<BoardId, string> = {
  island: "Lauft über die Sonnen-Insel, sammelt Münzen und kauft Leuchtperlen. Das Meer ändert die Wege.",
  volcano: "Klettert zum Gipfel-Tempel und kauft Feuerkristalle, wenn der Preis stimmt. Alle drei Runden bebt der Berg.",
  harbor: "Zahlt im Vorbeilaufen in die vier Hafen-Türme ein. Wer am meisten drin hat, besitzt den Turm und seine Schatztruhen.",
};
// Beschriftung der Wege an einer Abzweigung
export function wayName(board: BoardId, to: PartyNode) {
  const zone = zoneOf(board, to);
  if (board === "harbor") return zone === "bridge" ? "Über die Holzbrücke" : "Am Kai entlang";
  if (zone === "sand") return "Sandbank";
  if (zone === "bridge") return "Zollbrücke";
  if (zone === "risk") return "Risiko-Pfad";
  return board === "volcano" ? "Sichere Serpentine" : "Auf der Insel bleiben";
}

// Was gerade passiert, in einer Zeile.
export function headline(game: PartyView): string {
  const { phase, effect, roll, asking, dice, duel } = game;
  const name = seatOf(game, game.active)?.name;
  switch (phase) {
    case "ready":
      return `Gleich: ${miniTitle(game.bonus!.game.kind)}`;
    case "round":
      if (rushStarts(game)) return "Endspurt! Blau und Rot zählen doppelt";
      return game.round === game.rounds ? "Letzte Runde!" : "Runde " + game.round;
    case "turn":
      return name + " ist dran!";
    case "roll":
      if (seatOf(game, game.active)?.cursed) return name + " ist verflucht und würfelt höchstens 3";
      return dice && dice.length > 1 ? name + " stößt zwei Fässer an …" : name + " stößt das Fass an …";
    case "item":
    case "shop":
    case "field":
      return effectText(game);
    case "move":
      if (effect?.kind === "toll") return `${name} zahlt ${coinText(effect.amount)} Zoll`;
      return `${name} läuft ${roll} ${roll === 1 ? "Feld" : "Felder"}` + (effect?.kind === "shut" ? " · Tasche voll, kein Shop" : "");
    case "ask":
      return name + " " + (asking === "pearl" ? `steht vor ${treasures[game.board.id].dat} ${treasures[game.board.id].name}` : asking ? askTexts[asking] : "");
    case "duel":
    case "clash":
      return duel ? duelText(game) : "";
    case "bonus":
      return `Minispiel: ${miniTitle(game.bonus!.game.kind)}`;
    case "payout":
      return "Münzen aus dem Minispiel";
    case "awards": {
      const award = game.awards?.at(-1);
      return award ? awardText(game, award) : "";
    }
    case "pearl":
      return `${name} hat ${treasures[game.board.id].a} ${treasures[game.board.id].name}!` + (game.board.id === "volcano" ? ` Neuer Preis: ${coinText(game.price)}` : "");
    case "tower":
      return effect?.kind === "tower" ? investText(game, effect) : "";
    case "fly":
      return (effect?.kind === "fly" && !effect.bought ? `Ohne ${treasures[game.board.id].one}: ` : "") + name + " fliegt zurück ins Start-Camp";
    case "shift":
      return shiftText(game);
    default:
      return "";
  }
}

const askTexts: Record<Exclude<NonNullable<PartyView["asking"]>, "pearl">, string> = {
  path: "wählt den Weg",
  tower: "steht am Turm",
  shop: "schaut sich im Shop um",
  steal: "steht am Klau-Stand",
  versus: "fordert zum Duell",
  toll: "legt den Brücken-Zoll fest",
  grant: "bekommt einen Hafen-Zuschuss und wählt den Turm",
};

// Was ein Gegenstand, ein Feld oder ein Kauf bewirkt hat
function effectText(game: PartyView): string {
  const { effect } = game;
  if (!effect) return "";
  const nameOf = (seat: number) => seatOf(game, seat)?.name ?? "";
  if (!("seat" in effect)) return "";
  const name = nameOf(effect.seat);
  switch (effect.kind) {
    case "coins":
      if (!effect.amount) return name + " hat nichts zu verlieren";
      return `${name} ${effect.amount < 0 ? "verliert" : "bekommt"} ${coinText(Math.abs(effect.amount))}`;
    case "price":
      return `Neuer Gipfel-Preis: ${coinText(game.price)}`;
    case "buy":
      return `${name} kauft: ${itemName(effect.item)}`;
    case "gift":
      return `Fundstück! ${name} bekommt: ${itemName(effect.item)}`;
    case "shut":
      return effect.why === "full" ? `Shop: ${name} hat die Tasche voll` : `Shop: ${name} hat zu wenig Münzen`;
    case "shield":
      return name + " trägt jetzt einen Schutzschild";
    case "curse":
      if (effect.blocked) return `Abgewehrt! Der Schild von ${nameOf(effect.target)} bricht den Fluch`;
      return `${name} verflucht ${nameOf(effect.target)}: nächster Wurf höchstens 3`;
    case "whirl":
      return `Der Strudel trägt ${name} vor ${effect.tower ? "Turm " + effect.tower : game.board.id === "volcano" ? "den Gipfel" : "die Perlmuschel"}`;
    case "swap": {
      const other = nameOf(effect.moved[1].seat);
      return (effect.event ? "Platztausch! " : "") + `${name} und ${other} tauschen die Plätze`;
    }
    case "rain":
      return `Münzregen! ${name} +${rainCoins.own}, alle anderen +${rainCoins.all}`;
    case "tariff":
      return effect.value ? `Neuer Brücken-Zoll: ${coinText(effect.value)}` : "Die Brücke ist jetzt kostenlos!";
    case "dues":
      return (
        (effect.good ? "Hafen-Bonus: " : "Hafen-Steuer: ") +
        effect.paid.map(({ seat, amount }) => `${nameOf(seat)} ${effect.good ? "+" : "−"}${amount}`).join(", ")
      );
    case "steal":
      if (effect.blocked) return `Abgewehrt! Der Schild von ${nameOf(effect.from)} hält ${name} auf`;
      return effect.loot === "pearl"
        ? `${name} klaut ${nameOf(effect.from)} ${treasures[game.board.id].a} ${treasures[game.board.id].name}!`
        : `${name} klaut ${nameOf(effect.from)} ${coinText(effect.amount)}`;
    case "raid":
      return raidText(game, effect);
    default:
      return "";
  }
}

function raidText(game: PartyView, { seat, from, tower: id, amount, taken, was, level, blocked }: PartyRaid) {
  const name = seatOf(game, seat)?.name,
    victim = seatOf(game, from)?.name;
  if (blocked) return `Abgewehrt! Der Schild von ${victim} schützt Turm ${id}`;
  const owner = game.board.id === "harbor" ? seatOf(game, game.board.towers.find((t) => t.id === id)?.owner)?.name : undefined;
  if (taken) return `${name} sabotiert Turm ${id}: ` + (owner ? `Er gehört jetzt ${owner}!` : `${victim} verliert ihn!`);
  return `${name} sabotiert Turm ${id} von ${victim}: −${amount}` + (level < was ? `, nur noch Stufe ${level}` : "");
}

export function duelText(game: PartyView) {
  const { seats, rolls, winner, stake, bank } = game.duel!;
  const [a, b] = seats.map((s) => seatOf(game, s)?.name);
  if (!rolls) return `${a} gegen ${b} um ${coinText(stake)}${bank ? " aus der Bank" : ""}`;
  if (winner === undefined) return "Gleichstand! Alle behalten ihren Einsatz";
  return `${seatOf(game, winner)?.name} gewinnt ${coinText(stake)}!`;
}

// Die erste von drei Endspurt-Runden bekommt eine eigene Ansage.
export const rushStarts = ({ phase, round, rounds }: PartyView) => phase === "round" && round === rounds - rushRounds + 1;

export const awardLooks: Record<AwardKind, { title: string; unit: (n: number) => string }> = {
  steps: { title: "Meiste gelaufene Felder", unit: (n) => n + (n === 1 ? " Feld" : " Felder") },
  items: { title: "Meiste genutzte Gegenstände", unit: (n) => n + (n === 1 ? " Gegenstand" : " Gegenstände") },
  wins: { title: "Meiste Duell- und Rundensiege", unit: (n) => n + (n === 1 ? " Sieg" : " Siege") },
};
export function awardText(game: PartyView, { seats }: NonNullable<PartyView["awards"]>[number]) {
  const { this: that, a, one } = treasures[game.board.id];
  if (!seats.length) return `${that} Bonus-${one} bekommt niemand`;
  const names = listed.format(seats.map((s) => seatOf(game, s)?.name ?? ""));
  return `${names} ${seats.length > 1 ? "bekommen je" : "bekommt"} ${a} Bonus-${one}!`;
}

// Gegenstand, um den es im Banner gerade geht. Ein Schild zeigt auch, dass etwas abgewehrt wurde.
export function newsItem({ phase, effect }: PartyView): PartyItem | undefined {
  if (!effect || !["item", "shop", "field"].includes(phase)) return;
  if ("blocked" in effect && effect.blocked) return "shield";
  if (effect.kind === "buy" || effect.kind === "gift") return effect.item;
  if (effect.kind === "shield" || effect.kind === "curse" || effect.kind === "whirl" || effect.kind === "swap") return effect.kind;
}

// Wichtig ist, wem der Turm jetzt gehört. Erst danach kommt, wie viel eingezahlt wurde.
function investText({ seats }: PartyView, { seat, tower, amount, was, level, taken, from }: PartyInvest) {
  const name = (s?: number) => seats.find((o) => o.seat === s)?.name;
  if (taken && from !== undefined) return `${name(seat)} übernimmt Turm ${tower} von ${name(from)}!`;
  if (taken && level) return `Turm ${tower} gehört jetzt ${name(seat)}!`;
  if (level > was) return `${name(seat)} baut Turm ${tower} auf Stufe ${level} aus!`;
  return `${name(seat)} zahlt ${coinText(amount)} in Turm ${tower} ein`;
}

function shiftText({ board, effect, seats }: PartyView) {
  const moved = effect?.kind === "tide" || effect?.kind === "rumble" ? effect.moved : [];
  const names = moved.map((m) => seats.find((s) => s.seat === m.seat)!.name);
  const verb = (one: string, many: string) => (names.length > 1 ? many : one);
  if (board.id === "volcano")
    return "Der Vulkan bebt!" + (names.length ? ` ${listed.format(names)} ${verb("rutscht", "rutschen")} ab` : "");
  if (board.id !== "island") return ""; // Der Hafen bleibt, wie er ist.
  if (names.length) return `Flut! ${listed.format(names)} ${verb("wird", "werden")} an Land gespült`;
  return board.tide === "ebb" ? "Ebbe! Die Sandbank ist frei" : "Die Flut kommt! Die Sandbank ist weg";
}

/* Türme am Schatz-Hafen */

// Einsatz des Besitzers und Stufe, auf Fernseher und Handy gleich geschrieben
export const towerStand = (tower: HarborTower) => (tower.owner === undefined ? "frei" : `${topStake(tower)} · ${pearlText(tower.level, "harbor")}`);
const towerStyle = ({ owner }: HarborTower) => (owner === undefined ? undefined : seatStyle(owner));
// Schild an einem Turm der 3D-Szene, die es an seinen Platz schiebt
export function TowerSign({ tower }: { tower: HarborTower }) {
  return (
    <div className="mp-tower" data-sign={tower.id} data-owned={!!tower.level || undefined} style={towerStyle(tower)}>
      {tower.id} ·{" "}
      {tower.owner === undefined ? (
        "frei"
      ) : (
        <>
          {topStake(tower)} · {tower.level} <Pearl />
        </>
      )}
    </div>
  );
}
function TowerChips({ towers }: { towers: readonly HarborTower[] }) {
  return (
    <span className="mp-chips">
      {towers.map((tower) => (
        <span key={tower.id} className="mp-chip" data-owned={!!tower.level || undefined} style={towerStyle(tower)}>
          {tower.id} · {towerStand(tower)}
        </span>
      ))}
    </span>
  );
}

// Kopfzeile am Fernseher: Brett, Runde und was sich als Nächstes ändert.
export function BoardStatus({ game }: { game: PartyView }) {
  const { board, round, rounds, price } = game;
  const title = `${boards[board.id].name.toUpperCase()} · RUNDE ${round}/${rounds}${game.rush ? " · ENDSPURT ×2" : ""}`;
  if (board.id === "island")
    return (
      <>
        <strong>
          {title} · {tideName[board.tide].toUpperCase()}
        </strong>
        <span>
          {board.tideLeft === 1 ? "wechselt nach dieser Runde" : `hält noch ${board.tideLeft} Runden`} · Zoll {board.toll}
        </span>
      </>
    );
  if (board.id === "harbor")
    return (
      <>
        <strong>{title}</strong>
        <TowerChips towers={board.towers} />
      </>
    );
  return (
    <>
      <strong>{title}</strong>
      <span className="mp-prices">
        PREIS:
        {priceSteps.map((step) => (
          <span key={step} className="mp-price" data-now={step === price || undefined} aria-hidden={step !== price}>
            {step}
          </span>
        ))}
        MÜNZEN
        <small data-soon={board.rumbleLeft === 1 || undefined}>
          {board.rumbleLeft === 1 ? "Grollen nach dieser Runde!" : `Grollen in ${board.rumbleLeft} Runden`}
        </small>
      </span>
    </>
  );
}

// Dasselbe in einer Zeile, für Handys ohne eigenen Platz am Brett
export function statusLine({ board, round, rounds, price, rush }: PartyView) {
  const left = (n: number) => `noch ${n} ${n === 1 ? "Runde" : "Runden"}`;
  const parts = [`Runde ${round}/${rounds}`];
  if (rush) parts.push("Endspurt ×2");
  if (board.id === "island") parts.push(`${tideName[board.tide]}, ${left(board.tideLeft)}`, `Zoll ${board.toll}`);
  if (board.id === "volcano") parts.push(`Kristall ${coinText(price)}`, `${left(board.rumbleLeft)} bis zum Grollen`);
  return parts.join(" · ");
}

export function Coin() {
  return (
    <svg className="mp-icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#ffd23f" stroke="#a86a00" strokeWidth="2" />
      <circle cx="12" cy="12" r="6.6" fill="#ffc422" stroke="#c98a0c" strokeWidth="1.3" />
      <path d="M12 7.6l1.3 3.1 3.1 1.3-3.1 1.3-1.3 3.1-1.3-3.1-3.1-1.3 3.1-1.3z" fill="#fff3b8" />
    </svg>
  );
}
// Das Zeichen des Schatzes in einem Quadrat von 24 × 24, auch auf der Karte
export function TreasureArt({ board }: { board: BoardId }) {
  if (board === "volcano")
    return (
      <g strokeLinejoin="round">
        <path d="M12 1l6 7v8l-6 7-6-7V8z" fill="#ff5a24" stroke="#7a1606" strokeWidth="1.6" />
        <path d="M12 1v22M6 8l6 3 6-3" fill="none" stroke="#ffc36b" strokeWidth="1.2" />
        <path d="M4.5 13l3 4v5l-4-3zM19.5 13l-3 4v5l4-3z" fill="#ff9a2e" stroke="#7a1606" strokeWidth="1.2" />
      </g>
    );
  if (board === "harbor")
    return (
      <g strokeLinejoin="round">
        <path d="M2 10q0-7 6-7h8q6 0 6 7z" fill="#a8672f" stroke="#43260f" strokeWidth="1.6" />
        <path d="M2 10h20v11H2z" fill="#8a4f22" stroke="#43260f" strokeWidth="1.6" />
        <path d="M6 3.6V21M18 3.6V21M2 11h20" fill="none" stroke="#ffcf4a" strokeWidth="2" />
        <rect x="9.6" y="9" width="4.8" height="6" rx="1" fill="#ffe08a" stroke="#8a5a08" strokeWidth="1.2" />
      </g>
    );
  return (
    <g>
      <path d="M12 22L2 12Q2 3 12 2q10 1 10 10z" fill="#ff9fb8" stroke="#b34468" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="12" cy="12.5" r="6.2" fill="#f2fffd" stroke="#4fbfb8" strokeWidth="1.6" />
      <circle cx="10.2" cy="10.6" r="1.7" fill="#fff" />
    </g>
  );
}
// Alle drei liegen übereinander, welcher zu sehen ist, entscheidet party.css je Brett.
export function Pearl() {
  return (
    <svg className="mp-icon" viewBox="0 0 24 24" aria-hidden="true">
      {(Object.keys(treasures) as BoardId[]).map((board) => (
        <g key={board} data-of={board}>
          <TreasureArt board={board} />
        </g>
      ))}
    </svg>
  );
}
