import { useEffect, useRef, useState, type ReactNode } from "react";
import { cleanTitle, maxTitle, rushMs, type DrawView } from "../../shared/draw.ts";
import { text as i18n } from "./i18n.ts";
import { Sketch } from "./Sketch.tsx";
import { letter, time, useClock, type Send } from "./util.ts";

type Part = { game: DrawView; online: boolean; send: Send };

export function DrawPad({ game, seat, online, send }: Part & { seat: number }) {
  const t = i18n(game.lang);
  const own = game.seats.find((p) => p.seat === seat);
  const { me } = game;
  if (!me || !own) return <Wait title={t.title} text={t.nextMatch} />;
  const artist = me.role === "artist";
  switch (game.phase) {
    case "setup":
      return <Wait title={t.title} text={t.setupWait} />;
    case "draw":
      if (me.done) return <Wait title={t.drawnTitle} text={t.drawnText} game={game} />;
      return <Sketch key={game.round} game={game} online={online} send={send} />;
    case "bluff":
      if (artist) return <Wait title={t.artistTitle} text={t.artistBluff} game={game} />;
      if (me.lie) return <Wait title={t.lieDone} text={t.quote(me.lie)} game={game} />;
      return <Lie key={game.step} game={game} online={online} send={send} />;
    case "vote":
      if (artist) return <Wait title={t.artistTitle} text={t.artistVote} game={game} />;
      if (me.voted) return <Wait title={t.voteDone} text={t.waitOthers} game={game} />;
      return <Vote key={game.step} game={game} online={online} send={send} />;
    case "reveal":
      return <Result game={game} seat={seat} />;
    case "finished":
      return (
        <Wait
          title={game.champions?.includes(seat) ? t.wonTitle : t.lostTitle}
          text={t.standing(own.points)}
        >
          {game.jokers?.seats.includes(seat) && <p>{t.jokerPad(game.jokers.laughs)}</p>}
        </Wait>
      );
  }
}

function Clock({ game }: { game: DrawView }) {
  const left = useClock(game);
  if (left === undefined) return null;
  return (
    <div className={"draw-clock" + (left <= rushMs ? " low" : "")} role="timer">
      {time(left)}
    </div>
  );
}

function Wait({
  title,
  text,
  game,
  children,
}: {
  title: string;
  text: string;
  game?: DrawView; // mit Uhr
  children?: ReactNode;
}) {
  return (
    <div className="draw-wait">
      {game && <Clock game={game} />}
      <div role="status">
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      {children}
    </div>
  );
}

// Ruft `act` genau einmal auf, sobald die Uhr abgelaufen ist: Der Server wartet dann noch kurz.
function useTimeout(game: DrawView, act: () => void) {
  const over = useClock(game) === 0;
  const latest = useRef(act);
  latest.current = act;
  useEffect(() => {
    if (over) latest.current();
  }, [over]);
  return over;
}

function Lie({ game, online, send }: Part) {
  const t = i18n(game.lang);
  const [text, setText] = useState("");
  // Die Ablehnung gilt für den zuletzt abgeschickten Text und verschwindet beim Weitertippen.
  const { rejected } = game.me!;
  const [seen, see] = useState(rejected?.n ?? 0);
  const refused = rejected && rejected.n > seen;
  const title = cleanTitle(text);
  const submit = () => title && send({ type: "lie", text: title });
  const over = useTimeout(game, submit);
  return (
    <form
      className="draw-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!over) submit();
      }}
    >
      <Clock game={game} />
      <h1>{t.lieHead}</h1>
      <label>
        {t.lieHint}
        <input
          value={text}
          maxLength={maxTitle}
          placeholder={t.liePlaceholder}
          autoComplete="off"
          enterKeyHint="send"
          disabled={over}
          aria-invalid={!!refused}
          aria-describedby="draw-refused"
          onChange={(event) => {
            setText(event.target.value);
            if (rejected) see(rejected.n);
          }}
        />
      </label>
      <p id="draw-refused" className="draw-refused" aria-live="assertive">
        {refused && (
          <span key={rejected.n}>{rejected.reason === "original" ? t.tooClose : t.taken}</span>
        )}
      </p>
      <p className="draw-count">
        {text.length} / {maxTitle}
      </p>
      <button className="draw-go" disabled={!online || over || !title}>
        {t.send}
      </button>
      {over && <p role="status">{t.timeUp}</p>}
    </form>
  );
}

function Vote({ game, online, send }: Part) {
  const t = i18n(game.lang);
  const [picked, pick] = useState<string>();
  const [funny, laugh] = useState<string>();
  const submit = () => picked && send({ type: "vote", option: picked, laugh: funny });
  const over = useTimeout(game, submit);
  return (
    <div className="draw-form">
      <Clock game={game} />
      <h1>{t.voteAsk}</h1>
      {game.laughs && <p>{t.laughAsk}</p>}
      <div className="draw-list">
        {game.options?.map((option, i) => {
          const mine = option.id === game.me?.own;
          return (
            <div key={option.id} className="draw-row">
              <button
                className="draw-choice"
                aria-pressed={picked === option.id}
                disabled={mine || !online || over}
                onClick={() => pick(option.id)}
              >
                <span className="draw-letter">{letter(i)}</span>
                <span>
                  {option.text}
                  {mine && <small>{t.ownLie}</small>}
                </span>
              </button>
              {game.laughs && (
                <button
                  className="draw-laugh"
                  aria-label={t.laughFor(option.text)}
                  aria-pressed={funny === option.id}
                  disabled={mine || !online || over}
                  onClick={() => laugh(funny === option.id ? undefined : option.id)}
                >
                  😂
                </button>
              )}
            </div>
          );
        })}
      </div>
      <button className="draw-go" disabled={!online || over || !picked} onClick={submit}>
        {t.voteSend}
      </button>
      {over && <p role="status">{t.timeUp}</p>}
    </div>
  );
}

// Zeigt das eigene Ergebnis erst, wenn der Fernseher das Original aufgedeckt hat.
function Result({ game, seat }: { game: DrawView; seat: number }) {
  const t = i18n(game.lang);
  const real = game.options?.find((o) => o.isReal);
  if (!real) return <Wait title={t.eyesOnTv} text={t.revealText} />;
  const artist = game.picture?.artist === seat;
  const found = real.voters?.includes(seat);
  const title = artist
    ? t.foundBy(real.voters?.length ?? 0)
    : found
      ? t.foundTitle
      : game.me?.voted
        ? t.fooledTitle
        : t.noVoteTitle;
  const laughs = game.options?.find((o) => o.id === game.me?.own)?.laughs;
  const gain = game.reveal?.gains?.find((g) => g.seat === seat)?.points ?? 0;
  const points = game.seats.find((p) => p.seat === seat)?.points ?? 0;
  return (
    <Wait title={title} text={t.realWas(real.text)}>
      {!!laughs && <p role="status">{t.gotLaughs(laughs)}</p>}
      {game.reveal?.beat === "scores" && (
        <div role="status">
          <div className="draw-gain">{t.gain(gain)}</div>
          <p>{t.standing(points)}</p>
        </div>
      )}
    </Wait>
  );
}
