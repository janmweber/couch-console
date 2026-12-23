import type { Socket } from "socket.io-client";
import type { CasinoAction, CasinoView } from "../../shared/casino/types.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { CasinoPad } from "./Pad.tsx";
import { CasinoTv } from "./Tv.tsx";
import "./casino.css";

// Einstieg ins Sofa-Casino, am Fernseher oder am Handy.
export function CasinoGame({
  game,
  view,
  socket,
  online,
}: {
  game: CasinoView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const send = (action: CasinoAction) => {
    if (online) socket.emit("casino", game.id, game.step, action);
  };
  const host = view.role === "host";
  return (
    <div
      className={"casino " + (host ? "cs-tv" : "cs-pad")}
      onContextMenu={host ? undefined : (e) => e.preventDefault()}
    >
      {view.role === "host" ? (
        <CasinoTv
          game={game}
          players={view.players}
          online={online}
          send={send}
          back={() => online && socket.emit("leave", game.id)}
          again={() => online && socket.emit("start", game.id, "casino")}
          lobby={() => online && socket.emit("start", game.id, "lobby")}
        />
      ) : (
        <CasinoPad game={game} player={view.player} online={online} send={send} />
      )}
      {!online && (
        <div className="cs-lost" role="status">
          Verbindung unterbrochen
        </div>
      )}
    </div>
  );
}
