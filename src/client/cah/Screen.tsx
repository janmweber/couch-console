import { useRef, type CSSProperties } from "react";
import {
  clocks,
  minPlayers,
  targets,
  type CahAction,
  type CahAuthor,
  type CahSetup,
  type CahView,
} from "../../shared/cah.ts";
import { Avatar } from "../Character.tsx";
import { colors } from "../duel/Booths.tsx";
import { BlackCard, WhiteCard } from "./Card.tsx";
import { reactionLabel } from "./Reactions.ts";

type Send = (action: CahAction) => void;

const time = (seconds: number) => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");

function Bot() {
  return (
    <span className="cah-bot" role="img" aria-label="Rando">
      🤖
    </span>
  );
}

function Scores({ game }: { game: CahView }) {
  return (
    <div className="cah-scores">
      {game.seats.map((p) => {
        const czar = p.seat === game.czar && game.phase !== "finished";
        const mark = !p.online ? "offline" : czar ? "Zar" : "";
        return (
          <div
            key={p.seat}
            className={"cah-seat" + (p.online ? "" : " off") + (czar ? " czar" : "")}
            style={{ "--hue": colors[p.seat - 1] } as CSSProperties}
          >
            <Avatar id={p.character} />
            <span className="cah-name">{p.name}</span>
            {(game.phase === "select" || (game.phase === "judge" && game.mode === "vote")) &&
              p.done && (
                <span className="cah-done" role="img" aria-label="fertig">
                  ✓
                </span>
              )}
            {mark && <span className="cah-mark">{mark}</span>}
            {game.phase !== "setup" && <strong>{p.points}</strong>}
          </div>
        );
      })}
      {game.rando && (
        <div className="cah-seat czar bot" style={{ "--hue": "var(--red)" } as CSSProperties}>
          <Bot />
          <span className="cah-name">Rando</span>
          <span className="cah-mark">Bot</span>
          <strong>{game.rando.points}</strong>
        </div>
      )}
    </div>
  );
}

function Group<T extends string | number | boolean>({
  title,
  value,
  options,
  disabled,
  onPick,
}: {
  title: string;
  value: T;
  options: readonly (readonly [T, string])[];
  disabled: boolean;
  onPick: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={title}>
      <h2>{title}</h2>
      {options.map(([option, label]) => (
        <button
          key={String(option)}
          className="cah-chip"
          aria-pressed={value === option}
          disabled={disabled}
          onClick={() => onPick(option)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

const onOff = [
  [true, "An"],
  [false, "Aus"],
] as const;

export function CahSetupScreen({
  game,
  online,
  send,
  back,
}: {
  game: CahView;
  online: boolean;
  send: Send;
  back: () => void;
}) {
  const setup = game.setup!;
  const change = (patch: Partial<CahSetup>) =>
    send({
      type: "setup",
      setup: {
        mode: setup.mode,
        target: setup.target,
        clock: setup.clock,
        decks: setup.decks,
        blanks: setup.blanks,
        rando: setup.rando,
        pairs: setup.pairs,
        mulligan: setup.mulligan,
        insider: setup.insider,
        ...patch,
      },
    });
  const off = !online;
  return (
    <div className="cah-setup">
      <h1>Kein Anstand</h1>
      <p>
        {setup.mode === "vote"
          ? "Alle reichen ein, alle stimmen ab. Die schlimmste Antwort gewinnt."
          : "Der Zar liest vor. Die schlimmste Antwort gewinnt."}
      </p>
      <div className="cah-options">
        <Group
          title="Modus"
          value={setup.mode}
          disabled={off}
          options={[
            ["czar", "Karten-Zar"],
            ["vote", "Demokratie"],
          ]}
          onPick={(mode) => change({ mode })}
        />
        <Group
          title="Punkte zum Sieg"
          value={setup.target}
          disabled={off}
          options={targets.map((t) => [t, String(t)] as const)}
          onPick={(target) => change({ target })}
        />
        <Group
          title="Zeit pro Zug"
          value={setup.clock}
          disabled={off}
          options={clocks.map((c) => [c, c ? c + " s" : "Aus"] as const)}
          onPick={(clock) => change({ clock })}
        />
        <div role="group" aria-label="Decks" className="cah-decks">
          <h2>Decks</h2>
          {setup.decks.length === 1 && (
            <p className="cah-hint" style={{ width: "100%" }}>
              Mindestens ein Deck bleibt aktiv.
            </p>
          )}
          {setup.packs.map((pack) => {
            const on = setup.decks.includes(pack.id);
            return (
              <button
                key={pack.id}
                className="cah-chip cah-pack"
                aria-pressed={on}
                disabled={off || (on && setup.decks.length === 1)}
                onClick={() =>
                  change({
                    decks: on
                      ? setup.decks.filter((id) => id !== pack.id)
                      : [...setup.decks, pack.id],
                  })
                }
              >
                <span>{pack.title}</span>
                <small>
                  {pack.black} schwarz · {pack.white} weiß
                </small>
              </button>
            );
          })}
        </div>
        <Group
          title="Blanko-Joker je Kopf"
          value={setup.blanks}
          disabled={off}
          options={[
            [0, "Keine"],
            [1, "1"],
            [2, "2"],
          ]}
          onPick={(blanks) => change({ blanks })}
        />
        <Group
          title="Rando-Bot"
          value={setup.rando}
          disabled={off}
          options={onOff}
          onPick={(rando) => change({ rando })}
        />
        <Group
          title="Zwei Lücken"
          value={setup.pairs}
          disabled={off}
          options={onOff}
          onPick={(pairs) => change({ pairs })}
        />
        <Group
          title="Hand-Reset"
          value={setup.mulligan}
          disabled={off}
          options={onOff}
          onPick={(mulligan) => change({ mulligan })}
        />
        <Group
          title="Insider-Karten"
          value={setup.insider}
          disabled={off}
          options={onOff}
          onPick={(insider) => change({ insider })}
        />
      </div>
      {setup.insider && (
        <p role="status">
          {setup.insiderCount === 1 ? "1 Insider-Karte" : setup.insiderCount + " Insider-Karten"} im Stapel.
          Wirf am Handy eigene Karten ein, anonym.
        </p>
      )}
      <Scores game={game} />
      <p role="status">{online ? setup.problem : "Verbindung unterbrochen"}</p>
      <div className="cah-actions">
        <button className="cah-quiet" disabled={off} onClick={back}>
          Zurück
        </button>
        <button
          className="cah-go"
          disabled={off || !!setup.problem}
          onClick={() => send({ type: "begin" })}
        >
          Los geht’s
        </button>
      </div>
    </div>
  );
}

// Reaktionen steigen am Rand auf, ohne Namen. Was beim Einblenden schon da war, bleibt weg.
function Floaters({ game }: { game: CahView }) {
  const start = useRef(game.reactions?.at(-1)?.n ?? 0);
  return (
    <div className="cah-floaters" aria-hidden="true">
      {game.reactions
        ?.filter((r) => r.n > start.current)
        .map((r) => (
          <span key={r.n} style={{ "--x": ((r.n * 53) % 280) + "px" } as CSSProperties}>
            {reactionLabel[r.kind]}
          </span>
        ))}
    </div>
  );
}

const nameOf = (game: CahView, author?: CahAuthor) =>
  author === "rando" ? "Rando" : game.seats.find((p) => p.seat === author)?.name;

const roundWord = (names: string[]) =>
  names.length > 1 ? names.join(" und ") + " holen je einen Punkt" : names[0] + " holt den Punkt";

export function CahScreen({
  game,
  online,
  send,
  rematch,
  lobby,
}: {
  game: CahView;
  online: boolean;
  send: Send;
  rematch: () => void;
  lobby: () => void;
}) {
  const vote = game.mode === "vote";
  const find = (id?: CahAuthor) => game.seats.find((p) => p.seat === id);

  if (game.phase === "finished") {
    const ranked = [...game.seats].sort((a, b) => b.points - a.points);
    const ready = game.seats.filter((p) => p.online).length >= minPlayers;
    const bot = game.champions?.includes("rando");
    return (
      <div className="cah-end">
        <p>Moralisch am Ende, trotzdem gewonnen</p>
        {ranked
          .filter((p) => game.champions?.includes(p.seat))
          .map((p) => (
            <div className="cah-champion" key={p.seat}>
              <Avatar id={p.character} />
              <h1>{p.name}</h1>
            </div>
          ))}
        {bot && (
          <>
            <div className="cah-champion bot">
              <Bot />
              <h1>Rando</h1>
            </div>
            <p className="cah-banner">Rando hat nicht mal gelesen, was er spielt. Und gewinnt trotzdem.</p>
          </>
        )}
        <Scores game={{ ...game, seats: ranked }} />
        {!online && <p role="status">Verbindung unterbrochen</p>}
        <div className="cah-actions">
          <button className="cah-quiet" disabled={!online} onClick={lobby}>
            Zur Spielauswahl
          </button>
          <button className="cah-go" disabled={!online || !ready} onClick={rematch}>
            Revanche
          </button>
        </div>
        <Floaters game={game} />
      </div>
    );
  }

  const black = game.black!;
  const czar = find(game.czar);
  const opened = game.submissions.filter((s) => s.texts);
  const current = opened.at(-1);
  const done = game.seats.filter((p) => p.done).length;
  const backs = game.phase === "select" ? done : game.submissions.length - opened.length;
  const won = game.submissions.filter((s) => s.id && game.winners?.includes(s.id));
  const names = won.map((s) => nameOf(game, s.author) ?? "");
  const rando = won.some((s) => s.author === "rando");
  const status = {
    setup: "",
    finished: "",
    select:
      done + " von " + (game.seats.length - (vote ? 0 : 1)) + " haben abgegeben",
    reveal: vote ? "Alle schauen auf den Fernseher" : czar?.name + " liest vor",
    judge: vote
      ? done + " von " + game.seats.length + " haben abgestimmt"
      : czar?.name + " sucht den Tiefpunkt",
    result: names.length ? roundWord(names) : "Kein Punkt in dieser Runde",
  }[game.phase];
  // Im Demokratie-Modus blättert der Host auf, sonst der Zar; ist der offline, springt der Host ein.
  const hostReveals = game.phase === "reveal" && (vote || czar?.online === false);

  return (
    <>
      <div className="cah-top">
        <span>
          Runde {game.round} · Ziel {game.target}
          {game.clock && (
            <span className={"cah-clock" + (game.clock.left <= 10 ? " low" : "")} role="timer">
              {time(game.clock.left)}
            </span>
          )}
        </span>
        <span className="cah-status" role="status">
          {status}
        </span>
        <div className="cah-host">
          {game.phase === "select" && done > 0 && (
            <button className="cah-quiet" disabled={!online} onClick={() => send({ type: "close" })}>
              Nachzügler überspringen
            </button>
          )}
          {hostReveals && (
            <button className="cah-go" disabled={!online} onClick={() => send({ type: "reveal" })}>
              {vote ? "Nächste Karte aufdecken" : "Für den Zar aufdecken"}
            </button>
          )}
          {game.phase === "judge" && vote && done > 0 && (
            <button className="cah-quiet" disabled={!online} onClick={() => send({ type: "close" })}>
              Abstimmung schließen
            </button>
          )}
          {game.phase === "judge" && !vote && czar?.online === false && (
            <button className="cah-go" disabled={!online} onClick={() => send({ type: "skip" })}>
              Runde ohne Wertung überspringen
            </button>
          )}
          {game.waiting && <p role="status">Warten auf Mitspieler …</p>}
          {game.phase === "result" && !game.waiting && (
            <button className="cah-go" disabled={!online} onClick={() => send({ type: "next" })}>
              Weiter
            </button>
          )}
          {!online && <p role="status">Verbindung unterbrochen</p>}
        </div>
      </div>

      {game.phase === "judge" || game.phase === "result" ? (
        <div className="cah-judge">
          <BlackCard {...black} />
          {game.phase === "result" && rando && (
            <p className="cah-banner">Rando hat nicht mal gelesen, was er spielt.</p>
          )}
          <div className={"cah-grid n" + game.submissions.length}>
            {game.submissions.map((s, i) => {
              const author = find(s.author);
              const bot = s.author === "rando";
              const win = !!s.id && !!game.winners?.includes(s.id);
              return (
                <div
                  key={s.id ?? i}
                  style={{ "--i": i } as CSSProperties}
                  className={
                    "cah-entry" + (won.length ? (win ? " won" : " lost") : "")
                  }
                >
                  {s.texts ? <WhiteCard texts={s.texts} /> : <div className="cah-card cah-closed" />}
                  <span className="cah-tag">
                    {author ? (
                      <>
                        <Avatar id={author.character} /> {author.name}
                      </>
                    ) : bot ? (
                      <>
                        <Bot /> Rando
                      </>
                    ) : (
                      i + 1
                    )}
                    {s.votes !== undefined && (
                      <span className="cah-votes">
                        {s.votes} {s.votes === 1 ? "Stimme" : "Stimmen"}
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="cah-stage">
          <BlackCard {...black} />
          {game.phase === "reveal" &&
            (current ? (
              <WhiteCard key={current.id} texts={current.texts!} flip />
            ) : (
              <div className="cah-card cah-closed">Gleich wird’s unangenehm</div>
            ))}
          <div className="cah-backs" aria-hidden="true">
            {game.phase === "reveal" &&
              opened.slice(0, -1).map((_, i) => (
                <div className="cah-back seen" key={"s" + i}>
                  {i + 1}
                </div>
              ))}
            {Array.from({ length: backs }, (_, i) => (
              <div className="cah-back" key={i} />
            ))}
          </div>
        </div>
      )}

      <Scores game={game} />
      <Floaters game={game} />
    </>
  );
}
