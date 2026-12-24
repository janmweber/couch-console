import type { Socket } from "socket.io-client";
import type { BombAction, BombView } from "../shared/bomb.ts";
import type { ClientEvents, ServerEvents, View } from "../shared/protocol.ts";
import { BombPad } from "./bomb/Pad.tsx";
import { BombScreen } from "./bomb/Screen.tsx";
import { unlock } from "./bomb/sound.ts";
import { Lost, PadHead, Setup, Wait } from "./show/parts.tsx";
import "./bomb/bomb.css";

type Props = {
  game: BombView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
};

export function BombGame({ game, view, socket, online }: Props) {
  if (game.phase === "setup") return <Before game={game} view={view} socket={socket} online={online} />;
  return (
    <div className="bomb">
      {view.role === "host" ? (
        <BombScreen
          game={game}
          players={view.players}
          online={online}
          start={(kind) => {
            unlock();
            socket.emit("start", game.id, kind);
          }}
        />
      ) : (
        <BombPad
          game={game}
          player={view.player}
          online={online}
          send={(move) => socket.emit("defuse", game.id, game.stage, move)}
        />
      )}
      {!online && <div className="bomb-lost">Verbindung unterbrochen</div>}
    </div>
  );
}

// Vorphase mit den gemeinsamen Bausteinen aus show/, Farben unter .bomb-prep.
function Before({ game, view, socket, online }: Props) {
  if (view.role === "player")
    return (
      <div className="show bomb-prep show-pad">
        <PadHead player={view.player} />
        <Wait title="Keep Talking and Nobody Explodes" text="Gleich geht’s los." />
        {!online && <Lost />}
      </div>
    );
  const send = (action: BombAction) => online && socket.emit("bomb", game.id, action);
  return (
    // Jeder Klick am Fernseher ist die Geste, die den Ton freischaltet.
    <div className="show bomb-prep show-tv" onClick={unlock}>
      <Setup
        title="Keep Talking and Nobody Explodes"
        tagline="Regeln am Fernseher, Module auf den Handys. Redet miteinander!"
        players={view.players}
        online={online}
        back={() => online && socket.emit("leave", game.id)}
        begin={() => send({ type: "begin" })}
      >
        <div className="show-group" role="group" aria-label="Regeln">
          <h2>Regeln</h2>
          {[false, true].map((hard) => (
            <button
              key={String(hard)}
              className="show-chip"
              aria-pressed={game.hard === hard}
              disabled={!online}
              onClick={() => send({ type: "setup", hard })}
            >
              {hard ? "Mit Merkmalen" : "Mit Namen"}
            </button>
          ))}
          <p className="bomb-hint" role="status">
            {game.hard
              ? "Schwerer: Ab Zünder 2 nennen die Regeln Symbole und Zahlen statt Namen."
              : "Jede Regel sagt, wessen Plakette ihr braucht."}
          </p>
        </div>
      </Setup>
    </div>
  );
}
