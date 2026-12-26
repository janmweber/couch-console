import { type ReactNode } from "react";
import { rushMs, type ScribbleMask, type ScribbleView } from "../../shared/scribble.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { time } from "../draw/util.ts";
import { text as i18n } from "./i18n.ts";
import { hue } from "./util.ts";

// Bausteine, die Fernseher und Handy gemeinsam nutzen.

export function Clock({ left }: { left?: number }) {
  if (left === undefined) return null;
  return (
    <span className={"scribble-clock" + (left <= rushMs ? " low" : "")} role="timer">
      {time(left)}
    </span>
  );
}

// Umbruch nur zwischen Wörtern. Die Zahl dahinter erspart das Abzählen der Striche.
export function Mask({ mask, label }: { mask: ScribbleMask; label: (counts: number[]) => string }) {
  const words: ScribbleMask[] = [[]];
  for (const char of mask)
    if (char === " ") words.push([]);
    else words.at(-1)!.push(char);
  const counts = words.map((word) => word.filter((char) => char !== "-").length);
  return (
    <span className="scribble-mask" role="img" aria-label={label(counts)}>
      {words.map((word, i) => (
        <span key={i} className="scribble-word">
          {word.map((char, j) => (
            <span key={j} className={char === "-" ? "scribble-dash" : "scribble-letter"}>
              {char}
            </span>
          ))}
        </span>
      ))}
      <span className="scribble-count">{counts.join(" ")}</span>
    </span>
  );
}

const ranked = (game: ScribbleView) => [...game.seats].sort((a, b) => b.points - a.points);

export function Ranks({ game }: { game: ScribbleView }) {
  const t = i18n(game.lang);
  return (
    <ol className="scribble-ranks" aria-label={t.standings}>
      {ranked(game).map((p) => (
        <li
          key={p.seat}
          className={(p.online ? "" : "off") + (game.champions?.includes(p.seat) ? " first" : "")}
          style={hue(p.seat)}
        >
          <span className="scribble-place">
            {1 + game.seats.filter((other) => other.points > p.points).length}.
          </span>
          <Avatar id={p.character} seat={p.seat} />
          <span className="scribble-name">
            {p.name}
            <BotTag seat={p.seat} />
          </span>
          {!p.online && <span className="scribble-mark">{t.offline}</span>}
          <strong>{p.points}</strong>
        </li>
      ))}
    </ol>
  );
}

export function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="scribble-cover" role="status">
      <h1>{title}</h1>
      <p>{children}</p>
    </div>
  );
}
