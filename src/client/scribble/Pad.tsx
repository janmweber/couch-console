import { useEffect, useRef, useState, type ReactNode } from "react";
import { guessPauseMs, maxGuess, type ScribbleView } from "../../shared/scribble.ts";
import { text as i18n } from "./i18n.ts";
import { Clock, Mask, Ranks } from "./parts.tsx";
import { Sketch } from "./Sketch.tsx";
import { nameOf, useClock, type Send } from "./util.ts";

// `live` heißt: verbunden, nicht in der Pause und genug Mitspieler. Nur dann nimmt der Server Eingaben an.
type Part = { game: ScribbleView; live: boolean; send: Send };

export function ScribblePad({ game, seat, live, send }: Part & { seat: number }) {
  const t = i18n(game.lang);
  const own = game.seats.find((p) => p.seat === seat);
  const { me, phase } = game;
  if (!me || !own) return <Watch game={game} />;
  const drawing = game.drawer === seat;
  switch (phase) {
    case "setup":
      return <Wait title={t.title} text={t.setupWait} />;
    case "choose":
      if (drawing) return <Choose key={game.step} game={game} live={live} send={send} />;
      return <Wait title={t.choosing(nameOf(game, game.drawer))} text={t.soonGuess} />;
    case "paint":
      if (drawing) return <Sketch key={game.step} game={game} live={live} send={send} />;
      if (me.last?.result === "hit")
        return (
          <Wait title={t.solvedTitle} text={t.waitOthers}>
            <div className="scribble-gain">{t.gain(me.last.points ?? 0)}</div>
          </Wait>
        );
      return <Guess key={game.step} game={game} live={live} send={send} />;
    case "reveal": {
      const gain = game.reveal?.gains.find((g) => g.seat === seat)?.points ?? 0;
      const title = drawing ? t.drawnFor : gain ? t.solvedTitle : t.missedTitle;
      return (
        <Wait title={title} text={t.solution + ": " + (game.reveal?.word ?? "")}>
          <div className="scribble-gain">{t.gain(gain)}</div>
          <p>{t.standing(own.points)}</p>
        </Wait>
      );
    }
    case "finished":
      return (
        <Wait
          title={game.champions?.includes(seat) ? t.wonTitle : t.lostTitle}
          text={t.standing(own.points)}
        >
          <Ranks game={game} />
        </Wait>
      );
  }
}

function Wait({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="scribble-wait">
      <div role="status">
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      {children}
    </div>
  );
}

function Choose({ game, live, send }: Part) {
  const t = i18n(game.lang);
  const left = useClock(game);
  return (
    <div className="scribble-wait">
      <Clock left={left} />
      <h1>{t.chooseTitle}</h1>
      <div className="scribble-words">
        {game.me?.options?.map((word, index) => (
          <button
            key={word}
            className="scribble-go"
            disabled={!live}
            onClick={() => send({ type: "choose", index })}
          >
            {word}
          </button>
        ))}
      </div>
      <p>{t.chooseText}</p>
    </div>
  );
}

// Alles Wichtige steht oben, damit die Bildschirmtastatur nichts verdeckt.
function Guess({ game, live, send }: Part) {
  const t = i18n(game.lang);
  const left = useClock(game) ?? 0;
  const [text, setText] = useState("");
  const [resting, rest] = useState(false); // kurze Sperre nach jedem Tipp, das Feld bleibt benutzbar
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const ready = live && left > 0 && !resting && !!text.trim();
  const last = game.me?.last;
  return (
    <form
      className="scribble-guess"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready) return;
        send({ type: "guess", text: text.trim() });
        setText("");
        rest(true);
        timer.current = setTimeout(() => rest(false), guessPauseMs);
      }}
    >
      <div className="scribble-bar">
        {game.mask && <Mask mask={game.mask} label={t.letters} />}
        <Clock left={left} />
      </div>
      <div className="scribble-entry">
        <input
          value={text}
          maxLength={maxGuess}
          aria-label={t.guessLabel}
          placeholder={t.guessPlaceholder}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="send"
          onChange={(event) => setText(event.target.value)}
        />
        {/* Ohne mousedown behält das Feld den Fokus, die Tastatur bleibt offen. */}
        <button
          className="scribble-go"
          disabled={!ready}
          onMouseDown={(event) => event.preventDefault()}
        >
          {t.send}
        </button>
      </div>
      <p className={"scribble-answer" + (last ? " " + last.result : "")} role="status">
        {left <= 0 ? (
          t.timeUp
        ) : last ? (
          <span key={last.n}>{last.result === "near" ? t.near : t.miss(last.text)}</span>
        ) : (
          t.painting(nameOf(game, game.drawer))
        )}
      </p>
    </form>
  );
}

// Zuschauer sehen nur, was auch am Fernseher steht.
function Watch({ game }: { game: ScribbleView }) {
  const t = i18n(game.lang);
  const left = useClock(game);
  return (
    <div className="scribble-wait">
      <Clock left={left} />
      <div role="status">
        <h1>{t.watching}</h1>
        <p>{t.nextMatch}</p>
      </div>
      {game.phase !== "setup" && <Ranks game={game} />}
    </div>
  );
}
