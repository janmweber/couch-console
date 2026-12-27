import { useEffect, useRef, useState } from "react";
import {
  minPlayers,
  type ScribbleSetup,
  type ScribbleStroke,
  type ScribbleView,
} from "../../shared/scribble.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { fit } from "../draw/paint.ts";
import { text as i18n } from "./i18n.ts";
import { paint } from "./paint.ts";
import { Clock, Mask, Ranks } from "./parts.tsx";
import { hue, nameOf, seatOf, useClock, type Send } from "./util.ts";

function Scores({ game }: { game: ScribbleView }) {
  const t = i18n(game.lang);
  return (
    <div className="scribble-scores">
      {game.seats.map((p) => (
        <div
          key={p.seat}
          className={
            "scribble-seat" +
            (p.online ? "" : " off") +
            (p.seat === game.drawer ? " drawing" : "") +
            (p.solved ? " solved" : "")
          }
          style={hue(p.seat)}
        >
          <Avatar id={p.character} seat={p.seat} />
          <div className="scribble-who">
            <span className="scribble-name">
              {p.name}
              <BotTag seat={p.seat} />
            </span>
            <span>
              {game.phase !== "setup" && <strong>{p.points}</strong>}
              {!p.online && <span className="scribble-mark"> {t.offline}</span>}
            </span>
          </div>
          {p.seat === game.drawer && (
            <span role="img" aria-label={t.drawsNow}>
              ✎
            </span>
          )}
          {p.solved && (
            <span role="img" aria-label={t.solvedMark}>
              ✓
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

// Zeichnet bei jeder Ansicht das ganze Bild neu; bei höchstens 4000 Punkten kostet das kaum etwas.
function Board({ strokes, label }: { strokes: readonly ScribbleStroke[]; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(strokes);
  latest.current = strokes;
  useEffect(() => {
    const element = canvas.current!;
    const observer = new ResizeObserver(() => {
      fit(element);
      paint(element, latest.current);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => paint(canvas.current!, strokes), [strokes]);
  return <canvas ref={canvas} className="scribble-board" role="img" aria-label={label} />;
}

function Setup({
  game,
  online,
  send,
  back,
}: {
  game: ScribbleView;
  online: boolean;
  send: Send;
  back: () => void;
}) {
  const t = i18n(game.lang);
  const setup = game.setup!;
  const { lang, packs, rounds } = setup;
  const change = (patch: Partial<ScribbleSetup>) =>
    send({ type: "setup", setup: { lang, packs, rounds, ...patch } });
  return (
    <div className="scribble-setup">
      <div className="scribble-head">
        <h1>{t.title}</h1>
        <div className="scribble-group" role="group" aria-label={t.language}>
          {(
            [
              ["de", "Deutsch"],
              ["en", "English"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              className="scribble-chip"
              lang={value}
              aria-pressed={lang === value}
              disabled={!online}
              onClick={() => lang !== value && change({ lang: value })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="scribble-tagline">{t.tagline}</p>
      <div className="scribble-options">
        <div role="group" aria-label={t.packs} className="scribble-group">
          <h2>{t.packs}</h2>
          {setup.available.map((pack) => {
            const on = packs.includes(pack.id);
            return (
              <button
                key={pack.id}
                className="scribble-chip"
                aria-pressed={on}
                disabled={!online || (on && packs.length === 1)}
                onClick={() =>
                  change({ packs: on ? packs.filter((id) => id !== pack.id) : [...packs, pack.id] })
                }
              >
                <span>{pack.title}</span>
                <small>
                  {pack.note && pack.note + " · "}
                  {t.packCount(pack.count)}
                </small>
              </button>
            );
          })}
          {packs.length === 1 && setup.available.length > 1 && <small>{t.packsHint}</small>}
        </div>
        <div role="group" aria-label={t.rounds} className="scribble-group">
          <h2>{t.rounds}</h2>
          {([1, 2] as const).map((n) => (
            <button
              key={n}
              className="scribble-chip"
              aria-pressed={rounds === n}
              disabled={!online}
              onClick={() => rounds !== n && change({ rounds: n })}
            >
              {n}
            </button>
          ))}
          <small>{t.roundsHint}</small>
        </div>
      </div>
      <Scores game={game} />
      <p className="scribble-status" role="status">
        {!online ? t.disconnected : setup.problem ? t.problem[setup.problem] : ""}
      </p>
      <div className="scribble-actions">
        <button className="scribble-quiet" disabled={!online} onClick={back}>
          {t.back}
        </button>
        <button
          className="scribble-go"
          disabled={!online || !!setup.problem}
          onClick={() => send({ type: "begin" })}
        >
          {t.begin}
        </button>
      </div>
    </div>
  );
}

// Steht in jeder Phase eines Zugs bereit, auch wenn der Zeichner verbunden ist (z. B. ein Bot). Nur beim laufenden
// Bild fragt er nach; ohne zweiten Klick verfällt die Frage.
function Skip({ game, online, send }: { game: ScribbleView; online: boolean; send: Send }) {
  const t = i18n(game.lang);
  const [sure, ask] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const id = setTimeout(() => ask(false), 4000);
    return () => clearTimeout(id);
  }, [sure]);
  const reveal = game.phase === "reveal";
  return (
    <button
      className={"scribble-quiet scribble-skip" + (sure ? " sure" : "")}
      disabled={!online}
      onClick={() => (game.phase === "paint" && !sure ? ask(true) : send({ type: "skip" }))}
    >
      {reveal ? t.next : sure ? t.skipSure : t.skip}
    </button>
  );
}

function Side({ game }: { game: ScribbleView }) {
  const t = i18n(game.lang);
  const { reveal, ticker = [] } = game;
  if (reveal)
    return (
      <ul className="scribble-gains">
        {!reveal.gains.length && <li>{t.nobody}</li>}
        {[...reveal.gains]
          .sort((a, b) => b.points - a.points)
          .map(({ seat, points }) => (
            <li key={seat} style={hue(seat)}>
              <Avatar id={seatOf(game, seat)?.character ?? 0} seat={seat} />
              <span className="scribble-name">
                {seat === game.drawer && "✎ "}
                {nameOf(game, seat)}
              </span>
              <strong>{t.gain(points)}</strong>
            </li>
          ))}
      </ul>
    );
  return (
    <>
      <p className="scribble-big">{t.guessNow}</p>
      <ul className="scribble-ticker" aria-live="polite">
        {ticker.map(({ n, seat, text }) => (
          <li key={n} className={text === undefined ? "hit" : ""} style={hue(seat)}>
            {text === undefined ? (
              t.solvedBy(nameOf(game, seat))
            ) : (
              <>
                <strong>{nameOf(game, seat)}</strong> {text}
              </>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Finale({
  game,
  online,
  rematch,
  lobby,
}: {
  game: ScribbleView;
  online: boolean;
  rematch: () => void;
  lobby: () => void;
}) {
  const t = i18n(game.lang);
  const ready = game.seats.filter((p) => p.online).length >= minPlayers;
  return (
    <div className="scribble-finale">
      <h1>{t.winner((game.champions ?? []).map((seat) => nameOf(game, seat)))}</h1>
      <Ranks game={game} />
      <div className="scribble-actions">
        <button className="scribble-quiet" disabled={!online} onClick={lobby}>
          {t.lobby}
        </button>
        <button className="scribble-go" disabled={!online || !ready} onClick={rematch}>
          {t.rematch}
        </button>
      </div>
      <p className="scribble-status" role="status">
        {online ? "" : t.disconnected}
      </p>
    </div>
  );
}

export function ScribbleScreen({
  game,
  online,
  send,
  back,
  rematch,
  lobby,
}: {
  game: ScribbleView;
  online: boolean;
  send: Send;
  back: () => void;
  rematch: () => void;
  lobby: () => void;
}) {
  const t = i18n(game.lang);
  const left = useClock(game, !online); // ohne Fernseher pausiert der Server
  if (game.phase === "setup") return <Setup game={game} online={online} send={send} back={back} />;
  if (game.phase === "finished")
    return <Finale game={game} online={online} rematch={rematch} lobby={lobby} />;

  const drawer = seatOf(game, game.drawer);
  const name = nameOf(game, game.drawer);
  return (
    <>
      <div className="scribble-top">
        <span>{t.turn(game.turn, game.turns)}</span>
        <div className="scribble-task">
          {game.mask && <Mask mask={game.mask} label={t.letters} />}
          {game.reveal && (
            <h1 role="status">
              <small>{t.solution}</small> {game.reveal.word}
            </h1>
          )}
        </div>
        <span className="scribble-host">
          <Clock left={left} />
          <Skip key={game.step} game={game} online={online} send={send} />
        </span>
      </div>
      {game.phase === "choose" ? (
        <div className="scribble-intro" role="status">
          <Avatar id={drawer?.character ?? 0} seat={drawer?.seat} />
          <h1>
            {t.choosing(name)}
            <BotTag seat={game.drawer ?? 0} />
          </h1>
        </div>
      ) : (
        <div className="scribble-stage">
          <Board strokes={game.strokes ?? []} label={t.drawingArea} />
          <div className="scribble-side">
            <Side game={game} />
          </div>
        </div>
      )}
      <p className="scribble-status" role="status">
        {!online
          ? t.disconnected
          : game.waiting
            ? t.waiting
            : game.phase === "paint"
              ? t.painting(name)
              : ""}
      </p>
      <Scores game={game} />
    </>
  );
}
