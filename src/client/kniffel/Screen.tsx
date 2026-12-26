import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import {
  categories,
  categoryNames,
  fixed,
  maxRolls,
  reactionLabels,
  upperNeeded,
  usable,
  type Category,
  type KniffelShout,
  type KniffelView,
} from "../../shared/kniffel.ts";
import { Avatar } from "../Character.tsx";
import { Die } from "../tavern/Dice.tsx";
import { useScene } from "../three/useScene.ts";
import type { SceneInput } from "./Scene.ts";
import { closeUp, guestOf, nameOf, news, ranking, seatColor, shortNames, useClock } from "./util.ts";
import { BotTag } from "../BotTag.tsx";

// Anteil der Breite für den Wertungsblock rechts; die Szene rückt den Tisch in die übrige Fläche.
// Die Klassik-Matrix braucht je Spieler eine Spalte und damit mehr Platz.
const panels = { steal: 0.31, classic: 0.42 } as const;

// TV: 3D-Tisch mit scharfem 2D-Overlay. Ohne WebGL trägt das Overlay das ganze Spiel.
export function KniffelScreen({
  game,
  online,
  rematch,
  lobby,
}: {
  game: KniffelView;
  online: boolean;
  rematch: () => void;
  lobby: () => void;
}) {
  const panel = panels[game.setup.mode];
  const canvas = useRef<HTMLCanvasElement>(null);
  const plates = useRef(new Map<number, HTMLElement>());
  const input = useRef<SceneInput>({ game, at: performance.now() });
  if (input.current.game !== game) input.current = { game, at: performance.now() };
  const mode = useScene(
    canvas,
    () => import("./Scene.ts").then((m) => (el, looks) => m.mount(el, () => input.current, plates.current, panel, looks)),
    "3D-Würfeltisch",
  );
  const flat = mode !== "ready";
  const done = game.phase === "finished";
  return (
    <div className={"kn-stage" + (flat ? " kn-flat" : "")} style={{ "--panel": panel * 100 + "%" } as CSSProperties}>
      {mode !== "fallback" && (
        <canvas ref={canvas} className="kn-canvas" aria-label="Spelunke mit Würfelteller und Gästen am Tisch" />
      )}
      {!flat && <Plates game={game} plates={plates} />}
      <div className="kn-top">
        <Status game={game} />
        {(flat || closeUp(game)) && <Ranks game={game} />}
      </div>
      {!done && <DiceRow game={game} />}
      <Flash game={game} />
      <News game={game} />
      <Bubbles game={game} />
      {game.paused && <div className="kn-news">Pause</div>}
      {game.setup.mode === "classic" ? <Matrix game={game} /> : <Sheet game={game} />}
      {done && <Finale game={game} online={online} rematch={rematch} lobby={lobby} />}
    </div>
  );
}

// Namensschilder über den Köpfen; die Szene setzt --x, --y und die Deckkraft.
function Plates({ game, plates }: { game: KniffelView; plates: RefObject<Map<number, HTMLElement>> }) {
  return (
    <>
      {game.seats.map((s) => (
        <div
          key={s.seat}
          className={"kn-plate" + (game.actor === s.seat ? " active" : "")}
          style={{ "--hue": seatColor(game, s.seat) } as CSSProperties}
          ref={(el) => {
            if (el) plates.current.set(s.seat, el);
            else plates.current.delete(s.seat);
          }}
        >
          {s.name}
          <BotTag seat={s.seat} />
          {!s.online && " (offline)"} <strong>{s.points}</strong>
        </div>
      ))}
    </>
  );
}

function Status({ game }: { game: KniffelView }) {
  const clock = useClock(game);
  const actor = guestOf(game, game.actor);
  if (!actor) return null;
  const left = maxRolls - game.rolls;
  return (
    <div className="kn-status" style={{ "--hue": seatColor(game, actor.seat) } as CSSProperties}>
      <Avatar id={actor.character} seat={actor.seat} />
      <div>
        <span>{game.round === game.rounds ? "Letzte Runde!" : `Runde ${game.round}/${game.rounds}`}</span>
        <strong>{actor.name}</strong>
        <span>
          {game.autopilot
            ? "Autopilot spielt"
            : !actor.online
              ? "offline · Autopilot nach 10 s"
              : left
                ? `noch ${left} ${left === 1 ? "Wurf" : "Würfe"}`
                : "muss eintragen"}
        </span>
      </div>
      {clock && (
        <div className={"kn-clock" + (clock.seconds <= 8 ? " low" : "")} role="timer">
          {clock.seconds}
          <span style={{ transform: `scaleX(${clock.share})` }} />
        </div>
      )}
    </div>
  );
}

function Ranks({ game }: { game: KniffelView }) {
  return (
    <div className="kn-ranks">
      {ranking(game).map((s) => (
        <span
          key={s.seat}
          className={s.online ? "" : "off"}
          style={{ "--hue": seatColor(game, s.seat) } as CSSProperties}
        >
          {s.name}
          <BotTag seat={s.seat} /> <strong>{s.points}</strong>
        </span>
      ))}
    </div>
  );
}

function DiceRow({ game }: { game: KniffelView }) {
  // Während die Würfel rollen, verrät das Overlay den Wurf nicht.
  const rolling = game.phase === "rolling";
  if (!game.rolls) return null;
  return (
    <div
      className="kn-dice"
      style={{ "--hue": game.actor === undefined ? undefined : seatColor(game, game.actor) } as CSSProperties}
    >
      {game.dice.map((d, i) => (
        <span key={i} className={d.held ? "held" : ""}>
          {d.value && (!rolling || d.held) ? <Die value={d.value} /> : <span className="kn-blank" />}
        </span>
      ))}
    </div>
  );
}

function News({ game }: { game: KniffelView }) {
  const last = game.last;
  const text = game.phase === "entry" ? news(game) : undefined;
  return (
    <div aria-live="polite">
      {text && last && (
        <div
          key={last.n}
          className={"kn-news " + last.kind + (last.kniffel ? " five" : "")}
          style={{ "--hue": seatColor(game, last.seat) } as CSSProperties}
        >
          <strong>{text.big}</strong>
          <span>{text.line}</span>
        </div>
      )}
    </div>
  );
}

// Kurzer Blitz über der Bühne bei „Geklaut!“, geknacktem Siegel und Kniffel.
function Flash({ game }: { game: KniffelView }) {
  const last = game.last;
  const kind = !last || game.phase !== "entry" ? undefined : last.kniffel ? "five" : last.kind;
  if (kind !== "five" && kind !== "steal" && kind !== "crack") return null;
  return <div key={last!.n} className={"kn-flash " + kind} aria-hidden="true" />;
}

// Reaktionen der Couch steigen als Sprechblase mit Figur auf. Was beim Einblenden oder Wiederverbinden schon
// im Verlauf stand, bleibt weg; jede Blase verschwindet nach einigen Sekunden von selbst (auch ohne Animation).
const bubbleMs = 2800;
function Bubbles({ game }: { game: KniffelView }) {
  const seen = useRef(game.reactions?.at(-1)?.n ?? 0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const [shown, setShown] = useState<KniffelShout[]>([]);
  useEffect(() => {
    const fresh = game.reactions?.filter((r) => r.n > seen.current) ?? [];
    if (!fresh.length) return;
    seen.current = fresh[fresh.length - 1].n;
    setShown((list) => [...list, ...fresh].slice(-5));
    const id = setTimeout(() => {
      timers.current.delete(id);
      setShown((list) => list.filter((r) => !fresh.includes(r)));
    }, bubbleMs);
    timers.current.add(id);
  }, [game.reactions]);
  useEffect(() => {
    const open = timers.current;
    return () => open.forEach(clearTimeout);
  }, []);
  return (
    <div className="kn-bubbles" aria-hidden="true">
      {shown.map((r) => {
        const guest = guestOf(game, r.seat);
        const character = guest?.character ?? r.character;
        return (
          <span
            key={r.n}
            className="kn-bubble"
            style={{ "--hue": seatColor(game, r.seat), "--x": ((r.n * 37) % 5) * 5 + "%" } as CSSProperties}
          >
            {character !== undefined && <Avatar id={character} seat={r.seat} />}
            <span>
              <small>{guest?.name ?? r.name}</small>
              {reactionLabels[r.kind]}
            </span>
          </span>
        );
      })}
    </div>
  );
}

const verbs = { free: "frei", steal: "klaut", crack: "knackt", improve: "besser" } as const;

function Row({ game, category }: { game: KniffelView; category: Category }) {
  const entry = game.sheet[category];
  const option = game.options?.[category];
  const live = option && usable(option);
  const fresh = game.phase === "entry" && game.last?.category === category;
  const owner = guestOf(game, entry?.seat);
  return (
    <div
      className={
        "kn-row" + (entry ? " taken" : "") + (live ? " live" : "") + (fresh ? " fresh " + game.last!.kind : "")
      }
      style={
        {
          "--hue": entry ? seatColor(game, entry.seat) : undefined,
          "--actor": game.actor === undefined ? undefined : seatColor(game, game.actor),
        } as CSSProperties
      }
    >
      <span className="kn-field">{categoryNames[category]}</span>
      {live && (
        <span className="kn-offer">
          {option.points} {verbs[option.kind as keyof typeof verbs]}
        </span>
      )}
      {owner && !live && <span className="kn-owner">{owner.name}</span>}
      {owner && <Avatar id={owner.character} seat={owner.seat} />}
      <strong>{entry?.points ?? "–"}</strong>
      <span className="kn-lock" aria-label={entry && fixed[category] ? "versiegelt" : undefined}>
        {entry && fixed[category] ? "🔒" : ""}
      </span>
    </div>
  );
}

function Sheet({ game }: { game: KniffelView }) {
  return (
    <div className="kn-sheet">
      <h2>Der Block</h2>
      {categories.map((c) => (
        <Row key={c} game={game} category={c} />
      ))}
    </div>
  );
}

// Klassik: eine Spalte je Spieler, die aktive Spalte ist hervorgehoben. Im Zug zeigt sie dezent den aktuellen Wert.
function Matrix({ game }: { game: KniffelView }) {
  const need = upperNeeded[game.setup.length];
  const upperOf = (seat: number) =>
    categories.slice(0, 6).reduce((sum, c) => sum + (game.sheets?.[seat]?.[c] ?? 0), 0);
  const column = (seat: number) => ({ "--hue": seatColor(game, seat) }) as CSSProperties;
  return (
    <div className="kn-sheet kn-matrix" style={{ "--cols": game.seats.length } as CSSProperties}>
      <div className="kn-mrow kn-mhead">
        <span className="kn-field">Klassik</span>
        {game.seats.map((s) => (
          <span key={s.seat} className={"kn-mcell" + (game.actor === s.seat ? " active" : "")} style={column(s.seat)}>
            <Avatar id={s.character} seat={s.seat} />
          </span>
        ))}
      </div>
      {categories.map((c) => (
        <div key={c} className="kn-mrow">
          <span className="kn-field">{shortNames[c]}</span>
          {game.seats.map((s) => {
            const value = game.sheets?.[s.seat]?.[c] ?? null;
            const option = game.actor === s.seat ? game.options?.[c] : undefined;
            const preview = value === null && option && game.phase === "turn";
            const fresh = game.phase === "entry" && game.last?.seat === s.seat && game.last.category === c;
            return (
              <span
                key={s.seat}
                className={
                  "kn-mcell" +
                  (game.actor === s.seat ? " active" : "") +
                  (value !== null ? " taken" : "") +
                  (preview ? " preview" + (option.kind === "strike" ? " strike" : "") : "") +
                  (fresh ? " fresh " + game.last!.kind : "")
                }
                style={column(s.seat)}
              >
                {value !== null ? (value === 0 ? "✕" : value) : preview ? (option.kind === "strike" ? "✕" : option.points) : ""}
              </span>
            );
          })}
        </div>
      ))}
      <div className="kn-mrow kn-mfoot">
        <span className="kn-field">Oben {need}</span>
        {game.seats.map((s) => (
          <span key={s.seat} className={"kn-mcell" + (upperOf(s.seat) >= need ? " won" : "")} style={column(s.seat)}>
            {upperOf(s.seat)}
          </span>
        ))}
      </div>
      <div className="kn-mrow kn-mfoot">
        <span className="kn-field">Bonus</span>
        {game.seats.map((s) => (
          <span key={s.seat} className="kn-mcell" style={column(s.seat)}>
            {s.bonus ? "+" + s.bonus : "–"}
          </span>
        ))}
      </div>
      <div className="kn-mrow kn-msum">
        <span className="kn-field">Summe</span>
        {game.seats.map((s) => (
          <strong key={s.seat} className="kn-mcell" style={column(s.seat)}>
            {s.points}
          </strong>
        ))}
      </div>
    </div>
  );
}

function Finale({
  game,
  online,
  rematch,
  lobby,
}: {
  game: KniffelView;
  online: boolean;
  rematch: () => void;
  lobby: () => void;
}) {
  const winners = game.winners ?? [];
  return (
    <div className="kn-finale">
      <h1>
        🏆 {winners.map((s) => nameOf(game, s)).join(" & ")} {winners.length > 1 ? "gewinnen" : "gewinnt"}!
      </h1>
      {ranking(game).map((s) => (
        <div key={s.seat} className="kn-place" style={{ "--hue": seatColor(game, s.seat) } as CSSProperties}>
          <Avatar id={s.character} seat={s.seat} />
          <strong>
            {s.name}
            <BotTag seat={s.seat} />
          </strong>
          <span>
            {s.fields} {s.fields === 1 ? "Feld" : "Felder"}
            {s.bonus ? ` · Bonus +${s.bonus}` : ""}
          </span>
          <strong>{s.points}</strong>
        </div>
      ))}
      <div className="kn-actions">
        <button className="kn-ghost" disabled={!online} onClick={lobby}>
          Zur Spielauswahl
        </button>
        <button className="kn-go" disabled={!online} onClick={rematch}>
          Revanche
        </button>
      </div>
    </div>
  );
}
