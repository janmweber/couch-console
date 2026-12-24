import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents, View } from "../../shared/protocol.ts";
import type { ScribbleAction, ScribbleView } from "../../shared/scribble.ts";
import { text as i18n } from "./i18n.ts";
import { ScribblePad } from "./Pad.tsx";
import { Notice } from "./parts.tsx";
import { ScribbleScreen } from "./Screen.tsx";
import { unlock, useScribbleSound } from "./sound.ts";
import "./scribble.css";

// Einstieg für skribbl.io: Fernseher oder Handy.
export function ScribbleGame({
  game,
  view,
  socket,
  online,
}: {
  game: ScribbleView;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  const host = view.role === "host";
  const t = i18n(game.lang);
  useScribbleSound(game, host, online);
  // Offline nie senden: Gepufferte Events kämen vor dem Wiederanmelden an und gingen verloren.
  const send = (action: ScribbleAction) => {
    if (host) unlock(); // jeder Klick am TV ist die Geste, die den Ton freischaltet
    if (online) socket.emit("scribble", game.id, game.step, action);
  };
  if (view.role === "player")
    return (
      <div className="scribble scribble-pad" lang={game.lang}>
        {/* Die Eingabe bleibt darunter stehen, nur gesperrt: Ein getippter Text geht nicht verloren. */}
        <ScribblePad
          game={game}
          seat={view.player.seat}
          live={online && !game.paused && !game.waiting}
          send={send}
        />
        {online && game.paused && <Notice title={t.pausedTitle}>{t.pausedText}</Notice>}
        {online && !game.paused && game.waiting && (
          <Notice title={t.waiting}>{t.waitingText}</Notice>
        )}
        {!online && (
          <div className="scribble-lost" role="status">
            {t.disconnected}
          </div>
        )}
      </div>
    );
  return (
    <div className={"scribble scribble-tv on-" + game.phase} lang={game.lang}>
      <ScribbleScreen
        game={game}
        online={online && host}
        send={send}
        back={() => online && socket.emit("leave", game.id)}
        rematch={() => online && socket.emit("start", game.id, "scribble")}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
    </div>
  );
}
