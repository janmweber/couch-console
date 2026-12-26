// Monopoly: Zuschauer-Ansicht für überzählige Handys und Bankrotte. Zeigt nur, was auch am Fernseher steht.
import { useMemo, useState, type CSSProperties } from "react";
import { hotelLevel, money, type MonopolyView, type Seat } from "../../../shared/monopoly.ts";
import { BotTag } from "../../BotTag.tsx";
import { Avatar } from "../../Character.tsx";
import { colorOf, families, inkOn, logText, seatOf, seatStyle } from "../util.ts";
import { Tap } from "./Tap.tsx";
import { Say } from "./Turn.tsx";

export function Watch({ game, note }: { game: MonopolyView; note: string }) {
  const { edition, seats, log } = game;
  // Ohne Auswahl folgt die Ansicht der Person am Zug. Ein zweiter Tipp löst die Auswahl wieder.
  const [picked, setPicked] = useState<number>();
  const seat = seatOf(game, picked) ?? seatOf(game, game.actor) ?? seats[0];
  return (
    <div className="mp-watch">
      <Say game={game}>
        <p className="mp-note">{note}</p>
      </Say>
      <div className="mp-watch-seats" role="group" aria-label="Mitspieler">
        {seats.map((s) => (
          <Tap
            key={s.seat}
            className="mp-watch-seat"
            style={seatStyle(s.seat)}
            pressed={s === seat}
            tap={() => setPicked(picked === s.seat ? undefined : s.seat)}
          >
            <Avatar id={s.character} seat={s.seat} />
            <span>
              <span className="show-name">{s.name}</span>
              <small>{s.out !== undefined ? "bankrott" : s.online ? money(edition, s.cash) : "offline"}</small>
            </span>
          </Tap>
        ))}
      </div>
      <Holdings game={game} seat={seat} />
      <ul className="mp-watch-log" aria-label="Zuletzt">
        {log
          .slice(-4)
          .reverse()
          .map((entry) => {
            const { title, sub } = logText(game, entry);
            return <li key={entry.n}>{sub ? `${title} · ${sub}` : title}</li>;
          })}
      </ul>
    </div>
  );
}

function Holdings({ game, seat }: { game: MonopolyView; seat: Seat }) {
  const { edition, deeds } = game;
  const { labels } = edition;
  const groups = useMemo(() => families(edition), [edition.rev]);
  return (
    <section className="mp-holdings" style={seatStyle(seat.seat)} aria-label={"Besitz von " + seat.name}>
      <h2>
        <span className="show-name">{seat.name}</span>
        <BotTag seat={seat.seat} />
        <span>Vermögen {money(edition, seat.worth)}</span>
      </h2>
      <div className="mp-holding-grid">
        {groups.map(({ color, tiles }) => {
          const first = edition.tiles[tiles[0]];
          return (
            <div key={tiles[0]} className="mp-holding" style={{ "--pip": color, "--ink": inkOn(color) } as CSSProperties}>
              <span className="mp-holding-name">
                {first.type === "street" ? edition.groups[first.group].name : first.type === "station" ? labels.station : labels.utility}
              </span>
              {tiles.map((tile) => {
                const deed = deeds[tile]?.owner === seat.seat ? deeds[tile] : undefined;
                const { name } = edition.tiles[tile];
                const state = !deed ? "" : deed.mortgaged ? "%" : deed.level >= hotelLevel ? "H" : deed.level || "✓";
                return (
                  <span
                    key={tile}
                    className="mp-holding-lot"
                    data-own={!!deed || undefined}
                    data-pledged={deed?.mortgaged}
                    role="img"
                    aria-label={deed ? name : `${name} fehlt`}
                  >
                    {state}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
      <p>
        1–4 {labels.houses} · H {labels.hotel} · % {labels.mortgage}
      </p>
    </section>
  );
}
