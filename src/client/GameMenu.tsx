import { useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents } from "../shared/protocol.ts";
import { unlockMusic } from "./music.ts";
import {
  setMusicMuted,
  setMusicVolume,
  setMuted,
  setVolume,
  useMusicMuted,
  useMusicVolume,
  useMuted,
  useVolume,
} from "./settings.ts";
import "./gameMenu.css";

// Einstellungsmenü für den TV, in der Lobby und in jedem Spiel erreichbar:
// Gesamtlautstärke, getrennte Musiksteuerung und (im laufenden Spiel) vorzeitiges Beenden.
export function GameMenu({
  gameId,
  socket,
  available,
  sound = true,
}: {
  gameId?: string;
  socket: Socket<ServerEvents, ClientEvents>;
  available: boolean;
  sound?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [asking, ask] = useState(false);
  const volume = useVolume();
  const muted = useMuted();
  const musicVolume = useMusicVolume();
  const musicMuted = useMusicMuted();
  const percent = Math.round(volume * 100);
  const musicPercent = Math.round(musicVolume * 100);

  return (
    <>
      <button
        type="button"
        className="gm-open"
        aria-label="Einstellungen"
        aria-haspopup="dialog"
        onClick={() => {
          unlockMusic();
          dialog.current?.showModal();
        }}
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
          <div className="gm-audio">
            <button
              type="button"
              className="gm-mute"
              aria-pressed={!muted}
              onClick={() => {
                unlockMusic();
                setMuted(!muted);
              }}
            >
              <span aria-hidden="true">{muted ? "🔇" : "🔊"}</span>
              Ton {muted ? "aus" : "an"}
            </button>
            <label className="gm-volume">
              <span>
                Gesamtlautstärke{" "}
                <strong>{percent === 0 ? "aus" : `${percent} %`}</strong>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={percent}
                aria-valuetext={percent === 0 ? "aus" : `${percent} Prozent`}
                onChange={(event) => {
                  unlockMusic();
                  setVolume(Number(event.target.value) / 100);
                }}
              />
            </label>
            <button
              type="button"
              className="gm-mute gm-music"
              aria-pressed={!musicMuted}
              onClick={() => {
                unlockMusic();
                setMusicMuted(!musicMuted);
              }}
            >
              <span aria-hidden="true">{musicMuted ? "🎵" : "🎶"}</span>
              Musik {musicMuted ? "aus" : "an"}
            </button>
            <label className="gm-volume">
              <span>
                Musik-Lautstärke{" "}
                <strong>
                  {musicPercent === 0 ? "aus" : `${musicPercent} %`}
                </strong>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={musicPercent}
                aria-valuetext={
                  musicPercent === 0 ? "aus" : `${musicPercent} Prozent`
                }
                onChange={(event) => {
                  unlockMusic();
                  setMusicVolume(Number(event.target.value) / 100);
                }}
              />
            </label>
          </div>
        )}
        {gameId ? (
          asking ? (
            <div
              className="gm-confirm"
              role="alertdialog"
              aria-labelledby="gm-ask"
            >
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
          )
        ) : (
          <button
            type="button"
            className="gm-close"
            onClick={() => dialog.current?.close()}
          >
            Schließen
          </button>
        )}
      </dialog>
    </>
  );
}
