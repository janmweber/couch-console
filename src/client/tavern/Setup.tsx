import type { CSSProperties } from "react";
import { modes, title } from "../../shared/tavern/text.ts";
import {
  isPlayable,
  liesOn,
  tableLimit,
  type TavernAction,
  type TavernSetup,
  type TavernView,
} from "../../shared/tavern/types.ts";
import { Avatar } from "../Character.tsx";
import { colors } from "../duel/Booths.tsx";
import { BotTag } from "../BotTag.tsx";
import { useAutoSeats } from "../useAutoSeats.ts";

const openModes = modes.filter((m) => m.variants.some((v) => isPlayable(m.mode, v.id)));

// TV-Vorphase: Modus und Variante wählen, bei mehr Gästen als Plätzen auch den Tisch.
export function SetupScreen({
  game,
  online,
  send,
  begin,
}: {
  game: TavernView;
  online: boolean;
  send: (action: TavernAction) => void;
  begin: () => void;
}) {
  const setup = game.setup!;
  // Jede Änderung, die den Tisch verkleinert (Modus, Variante), setzt Überzählige an den Tresen.
  const change = (patch: Partial<TavernSetup>) => {
    const { candidates: _, ...current } = setup;
    const next = { ...current, ...patch };
    const max = tableLimit(next).max;
    if (next.seats.length > max) next.seats = next.seats.slice(0, max);
    send({ type: "setup", setup: next });
  };
  const chosen = setup.candidates.filter((c) => setup.seats.includes(c.seat));
  const limit = tableLimit(setup);
  const lies = liesOn(setup);
  const crowded = useAutoSeats(setup.candidates, setup.seats, limit, online, (seats) => change({ seats }));
  const ready = chosen.length >= limit.min && chosen.every((c) => c.online);
  return (
    <div className="setup">
      <h1>{title}</h1>
      <p className="setup-sub">
        {setup.mode === "dice"
          ? "Eine Spelunke. Ein Becher pro Gast. Zwei Flaschen Gift. Wer lügt, trinkt."
          : setup.mode === "poker"
            ? "Eine Spelunke. Gesetzt wird mit Kugeln. Wer verliert, lädt nach."
            : lies
              ? "Eine Spelunke. Ein Tisch. Kein Revolver. Wer lügt, nimmt den Stapel."
              : "Eine Spelunke. Ein Tisch. Ein Revolver pro Gast. Wer lügt, zahlt."}
      </p>
      <div className={"setup-cols" + (crowded ? "" : " pair")}>
        <section>
          <h2>Spiel</h2>
          {openModes.map((m) => (
            <button
              key={m.mode}
              className="tile"
              aria-pressed={setup.mode === m.mode}
              disabled={!online}
              onClick={() => change({ mode: m.mode, variant: m.variants[0].id as TavernSetup["variant"] })}
            >
              <b>{m.name}</b>
              <small>{m.info}</small>
            </button>
          ))}
        </section>
        <section>
          <h2>Variante</h2>
          {openModes
            .find((m) => m.mode === setup.mode)
            ?.variants.map((v) => (
              <button
                key={v.id}
                className="tile"
                aria-pressed={setup.variant === v.id}
                disabled={!online}
                onClick={() => change({ variant: v.id as TavernSetup["variant"] })}
              >
                <b>{v.name}</b>
                <small>{v.info}</small>
              </button>
            ))}
        </section>
        {crowded && (
          <section>
            <h2>
              Am Tisch {chosen.length}/{limit.max}
            </h2>
            <div className={"guests" + (setup.candidates.length > 6 ? " many" : "")}>
              {setup.candidates.map((c) => {
                const seated = setup.seats.includes(c.seat);
                const index = setup.seats.indexOf(c.seat);
                return (
                  <button
                    key={c.seat}
                    className={"guest" + (c.online ? "" : " off")}
                    aria-pressed={seated}
                    disabled={!online || (!seated && setup.seats.length >= limit.max)}
                    style={{ "--hue": seated ? colors[index] : "#6b5a48" } as CSSProperties}
                    onClick={() =>
                      change({ seats: seated ? setup.seats.filter((s) => s !== c.seat) : [...setup.seats, c.seat] })
                    }
                  >
                    <Avatar id={c.character} seat={c.seat} />
                    <span>
                      {c.name}
                      <BotTag seat={c.seat} />
                    </span>
                    <small>{seated ? (c.online ? "sitzt" : "offline") : "schaut zu"}</small>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
      <div className="setup-actions">
        <button className="back-btn" disabled={!online} onClick={() => send({ type: "back" })}>
          Zurück
        </button>
        <button className="go" disabled={!online || !ready} onClick={begin}>
          {ready ? "Runde geben" : "Warte auf Verbindung …"}
        </button>
      </div>
    </div>
  );
}

export function SetupPad({ game, seat }: { game: TavernView; seat: number }) {
  const setup = game.setup!;
  const seated = setup.seats.includes(seat);
  const mode = modes.find((m) => m.mode === setup.mode);
  const variant = mode?.variants.find((v) => v.id === setup.variant);
  const me = setup.candidates.find((c) => c.seat === seat);
  return (
    <div className="bar-pad spectator">
      <h1>{title}</h1>
      {me && (
        <div className="pad-portrait">
          <Avatar id={me.character} seat={me.seat} />
        </div>
      )}
      <p className="pad-big">{seated ? "Du sitzt am Tisch" : "Du schaust zu"}</p>
      <p>
        {mode?.name} · {variant?.name}
      </p>
      <p>{variant?.info}</p>
      <p>Gleich wird ausgeteilt – schau auf den Fernseher.</p>
    </div>
  );
}
