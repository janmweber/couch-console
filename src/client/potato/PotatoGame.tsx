// Heiße Kartoffel: Weiche zwischen Fernseher und Handy.
import type { Socket } from "socket.io-client";
import type { PotatoAction, PotatoView } from "../../shared/potato.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { Lost } from "../show/parts.tsx";
import { PotatoPad } from "./Pad.tsx";
import { PotatoScreen } from "./Screen.tsx";
import { unlock, usePotatoSound } from "./sound.ts";
import "./potato.css";

export function PotatoGame({
  game,
  view,
  socket,
  online,
}: {
  game: PotatoView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  usePotatoSound(game, view.role === "host", online);
  const send = (action: PotatoAction) => {
    if (online) socket.emit("potato", game.id, game.step, action);
  };
  if (view.role === "player")
    return (
      <div className="show potato show-pad" data-heat={game.heat} onContextMenu={(e) => e.preventDefault()}>
        <PotatoPad game={game} player={view.player} online={online} send={send} />
        {!online && <Lost />}
      </div>
    );
  return (
    // Jeder Klick am Fernseher ist die Geste, die den Ton freischaltet.
    <div className="show potato show-tv" data-heat={game.heat} onClick={unlock}>
      <PotatoScreen
        game={game}
        players={view.players}
        online={online}
        back={() => online && socket.emit("leave", game.id)}
        choose={(mode) => send({ type: "setup", mode })}
        begin={() => send({ type: "begin" })}
        again={() => online && socket.emit("start", game.id, "potato")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
      {!online && game.phase !== "setup" && <Lost />}
    </div>
  );
}
