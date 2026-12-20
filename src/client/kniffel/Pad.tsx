import { useEffect, useState, type CSSProperties } from "react";
import {
  categories,
  categoryNames,
  maxRolls,
  usable,
  type Category,
  type KniffelAction,
  type KniffelView,
} from "../../shared/kniffel.ts";
import type { Player } from "../../shared/protocol.ts";
import { Avatar } from "../Character.tsx";
import { Die } from "../tavern/Dice.tsx";
import { guestOf, nameOf, news, ranking, seatColor, useClock } from "./util.ts";

// Nach dem Ausrollen bleibt die Liste kurz gesperrt, damit kein verspäteter Tipp ein Feld trifft.
const guardMs = 400;

export function KniffelPad({
  game,
  player,
  online,
  send,
}: {
  game: KniffelView;
  player: Player;
  online: boolean;
  send: (action: KniffelAction) => void;
}) {
  const seat = player.seat;
  const me = guestOf(game, seat);
  const mine = game.actor === seat && !game.autopilot;
  const clock = useClock(game);
  const [pick, setPick] = useState<{ step: number; category: Category }>();
  const [open, setOpen] = useState(0);

  const choosing = mine && game.phase === "turn" && !!game.options;
  useEffect(() => {
    if (!choosing) return;
    const id = setTimeout(() => setOpen(game.step), guardMs);
    return () => clearTimeout(id);
  }, [choosing, game.step]);
  const myTurn = mine && game.phase === "turn" && !game.rolls;
  useEffect(() => {
    if (myTurn) navigator.vibrate?.(60);
  }, [myTurn]);

  if (game.phase === "finished") return <Finish game={game} player={player} />;

  const active = online && !game.paused;
  const ready = choosing && open === game.step && active;
  // Jeder neue Wurf hat einen neuen Schritt und löscht damit die Auswahl.
  const chosen = choosing && pick?.step === game.step ? pick.category : undefined;
  const canHold = choosing && game.rolls < maxRolls && active;
  const left = maxRolls - game.rolls;
  const allHeld = game.dice.every((d) => d.held);
  const text = news(game);

  return (
    <div className="kn-play" style={{ "--hue": seatColor(game, seat) } as CSSProperties}>
      <div className="kn-head">
        <Avatar id={player.character} />
        <strong aria-live="polite">
          {game.paused
            ? "Pause – der Fernseher fehlt"
            : mine
              ? "Du bist dran!"
              : game.actor === seat
                ? "Zeit abgelaufen"
                : nameOf(game, game.actor) + " ist dran"}
        </strong>
        {clock && <span className={"kn-time" + (clock.seconds <= 8 ? " low" : "")}>{clock.seconds} s</span>}
        {me && <span className="kn-points">{me.points}</span>}
      </div>

      <div
        className="kn-hold"
        style={{ "--hue": game.actor === undefined ? undefined : seatColor(game, game.actor) } as CSSProperties}
      >
        {game.dice.map((d, i) => (
          <button
            key={i}
            aria-pressed={d.held}
            aria-label={`Würfel ${i + 1}${d.value ? ": " + d.value : ""}${d.held ? ", gesperrt" : ""}`}
            disabled={!canHold}
            onClick={() => send({ type: "hold", die: i })}
          >
            {d.value ? <Die value={d.value} /> : <span className="kn-blank">{game.phase === "rolling" ? "…" : ""}</span>}
            <span className="kn-pin">{d.held ? "🔒" : ""}</span>
          </button>
        ))}
      </div>

      {mine ? (
        <button
          className="kn-roll"
          disabled={!active || game.phase !== "turn" || !left || allHeld}
          onClick={() => send({ type: "roll" })}
        >
          {game.phase === "rolling"
            ? "Rollt …"
            : game.phase === "entry"
              ? "Eingetragen"
              : !left
                ? "Jetzt eintragen"
                : allHeld
                  ? "Alle gesperrt"
                  : `Würfeln · noch ${left}`}
        </button>
      ) : (
        <div className="kn-line">
          {game.phase === "entry" && text ? (
            <span>
              <strong>{text.big}</strong> {text.line}
            </span>
          ) : me ? (
            game.round === game.rounds ? (
              "Letzte Runde!"
            ) : (
              `Runde ${game.round} von ${game.rounds}`
            )
          ) : (
            "Du schaust zu und bist bei der nächsten Partie dabei."
          )}
        </div>
      )}

      <div className="kn-grid">
        {categories.map((c) => (
          <Cell
            key={c}
            game={game}
            category={c}
            chosen={chosen === c}
            enabled={ready}
            rating={choosing}
            pick={() => setPick({ step: game.step, category: c })}
          />
        ))}
      </div>

      {mine && (
        <button
          className="kn-confirm"
          disabled={!chosen || !ready}
          onClick={() => chosen && send({ type: "enter", category: chosen })}
        >
          {chosen
            ? confirmText(game, chosen)
            : game.phase === "entry"
              ? text?.line
              : game.rolls
                ? "Feld wählen"
                : "Erst würfeln"}
        </button>
      )}
    </div>
  );
}

function confirmText(game: KniffelView, category: Category) {
  const option = game.options![category];
  const name = categoryNames[category];
  const from = nameOf(game, option.from);
  switch (option.kind) {
    case "steal":
      return `${name} für ${option.points} von ${from} klauen`;
    case "crack":
      return `${name} von ${from} knacken (${option.points})`;
    case "improve":
      return `${name} auf ${option.points} verbessern`;
    default:
      return `${name} für ${option.points} eintragen`;
  }
}

function Cell({
  game,
  category,
  chosen,
  enabled,
  rating,
  pick,
}: {
  game: KniffelView;
  category: Category;
  chosen: boolean;
  enabled: boolean;
  rating: boolean; // eigener Zug mit Wurf: Vorschau statt Besitzstand
  pick: () => void;
}) {
  const entry = game.sheet[category];
  const option = rating ? game.options?.[category] : undefined;
  const owner = guestOf(game, entry?.seat);
  const can = !!option && usable(option);
  const label = !option
    ? owner
      ? owner.name
      : "frei"
    : {
        free: "Frei",
        steal: `Klauen! > ${option.old}`,
        crack: "Knacken!",
        improve: `Verbessern +${option.points - (option.old ?? 0)}`,
        low: `Unterboten: ${option.points}`,
        sealed: "Versiegelt",
        dud: "Niete",
      }[option.kind];
  return (
    <button
      className={"kn-cell" + (option ? " " + option.kind : "")}
      style={{ "--own": entry ? seatColor(game, entry.seat) : undefined } as CSSProperties}
      aria-pressed={chosen}
      disabled={!can || !enabled}
      onClick={pick}
    >
      <span className="kn-cell-text">
        <span>{categoryNames[category]}</span>
        <small>{label}</small>
      </span>
      {owner && <Avatar id={owner.character} />}
      <strong>{can ? option.points : (entry?.points ?? "")}</strong>
    </button>
  );
}

function Finish({ game, player }: { game: KniffelView; player: Player }) {
  const me = guestOf(game, player.seat);
  const won = game.winners?.includes(player.seat);
  const place = ranking(game).findIndex((s) => s.seat === player.seat) + 1;
  return (
    <div className="kn-wait" style={{ "--hue": seatColor(game, player.seat) } as CSSProperties}>
      <h1>{won ? "Gewonnen!" : me ? `Platz ${place}` : "Partie vorbei"}</h1>
      <div className="kn-portrait">
        <Avatar id={player.character} />
      </div>
      {me && (
        <strong>
          {me.points} Punkte mit {me.fields} {me.fields === 1 ? "Feld" : "Feldern"}
        </strong>
      )}
      <div className="kn-ranks">
        {ranking(game).map((s) => (
          <span key={s.seat} style={{ "--hue": seatColor(game, s.seat) } as CSSProperties}>
            {s.name} <strong>{s.points}</strong>
          </span>
        ))}
      </div>
      <p>Revanche? Der Gastgeber startet am Fernseher.</p>
    </div>
  );
}
