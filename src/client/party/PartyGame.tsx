// Ebbe & Flut: Weiche zwischen Fernseher und Handy.
import type { Socket } from "socket.io-client";
import { miniOf, type PartyAction, type PartyView } from "../../shared/party.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { Lost } from "../show/parts.tsx";
import { Mini } from "./Mini.tsx";
import { PartyPad } from "./Pad.tsx";
import { PartyScreen } from "./Screen.tsx";
import { usePartySound } from "./sound.ts";
import "./party.css";

export function PartyGame({
  game,
  view,
  socket,
  online,
}: {
  game: PartyView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  usePartySound(game, online);
  const send = (action: PartyAction) => {
    if (online) socket.emit("party", game.id, game.step, action);
  };
  const play = miniOf(game);
  const mini = play && <Mini key={play.view.id} mini={play} party={game} view={view} socket={socket} online={online} />;
  if (view.role === "player")
    // Im Minispiel gehört das Handy ganz ihm, auch für Zuschauer.
    return mini || (
      <div className="show party show-pad" data-board={game.board.id} onContextMenu={(e) => e.preventDefault()}>
        <PartyPad game={game} player={view.player} online={online} send={send} />
        {!online && <Lost />}
      </div>
    );
  return (
    <>
      {/* Bleibt im Minispiel verdeckt stehen, damit die 3D-Szene nicht jede Runde neu entsteht. */}
      <div className="show party show-tv" data-board={game.board.id} data-mini={mini ? true : undefined}>
        <PartyScreen
          game={game}
          players={view.players}
          online={online}
          send={send}
          back={() => online && socket.emit("leave", game.id)}
          again={() => online && socket.emit("start", game.id, "party")}
          lobby={() => online && socket.emit("start", game.id, "lobby")}
        />
        {!online && game.phase !== "setup" && <Lost />}
      </div>
      {mini}
    </>
  );
}
