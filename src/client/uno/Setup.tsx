// UNO: Vorbereitung am Fernseher mit Edition und Modus. Der Regeltext entsteht aus den geltenden Regeln.
import { modeNames, modes, type UnoAction, type UnoView } from "../../shared/uno.ts";
import type { Player } from "../../shared/protocol.ts";
import { Setup } from "../show/parts.tsx";

export function UnoSetup({
  game,
  players,
  online,
  send,
  back,
}: {
  game: UnoView;
  players: Player[];
  online: boolean;
  send: (action: UnoAction) => void;
  back: () => void;
}) {
  const { setup, editions = [], edition, rules } = game;
  const change = (patch: Partial<typeof setup>) => send({ type: "setup", ...setup, ...patch });
  return (
    <Setup
      title="UNO"
      tagline="Gleiche Farbe oder gleiches Zeichen legen. Wer zuerst keine Karten mehr hat, gewinnt."
      players={players}
      online={online}
      back={back}
      begin={() => send({ type: "begin" })}
    >
      {editions.length > 1 ? (
        <div className="show-group" role="group" aria-label="Edition">
          <h2>Edition</h2>
          {editions.map((e) => (
            <button
              key={e.id}
              className="show-chip"
              aria-pressed={setup.edition === e.id}
              disabled={!online}
              onClick={() => change({ edition: e.id })}
            >
              {e.name}
            </button>
          ))}
          {edition.subtitle && <p className="un-note">{edition.subtitle}</p>}
        </div>
      ) : (
        <p className="un-note">Edition: {edition.name}</p>
      )}
      <div className="show-group" role="group" aria-label="Modus">
        <h2>Modus</h2>
        {modes.map((mode) => (
          <button
            key={mode}
            className="show-chip"
            aria-pressed={setup.mode === mode}
            disabled={!online}
            onClick={() => change({ mode })}
          >
            {modeNames[mode]}
          </button>
        ))}
        <p className="un-note">
          {rules.stacking && "Ziehkarten lassen sich stapeln. "}
          {rules.jumpIn && "Gleiche Karten darf man dazwischenwerfen. "}
          {rules.sevenSwap && "Die 7 tauscht Hände. "}
          {rules.zeroRotate && "Die 0 gibt alle Hände weiter. "}
          {rules.startingHand} Karten für jede Person.{" "}
          {rules.drawUntilPlayable ? "Gezogen wird, bis etwas passt. " : "Wer nicht legen kann, zieht eine Karte. "}
          {rules.unoPenalty > 0 && `Wer den Ruf bei der vorletzten Karte vergisst, zieht ${rules.unoPenalty}.`}
        </p>
      </div>
      {game.tokens && <p className="un-note">Eure Spielfiguren wählt ihr am Handy.</p>}
    </Setup>
  );
}
