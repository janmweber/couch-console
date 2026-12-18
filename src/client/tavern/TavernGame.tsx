import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import type { TavernAction, TavernView } from "../../shared/tavern/types.ts";
import { DeckPad } from "./DeckPad.tsx";
import { DicePad } from "./DicePad.tsx";
import { PokerPad } from "./PokerPad.tsx";
import { SetupPad, SetupScreen } from "./Setup.tsx";
import { TavernScreen } from "./TavernScreen.tsx";
import { unlock } from "./sound.ts";
import "./tavern.css";

// Einstieg: routet Vorphase und Partie auf Fernseher oder Handy.
export function TavernGame({
  game,
  view,
  socket,
  online,
}: {
  game: TavernView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const send = (action: TavernAction) => {
    if (online) socket.emit("tavern", game.id, game.turn, action);
  };
  const host = view.role === "host";
  return (
    <div
      className={"tavern " + (host ? "tavern-tv" : "tavern-pad")}
      onContextMenu={host ? undefined : (e) => e.preventDefault()}
    >
      {host ? (
        game.phase === "setup" ? (
          <SetupScreen
            game={game}
            online={online}
            send={send}
            begin={() => {
              unlock();
              send({ type: "begin" });
            }}
          />
        ) : (
          <TavernScreen
            game={game}
            online={online}
            rematch={() => {
              unlock();
              if (online) socket.emit("start", game.id, "tavern");
            }}
            lobby={() => online && socket.emit("start", game.id, "lobby")}
            forfeit={(seat) => send({ type: "forfeit", seat })}
          />
        )
      ) : game.phase === "setup" ? (
        <SetupPad game={game} seat={view.player.seat} />
      ) : game.mode === "poker" ? (
        <PokerPad game={game} seat={view.player.seat} online={online} send={send} />
      ) : game.mode === "dice" ? (
        <DicePad game={game} seat={view.player.seat} online={online} send={send} />
      ) : (
        <DeckPad game={game} seat={view.player.seat} online={online} send={send} />
      )}
      {!online && <div className="tavern-lost">Verbindung unterbrochen</div>}
    </div>
  );
}
