import { credits, type CasinoAction, type CasinoView } from "../../shared/casino/types.ts";
import type { Player } from "../../shared/protocol.ts";
import { Avatar } from "../Character.tsx";
import { hue, money, title } from "./util.ts";

export function Setup({
  game,
  players,
  online,
  send,
  back,
}: {
  game: CasinoView;
  players: Player[];
  online: boolean;
  send: (action: CasinoAction) => void;
  back: () => void;
}) {
  const { setup } = game;
  return (
    <div className="cs-center">
      <div className="cs-panel cs-setup">
        <h1>{title}</h1>
        <p>
          Alle starten mit demselben Kredit und ziehen gemeinsam von Tisch zu Tisch. Beim Kassensturz zählt nur, was nach
          Abzug des Kredits übrig ist.
        </p>
        <div className="cs-option" role="group" aria-label="Startkredit">
          <span>Startkredit</span>
          {credits.map((credit) => (
            <button
              key={credit}
              className="cs-choice"
              aria-pressed={setup.credit === credit}
              disabled={!online}
              onClick={() => send({ type: "setup", setup: { ...setup, credit } })}
            >
              {money(credit)}
            </button>
          ))}
        </div>
        <div className="cs-option" role="group" aria-label="Nächste Runde">
          <span>Nächste Runde</span>
          {[true, false].map((auto) => (
            <button
              key={String(auto)}
              className="cs-choice"
              aria-pressed={setup.auto === auto}
              disabled={!online}
              onClick={() => send({ type: "setup", setup: { ...setup, auto } })}
            >
              {auto ? "Automatisch" : "Auf Knopfdruck"}
            </button>
          ))}
        </div>
        <ul className="cs-guests">
          {players.map((p) => (
            <li key={p.seat} style={hue(p.seat)} data-off={!p.online || undefined}>
              <Avatar id={p.character} />
              <span className="cs-name">{p.name}</span>
            </li>
          ))}
        </ul>
        <div className="cs-actions">
          <button className="cs-quiet" disabled={!online} onClick={back}>
            Zurück
          </button>
          <button
            className="cs-go"
            disabled={!online || !players.some((p) => p.online)}
            onClick={() => send({ type: "open" })}
          >
            Casino öffnen
          </button>
        </div>
      </div>
    </div>
  );
}
