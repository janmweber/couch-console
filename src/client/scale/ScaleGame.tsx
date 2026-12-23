import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import type { ScaleAction, ScaleView } from "../../shared/scale.ts";
import { useArt } from "./art/load.ts";
import { ScalePad } from "./Pad.tsx";
import { ScaleScreen, SetupScreen } from "./Screen.tsx";
import { unlock, useScaleSound } from "./sound.ts";
import "./scale.css";

// Einstieg in Augenmaß, am Fernseher oder am Handy.
export function ScaleGame({
  game,
  view,
  socket,
  online,
}: {
  game: ScaleView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const host = view.role === "host";
  useScaleSound(game, host, online);
  useArt(); // Zeichnungen schon in der Vorbereitung laden
  const send = (action: ScaleAction) => {
    if (online) socket.emit("scale", game.id, game.step, action);
  };
  return (
    <div
      className={"sg " + (host ? "sg-tv" : "sg-pad")}
      onClick={host ? unlock : undefined} // jeder Klick am TV ist die Geste, die den Ton freischaltet
      onContextMenu={host ? undefined : (e) => e.preventDefault()}
    >
      {view.role === "player" ? (
        <ScalePad game={game} player={view.player} online={online} send={send} />
      ) : game.phase === "setup" ? (
        <SetupScreen game={game} online={online} send={send} back={() => online && socket.emit("leave", game.id)} />
      ) : (
        <ScaleScreen
          game={game}
          online={online}
          rematch={() => online && socket.emit("start", game.id, "scale-guess")}
          lobby={() => online && socket.emit("start", game.id, "lobby")}
        />
      )}
      {!online && (
        <div className="sg-lost" role="status">
          Verbindung unterbrochen
        </div>
      )}
    </div>
  );
}
