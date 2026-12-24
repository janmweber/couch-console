import type { CSSProperties } from "react";
import { modes, title } from "../../shared/tavern/text.ts";
import {
  clockSettings,
  fullDeckOn,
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

// TV-Vorphase: Modus, Variante, Tisch und Uhr wählen.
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
  // Jede Änderung, die den Tisch verkleinert (Modus, Variante, Deck), setzt Überzählige an den Tresen.
  const change = (patch: Partial<TavernSetup>) => {
    const { candidates: _, ...current } = setup;
    const next = { ...current, ...patch };
    const max = tableLimit(next).max;
    if (next.seats.length > max) next.seats = next.seats.slice(0, max);
    send({ type: "setup", setup: next });
  };
  const chosen = setup.candidates.filter((c) => setup.seats.includes(c.seat));
  const limit = tableLimit(setup);
  const full = fullDeckOn(setup);
  const lies = liesOn(setup);
  const big = full || (lies && setup.cards === "full");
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
      <div className={"setup-cols" + (setup.mode === "deck" ? " with-deck" : "")}>
        <section>
          <h2>Spiel</h2>
          {modes.map((m) => {
            const open = m.variants.some((v) => isPlayable(m.mode, v.id));
            return (
              <button
                key={m.mode}
                className="tile"
                aria-pressed={setup.mode === m.mode}
                disabled={!online || !open}
                onClick={() => change({ mode: m.mode, variant: m.variants[0].id as TavernSetup["variant"] })}
              >
                <b>{m.name}</b>
                <small>{open ? m.info : "Bald"}</small>
              </button>
            );
          })}
        </section>
        <section>
          <h2>Variante</h2>
          {modes
            .find((m) => m.mode === setup.mode)
            ?.variants.map((v) => {
              const open = isPlayable(setup.mode, v.id);
              return (
                <button
                  key={v.id}
                  className="tile"
                  aria-pressed={setup.variant === v.id}
                  disabled={!online || !open}
                  onClick={() => change({ variant: v.id as TavernSetup["variant"], ...(lies !== (v.id === "lies") && { cards: "classic", jokers: false }) })}
                >
                  <b>{v.name}</b>
                  <small>{open ? v.info : "Bald"}</small>
                </button>
              );
            })}
          {setup.mode === "deck" && (
            <>
              <h2>Deck</h2>
              <div className="deck-choice">
                <button
                  className="tile"
                  aria-pressed={!big}
                  disabled={!online}
                  onClick={() => change({ cards: "classic", jokers: false })}
                >
                  <b>{lies ? "Skatblatt (32)" : "Klassisch (Standard)"}</b>
                </button>
                <button
                  className="tile"
                  aria-pressed={big}
                  disabled={!online || (setup.variant !== "basic" && !lies)}
                  onClick={() => change({ cards: "full" })}
                >
                  <b>Echtes Deck (52)</b>
                  {setup.variant !== "basic" && !lies && <small>nicht bei Teufel und Chaos</small>}
                </button>
              </div>
              {full && (
                <div className="deck-jokers">
                  <button
                    className="chip-btn"
                    aria-pressed={!!setup.jokers}
                    disabled={!online}
                    onClick={() => change({ jokers: !setup.jokers })}
                  >
                    +2 Joker: {setup.jokers ? "an" : "aus"}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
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
                  <Avatar id={c.character} />
                  <span>
                    {c.name}
                    <BotTag seat={c.seat} />
                  </span>
                  <small>{seated ? (c.online ? "sitzt" : "offline") : "schaut zu"}</small>
                </button>
              );
            })}
          </div>
          <p className="setup-note">
            {full
              ? "Echtes Deck: alle " + (setup.jokers ? 54 : 52) + " Karten werden verteilt, fester Tischwert, nur 4 echte Treffer" + (setup.jokers ? " + 2 Joker" : "") + ". "
              : lies
                ? "Alle Karten werden verteilt. Der Erste sagt einen Wert an, alle legen verdeckt nach oder rufen „Lügner“. Vier Gleiche kommen weg. "
              : setup.mode === "poker"
                ? "Ante 1 Kugel, erhöhen um 1, höchstens 6. Aussteigen = abdrücken mit dem eigenen Einsatz. "
                : "Antippen setzt an den Tisch oder an den Tresen. "}
            Höchstens {limit.max === 6 ? "sechs" : "vier"} am Tisch.
          </p>
        </section>
      </div>
      <div className="setup-actions">
        <button className="back-btn" disabled={!online} onClick={() => send({ type: "back" })}>
          Zurück
        </button>
        <div className="clock-row" role="group" aria-label="Zeit pro Zug">
          <span className="clock-label">Zeit pro Zug</span>
          {clockSettings.map((c) => (
            <button key={c} className="chip-btn" aria-pressed={setup.clock === c} disabled={!online} onClick={() => change({ clock: c })}>
              {c ? c + " s" : "Aus"}
            </button>
          ))}
        </div>
        <button className="go" disabled={!online || !ready} onClick={begin}>
          Runde geben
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
          <Avatar id={me.character} />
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
