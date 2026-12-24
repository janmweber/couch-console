import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { cleanTitle, maxTitle, rushMs, type DrawOption, type DrawView } from "../../shared/draw.ts";
import { text as i18n } from "./i18n.ts";
import { Ranks } from "./Ranks.tsx";
import { Sketch } from "./Sketch.tsx";
import { headOf, letter, seatOf, time, useClock, type Send } from "./util.ts";

// `online` heißt hier: verbunden und nicht in der Pause, Eingaben kommen also an.
type Part = { game: DrawView; online: boolean; send: Send };

export function DrawPad({ game, seat, online, send }: Part & { seat: number }) {
  const t = i18n(game.lang);
  const own = game.seats.find((p) => p.seat === seat);
  const { me } = game;
  if (!me || !own) return <Watch game={game} />;
  // Der Künstler bekommt dieselbe helle Eingabe wie alle, nur ohne Wirkung: Ein Seitenblick verrät nichts.
  const artist = me.role === "artist";
  switch (game.phase) {
    case "setup":
      return <Wait title={t.title} text={t.setupWait} />;
    case "draw":
      if (me.done) return <Wait title={t.drawnTitle} text={t.drawnText} game={game} />;
      return <Sketch key={game.round} game={game} online={online} send={send} />;
    case "bluff":
      if (me.lie) return <Wait title={t.lieDone} text={t.quote(me.lie)} game={game} />;
      return <Lie key={game.step} game={game} online={online} send={send} artist={artist} />;
    case "vote":
      if (me.voted) return <Wait title={t.voteDone} text={t.waitOthers} game={game} />;
      return <Vote key={game.step} game={game} online={online} send={send} artist={artist} />;
    case "reveal":
      return <Result game={game} seat={seat} />;
    case "finished":
      return (
        <Wait
          title={game.champions?.includes(seat) ? t.wonTitle : t.lostTitle}
          text={t.standing(own.points)}
        >
          {game.jokers?.seats.includes(seat) && <p>{t.jokerPad(game.jokers.laughs)}</p>}
          <Ranks game={game} />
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
        {/* Neuer Schlüssel = neuer Inhalt: blendet sanft ein, der Statusbereich selbst bleibt stehen. */}
        <div key={title} className="draw-news">
          <h1>{title}</h1>
          <p>{text}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

// Ruft `act` auf, sobald die Uhr abgelaufen ist: Der Server wartet dann noch kurz. Fehlt in dem Moment die
// Verbindung, holt es die Rückkehr nach.
function useTimeout(game: DrawView, online: boolean, act: () => void) {
  const over = useClock(game) === 0;
  const due = over && online;
  const latest = useRef(act);
  latest.current = act;
  useEffect(() => {
    if (due) latest.current();
  }, [due]);
  return over;
}

// Hält ein Formular im sichtbaren Bereich, wenn die Bildschirmtastatur aufgeht: Browser verkleinern dafür nur
// den visuellen Viewport, `dvh` bleibt gleich. Bei gezoomter Seite bleibt der letzte Stand.
function useRoom(form: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const fitIn = () => {
      const element = form.current;
      if (!element || view.scale > 1.01) return;
      element.style.setProperty("--top", view.offsetTop + "px");
      element.style.setProperty("--room", view.height + "px");
      element.toggleAttribute("data-tight", view.height < 270);
    };
    fitIn();
    view.addEventListener("resize", fitIn);
    view.addEventListener("scroll", fitIn);
    return () => {
      view.removeEventListener("resize", fitIn);
      view.removeEventListener("scroll", fitIn);
    };
  }, [form]);
}

function Lie({ game, online, send, artist }: Part & { artist: boolean }) {
  const t = i18n(game.lang);
  const form = useRef<HTMLFormElement>(null);
  useRoom(form);
  const [text, setText] = useState("");
  // Die Ablehnung gilt für den zuletzt abgeschickten Text und verschwindet beim Weitertippen.
  const { rejected } = game.me!;
  const [seen, see] = useState(rejected?.n ?? 0);
  const refused = rejected && rejected.n > seen;
  const title = cleanTitle(text);
  const submit = () => {
    if (artist) setText(""); // Tarnung: geht nirgendwohin
    else if (title) send({ type: "lie", text: title });
  };
  const over = useTimeout(game, online, submit);
  return (
    <form
      ref={form}
      className="draw-form draw-lie"
      onSubmit={(event) => {
        event.preventDefault();
        if (!over) submit();
      }}
    >
      <div className="draw-bar">
        <h1>{artist ? t.artistTitle : t.lieHead}</h1>
        <Clock game={game} />
      </div>
      <label>
        <span>{artist ? t.artistBluff : t.lieHint}</span>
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
      <div className="draw-below">
        <p id="draw-refused" className="draw-refused" aria-live="assertive">
          {!online ? (
            game.paused ? null : t.disconnected
          ) : over ? (
            t.timeUp
          ) : refused ? (
            <span key={rejected.n}>{rejected.reason === "original" ? t.tooClose : t.taken}</span>
          ) : null}
        </p>
        <p className="draw-count">
          {text.length} / {maxTitle}
        </p>
      </div>
      <button className="draw-go" disabled={!online || over || !title}>
        {artist ? t.pretend : t.send}
      </button>
    </form>
  );
}

function Vote({ game, online, send, artist }: Part & { artist: boolean }) {
  const t = i18n(game.lang);
  const [picked, pick] = useState<string>();
  const [funny, laugh] = useState<string>();
  const options = game.options ?? [];
  const submit = () => {
    if (artist) {
      pick(undefined);
      laugh(undefined);
    } else if (picked) send({ type: "vote", option: picked, laugh: funny });
  };
  const over = useTimeout(game, online, submit);
  const hint = over ? t.timeUp : artist ? t.artistVote : game.laughs ? t.laughAsk : "";
  return (
    <div className="draw-form draw-vote">
      <div className="draw-intro">
        <div className="draw-bar">
          <h1>{artist ? t.artistTitle : t.voteAsk}</h1>
          <Clock game={game} />
        </div>
        {hint && <p role={over ? "status" : undefined}>{hint}</p>}
      </div>
      <div className={"draw-list n" + options.length}>
        {options.map((option, i) => {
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
        {artist ? t.pretend : t.voteSend}
      </button>
    </div>
  );
}

// Zeigt das eigene Ergebnis nie vor dem Fernseher: bei einer Falle nur, wenn genau dieser Titel aufgedeckt ist,
// alles Weitere ab dem Original.
function Result({ game, seat }: { game: DrawView; seat: number }) {
  const t = i18n(game.lang);
  const { me, reveal, options = [] } = game;
  const real = options.find((o) => o.isReal);
  const own = options.find((o) => o.id === me?.own);
  const lured = own?.voters?.length ? t.lured(own.voters.length) : undefined;
  if (!real) {
    const opened = reveal?.option;
    if (opened && opened === me?.voted) return <Wait title={t.fooledTitle} text={t.eyesOnTv} />;
    return (
      <Wait
        title={t.eyesOnTv}
        text={opened && opened === me?.own && lured ? lured : t.revealText}
      />
    );
  }
  const artist = game.picture?.artist === seat;
  const found = real.voters?.includes(seat);
  const title = artist
    ? t.foundBy(real.voters?.length ?? 0)
    : found
      ? t.foundTitle
      : me?.voted
        ? t.fooledTitle
        : t.noVoteTitle;
  const gain = reveal?.gains?.find((g) => g.seat === seat)?.points ?? 0;
  const points = seatOf(game, seat)?.points ?? 0;
  return (
    <Wait title={title} text={t.realWas(real.text)}>
      {lured && <p>{lured}</p>}
      {!!own?.laughs && <p role="status">{t.gotLaughs(own.laughs)}</p>}
      {reveal?.beat === "scores" && (
        <div role="status" className="draw-news">
          <div className="draw-gain">{t.gain(gain)}</div>
          <p>{t.standing(points)}</p>
        </div>
      )}
    </Wait>
  );
}

// ---------- Zuschauer ----------
// Zeigt nur, was auch am Fernseher steht: Titel ohne Herkunft, bis der Takt sie aufdeckt, und nie eine Zeichnung.
function Watch({ game }: { game: DrawView }) {
  const t = i18n(game.lang);
  const { phase, picture, progress, reveal, options = [], exhibited = [] } = game;
  const drawn = game.seats.filter((p) => p.drawn).length;
  const share = phase === "draw" ? { done: drawn, total: game.seats.length } : progress;
  const count =
    share &&
    (phase === "draw" ? t.drawnStatus : phase === "bluff" ? t.liedStatus : t.votedStatus)(
      share.done,
      share.total,
    );
  const titles = phase === "vote" || (phase === "reveal" && reveal?.beat !== "scores");
  const head = headOf(game);
  return (
    <div className="draw-watch">
      <div className="draw-info">
        <div className="draw-bar">
          <span className="draw-badge">{t.watching}</span>
          <Clock game={game} />
        </div>
        <div role="status">
          <h1 key={head} className="draw-news">
            {head}
          </h1>
        </div>
        {picture && <p>{t.pictureHead(picture.index, picture.count)}</p>}
        {share && (
          <>
            <div className="draw-progress" aria-hidden="true">
              <div style={{ width: (100 * share.done) / Math.max(1, share.total) + "%" }} />
            </div>
            <p>{count}</p>
          </>
        )}
        <p className="draw-next">{t.nextMatch}</p>
      </div>
      {phase !== "setup" && (
        <div className="draw-body">
          {titles ? (
            <ol className="draw-seen">
              {options.map((option, i) => (
                <Seen key={option.id} game={game} option={option} index={i} />
              ))}
            </ol>
          ) : (
            <>
              <Ranks game={game} />
              {!!exhibited.length && (
                <div>
                  <h2>{phase === "finished" ? t.gallery : t.exhibited}</h2>
                  <ol className="draw-hung">
                    {exhibited.map(({ title, artist }, i) => (
                      <li key={i}>
                        <strong>{title}</strong> {t.by(seatOf(game, artist)?.name ?? "?")}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Seen({ game, option, index }: { game: DrawView; option: DrawOption; index: number }) {
  const t = i18n(game.lang);
  const { isReal, authors = [], voters = [], laughs } = option;
  const [author] = authors;
  const nameOf = (seat?: number) => seatOf(game, seat)?.name ?? "?";
  return (
    <li className={isReal ? "real" : isReal === false ? "lie" : ""}>
      <span className="draw-letter">{letter(index)}</span>
      <span>
        {option.text}
        {isReal !== undefined && (
          <small>
            {isReal
              ? t.drawnBy(nameOf(game.picture?.artist))
              : author === "house"
                ? t.houseLie
                : t.lieBy(nameOf(author))}
            {" · " + t.votes(voters.length)}
            {!!laughs && " · 😂 " + laughs}
          </small>
        )}
      </span>
    </li>
  );
}
