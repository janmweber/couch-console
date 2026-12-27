import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import type { Player } from "../../shared/protocol.ts";
import { minPlayers } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { colors } from "../duel/Booths.tsx";
import "./show.css";

// Bausteine der drei kleinen Shows: Quizduell, Schätzspiel und Reaktionsduell, dazu die Vorbereitung der Bombe. Farben kommen aus Variablen unter `.show`.

export type Score = { seat: number; name: string; points: number };

export const hue = (seat: number) => ({ "--hue": colors[(seat - 1) % colors.length] }) as CSSProperties;
export const countPoints = (n: number) => n + (n === 1 ? " Punkt" : " Punkte");

const listed = new Intl.ListFormat("de", { type: "conjunction" });

// Wer vorn liegt. Ohne einen einzigen Punkt gewinnt niemand.
export function champions<T extends Score>(scores: T[]): T[] {
  const best = Math.max(0, ...scores.map((p) => p.points));
  return best ? scores.filter((p) => p.points === best) : [];
}
export function verdict(scores: Score[]) {
  const names = champions(scores).map((p) => p.name);
  if (!names.length) return "Niemand hat gepunktet";
  return names.length === 1 ? names[0] + " gewinnt!" : listed.format(names) + " teilen sich den Sieg!";
}

export function Clock({ seconds }: { seconds: number }) {
  return (
    <span className={"show-clock" + (seconds <= 5 ? " low" : "")} role="timer">
      0:{String(seconds).padStart(2, "0")}
    </span>
  );
}

// Vorphase am Fernseher: Regel in einem Satz, Einstellungen, Runde, Zurück und Start.
export function Setup({
  title,
  tagline,
  players,
  online,
  back,
  begin,
  children,
}: {
  title: string;
  tagline: string;
  players: Player[];
  online: boolean;
  back: () => void;
  begin: () => void;
  children?: ReactNode;
}) {
  const ready = players.filter((p) => p.online).length >= minPlayers;
  return (
    <div className="show-setup">
      <h1>{title}</h1>
      <p className="show-tagline">{tagline}</p>
      {children}
      <ul className="show-crew">
        {players.map((p) => (
          <li key={p.seat} className={"show-plate" + (p.online ? "" : " off")} style={hue(p.seat)}>
            <Avatar id={p.character} seat={p.seat} />
            <span className="show-name">{p.name}</span>
            <BotTag seat={p.seat} />
            {!p.online && <small>offline</small>}
          </li>
        ))}
      </ul>
      <p className="show-status" role="status">
        {!online ? "Verbindung unterbrochen" : ready ? "" : "Es müssen mindestens zwei Handys verbunden sein."}
      </p>
      <div className="show-actions">
        <button className="show-quiet" disabled={!online} onClick={back}>
          Zurück
        </button>
        <button className="show-go" disabled={!online || !ready} onClick={begin}>
          Los geht’s
        </button>
      </div>
    </div>
  );
}

export function Ranks({ scores, players }: { scores: Score[]; players?: Player[] }) {
  const first = champions(scores);
  return (
    <ol className="show-ranks" aria-label="Punktestand">
      {[...scores]
        .sort((a, b) => b.points - a.points)
        .map((p) => {
          const player = players?.[p.seat - 1];
          return (
            <li key={p.seat} className={first.some((f) => f.seat === p.seat) ? "first" : ""} style={hue(p.seat)}>
              <span className="show-place">{1 + scores.filter((other) => other.points > p.points).length}.</span>
              {player && <Avatar id={player.character} seat={player.seat} />}
              <span className="show-name">{p.name}</span>
              <BotTag seat={p.seat} />
              <strong>{p.points}</strong>
            </li>
          );
        })}
    </ol>
  );
}

// Als Minispiel in Ebbe & Flut eingebettet: Danach geht es von selbst zurück aufs Brett.
export const Embedded = createContext(false);

// Knöpfe im Endstand.
export function Encore({
  label,
  players,
  online,
  again,
  lobby,
}: {
  label: string;
  players: Player[];
  online: boolean;
  again: () => void;
  lobby: () => void;
}) {
  const ready = players.filter((p) => p.online).length >= minPlayers;
  if (useContext(Embedded)) return null;
  return (
    <div className="show-actions">
      <button className="show-quiet" disabled={!online} onClick={lobby}>
        Zur Spielauswahl
      </button>
      <button className="show-go" disabled={!online || !ready} onClick={again}>
        {ready ? label : "Zwei Spieler benötigt"}
      </button>
    </div>
  );
}

// Kopfzeile am Handy: Figur, Name, bei Bedarf eine Notiz und die eigenen Punkte.
export function PadHead({ player, points, note }: { player: Player; points?: number; note?: string }) {
  return (
    <div className="show-me" style={hue(player.seat)}>
      <Avatar id={player.character} seat={player.seat} />
      <span className="show-name">{player.name}</span>
      {note && <span className="show-note">{note}</span>}
      {points !== undefined && <strong>{countPoints(points)}</strong>}
    </div>
  );
}

export function Wait({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="show-wait">
      <div role="status">
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      {children}
    </div>
  );
}

export function Lost() {
  return (
    <div className="show-lost" role="status">
      Verbindung unterbrochen
    </div>
  );
}
