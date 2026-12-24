// Augen auf!: Weiche zwischen Fernseher und Handy.
import type { Socket } from "socket.io-client";
import type { EyesAction, EyesView } from "../../shared/eyes.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { EyesPad } from "./Pad.tsx";
import { EyesScreen } from "./Screen.tsx";
import "./eyes.css";

export function EyesGame({
  game,
  view,
  socket,
  online,
}: {
  game: EyesView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const send = (action: EyesAction) => {
    if (online) socket.emit("eyes", game.id, game.step, action);
  };
  if (view.role === "player")
    return (
      <div className="eyes ey-pad" onContextMenu={(e) => e.preventDefault()}>
        <EyesPad game={game} player={view.player} online={online} send={send} />
      </div>
    );
  return (
    <div className="eyes ey-tv">
      <EyesScreen
        game={game}
        online={online}
        send={send}
        back={() => online && socket.emit("leave", game.id)}
        again={() => online && socket.emit("start", game.id, "eyes")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
    </div>
  );
}
