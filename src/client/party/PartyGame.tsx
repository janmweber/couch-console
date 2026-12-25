// Ebbe & Flut: Weiche zwischen Fernseher und Handy.
import type { Socket } from "socket.io-client";
import type { PartyAction, PartyView } from "../../shared/party.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { Lost } from "../show/parts.tsx";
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
  if (view.role === "player")
    return (
      <div className="show party show-pad" onContextMenu={(e) => e.preventDefault()}>
        <PartyPad game={game} player={view.player} online={online} send={send} />
        {!online && <Lost />}
      </div>
    );
  return (
    <div className="show party show-tv">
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
  );
}
