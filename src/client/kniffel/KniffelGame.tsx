import type { Socket } from "socket.io-client";
import type { KniffelAction, KniffelView } from "../../shared/kniffel.ts";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import { KniffelPad } from "./Pad.tsx";
import { KniffelScreen } from "./Screen.tsx";
import { SetupPad, SetupScreen } from "./Setup.tsx";
import { unlock, useKniffelSound } from "./sound.ts";
import "./kniffel.css";

// Einstieg: Vorphase und Partie, am Fernseher oder am Handy.
export function KniffelGame({
  game,
  view,
  socket,
  online,
}: {
  game: KniffelView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const host = view.role === "host";
  // Ton nur am Fernseher; jeder Klick dort ist die Geste, die ihn freischaltet.
  useKniffelSound(game, host, online);
  const send = (action: KniffelAction) => {
    if (host) unlock();
    if (online) socket.emit("kniffel", game.id, game.step, action);
  };
  const setup = game.phase === "setup";
  return (
    <div
      className={"kniffel " + (host ? "kn-tv" : "kn-pad")}
      onContextMenu={host ? undefined : (e) => e.preventDefault()}
    >
      {view.role === "host" ? (
        setup ? (
          <SetupScreen
            game={game}
            online={online}
            send={send}
            back={() => online && socket.emit("leave", game.id)}
          />
        ) : (
          <KniffelScreen
            game={game}
            online={online}
            rematch={() => {
              unlock();
              if (online) socket.emit("start", game.id, "kniffel");
            }}
            lobby={() => online && socket.emit("start", game.id, "lobby")}
          />
        )
      ) : setup ? (
        <SetupPad game={game} player={view.player} />
      ) : (
        <KniffelPad game={game} player={view.player} online={online} send={send} />
      )}
      {!online && (
        <div className="kn-lost" role="status">
          Verbindung unterbrochen
        </div>
      )}
    </div>
  );
}
