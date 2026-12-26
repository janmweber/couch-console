// UNO: Weiche zwischen Fernseher und Handy (Spec docs/uno-spec.md).
import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import type { UnoAction, UnoView } from "../../shared/uno.ts";
import { Lost } from "../show/parts.tsx";
import { UnoPad } from "./Pad.tsx";
import { UnoScreen } from "./Screen.tsx";
import "./uno.css";

export function UnoGame({
  game,
  view,
  socket,
  online,
}: {
  game: UnoView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const send = (action: UnoAction) => {
    if (online) socket.emit("uno", game.id, game.step, action);
  };
  if (view.role === "player")
    return (
      <div className="show uno show-pad" onContextMenu={(e) => e.preventDefault()}>
        <UnoPad game={game} player={view.player} online={online} send={send} />
        {!online && <Lost />}
      </div>
    );
  return (
    <div className="show uno show-tv">
      <UnoScreen
        game={game}
        players={view.players}
        online={online}
        send={send}
        back={() => online && socket.emit("leave", game.id)}
        again={() => online && socket.emit("start", game.id, "uno")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
      {!online && game.phase !== "setup" && <Lost />}
    </div>
  );
}
