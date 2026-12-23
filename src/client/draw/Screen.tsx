import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  maxDouble,
  minPlayers,
  palettes,
  replayMs,
  rushMs,
  times,
  type DrawOption,
  type DrawSetup,
  type DrawStroke,
  type DrawView,
} from "../../shared/draw.ts";
import { Avatar } from "../Character.tsx";
import { text as i18n } from "./i18n.ts";
import { fit, paint, until } from "./paint.ts";
import { calm, letter, seatColor, seatOf, time, useClock, type Send } from "./util.ts";

const hue = (seat: number) => ({ "--hue": seatColor(seat) }) as CSSProperties;

function Scores({ game }: { game: DrawView }) {
  const t = i18n(game.lang);
  return (
    <div className="draw-scores">
      {game.seats.map((p) => (
        <div key={p.seat} className={"draw-seat" + (p.online ? "" : " off")} style={hue(p.seat)}>
          <Avatar id={p.character} />
          <span className="draw-name">{p.name}</span>
          {!p.online && <span className="draw-mark">{t.offline}</span>}
          {game.phase !== "setup" && <strong>{p.points}</strong>}
        </div>
      ))}
    </div>
  );
}

// Zeichnet ein Bild und bei neuer Größe noch einmal. `played` = schon vergangene Zeit des Zeitraffers in ms;
// ohne Angabe erscheint das Bild sofort fertig. `name` steht für das Bild: Seine Striche ändern sich nicht
// mehr, jede Ansicht bringt nur ein neues Array.
function Painting({
  name,
  strokes,
  palette,
  played = replayMs,
}: {
  name: string;
  strokes: readonly DrawStroke[];
  palette: number;
  played?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current!;
    const start = performance.now() - (calm() ? replayMs : played);
    const share = () => Math.min(1, (performance.now() - start) / replayMs);
    const show = () => paint(element, until(strokes, share()), palettes[palette]);
    let frame = 0;
    const play = () => {
      show();
      if (share() < 1) frame = requestAnimationFrame(play);
    };
    const observer = new ResizeObserver(() => {
      fit(element);
      show();
    });
    observer.observe(element);
    if (share() < 1) frame = requestAnimationFrame(play);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [name, palette]);
  return <canvas ref={canvas} />;
}

function Plate({ title, artist }: { title: string; artist?: string }) {
  return (
    <figcaption className={artist ? "known" : ""}>
      <strong>{title}</strong>
      {artist && <span>{artist}</span>}
    </figcaption>
  );
}

// Goldrahmen mit dem aktuellen Bild und Museumsschild. In `bluff` zeichnet es sich erst nach; der Fortschritt
// kommt aus der Uhr, nach einem Neuladen läuft er also nicht noch einmal ab.
function Frame({ game }: { game: DrawView }) {
  const t = i18n(game.lang);
  const { strokes = [], palette = 0, artist, index } = game.picture ?? {};
  const title = artist !== undefined && game.options?.find((o) => o.isReal)?.text;
  return (
    <figure className="draw-frame">
      <Painting
        name={game.round + "-" + index}
        strokes={strokes}
        palette={palette}
        played={
          game.phase === "bluff" && game.clock ? game.clock.total - game.clock.left : undefined
        }
      />
      <Plate
        title={title || t.untitled}
        artist={title ? t.by(seatOf(game, artist)?.name ?? "?") : undefined}
      />
    </figure>
  );
}

function People({ game, seats }: { game: DrawView; seats: number[] }) {
  return (
    <span className="draw-people">
      {seats.map((seat) => {
        const person = seatOf(game, seat);
        return (
          person && (
            <span key={seat} className="draw-person" style={hue(seat)}>
              <Avatar id={person.character} />
              <span>{person.name}</span>
            </span>
          )
        );
      })}
    </span>
  );
}

function Option({ game, option, index }: { game: DrawView; option: DrawOption; index: number }) {
  const t = i18n(game.lang);
  const { isReal, authors, voters, laughs } = option;
  const known = isReal !== undefined;
  const current = game.reveal?.option === option.id;
  const house = authors?.includes("house");
  const names = t.names(
    (authors ?? []).flatMap((a) => (a === "house" ? [] : [seatOf(game, a)?.name ?? "?"])),
  );
  return (
    <li
      className={
        "draw-option" +
        (known ? (isReal ? " real" : " lie") : "") +
        (current ? " current" : "")
      }
    >
      <span className="draw-letter">{letter(index)}</span>
      <div>
        <div className="draw-text">{option.text}</div>
        {known && (
          <div className="draw-facts">
            {!!laughs && (
              <span className="draw-laughs" role="img" aria-label={t.laughCount(laughs)}>
                😂 {laughs}
              </span>
            )}
            {!isReal && names && <span>{t.lieBy(names)}</span>}
            {house && <span>{voters?.length ? t.houseWins : t.houseLie}</span>}
            {!!voters?.length && <People game={game} seats={voters} />}
          </div>
        )}
      </div>
    </li>
  );
}

function Group<T extends string | number | boolean>({
  title,
  hint,
  value,
  options,
  disabled,
  locked,
  onPick,
}: {
  title: string;
  hint?: string;
  value: T;
  options: readonly (readonly [T, string])[];
  disabled: boolean;
  locked?: T; // diese Wahl ist gerade gesperrt
  onPick: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={title} className="draw-group">
      <h2>{title}</h2>
      {options.map(([option, label]) => (
        <button
          key={String(option)}
          className="draw-chip"
          aria-pressed={value === option}
          disabled={disabled || option === locked}
          onClick={() => onPick(option)}
        >
          {label}
        </button>
      ))}
      {hint && <small>{hint}</small>}
    </div>
  );
}

function Setup({
  game,
  online,
  send,
  back,
}: {
  game: DrawView;
  online: boolean;
  send: Send;
  back: () => void;
}) {
  const t = i18n(game.lang);
  const setup = game.setup!;
  const { lang, rounds, seconds, packs, laughs } = setup;
  const change = (patch: Partial<DrawSetup>) =>
    send({ type: "setup", setup: { lang, rounds, seconds, packs, laughs, ...patch } });
  const off = !online;
  // In großen Runden spielt der Server mit einem Bild; die Wahl selbst bleibt erhalten.
  const crowd = game.seats.filter((p) => p.online).length > maxDouble;
  return (
    <div className="draw-setup">
      <div className="draw-head">
        <h1>{t.title}</h1>
        <div className="draw-group" role="group" aria-label={t.language}>
          {(
            [
              ["de", "Deutsch"],
              ["en", "English"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              className="draw-chip"
              lang={value}
              aria-pressed={lang === value}
              disabled={off}
              onClick={() => lang !== value && change({ lang: value })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="draw-tagline">{t.tagline}</p>
      <ol className="draw-rules">
        {t.rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ol>
      <div className="draw-choices">
        <Group
          title={t.rounds}
          hint={t.roundsHint}
          value={crowd ? 1 : rounds}
          options={[
            [1, "1"],
            [2, "2"],
          ]}
          disabled={off}
          locked={crowd ? 2 : undefined}
          onPick={(rounds) => change({ rounds })}
        />
        <Group
          title={t.seconds}
          value={seconds}
          options={times.map((v) => [v, t.secondsOption(v)] as const)}
          disabled={off}
          onPick={(seconds) => change({ seconds })}
        />
        <Group
          title={t.laughs}
          hint={t.laughsHint}
          value={laughs}
          options={[
            [true, t.on],
            [false, t.off],
          ]}
          disabled={off}
          onPick={(laughs) => change({ laughs })}
        />
        <div role="group" aria-label={t.packs} className="draw-group wide">
          <h2>{t.packs}</h2>
          {setup.available.map((pack) => {
            const on = packs.includes(pack.id);
            return (
              <button
                key={pack.id}
                className="draw-chip draw-pack"
                aria-pressed={on}
                disabled={off || (on && packs.length === 1)}
                onClick={() =>
                  change({
                    packs: on ? packs.filter((id) => id !== pack.id) : [...packs, pack.id],
                  })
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
      </div>
      <Scores game={game} />
      <p className="draw-status" role="status">
        {online ? setup.problem : t.disconnected}
      </p>
      <div className="draw-actions">
        <button className="draw-quiet" disabled={off} onClick={back}>
          {t.back}
        </button>
        <button
          className="draw-go"
          disabled={off || !!setup.problem}
          onClick={() => send({ type: "begin" })}
        >
          {t.begin}
        </button>
      </div>
    </div>
  );
}

// Alle Bilder der Partie, höchstens acht. Welches groß gezeigt wird, ist reiner Anzeigezustand am Fernseher.
function Gallery({ game }: { game: DrawView }) {
  const t = i18n(game.lang);
  const [open, show] = useState<number>();
  const pictures = game.gallery ?? [];
  const nameOf = (artist: number) => seatOf(game, artist)?.name ?? "?";
  const large = open === undefined ? undefined : pictures[open];
  let content: ReactNode;
  if (!pictures.length) content = <p className="draw-big">{t.galleryEmpty}</p>;
  else if (large && open !== undefined)
    content = (
      <>
        <figure className="draw-frame">
          <Painting name={"g" + open} strokes={large.strokes} palette={large.palette} />
          <Plate title={large.title} artist={t.by(nameOf(large.artist))} />
        </figure>
        <div className="draw-actions">
          {pictures.length > 1 && (
            <button
              className="draw-quiet"
              aria-label={t.previousPicture}
              onClick={() => show((open + pictures.length - 1) % pictures.length)}
            >
              ‹
            </button>
          )}
          <button className="draw-quiet" onClick={() => show(undefined)}>
            {t.allPictures}
          </button>
          {pictures.length > 1 && (
            <button
              className="draw-quiet"
              aria-label={t.nextPicture}
              onClick={() => show((open + 1) % pictures.length)}
            >
              ›
            </button>
          )}
        </div>
      </>
    );
  else
    content = (
      <div className={"draw-wall n" + pictures.length}>
        {pictures.map((picture, i) => (
          <button
            key={i}
            className="draw-mini"
            aria-label={t.enlarge(picture.title, nameOf(picture.artist))}
            onClick={() => show(i)}
          >
            <Painting name={"m" + i} strokes={picture.strokes} palette={picture.palette} />
            <strong>{picture.title}</strong>
            <span>{t.by(nameOf(picture.artist))}</span>
          </button>
        ))}
      </div>
    );
  return (
    <div className="draw-gallery" role="group" aria-label={t.gallery}>
      <h2>{t.gallery}</h2>
      {content}
    </div>
  );
}

function Finale({
  game,
  online,
  rematch,
  lobby,
}: {
  game: DrawView;
  online: boolean;
  rematch: () => void;
  lobby: () => void;
}) {
  const t = i18n(game.lang);
  const champions = game.champions ?? [];
  const ranked = [...game.seats].sort((a, b) => b.points - a.points);
  const ready = game.seats.filter((p) => p.online).length >= minPlayers;
  return (
    <div className="draw-finale">
      <div className="draw-podium">
        <p className="draw-tagline">{t.winner(champions.length)}</p>
        <div className={"draw-champions n" + champions.length}>
          {champions.map((seat) => {
            const person = seatOf(game, seat);
            return (
              person && (
                <div key={seat} className="draw-champion" style={hue(seat)}>
                  <Avatar id={person.character} />
                  <h1>{person.name}</h1>
                </div>
              )
            );
          })}
        </div>
        <Scores game={{ ...game, seats: ranked }} />
        {game.jokers && (
          <div className="draw-jokers">
            <strong>
              {t.jokers} · 😂 {game.jokers.laughs}
            </strong>
            <People game={game} seats={game.jokers.seats} />
          </div>
        )}
        <div className="draw-actions">
          <button className="draw-quiet" disabled={!online} onClick={lobby}>
            {t.lobby}
          </button>
          <button className="draw-go" disabled={!online || !ready} onClick={rematch}>
            {t.rematch}
          </button>
        </div>
        {!online && <p role="status">{t.disconnected}</p>}
      </div>
      <Gallery game={game} />
    </div>
  );
}

export function DrawScreen({
  game,
  online,
  send,
  back,
  rematch,
  lobby,
}: {
  game: DrawView;
  online: boolean;
  send: Send;
  back: () => void;
  rematch: () => void;
  lobby: () => void;
}) {
  const t = i18n(game.lang);
  const left = useClock(game);
  if (game.phase === "setup")
    return <Setup game={game} online={online} send={send} back={back} />;
  if (game.phase === "finished")
    return <Finale game={game} online={online} rematch={rematch} lobby={lobby} />;

  const { picture, progress, reveal, options = [] } = game;
  const drawn = game.seats.filter((p) => p.drawn).length;
  const head =
    game.phase === "draw"
      ? t.drawHead
      : game.phase === "bluff"
        ? t.bluffHead
        : game.phase === "vote"
          ? t.voteHead
          : reveal?.beat === "trap"
            ? t.trapHead
            : reveal?.beat === "truth"
              ? t.truthHead
              : reveal?.beat === "laughs"
                ? t.laughsHead
                : t.scoresHead;
  const status =
    game.phase === "draw"
      ? t.drawnStatus(drawn, game.seats.length)
      : game.phase === "bluff"
        ? t.liedStatus(progress!.done, progress!.total)
        : game.phase === "vote"
          ? t.votedStatus(progress!.done, progress!.total)
          : reveal?.beat === "truth" && options.every((o) => o.isReal || o.authors?.[0] === "house")
            ? t.nobodyLied
            : "";

  return (
    <>
      <div className="draw-top">
        <span>{picture && t.pictureHead(picture.index, picture.count)}</span>
        <h1 role="status">{head}</h1>
        <span className="draw-host">
          {left !== undefined && (
            <span className={"draw-clock" + (left <= rushMs ? " low" : "")} role="timer">
              {time(left)}
            </span>
          )}
          {game.phase === "reveal" && (
            <button className="draw-go" disabled={!online} onClick={() => send({ type: "next" })}>
              {t.next}
            </button>
          )}
        </span>
      </div>

      {game.phase === "draw" ? (
        <div className="draw-studio">
          {game.seats.map((p) => (
            <div key={p.seat} className={"draw-easel" + (p.drawn ? " done" : "")} style={hue(p.seat)}>
              <Avatar id={p.character} />
              <span className="draw-name">{p.name}</span>
              <span className="draw-mark">{!p.online ? t.offline : p.drawn ? "✓ " + t.done : "…"}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="draw-stage">
          <Frame game={game} />
          <div className="draw-side">
            {game.phase === "bluff" ? (
              <p className="draw-big">{t.bluffText}</p>
            ) : reveal?.beat === "scores" ? (
              <ul className="draw-gains">
                {!reveal.gains?.length && <li>{t.noGains}</li>}
                {[...(reveal.gains ?? [])]
                  .sort((a, b) => b.points - a.points)
                  .map((g) => (
                    <li key={g.seat}>
                      <People game={game} seats={[g.seat]} />
                      <strong>{t.gain(g.points)}</strong>
                    </li>
                  ))}
              </ul>
            ) : (
              <ol className={"draw-options n" + options.length}>
                {options.map((option, i) => (
                  <Option key={option.id} game={game} option={option} index={i} />
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
      <p className="draw-status" role="status">
        {online ? status : t.disconnected}
      </p>
      <Scores game={game} />
    </>
  );
}
