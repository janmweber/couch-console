// Ebbe & Flut: Fernseher mit Vorbereitung, HUD über dem Brett und Endstand (Spec 4.3).
import { useEffect, useRef } from "react";
import {
  boardIds,
  boards,
  maxPlayers,
  minPlayers,
  ranking,
  roundOptions,
  type BoardId,
  type PartyAction,
  type PartyRounds,
  type PartySeat,
  type PartyView,
} from "../../shared/party.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { Encore, Setup } from "../show/parts.tsx";
import { useAutoSeats } from "../useAutoSeats.ts";
import { ItemIcon, Pocket } from "./items.tsx";
import { AwardList, Change, Panel } from "./Panels.tsx";
import { BoardStatus, boardTaglines, Coin, headline, newsItem, Pearl, pearlText, seatStyle, gameTitle } from "./parts.tsx";
import { loadScene, Stage } from "./Stage.tsx";

type Props = {
  game: PartyView;
  players: Player[];
  online: boolean;
  send: (action: PartyAction) => void;
  back: () => void;
  again: () => void;
  lobby: () => void;
};

const lengths: Record<PartyRounds, string> = { 5: "Kurz", 10: "Standard", 15: "Lang" };

export function PartyScreen(props: Props) {
  const { game } = props;
  const board = game.board.id;
  useEffect(() => {
    void loadScene(board).catch(() => undefined); // schon laden, während sich alle verbinden
  }, [board]);
  if (game.phase === "setup") return <Prepare {...props} />;
  const { phase, round, rounds } = game;
  const over = phase === "finished";
  const loading = phase === "loading";
  // Die Runde steht schon oben, unten nur Meldungen zum Geschehen.
  const news = phase === "round" && round < rounds ? "" : headline(game);
  const item = newsItem(game);
  const { dice = [] } = game;
  // Die Tafeln in der Mitte sagen schon alles.
  const covered = ["duel", "clash", "ready", "bonus", "payout", "awards"].includes(phase);
  return (
    <>
      {/* Der Schlüssel erzwingt je Brett eine eigene Szene, die alte wird dabei vollständig abgeräumt. */}
      <Stage key={board} game={game} online={props.online} built={() => props.send({ type: "sceneReady" })} />
      {loading && (
        <div className="mp-loading" role="status">
          <h1>{boards[board].name}</h1>
          <p>wird geladen …</p>
        </div>
      )}
      {!over && !loading && (
        <>
          <header className="mp-top" data-rush={game.rush || undefined}>
            <BoardStatus game={game} />
          </header>
          {game.seats.map((s, i) => (
            <Card key={s.seat} seat={s} board={game.board.id} corner={i} active={s.seat === game.active} turn={game.order.indexOf(s.seat) + 1} />
          ))}
          <Panel game={game} online={props.online} send={props.send} />
          <div className="mp-banner" role="status">
            {phase === "roll" && (
              <strong key={game.step} className="mp-roll" data-double={dice.length > 1 || undefined}>
                {dice.length > 1 && <small>{dice.join(" + ")} =</small>} {game.roll}
              </strong>
            )}
            {item && <ItemIcon item={item} />}
            {news && !covered && <span>{news}</span>}
          </div>
        </>
      )}
      {over && <Finale {...props} />}
      {game.paused && (
        <div className="show-lost" role="status">
          Pause
        </div>
      )}
    </>
  );
}

function Prepare({ game, players, online, send, back }: Props) {
  const candidates = game.candidates ?? [];
  const picked = game.picked ?? [];
  const crowded = useAutoSeats(candidates, picked, { min: minPlayers, max: maxPlayers }, online, (seats) =>
    send({ type: "setup", seats }),
  );
  const toggle = (seat: number) =>
    send({ type: "setup", seats: picked.includes(seat) ? picked.filter((s) => s !== seat) : [...picked, seat] });
  return (
    <Setup
      title={gameTitle}
      tagline={boardTaglines[game.board.id]}
      players={crowded ? players.filter((p) => picked.includes(p.seat)) : players}
      online={online}
      back={back}
      begin={() => send({ type: "begin" })}
    >
      <div className="show-group" role="group" aria-label="Brett">
        {boardIds.map((board) => (
          <button
            key={board}
            className="show-chip"
            aria-pressed={game.board.id === board}
            disabled={!online}
            onClick={() => send({ type: "setup", board })}
          >
            {boards[board].name}
          </button>
        ))}
      </div>
      <div className="show-group" role="group" aria-label="Rundenanzahl">
        {roundOptions.map((rounds) => (
          <button
            key={rounds}
            className="show-chip"
            aria-pressed={game.rounds === rounds}
            disabled={!online}
            onClick={() => send({ type: "setup", rounds })}
          >
            {rounds} Runden · {lengths[rounds]}
          </button>
        ))}
      </div>
      {crowded && (
        <div className="show-group" role="group" aria-label="Wer spielt mit?">
          <h2>
            Wer spielt mit? {picked.length}/{maxPlayers}
          </h2>
          {candidates.map((c) => {
            const plays = picked.includes(c.seat);
            return (
              <button
                key={c.seat}
                className="show-chip mp-pick"
                aria-pressed={plays}
                disabled={!online || (!plays && (picked.length >= maxPlayers || !c.online))}
                onClick={() => toggle(c.seat)}
              >
                <Avatar id={c.character} seat={c.seat} />
                {c.name}
                <BotTag seat={c.seat} />
              </button>
            );
          })}
        </div>
      )}
    </Setup>
  );
}

// Unterschied zum vorigen Kontostand. Er bleibt stehen, bis sich wieder etwas ändert, das Einblenden übernimmt CSS.
function useChange(coins: number) {
  const seen = useRef({ coins, amount: 0, count: 0 });
  if (seen.current.coins !== coins) seen.current = { coins, amount: coins - seen.current.coins, count: seen.current.count + 1 };
  return seen.current;
}

function Card({ seat, board, corner, active, turn }: { seat: PartySeat; board: BoardId; corner: number; active: boolean; turn: number }) {
  const { amount, count } = useChange(seat.coins);
  return (
    <section className="mp-card" data-corner={corner} data-active={active || undefined} data-off={!seat.online || undefined} style={seatStyle(seat.seat)}>
      <Avatar id={seat.character} seat={seat.seat} />
      <div>
        <p className="mp-who">
          <span className="show-name">{seat.name}</span>
          <BotTag seat={seat.seat} />
        </p>
        <p className="mp-purse">
          <span aria-label={pearlText(seat.pearls, board)}>
            <Pearl /> {seat.pearls}
          </span>
          <span aria-label={seat.coins + " Münzen"}>
            <Coin /> {seat.coins}
          </span>
          {amount !== 0 && <Change key={count} amount={amount} />}
        </p>
        <Pocket seat={seat} />
      </div>
      <small aria-label={turn + ". in der Zugfolge"}>{seat.online ? turn + "." : seat.auto ? "Autopilot" : "getrennt"}</small>
    </section>
  );
}

function Finale({ game, ...rest }: Props) {
  const ranks = ranking(game.seats);
  const first = ranks.filter((r) => r.place === 1);
  return (
    <div className="mp-end" aria-live="polite">
      <h1>{first.length === 1 ? first[0].who.name + " gewinnt!" : "Geteilter Sieg!"}</h1>
      <ol>
        {ranks.map(({ who, place }) => (
          <li key={who.seat} style={seatStyle(who.seat)} data-first={place === 1 || undefined}>
            <strong>{place}.</strong>
            <Avatar id={who.character} seat={who.seat} />
            <span className="show-name">{who.name}</span>
            <BotTag seat={who.seat} />
            <span className="mp-purse">
              <span aria-label={pearlText(who.pearls, game.board.id)}>
                <Pearl /> {who.pearls}
              </span>
              <span aria-label={who.coins + " Münzen"}>
                <Coin /> {who.coins}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <AwardList game={game} />
      <Encore label="Nochmal" {...rest} />
    </div>
  );
}
