import type { Socket } from "socket.io-client";
import type { ClientEvents, QuizAction, QuizState, ServerEvents, View } from "../../shared/protocol.ts";
import { Lost } from "../show/parts.tsx";
import { unlock, useShowSound } from "../show/sound.ts";
import { QuizPad } from "./Pad.tsx";
import { QuizScreen } from "./Screen.tsx";
import { quizCues } from "./cues.ts";
import { quizSounds } from "./sound.ts";
import "./quiz.css";

// Einstieg für Quizduell und Schätzspiel: Fernseher oder Handy.
export function QuizGame({
  game,
  view,
  socket,
  online,
}: {
  game: QuizState;
  view: View;
  socket: Socket<ServerEvents, ClientEvents>;
  online: boolean;
}) {
  useShowSound(game, view.role === "host", online, quizCues, quizSounds);
  if (view.role === "player")
    return (
      <div className="show quiz show-pad">
        <QuizPad
          game={game}
          player={view.player}
          online={online}
          answer={(choice) => online && socket.emit("answer", game.id, game.round, choice)}
        />
        {!online && <Lost />}
      </div>
    );
  const send = (action: QuizAction) => online && socket.emit("quiz", game.id, action);
  return (
    // Jeder Klick am Fernseher ist die Geste, die den Ton freischaltet.
    <div className={"show quiz show-tv on-" + game.phase} data-mode={game.mode} onClick={unlock}>
      <QuizScreen
        game={game}
        players={view.players}
        online={online}
        send={send}
        back={() => online && socket.emit("leave", game.id)}
        again={() => online && socket.emit("start", game.id, game.mode)}
        lobby={() => online && socket.emit("start", game.id, "lobby")}
      />
      {!online && game.phase !== "setup" && <Lost />}
    </div>
  );
}
