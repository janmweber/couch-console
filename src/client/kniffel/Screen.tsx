import { useRef, type CSSProperties, type RefObject } from "react";
import {
  categories,
  categoryNames,
  fixed,
  maxRolls,
  usable,
  type Category,
  type KniffelView,
} from "../../shared/kniffel.ts";
import { Avatar } from "../Character.tsx";
import { Die } from "../tavern/Dice.tsx";
import { useScene } from "../three/useScene.ts";
import type { SceneInput } from "./Scene.ts";
import { closeUp, guestOf, nameOf, news, ranking, seatColor, useClock } from "./util.ts";

// Anteil der Breite für den Wertungsblock rechts; die Szene rückt den Tisch in die übrige Fläche.
const panel = 0.31;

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
  const canvas = useRef<HTMLCanvasElement>(null);
  const plates = useRef(new Map<number, HTMLElement>());
  const input = useRef<SceneInput>({ game, at: performance.now() });
  if (input.current.game !== game) input.current = { game, at: performance.now() };
  const mode = useScene(
    canvas,
    () => import("./Scene.ts").then((m) => (el) => m.mount(el, () => input.current, plates.current, panel)),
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
      <News game={game} />
      {game.paused && <div className="kn-news">Pause</div>}
      <Sheet game={game} />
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
      <Avatar id={actor.character} />
      <div>
        <span>{game.round === game.rounds ? "Letzte Runde!" : `Runde ${game.round}/${game.rounds}`}</span>
        <strong>{actor.name}</strong>
        <span>
          {!actor.online
            ? "offline"
            : game.autopilot
              ? "Zeit abgelaufen"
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
          {s.name} <strong>{s.points}</strong>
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
          className={"kn-news " + last.kind}
          style={{ "--hue": seatColor(game, last.seat) } as CSSProperties}
        >
          <strong>{text.big}</strong>
          <span>{text.line}</span>
        </div>
      )}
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
      {owner && <Avatar id={owner.character} />}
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
          <Avatar id={s.character} />
          <strong>{s.name}</strong>
          <span>
            {s.fields} {s.fields === 1 ? "Feld" : "Felder"}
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
