import { credits, type CasinoAction, type CasinoView } from "../../shared/casino/types.ts";
import type { Player } from "../../shared/protocol.ts";
import { Avatar } from "../Character.tsx";
import { hue, money, title } from "./util.ts";
import { BotTag } from "../BotTag.tsx";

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
          Gemeinsam von Tisch zu Tisch, alle mit demselben Kredit. Am Ende zählt, wer am meisten übrig hat.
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
        <ul className="cs-guests">
          {players.map((p) => (
            <li key={p.seat} style={hue(p.seat)} data-off={!p.online || undefined}>
              <Avatar id={p.character} seat={p.seat} />
              <span className="cs-name">
                {p.name}
                <BotTag seat={p.seat} />
              </span>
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
