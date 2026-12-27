// UNO: Fernseher mit Vorbereitung, 3D-Tisch, HUD und Endstand.
import { useEffect } from "react";
import type { UnoAction, UnoView } from "../../shared/uno.ts";
import type { Player, View } from "../../shared/protocol.ts";
import { resolveMusic } from "../music.ts";
import { Encore } from "../show/parts.tsx";
import { Hud } from "./Hud.tsx";
import { Results } from "./Results.tsx";
import { UnoSetup } from "./Setup.tsx";
import { useUnoSound } from "./sound.ts";
import { Stage } from "./Stage.tsx";
import { verdict } from "./util.ts";

type Props = {
  game: UnoView;
  players: Player[];
  online: boolean;
  send: (action: UnoAction) => void;
  back: () => void;
  again: () => void;
  lobby: () => void;
};

export function UnoScreen(props: Props) {
  const { game, players, online, again, lobby } = props;
  // Dieser Bildschirm läuft nur am Fernseher, Handys bleiben stumm.
  useUnoSound(game, resolveMusic({ role: "host", uno: game } as View), online);
  useEffect(() => {
    void import("./scene/scene.ts").catch(() => undefined); // schon laden, während sich alle verbinden
  }, []);
  if (game.phase === "setup") return <UnoSetup {...props} />;
  return (
    <>
      <Stage game={game} />
      {game.phase === "finished" ? (
        <div className="un-end" aria-live="polite">
          <h1>{verdict(game)}</h1>
          {game.reason === "blocked" && <p>Niemand kann mehr legen oder ziehen. Die wenigsten Punkte auf der Hand gewinnen.</p>}
          <Results game={game} />
          <Encore label="Nochmal" players={players} online={online} again={again} lobby={lobby} />
        </div>
      ) : (
        <Hud game={game} />
      )}
    </>
  );
}
