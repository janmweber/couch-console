import { useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents } from "../shared/protocol.ts";
import { setMuted, setVolume, useMuted, useVolume } from "./settings.ts";
import "./gameMenu.css";

// Einstellungsmenü für den TV, in jedem Spiel erreichbar: Lautstärke und vorzeitiges Beenden.
// Das Spiel läuft hinter dem Menü weiter; Beenden führt serverseitig für alle zurück zur Spielauswahl.
export function GameMenu({
  gameId,
  socket,
  available,
  sound = true,
}: {
  gameId: string;
  socket: Socket<ServerEvents, ClientEvents>;
  available: boolean;
  // Spiele ohne Ton zeigen keinen Lautstärkeregler.
  sound?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [asking, ask] = useState(false);
  const volume = useVolume();
  const muted = useMuted();
  const percent = Math.round(volume * 100);
  return (
    <>
      <button
        type="button"
        className="gm-open"
        aria-label="Einstellungen"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <span aria-hidden="true">⚙</span>
      </button>
      <dialog
        className="gm"
        ref={dialog}
        aria-labelledby="gm-title"
        onClose={() => ask(false)}
        onClick={(event) => {
          // Klick auf den abgedunkelten Hintergrund schließt das Menü.
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <h2 id="gm-title">Einstellungen</h2>
        {sound && (
          <button
            type="button"
            className="gm-mute"
            aria-pressed={!muted}
            onClick={() => setMuted(!muted)}
          >
            <span aria-hidden="true">{muted ? "🔇" : "🔊"}</span>
            Ton {muted ? "aus" : "an"}
          </button>
        )}
        {sound && (
          <label className="gm-volume">
            <span>
              Lautstärke <strong>{percent === 0 ? "aus" : `${percent} %`}</strong>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={percent}
              aria-valuetext={percent === 0 ? "aus" : `${percent} Prozent`}
              onChange={(event) => setVolume(Number(event.target.value) / 100)}
            />
          </label>
        )}
        {asking ? (
          <div className="gm-confirm" role="alertdialog" aria-labelledby="gm-ask">
            <p id="gm-ask">
              Das Spiel wird für alle beendet. Die Runde kehrt zur Spielauswahl
              zurück.
            </p>
            <button
              type="button"
              className="gm-danger"
              disabled={!available}
              onClick={() => socket.emit("leave", gameId)}
            >
              Ja, Spiel beenden
            </button>
            <button type="button" onClick={() => ask(false)}>
              Doch weiterspielen
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="gm-danger"
              disabled={!available}
              onClick={() => ask(true)}
            >
              Spiel beenden
            </button>
            <button
              type="button"
              className="gm-close"
              onClick={() => dialog.current?.close()}
            >
              Weiterspielen
            </button>
          </>
        )}
      </dialog>
    </>
  );
}
