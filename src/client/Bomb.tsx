import type { Socket } from "socket.io-client";
import type { BombView } from "../shared/bomb.ts";
import type { ClientEvents, ServerEvents, View } from "../shared/protocol.ts";
import { BombPad } from "./bomb/Pad.tsx";
import { BombScreen } from "./bomb/Screen.tsx";
import { unlock } from "./bomb/sound.ts";
import "./bomb/bomb.css";

type Props = {
  game: BombView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
};

export function BombGame({ game, view, socket, online }: Props) {
  return (
    <div className="bomb">
      {view.role === "host" ? (
        <BombScreen
          game={game}
          players={view.players}
          online={online}
          start={(kind) => {
            unlock();
            socket.emit("start", game.id, kind, undefined, game.hard);
          }}
        />
      ) : (
        <BombPad
          game={game}
          player={view.player}
          online={online}
          send={(move) => socket.emit("defuse", game.id, game.stage, move)}
        />
      )}
      {!online && <div className="bomb-lost">Verbindung unterbrochen</div>}
    </div>
  );
}
