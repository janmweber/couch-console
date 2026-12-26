import type { CSSProperties } from "react";
import {
  lengths,
  maxSeats,
  minSeats,
  minutesFor,
  modes,
  roundsFor,
  type KniffelAction,
  type KniffelSetup,
  type KniffelView,
} from "../../shared/kniffel.ts";
import type { Player } from "../../shared/protocol.ts";
import { Avatar } from "../Character.tsx";
import { seatColor, title } from "./util.ts";
import { BotTag } from "../BotTag.tsx";
import { useAutoSeats } from "../useAutoSeats.ts";

const modeText = {
  steal: ["Klau-Kniffel", "Ein Block für alle. Felder einnehmen und klauen."],
  classic: ["Klassik", "Jeder füllt seinen eigenen Block."],
} as const;
const lengthText = { short: "Kurz", standard: "Standard" } as const;

export function SetupScreen({
  game,
  online,
  send,
  back,
}: {
  game: KniffelView;
  online: boolean;
  send: (action: KniffelAction) => void;
  back: () => void;
}) {
  const { setup } = game;
  const candidates = game.candidates ?? [];
  const change = (patch: Partial<KniffelSetup>) => send({ type: "setup", setup: { ...setup, ...patch } });
  const seated = candidates.filter((c) => setup.seats.includes(c.seat));
  const crowded = useAutoSeats(candidates, setup.seats, { min: minSeats, max: maxSeats }, online, (seats) =>
    change({ seats }),
  );
  const ready = seated.length >= minSeats && seated.every((c) => c.online);
  return (
    <div className="kn-setup">
      <h1>{title}</h1>
      <div className={"kn-setup-cols" + (crowded ? "" : " alone")}>
        <div>
          <h2>Spiel</h2>
          <div className="kn-tiles">
            {modes.map((m) => (
              <button
                key={m}
                className="kn-tile"
                aria-pressed={setup.mode === m}
                disabled={!online}
                onClick={() => change({ mode: m })}
              >
                <strong>{modeText[m][0]}</strong>
                <span>{modeText[m][1]}</span>
              </button>
            ))}
          </div>
          <div className="kn-options">
            <div role="group" aria-label="Rundenlänge">
              <h2>Länge</h2>
              {lengths.map((l) => (
                <button
                  key={l}
                  className="kn-chip"
                  aria-pressed={setup.length === l}
                  disabled={!online}
                  onClick={() => change({ length: l })}
                >
                  {lengthText[l]} · {roundsFor(setup.mode, l, seated.length)} Züge · ca. {minutesFor(setup.mode, l, seated.length)} Min.
                </button>
              ))}
            </div>
          </div>
        </div>
        {crowded && (
          <div>
            <h2>
              Am Tisch {seated.length}/{maxSeats}
            </h2>
            <div className="kn-guests">
              {candidates.map((c) => {
                const sits = setup.seats.includes(c.seat);
                return (
                  <button
                    key={c.seat}
                    className="kn-guest"
                    aria-pressed={sits}
                    disabled={!online || (!sits && setup.seats.length >= maxSeats)}
                    style={{ "--hue": seatColor(game, c.seat) } as CSSProperties}
                    onClick={() =>
                      change({ seats: sits ? setup.seats.filter((s) => s !== c.seat) : [...setup.seats, c.seat] })
                    }
                  >
                    <Avatar id={c.character} seat={c.seat} />
                    <strong>
                      {c.name}
                      <BotTag seat={c.seat} />
                    </strong>
                    <span>{!c.online ? "offline" : sits ? "spielt mit" : "schaut zu"}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <div className="kn-actions">
        <button className="kn-ghost" disabled={!online} onClick={back}>
          Zurück
        </button>
        <button className="kn-go" disabled={!online || !ready} onClick={() => send({ type: "begin" })}>
          {ready ? "Los geht’s" : "Warte auf Verbindung …"}
        </button>
      </div>
    </div>
  );
}

export function SetupPad({ game, player }: { game: KniffelView; player: Player }) {
  const sits = game.setup.seats.includes(player.seat);
  return (
    <div className="kn-wait" style={{ "--hue": seatColor(game, player.seat) } as CSSProperties}>
      <h1>{title}</h1>
      <div className="kn-portrait">
        <Avatar id={player.character} seat={player.seat} />
      </div>
      <strong>{sits ? "Du sitzt am Tisch" : "Du schaust zu"}</strong>
      <p>
        {game.setup.mode === "classic"
          ? "Jeder füllt seinen eigenen Block. Ab 63 Punkten oben gibt es einen Bonus."
          : "Alle spielen auf einem Block. Wirf mehr Punkte als der Besitzer, und das Feld gehört dir."}
      </p>
      <p>Gleich geht es am Fernseher los.</p>
    </div>
  );
}
