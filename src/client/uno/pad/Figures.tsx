// UNO: Figurenwahl am Handy vor dem Start. Wer zuerst tippt, bekommt die Figur; das entscheidet der Server.
import { useState } from "react";
import type { TokenChoice, UnoAction } from "../../../shared/uno.ts";
import type { Player } from "../../../shared/protocol.ts";
import { Avatar } from "../../Character.tsx";
import { Tap } from "../../monopoly/pad/Tap.tsx";

const pageSize = 9;

export function Figures({
  tokens,
  player,
  online,
  send,
}: {
  tokens: TokenChoice[];
  player: Player;
  online: boolean;
  send: (action: UnoAction) => void;
}) {
  const pages = Math.ceil(tokens.length / pageSize);
  const [page, setPage] = useState(() => Math.max(0, Math.floor(tokens.findIndex((t) => t.mine) / pageSize)));
  const [broken, setBroken] = useState<readonly string[]>([]); // Bilder, die sich nicht anzeigen lassen
  const at = Math.min(page, pages - 1);
  return (
    <div className="un-figures">
      <div className="un-figure-grid" role="group" aria-label="Spielfigur">
        {tokens.slice(at * pageSize, (at + 1) * pageSize).map(({ id, name, cast, image, icon, takenBy, mine }) => {
          const taken = takenBy !== undefined && !mine;
          return (
            <Tap
              key={id}
              className="un-figure"
              pressed={!!mine}
              disabled={!online || taken}
              tap={() => !mine && send({ type: "token", token: id })}
            >
              <span className="un-figure-face" aria-hidden="true">
                {cast ? (
                  <Avatar id={player.character} seat={player.seat} />
                ) : image && !broken.includes(image) ? (
                  <img src={image} alt="" draggable={false} onError={() => setBroken((all) => [...all, image])} />
                ) : (
                  (icon ?? "♟")
                )}
              </span>
              <span className="show-name">{name}</span>
              <small>{taken ? "vergeben" : mine ? "deine Figur" : "\u00a0"}</small>
            </Tap>
          );
        })}
      </div>
      {pages > 1 && (
        <div className="un-pages">
          <Tap className="un-step" disabled={!at} label="Vorherige Seite" tap={() => setPage(at - 1)}>
            ‹
          </Tap>
          <span>
            {at + 1}/{pages}
          </span>
          <Tap className="un-step" disabled={at === pages - 1} label="Nächste Seite" tap={() => setPage(at + 1)}>
            ›
          </Tap>
        </div>
      )}
    </div>
  );
}
