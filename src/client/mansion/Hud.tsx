// Spukvilla: TV-HUD (Spec 3.3) – Timer, Geisterkraft, Rollen-Leiste, Banner, Ereignis-Ticker. Aus 3 m lesbar.
import { useEffect, useRef, useState } from "react";
import { grid, lamp, roomOf, solo, type Hunter, type MansionEvent, type MansionPublic } from "../../shared/mansion.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { colors } from "../duel/Booths.tsx";

export const clock = (s: number) => Math.floor(s / 60) + ":" + String(Math.max(0, s) % 60).padStart(2, "0");
export const outcomeText = {
  gebannt: "Geist gebannt!",
  erschreckt: "Alle erschreckt!",
  ueberstanden: "Nacht überstanden!",
  aborted: "Spuknacht abgebrochen",
} as const;

// Ticker-Text zu einem öffentlichen Ereignis (nur Daten, die ohnehin am TV zu sehen sind).
function eventText(game: MansionPublic, e: MansionEvent) {
  const name = (seat?: number) => game.members.find((m) => m.seat === seat)?.name ?? "Jemand";
  switch (e.kind) {
    case "blitz":
      return "Blitz! Kurz war der Geist zu sehen.";
    case "treffer":
      return "Treffer – der Geist steht im Licht!";
    case "schreck":
      return `Der Geist holt gegen ${name(e.seat)} aus!`;
    case "fehlschlag":
      return `Der Schreck gegen ${name(e.seat)} ging ins Leere.`;
    case "ohnmacht":
      return `${name(e.seat)} ist ohnmächtig!`;
    case "belebt":
      return `${name(e.seat)} ist wieder auf den Beinen.`;
    case "hilfe":
      return `${name(e.seat)} ruft um Hilfe!`;
    case "aufgesammelt":
      return `${name(e.seat)} hat eine Batterie gefunden.`;
    case "batterie": {
      const room = e.col === undefined || e.row === undefined ? undefined : roomOf(grid(game.map), e.col, e.row)?.name;
      return room ? `Neue Batterie: ${room}` : "Neue Batterie aufgetaucht.";
    }
    case "leer":
      return `${name(e.seat)}s Akku ist leer!`;
    case "spiegel": {
      const room = e.col === undefined || e.row === undefined ? undefined : roomOf(grid(game.map), e.col + 1, e.row) ?? roomOf(grid(game.map), e.col - 1, e.row);
      return room ? `Ein Spiegel flimmert (${room.name}) …` : "Ein Spiegel flimmert …";
    }
    case "flackern":
      return "Die Lichter flackern – alle Lampen sind kurz aus!";
    default:
      return undefined;
  }
}

export function Power({ game }: { game: MansionPublic }) {
  const hit = Math.max(0, ...game.events.filter((e) => e.kind === "treffer").map((e) => e.id));
  const pct = Math.max(0, Math.min(100, (100 * game.hp) / Math.max(1, game.maxHp)));
  return (
    <div className="mv-power" role="meter" aria-label="Geisterkraft" aria-valuenow={Math.ceil(game.hp)} aria-valuemax={game.maxHp}>
      <small>Geisterkraft</small>
      <div className="bar">
        <span key={hit} className={game.ghost?.why === "licht" ? "hit" : ""} style={{ width: pct + "%" }} />
      </div>
      <strong>
        {Math.ceil(game.hp)}/{game.maxHp}
      </strong>
    </div>
  );
}

function chip(h: Hunter) {
  if (!h.online) return { text: "getrennt", cls: "off" };
  if (h.state === "fainted") return { text: h.help ? "ruft um Hilfe!" : "ohnmächtig", cls: "faint" };
  if (h.state === "shock") return { text: "Schock!", cls: "faint" };
  if (h.lamp === "empty") return { text: "Akku leer", cls: "empty" };
  if (h.lamp === "on" || h.lamp === "flicker") return { text: h.battery < lamp.low ? "flackert" : "leuchtet", cls: "lit" };
  return { text: h.shield ? "geschützt" : "aktiv", cls: "" };
}

export function Roles({ game, online }: { game: MansionPublic; online: (seat: number) => boolean }) {
  const ghost = game.members.find((m) => m.ghost);
  return (
    <aside className="mv-roles">
      {ghost && (
        <div className="ghost">
          <Avatar id={ghost.character} seat={ghost.seat} />
          <span>
            <strong>
              {ghost.name}
              <BotTag seat={ghost.seat} />
            </strong>
            <small>Geist</small>
          </span>
          <em className={online(ghost.seat) ? "on" : ""} />
        </div>
      )}
      {game.hunters.map((h) => {
        const m = game.members.find((x) => x.seat === h.seat);
        const c = chip(h);
        return (
          <div
            key={h.seat}
            className={"hunter " + h.state + (h.battery < lamp.low ? " low" : "")}
            style={{ "--seat": colors[(h.seat - 1) % colors.length] } as React.CSSProperties}
          >
            <Avatar id={m?.character ?? 0} seat={m?.seat} />
            <span>
              <strong>
                {m?.name}
                <BotTag seat={h.seat} />
              </strong>
              <small className={"mv-chip " + c.cls}>{c.text}</small>
              {h.hearts !== undefined && (
                <span className="hearts" aria-label={h.hearts + " von " + solo.hearts + " Mut-Herzen"}>
                  {Array.from({ length: solo.hearts }, (_, i) => (
                    <span key={i} className={"heart" + (i < h.hearts! ? " full" : "")}>
                      ♥
                    </span>
                  ))}
                </span>
              )}
              <span className="battery" aria-label={"Akku " + h.battery + " %"}>
                <span style={{ width: h.battery + "%" }} />
              </span>
            </span>
          </div>
        );
      })}
      {game.watchers.length > 0 && (
        <div className="watchers">
          <span>
            <small>Zuschauer</small>
            <strong>{game.watchers.length} schauen zu</strong>
          </span>
        </div>
      )}
    </aside>
  );
}

// Banner hält kurz nach, damit es nicht abrupt verschwindet.
export function Banner({ game }: { game: MansionPublic }) {
  const [shown, setShown] = useState(game.banner?.text);
  useEffect(() => {
    if (game.banner) setShown(game.banner.text);
    else {
      const t = setTimeout(() => setShown(undefined), 400);
      return () => clearTimeout(t);
    }
  }, [game.banner?.text, !game.banner]);
  return (
    <div className={"mv-banner" + (game.banner ? " on" : "")} aria-live="assertive">
      {shown}
    </div>
  );
}

// Unten: jedes Ereignis genau einmal (höchste gezeigte id merken), auch nach Reconnect ohne Doppelungen.
export function Ticker({ game }: { game: MansionPublic }) {
  const seen = useRef(Math.max(0, ...game.events.map((e) => e.id)));
  const [lines, setLines] = useState<{ id: number; text: string }[]>([]);
  useEffect(() => {
    const fresh = game.events.filter((e) => e.id > seen.current);
    if (!fresh.length) return;
    seen.current = Math.max(...fresh.map((e) => e.id));
    const texts = fresh.flatMap((e) => {
      const text = eventText(game, e);
      return text ? [{ id: e.id, text }] : [];
    });
    if (!texts.length) return;
    // Gleiche Meldung direkt hintereinander nur einmal (z. B. Treffer, kurz raus, wieder Treffer).
    setLines((l) => {
      const out = [...l];
      for (const t of texts) {
        if (out.at(-1)?.text === t.text) out.pop();
        out.push(t);
      }
      return out.slice(-3);
    });
  }, [game.events]);
  return (
    <ol className="mv-ticker" aria-live="polite">
      {lines.map((l) => (
        <li key={l.id}>{l.text}</li>
      ))}
    </ol>
  );
}
