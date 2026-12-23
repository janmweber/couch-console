import { useEffect, useRef } from "react";
import type { TavernView } from "../../shared/tavern/types.ts";
import { bidText, faceWords } from "../../shared/tavern/dice.ts";
import { streetNames } from "../../shared/tavern/poker.ts";
import { count, rankNames, rankPlurals, suitNames } from "../../shared/tavern/text.ts";
import { colors } from "../duel/Booths.tsx";

export function seatName(game: TavernView, seat: number | undefined) {
  return game.seats.find((s) => s.seat === seat)?.name ?? "?";
}

// Farbe je Tischplatz – auf TV und Handy gleich.
export function seatColor(game: TavernView, seat: number) {
  const i = game.seats.findIndex((s) => s.seat === seat);
  return colors[i < 0 ? 0 : i % colors.length];
}

export function tableWord(game: TavernView) {
  const rank = game.deck?.tableRank;
  return rank ? rankNames[rank].toUpperCase() : "";
}

// Echtes Deck: „Tisch: KÖNIGE · 4 im Deck“ (Joker zählen mit).
export function fullTableLine(game: TavernView) {
  const full = game.deck?.full;
  const rank = game.deck?.tableRank;
  if (!full || !rank) return "";
  return (
    "Tisch: " +
    rankPlurals[rank].toUpperCase() +
    " · " +
    full.hits +
    " im Deck" +
    (full.jokers ? " + " + full.jokers + " Joker" : "")
  );
}

// Reagiert nur auf neue Werte, nicht auf den Stand beim (Neu-)Laden.
export function useFresh(key: unknown, run: () => void | (() => void)) {
  const seen = useRef(key);
  useEffect(() => {
    if (seen.current === key) return;
    seen.current = key;
    return run();
  }, [key]);
}

// Kurzbeschreibung des Geschehens für Banner (TV) und Statuszeile (Handy).
export type News = { big?: string; line: string; tone?: "red" | "gold" };
export function headline(game: TavernView): News {
  if (game.mode === "dice") return diceHeadline(game);
  if (game.mode === "poker") return pokerHeadline(game);
  if (game.deck?.lies) return liesHeadline(game);
  const name = (s?: number) => seatName(game, s);
  const deck = game.deck;
  const beat = game.beat;
  const reveal = deck?.reveal;
  // Laufender Schuss: der erste ohne Ergebnis, sonst der letzte.
  const shot = deck?.shots?.find((s) => s.result === undefined) ?? deck?.shots?.at(-1);
  const victim = shot?.target ?? shot?.shooter;
  const many = (seats: number[]) => seats.map(name).join(", ");
  switch (game.phase) {
    case "setup":
      return { line: "Gleich wird ausgeteilt …" };
    case "deal":
      return {
        big: "Runde " + game.round,
        line: deck?.full
          ? fullTableLine(game) + " · alle " + (52 + deck.full.jokers) + " Karten verteilt"
          : tableWord(game) + "-Tisch · je " + (game.variant === "chaos" ? "3 Karten · 1 pro Zug" : "5 Karten"),
      };
    case "turn": {
      const actor = game.actors[0];
      if (actor === undefined)
        return { line: name(deck?.last?.seat) + " legt " + (deck?.last?.count ?? 0) + " × " + tableWord(game) };
      if (game.actors.length && deck?.last && game.seats.every((s) => s.seat === actor || !s.alive || !s.cards))
        return { big: "Pflicht!", line: name(actor) + " muss anklagen", tone: "gold" };
      return { line: name(actor) + " ist dran" };
    }
    case "reveal":
      if (!reveal) return { line: "" };
      if (beat?.kind === "accuse")
        return {
          big: "LÜGNER!",
          line: name(reveal.accuser) + (reveal.forced ? " muss " : " zweifelt an ") + name(reveal.seat) + (reveal.forced ? " anklagen" : ""),
          tone: "red",
        };
      if (reveal.effect === "devil")
        return { big: "DER TEUFEL", line: "Alle außer " + name(reveal.seat) + " müssen abdrücken", tone: "red" };
      if (reveal.effect === "chaos")
        return { big: "CHAOS", line: "Alle wählen ein Ziel und drücken ab", tone: "red" };
      if (reveal.effect === "master" && beat?.kind === "verdict")
        return { big: "MEISTER", line: name(reveal.seat) + " wählt ein Ziel", tone: "gold" };
      if (reveal.truthful === undefined)
        return { line: name(reveal.seat) + " legte: " + (reveal.cards ?? []).map((c, i) => (reveal.suits?.[i] ? suitNames[reveal.suits[i]!] + " " : "") + rankNames[c]).join(", ") };
      if (game.variant === "chaos")
        return reveal.truthful
          ? { big: "WAHR", line: name(reveal.seat) + " darf auf einen Gegner schießen", tone: "gold" }
          : { big: "GELOGEN", line: name(reveal.accuser) + " darf auf einen Gegner schießen", tone: "red" };
      return reveal.truthful
        ? { big: "WAHR", line: name(reveal.accuser) + " muss abdrücken", tone: "gold" }
        : { big: "GELOGEN", line: name(reveal.seat) + " muss abdrücken", tone: "red" };
    case "trigger": {
      const shooters = deck?.shots?.map((s) => s.shooter) ?? [];
      if (shooters.length > 1)
        return {
          big: "Alle an die Waffen",
          line: game.actors.length ? "Es fehlen noch: " + many(game.actors) : "Alle haben abgedrückt",
          tone: "red",
        };
      return { big: name(game.actors[0] ?? shot?.shooter), line: "Revolver an die Schläfe …", tone: "red" };
    }
    case "aim":
      return game.actors.length
        ? { big: "Zielen", line: many(game.actors) + (game.actors.length > 1 ? " wählen" : " wählt") + " geheim ein Ziel …", tone: "red" }
        : { line: "Alle Ziele stehen fest" };
    case "resolve": {
      const other = shot && shot.target !== undefined && shot.target !== shot.shooter;
      if (beat?.kind === "aim" && shot) return { big: name(shot.shooter) + " → " + name(victim), line: name(shot.shooter) + " zielt auf " + name(victim), tone: "red" };
      if (beat?.kind === "click")
        return { big: "KLICK.", line: name(victim) + (other ? " hat Glück" : " lebt weiter"), tone: "gold" };
      if (beat?.kind === "bang") return { big: "PENG.", line: name(victim) + " ist raus", tone: "red" };
      return { line: other ? name(shot!.shooter) + " drückt ab …" : name(victim) + " drückt ab …" };
    }
    case "roundEnd":
      return { line: "Neue Runde, neue Karten" };
    case "finished":
      return game.winner == null
        ? { big: "Das Haus gewinnt.", line: "Niemand hat überlebt" }
        : { big: name(game.winner) + " gewinnt!", line: "Letzte Person am Tisch", tone: "gold" };
  }
}

// Lügen ohne Revolver: Ansage, Anzweifeln, Stapel aufnehmen, Quartette.
function liesHeadline(game: TavernView): News {
  const name = (s?: number) => seatName(game, s);
  const deck = game.deck!;
  const { take, set } = deck.lies!;
  const reveal = deck.reveal;
  const said = (n: number) => n + " × " + tableWord(game);
  switch (game.phase) {
    case "deal":
      return { big: "Lügen", line: "Alle Karten werden verteilt · wer zuerst leer ist, gewinnt" };
    case "turn": {
      const actor = game.actors[0];
      if (actor === undefined) return deck.last ? { big: said(deck.last.count), line: name(deck.last.seat) + " legt " + said(deck.last.count), tone: "gold" } : { line: "" };
      return { line: name(actor) + (deck.tableRank ? " ist dran" : " eröffnet und sagt einen Wert an") };
    }
    case "reveal":
      if (!reveal) return { line: "" };
      if (game.beat?.kind === "accuse")
        return reveal.forced
          ? { big: "LETZTE KARTEN", line: name(reveal.accuser) + " prüft " + name(reveal.seat), tone: "red" }
          : { big: "LÜGNER!", line: name(reveal.accuser) + " zweifelt an " + name(reveal.seat), tone: "red" };
      if (reveal.truthful === undefined)
        return { line: name(reveal.seat) + " legte: " + (reveal.cards ?? []).map((c, i) => (reveal.suits?.[i] ? suitNames[reveal.suits[i]!] + " " : "") + rankNames[c]).join(", ") };
      if (!reveal.truthful) return { big: "GELOGEN", line: name(reveal.seat) + " nimmt den Stapel", tone: "red" };
      return !game.seats.find((s) => s.seat === reveal.seat)?.cards
        ? { big: "WAHR", line: name(reveal.seat) + " ist alle Karten los", tone: "gold" }
        : { big: "WAHR", line: name(reveal.accuser) + " nimmt den Stapel", tone: "gold" };
    case "resolve":
      if (set) return {
          big: set.ranks.length > 1 ? set.ranks.length + " QUARTETTE" : "QUARTETT",
          line: name(set.seat) + " legt ab: alle " + set.ranks.map((r) => rankPlurals[r]).join(", "),
          tone: "gold",
        };
      return take ? { big: "+" + take.count, line: name(take.seat) + " nimmt " + count(take.count, "Karte", "Karten") + " auf" } : { line: "" };
    case "finished":
      return game.winner == null
        ? { big: "Unentschieden", line: "Niemand sitzt mehr am Tisch" }
        : { big: name(game.winner) + " gewinnt!", line: "Alle Karten los", tone: "gold" };
    default:
      return { line: "" };
  }
}

// Würfelbluff: Gebote, Aufdecken, Zählen, Gift.
function diceHeadline(game: TavernView): News {
  const name = (s?: number) => seatName(game, s);
  const many = (seats: number[]) => seats.map(name).join(", ");
  const dice = game.dice;
  const beat = game.beat;
  const reveal = dice?.reveal;
  const bid = dice?.bid;
  switch (game.phase) {
    case "setup":
      return { line: "Gleich wird gewürfelt …" };
    case "deal":
      return { big: "Runde " + game.round, line: (dice?.total ?? 0) + " Würfel unter " + game.seats.filter((s) => s.alive).length + " Bechern" };
    case "turn": {
      const actor = game.actors[0];
      if (actor === undefined && bid) return { big: bidText(bid).toUpperCase(), line: name(bid.seat) + " bietet " + bidText(bid), tone: "gold" };
      if (!bid) return { line: name(actor) + " eröffnet" };
      return { line: name(actor) + " ist dran · höher bieten oder anzweifeln" };
    }
    case "reveal": {
      if (!reveal) return { line: "" };
      const spot = reveal.call === "spotOn";
      const what = bidText(reveal.bid);
      if (beat?.kind === "accuse")
        return {
          big: spot ? "PUNKTGENAU!" : "LÜGNER!",
          line: name(reveal.caller) + (spot ? " sagt: genau " + what : " zweifelt an: " + what + " von " + name(reveal.bid.seat)),
          tone: spot ? "gold" : "red",
        };
      if (reveal.result === undefined || !reveal.drinkers) {
        if (!reveal.dice) return { line: "Alle Becher hoch …" };
        const face = faceWords[reveal.bid.face];
        return {
          big: String(reveal.counted ?? 0),
          line: "Gesucht: " + what + (game.variant === "traditional" && reveal.bid.face !== 1 ? " · Einsen zählen mit" : "") + " · gezählt " + (reveal.counted ?? 0) + " " + face,
          tone: "gold",
        };
      }
      const lies = reveal.result === 0 ? "keine " + faceWords[reveal.bid.face] : bidText({ count: reveal.result, face: reveal.bid.face });
      const drink = many(reveal.drinkers) + (reveal.drinkers.length > 1 ? " trinken" : " trinkt");
      if (spot)
        return reveal.result === reveal.bid.count
          ? { big: "PUNKTGENAU!", line: "Es liegen genau " + lies + " · " + drink, tone: "gold" }
          : { big: "DANEBEN", line: "Es liegen " + lies + " · " + drink, tone: "red" };
      return reveal.result >= reveal.bid.count
        ? { big: "STIMMT", line: "Es liegen " + lies + " · " + drink, tone: "gold" }
        : { big: "GELOGEN", line: "Es liegen nur " + lies + " · " + drink, tone: "red" };
    }
    case "resolve":
      if (beat?.kind === "drink") return { big: name(beat.seat) + " trinkt", line: "Gift aus der Flasche …", tone: "red" };
      if (beat?.kind === "survive") return { big: "Überlebt", line: name(beat.seat) + " hat noch eine Flasche", tone: "gold" };
      if (beat?.kind === "poisoned") return { big: "VERGIFTET", line: name(beat.seat) + " ist raus", tone: "red" };
      return { line: "Gift wird eingeschenkt …" };
    case "roundEnd":
      return { line: "Neue Runde, neuer Wurf" };
    case "finished":
      return game.winner == null
        ? { big: "Das Haus gewinnt.", line: "Niemand hat überlebt" }
        : { big: name(game.winner) + " gewinnt!", line: "Letzte Person am Tisch", tone: "gold" };
    default:
      return { line: "" };
  }
}

export const bullets = (n: number) => count(n, "Kugel", "Kugeln");

// Kugelpoker: kurze Beschreibung einer Setzaktion („erhöht auf 3 Kugeln“).
export function moveText(move: string, stake: number) {
  switch (move) {
    case "check":
      return "schiebt";
    case "call":
      return "geht mit auf " + bullets(stake);
    case "raise":
      return "erhöht auf " + bullets(stake);
    case "allin":
      return "geht all-in: 6 Kugeln";
    case "fold":
      return "steigt aus";
    case "coward":
      return "kneift – Feiglingsausstieg";
    case "swap":
      return "tauscht eine Karte";
  }
  return "";
}

// Kugelpoker: Setzen, Karten, Aussteigen, Showdown, Roulette mit geladener Trommel.
function pokerHeadline(game: TavernView): News {
  const name = (s?: number) => seatName(game, s);
  const many = (seats: number[]) => seats.map(name).join(", ");
  const poker = game.poker;
  const beat = game.beat;
  const last = poker?.last;
  const sd = poker?.showdown;
  const shots = poker?.shots ?? [];
  const shot = shots.find((s) => s.result === undefined) ?? shots.at(-1);
  const bet = poker?.bet ?? 1;
  switch (game.phase) {
    case "setup":
      return { line: "Gleich wird ausgeteilt …" };
    case "deal":
      return { big: "Hand " + game.round, line: "Jeder legt eine Kugel ein · zwei Karten je Platz" };
    case "turn": {
      const actor = game.actors[0];
      if (actor === undefined) {
        if (beat?.kind === "board" && poker)
          return { big: streetNames[poker.street].toUpperCase(), line: "Höchsteinsatz " + bullets(bet) + " · " + poker.board.length + " Karten in der Mitte", tone: "gold" };
        if (beat?.kind === "fold" && last?.move === "coward")
          return { big: "FEIGLING!", line: name(last.seat) + " kneift – ohne Schuss, einmal pro Partie", tone: "gold" };
        if (last && beat?.kind === "bet") {
          const big = last.move === "allin" ? "ALL-IN!" : last.move === "raise" ? "ERHÖHT: " + last.stake : last.move === "call" ? "MITGEHEN" : "SCHIEBEN";
          return { big, line: name(last.seat) + " " + moveText(last.move, last.stake), tone: last.move === "allin" || last.move === "raise" ? "red" : undefined };
        }
        return { line: "Höchsteinsatz " + bullets(bet) };
      }
      const swapped = last?.move === "swap" && last.seat === actor ? " · hat getauscht" : "";
      return { line: name(actor) + " ist dran" + swapped + " · Höchsteinsatz " + bullets(bet) };
    }
    case "reveal":
      if (beat?.kind === "verdict" && sd?.winners) {
        const best = sd.hands?.find((h) => h.seat === sd.winners![0])?.name ?? "";
        const losers = (sd.hands ?? []).filter((h) => !sd.winners!.includes(h.seat)).map((h) => h.seat);
        const rest = losers.length ? " · " + many(losers) + (losers.length > 1 ? " drücken" : " drückt") + " mit " + bullets(bet) + " ab" : " · niemand schießt";
        return sd.winners.length > 1
          ? { big: "GLEICHSTAND", line: many(sd.winners) + " sind sicher (" + best + ")" + rest, tone: "gold" }
          : { big: name(sd.winners[0]) + " gewinnt", line: best + rest, tone: "gold" };
      }
      return { big: "SHOWDOWN", line: "Alle, die noch drin sind, decken auf", tone: "gold" };
    case "trigger":
      if (game.actors.length > 1 || shots.length > 1)
        return {
          big: "Die Verlierer zahlen",
          line: game.actors.length ? "Es fehlen noch: " + many(game.actors) + " · " + bullets(bet) + " in der Trommel" : "Alle haben abgedrückt",
          tone: "red",
        };
      return { big: name(game.actors[0] ?? shot?.shooter), line: bullets(bet) + " in der Trommel · Revolver an die Schläfe …", tone: "red" };
    case "resolve": {
      const who = shot?.shooter ?? beat?.seat;
      if (beat?.kind === "fold") return { big: "AUSSTIEG", line: name(who) + " steigt aus und drückt mit " + bullets(shot?.bullets ?? 1) + " ab", tone: "red" };
      if (beat?.kind === "load") return { big: bullets(shot?.bullets ?? 1).toUpperCase(), line: name(who) + " lädt die Trommel", tone: "red" };
      if (beat?.kind === "click") return { big: "KLICK.", line: name(who) + " lebt weiter", tone: "gold" };
      if (beat?.kind === "bang") return { big: "PENG.", line: name(who) + " ist raus", tone: "red" };
      return { line: name(who) + " drückt ab … " + (shot?.bullets ?? 1) + " zu 6" };
    }
    case "roundEnd":
      if (poker?.winners?.length) return { big: name(poker.winners[0]) + " gewinnt", line: "Alle anderen sind ausgestiegen – die Karten bleiben geheim", tone: "gold" };
      return { line: "Neue Hand, neue Karten" };
    case "finished":
      return game.winner == null
        ? { big: "Das Haus gewinnt.", line: "Niemand hat überlebt" }
        : { big: name(game.winner) + " gewinnt!", line: "Letzte Person am Tisch", tone: "gold" };
    default:
      return { line: "" };
  }
}
