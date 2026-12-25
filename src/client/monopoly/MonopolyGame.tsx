// Monopoly: Weiche zwischen Fernseher und Handy (Spec docs/monopoly-spec.md).
import type { Socket } from "socket.io-client";
import type { MonopolyAction, MonopolyView } from "../../shared/monopoly.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { resolveMusic } from "../music.ts";
import { Lost } from "../show/parts.tsx";
import { MonopolyPad } from "./Pad.tsx";
import { MonopolyScreen } from "./Screen.tsx";
import { useMonopolySound } from "./sound.ts";
import "./monopoly.css";

export function MonopolyGame({
  game,
  view,
  socket,
  online,
}: {
  game: MonopolyView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const tv = view.role === "host";
  useMonopolySound(game, tv ? resolveMusic(view) : null, tv, online);
  const send = (action: MonopolyAction) => {
    if (online) socket.emit("monopoly", game.id, game.step, action);
  };
  if (view.role === "player")
    return (
      <div className="show monopoly show-pad" onContextMenu={(e) => e.preventDefault()}>
        <MonopolyPad game={game} player={view.player} online={online} send={send} />
        {!online && <Lost />}
      </div>
    );
  return (
    <div className="show monopoly show-tv">
      <MonopolyScreen
        game={game}
        players={view.players}
        online={online}
        send={send}
        back={() => online && socket.emit("leave", game.id)}
        again={() => online && socket.emit("start", game.id, "monopoly")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
      {!online && game.phase !== "setup" && <Lost />}
      {online && game.paused && (
        <div className="show-lost" role="status">
          Pause – alle Handys sind getrennt
        </div>
      )}
    </div>
  );
}
