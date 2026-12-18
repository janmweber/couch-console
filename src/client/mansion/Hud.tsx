// Spukvilla: TV-HUD (Spec 3.3) – Timer, Geisterkraft, Rollen-Leiste, Banner, Ereignis-Ticker. Aus 3 m lesbar.
import { useEffect, useRef, useState } from "react";
import type { MansionEvent, MansionPublic } from "../../shared/mansion.ts";
import { Avatar } from "../Character.tsx";
import { colors } from "../duel/Booths.tsx";

export const clock = (s: number) => Math.floor(s / 60) + ":" + String(Math.max(0, s) % 60).padStart(2, "0");
export const outcomeText = {
  gebannt: "Geist gebannt!",
  erschreckt: "Alle erschreckt!",
  ueberstanden: "Nacht überstanden!",
  aborted: "Spuknacht abgebrochen",
} as const;

const eventText: Partial<Record<MansionEvent["kind"], string>> = {
  blitz: "Blitz! Kurz war der Geist zu sehen.",
  treffer: "Treffer – der Geist steht im Licht!",
};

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

export function Roles({ game, online }: { game: MansionPublic; online: (seat: number) => boolean }) {
  const ghost = game.members.find((m) => m.ghost);
  return (
    <aside className="mv-roles">
      {ghost && (
        <div className="ghost">
          <Avatar id={ghost.character} />
          <span>
            <strong>{ghost.name}</strong>
            <small>Geist</small>
          </span>
          <em className={online(ghost.seat) ? "on" : ""} />
        </div>
      )}
      {game.hunters.map((h) => {
        const m = game.members.find((x) => x.seat === h.seat);
        return (
          <div key={h.seat} style={{ "--seat": colors[(h.seat - 1) % colors.length] } as React.CSSProperties}>
            <Avatar id={m?.character ?? 0} />
            <span>
              <strong>{m?.name}</strong>
              <small className={"mv-chip " + (h.online ? (h.lamp === "on" ? "lit" : "") : "off")}>
                {!h.online ? "getrennt" : h.lamp === "on" ? "leuchtet" : "aktiv"}
              </small>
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
    const fresh = game.events.filter((e) => e.id > seen.current && eventText[e.kind]);
    if (!fresh.length) return;
    seen.current = Math.max(...fresh.map((e) => e.id));
    // Gleiche Meldung direkt hintereinander nur einmal (z. B. Treffer, kurz raus, wieder Treffer).
    setLines((l) => {
      const out = [...l];
      for (const e of fresh) {
        const text = eventText[e.kind]!;
        if (out.at(-1)?.text === text) out.pop();
        out.push({ id: e.id, text });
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
