import { dirs, modeNames, modes, roundOptions, type LookAction, type LookSeat, type LookView } from "../../shared/lookaway.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { Encore, hue, Ranks, Setup } from "../show/parts.tsx";
import { Arrow } from "./Arrow.tsx";
import { Catcher, Owl } from "./Caller.tsx";
import { Lights } from "./Lights.tsx";
import { dirNames, news, rules, title, verdict } from "./text.ts";
import type { Beat } from "./timeline.ts";

// Der Zähler. „3!“ kommt mit der Ansicht zur Auflösung, nicht aus der eigenen Uhr: Dann drehen sich alle im selben Bild.
const counts: Partial<Record<Beat, string>> = { one: "1", two: "2", late: "2", snap: "3!" };

function Box({ game, seat, beat }: { game: LookView; seat: LookSeat; beat: Beat }) {
  const look = game.look?.seats.find((l) => l.seat === seat.seat);
  const caught = !!look?.caught && beat !== "snap";
  // Wer in diesem Takt fliegt, steht bis zum Klappen noch da.
  const out = !seat.alive && (!look || beat === "fold");
  const away = game.catcher === seat.seat; // steht als Fänger auf der Bühne
  return (
    <li
      className="la-box"
      data-seat={seat.seat}
      style={hue(seat.seat)}
      data-dir={look?.dir}
      data-caught={caught || undefined}
      data-out={out || undefined}
      data-off={!seat.online || undefined}
      data-away={away || undefined}
    >
      <div className="la-door">
        {away ? <span className="la-role">Fänger</span> : <Avatar id={seat.character} seat={seat.seat} />}
        {look && <Arrow dir={look.dir} />}
        {caught && !game.look?.spared && <span className="la-stamp">✕ Erwischt!</span>}
      </div>
      {out && <span className="la-place">Platz {seat.place}</span>}
      <div className="la-name">
        <span className="show-name">{seat.name}</span>
      </div>
      {/* In den Ecken statt auf dem Schild, damit bei acht Boxen genug Platz für den Namen bleibt. */}
      <BotTag seat={seat.seat} />
      {seat.locked && (
        <span className="la-check" role="img" aria-label="hat gewählt">
          ✓
        </span>
      )}
    </li>
  );
}

// Bei einer Runde zählen die Plätze, bei mehreren die Punkte.
function Places({ seats }: { seats: LookSeat[] }) {
  return (
    <ol className="show-ranks" aria-label="Platzierung">
      {[...seats]
        .sort((a, b) => (a.place ?? 9) - (b.place ?? 9) || a.seat - b.seat)
        .map((s) => (
          <li key={s.seat} className={s.place === 1 ? "first" : ""} style={hue(s.seat)}>
            <span className="show-place">{s.place}.</span>
            <Avatar id={s.character} seat={s.seat} />
            <span className="show-name">{s.name}</span>
            <BotTag seat={s.seat} />
          </li>
        ))}
    </ol>
  );
}

function Champions({ game }: { game: LookView }) {
  return (
    <div className="la-champions">
      {game.seats
        .filter((s) => game.winners?.includes(s.seat))
        .map((s) => (
          <span key={s.seat} style={hue(s.seat)}>
            <Avatar id={s.character} seat={s.seat} />
          </span>
        ))}
    </div>
  );
}

export function LookScreen({
  game,
  beat,
  time,
  players,
  online,
  send,
  back,
  again,
  lobby,
}: {
  game: LookView;
  beat: Beat;
  time: () => number;
  players: Player[];
  online: boolean;
  send: (action: LookAction) => void;
  back: () => void;
  again: () => void;
  lobby: () => void;
}) {
  const { phase, look, blocked, seats, mode, rounds } = game;
  const catcher = seats.find((s) => s.seat === game.catcher);
  if (phase === "setup")
    return (
      <Setup title={title} tagline={rules[mode]} players={players} online={online} back={back} begin={() => send({ type: "begin" })}>
        <div className="show-group" role="group" aria-label="Modus">
          <h2>Modus</h2>
          {modes.map((m) => (
            <button
              key={m}
              className="show-chip"
              aria-pressed={mode === m}
              disabled={!online}
              onClick={() => send({ type: "setup", mode: m })}
            >
              {modeNames[m]}
            </button>
          ))}
        </div>
        <div className="show-group" role="group" aria-label="Runden">
          <h2>Runden</h2>
          {roundOptions.map((n) => (
            <button
              key={n}
              className="show-chip"
              aria-pressed={rounds === n}
              disabled={!online}
              onClick={() => send({ type: "setup", rounds: n })}
            >
              {n}
            </button>
          ))}
        </div>
      </Setup>
    );
  if (phase === "finished" || phase === "roundEnd")
    return (
      <div className="la-final">
        {phase === "roundEnd" && <p>Runde {game.round} von {rounds}</p>}
        <Champions game={game} />
        <h1 role="status">{verdict(game)}</h1>
        {rounds === 1 ? <Places seats={seats} /> : <Ranks scores={seats} players={players} />}
        {phase === "finished" && <Encore label="Revanche" players={players} online={online} again={again} lobby={lobby} />}
      </div>
    );
  return (
    <>
      <Lights game={game} time={time} />
      <div className="la-bar">
        <h1>{title}</h1>
        <span>Takt {game.takt}</span>
        {rounds > 1 && (
          <span>
            Runde {game.round}/{rounds}
          </span>
        )}
      </div>
      <div className="la-stage">
        <div className="la-caller" data-dir={look?.caller} style={catcher && hue(catcher.seat)}>
          {catcher ? <Catcher key={catcher.seat} character={catcher.character} seat={catcher.seat} /> : <Owl />}
          {dirs.map((dir) => (
            <span
              key={dir}
              className="la-way"
              data-way={dir}
              data-on={look?.caller === dir || undefined}
              data-blocked={blocked.includes(dir) || undefined}
              role="img"
              aria-label={dirNames[dir] + (blocked.includes(dir) ? " gesperrt" : "")}
            >
              <Arrow dir={dir} />
            </span>
          ))}
        </div>
        <div className="la-count" aria-hidden="true">
          {counts[beat] && !game.paused && <strong key={counts[beat]}>{counts[beat]}</strong>}
        </div>
      </div>
      <p className="la-news" role="status">
        {news(game, beat)}
      </p>
      <ul className="la-boxes" aria-label="Mitspieler">
        {seats.map((s) => (
          <Box key={s.seat} game={game} seat={s} beat={beat} />
        ))}
      </ul>
    </>
  );
}
