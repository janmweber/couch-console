// Monopoly: Vorbereitung am Fernseher mit höchstens zwei Optionen, Edition und Modus.
import { maxPlayers, modes, type MonopolyAction, type MonopolyMode, type MonopolyView } from "../../shared/monopoly.ts";
import type { Player } from "../../shared/protocol.ts";
import { Setup } from "../show/parts.tsx";

export function MonopolySetup({
  game,
  players,
  online,
  send,
  back,
}: {
  game: MonopolyView;
  players: Player[];
  online: boolean;
  send: (action: MonopolyAction) => void;
  back: () => void;
}) {
  const { setup, editions = [], edition } = game;
  const { turboRoundLimit: limit, turboStartingProperties: gifts } = edition.rules;
  const texts: Record<MonopolyMode, { title: string; text: string }> = {
    classic: { title: "Klassik", text: "Gespielt wird, bis nur noch eine Person übrig ist." },
    turbo: {
      title: "Turbo",
      text:
        (gifts ? `Alle starten mit ${gifts} ${gifts === 1 ? "Straße" : "Straßen"}. ` : "") +
        (limit ? `Nach ${limit} Runden gewinnt das größte Vermögen.` : "Gespielt wird, bis nur noch eine Person übrig ist."),
    },
  };
  const note = editions.find((e) => e.id === setup.edition)?.note;
  const change = (patch: Partial<typeof setup>) => send({ type: "setup", ...setup, ...patch });
  return (
    <Setup
      title="Monopoly"
      tagline="Würfeln, kaufen, bauen und handeln. Wer bankrott ist, scheidet aus."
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
              {e.title}
            </button>
          ))}
          {note && <p className="mp-note">{note}</p>}
        </div>
      ) : (
        <p className="mp-note">Edition: {edition.title}</p>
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
            {texts[mode].title}
          </button>
        ))}
        <p className="mp-note">{texts[setup.mode].text}</p>
      </div>
      {game.tokens && <p className="mp-note">Eure Spielfiguren wählt ihr am Handy.</p>}
      {players.length > maxPlayers && <p className="mp-note">Die ersten sechs spielen, alle anderen schauen zu.</p>}
    </Setup>
  );
}
