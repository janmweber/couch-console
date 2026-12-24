// Eisschollen-Arena: Weiche zwischen Fernseher und Handy.
import type { Socket } from "socket.io-client";
import type { IceCommand, IceView } from "../../shared/ice.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { IcePad } from "./Pad.tsx";
import { IceScreen } from "./Screen.tsx";
import "./ice.css";

export function IceGame({
  game,
  view,
  socket,
  online,
}: {
  game: IceView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const send = (cmd: IceCommand) => {
    if (online) socket.emit("ice", game.id, game.round, cmd);
  };
  if (game.role === "tv")
    return (
      <div className="ice ic-tv">
        <IceScreen
          game={game}
          online={online}
          send={send}
          back={() => online && socket.emit("leave", game.id)}
          again={() => online && socket.emit("start", game.id, "ice")}
          lobby={() => online && socket.emit("start", game.id, "lobby")}
        />
        {!online && (
          <div className="ic-lost" role="status">
            Verbindung unterbrochen
          </div>
        )}
      </div>
    );
  if (view.role !== "player") return null;
  return (
    <div className="ice ic-pad" onContextMenu={(e) => e.preventDefault()}>
      <IcePad
        game={game}
        player={view.player}
        online={online}
        send={send}
        steer={(x, y, volatile) => {
          if (socket.connected) (volatile ? socket.volatile : socket).emit("iceStick", game.id, game.round, x, y);
        }}
      />
    </div>
  );
}
