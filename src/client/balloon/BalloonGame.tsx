import type { Socket } from "socket.io-client";
import type { BalloonAction, BalloonView } from "../../shared/balloon.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { Lost } from "../show/parts.tsx";
import { BalloonPad } from "./Pad.tsx";
import { BalloonScreen } from "./Screen.tsx";
import { unlock } from "./sound.ts";
import "./balloon.css";

// Balloon Burst: Weiche zwischen Fernseher und Handy.
export function BalloonGame({
  game,
  view,
  socket,
  online,
}: {
  game: BalloonView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const send = (action: BalloonAction) => {
    if (online) socket.emit("balloon", game.id, game.step, action);
  };
  if (view.role === "player" && game.role === "pad")
    return (
      <div className={"show balloon show-pad on-" + game.phase} onContextMenu={(e) => e.preventDefault()}>
        <BalloonPad game={game} player={view.player} online={online} send={send} />
        {!online && <Lost />}
      </div>
    );
  if (view.role !== "host" || game.role !== "tv") return null;
  return (
    <div className={"show balloon show-tv on-" + game.phase} onClick={unlock}>
      <BalloonScreen
        game={game}
        players={view.players}
        online={online}
        send={send}
        back={() => online && socket.emit("leave", game.id)}
        again={() => online && socket.emit("start", game.id, "balloon")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
      {!online && game.phase !== "setup" && <Lost />}
    </div>
  );
}
