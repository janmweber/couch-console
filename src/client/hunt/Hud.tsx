// Lampionjagd: HUD über dem Split-Screen (Spec 3.6), aus 3 m lesbar. Meterzahlen nennen nie eine Richtung.
import { useEffect, useState } from "react";
import {
  chaserLooks,
  heat,
  here,
  hintTicks,
  layout,
  leap,
  star,
  tps,
  zones,
  type Chaser,
  type HuntHostView,
  type Pose,
  type StarState,
  type Zone,
} from "../../shared/hunt.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { Mark } from "./Plan.tsx";

export const clock = (s: number) => Math.floor(s / 60) + ":" + String(Math.max(0, s) % 60).padStart(2, "0");
export const heatText = ["weit weg", "näher", "nah", "ganz nah"];
// Dauer der Posen in Takten, für die Restringe an TV und Handy.
export const poseTicks: Partial<Record<Pose, number>> = { leap: leap.ticks, recover: leap.recover, stun: leap.wall };

export function ZonePlate({ zone }: { zone: Zone }) {
  return (
    <span className={"hu-zone " + zone}>
      {zones[zone].name} <Mark mark={zones[zone].mark} />
    </span>
  );
}

// Ein Zonenwechsel wird erst nach 0,3 s gezeigt, damit das Schild an Grenzen nicht flackert.
function useSteady<V>(value: V) {
  const [shown, show] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => show(value), 300);
    return () => clearTimeout(timer);
  }, [value]);
  return shown;
}

export function Meters({ m }: { m?: number }) {
  const h = m === undefined ? 0 : heat(m);
  return (
    <div className={"hu-meters h" + h}>
      <span className="value">{m === undefined ? "–" : m + " m"}</span>
      <span className="flames" aria-hidden>
        {Array.from({ length: h }, (_, i) => (
          <svg key={i} viewBox="0 0 24 24">
            <path d="M12.5 1.5c.6 4.4 6.5 6.9 6.5 13a7 7 0 0 1-14 0c0-3 1.6-4.7 2.8-6.2.5 1.6 1.2 2.5 2.2 3 .2-4 .5-7 2.5-9.8Z" />
          </svg>
        ))}
      </span>
    </div>
  );
}

// Stern-Status in Worten: am TV, beim Läufer und bei den Zuschauern gleich.
export const inSeconds = (ticks: number) => Math.ceil(ticks / tps);
export function StarInfo({ shine }: { shine: StarState }) {
  if (shine.state === "gone") return null;
  const s = inSeconds(shine.left);
  const text = {
    none: "Stern in " + clock(s),
    soon: "Stern in " + clock(s),
    on: `IN DER MITTE! (${s} s)`,
    held: `STERN WIRKT: ${s} s`,
  }[shine.state];
  return (
    <span className={"hu-starinfo " + shine.state}>
      <Mark mark="★" /> {text}
    </span>
  );
}

const poseText: Record<Pose, string> = {
  run: "Sprung bereit",
  leap: "Hechtsprung!",
  recover: "Daneben!",
  stun: "Benommen",
  slide: "",
};

function Tile({ game, me }: { game: HuntHostView; me: Chaser }) {
  const look = chaserLooks[me.slot];
  const member = game.members.find((m) => m.seat === me.seat);
  const zone = useSteady(me.zone);
  const m = game.meters?.find((x) => x.seat === me.seat)?.m;
  // Der Ruf nennt die Zone zum Zeitpunkt des Rufs.
  const call = game.events.filter((e) => e.kind === "hier" && e.seat === me.seat && game.tick - e.tick < here.show).at(-1);
  return (
    <div
      className={"hu-tile" + (me.online ? "" : " off") + (call ? " call" : "")}
      data-seat={me.seat}
      style={{ "--look": look.color } as React.CSSProperties}
    >
      <div className="hu-who">
        <Avatar id={member?.character ?? 0} seat={member?.seat} />
        <Mark mark={look.mark} />
        <strong>
          {member?.name}
          <BotTag seat={me.seat} />
        </strong>
      </div>
      <ZonePlate zone={zone} />
      {call?.zone && (
        <div className="hu-call" key={call.id} role="status">
          <strong>{member?.name}: HIER!</strong> <ZonePlate zone={call.zone} />
        </div>
      )}
      {!me.online ? (
        <div className="hu-gone">getrennt</div>
      ) : game.phase === "brief" ? (
        <div className="hu-lead">
          <span className="count">{game.seconds}</span>
          <span>Der Läufer hat Vorsprung …</span>
        </div>
      ) : (
        <>
          <Meters m={m} />
          <span className="hu-sr" aria-live="polite">
            {m === undefined ? "" : member?.name + ": " + heatText[heat(m)]}
          </span>
          <div className={"hu-leap " + me.pose}>
            {/* Der Ring läuft als CSS-Animation über die Dauer der Pose. */}
            <svg key={me.pose} viewBox="0 0 40 40" aria-hidden>
              <circle cx="20" cy="20" r="16" className="track" />
              <circle
                cx="20"
                cy="20"
                r="16"
                pathLength="1"
                className="ring"
                style={{ animationDuration: (poseTicks[me.pose] ?? 0) / tps + "s" }}
              />
            </svg>
            <span>{poseText[me.pose]}</span>
          </div>
        </>
      )}
    </div>
  );
}

function Clock({ game }: { game: HuntHostView }) {
  return (
    <div className={"hu-clock" + (game.phase === "chase" && game.seconds <= 30 ? " last" : "")} role="timer">
      {game.phase === "brief" ? "Start " + game.seconds : clock(game.seconds)}
      {game.setup.rotation && <small className="hu-round">Runde {game.round}/{game.rounds}</small>}
    </div>
  );
}

// Infofeld bei drei Fängern: bewusst ohne Karte.
function Info({ game }: { game: HuntHostView }) {
  const name = (seat: number) => game.members.find((m) => m.seat === seat)?.name;
  const runner = game.members.find((m) => m.runner);
  return (
    <div className="hu-info">
      <Clock game={game} />
      <ul>
        {game.chasers.map((c) => (
          <li key={c.seat} style={{ "--look": chaserLooks[c.slot].color } as React.CSSProperties}>
            <Mark mark={chaserLooks[c.slot].mark} />
            <strong>
              {name(c.seat)}
              <BotTag seat={c.seat} />
            </strong>
          </li>
        ))}
        <li className="runner">
          <Mark mark="◆" />
          <strong>
            {runner?.name}
            {runner && <BotTag seat={runner.seat} />}
          </strong>
        </li>
      </ul>
      {game.phase === "chase" ? <StarInfo shine={game.star} /> : null}
      <p>Ruft euch zu, wo ihr steht!</p>
    </div>
  );
}

export function Hud({ game }: { game: HuntHostView }) {
  const f = game.chasers.length;
  const { cols, rows } = layout(f);
  const go = game.events.some((e) => e.kind === "los" && game.tick - e.tick < 1.2 * tps);
  const hint = game.events.filter((e) => e.kind === "zone" && game.tick - e.tick < hintTicks).at(-1);
  const held = game.star.state === "held";
  return (
    <div
      className={"hu-grid hu-hud f" + f}
      style={{ gridTemplate: `repeat(${rows}, minmax(0, 1fr)) / repeat(${cols}, minmax(0, 1fr))` }}
    >
      {game.chasers.map((c) => (
        <Tile key={c.seat} game={game} me={c} />
      ))}
      {f === 3 ? <Info game={game} /> : <Clock game={game} />}
      {f !== 3 && game.phase === "chase" && game.star.state !== "held" && <StarInfo shine={game.star} />}
      <div className="hu-banner-slot" aria-live="assertive">
        {game.banner && (
          <div className={"hu-banner" + (held ? " held" : "")} key={game.banner.text}>
            <span>{game.banner.text}</span>
            {held && (
              <div className="bar" aria-hidden>
                <div style={{ width: (100 * game.star.left) / star.ticks + "%" }} />
              </div>
            )}
          </div>
        )}
      </div>
      {/* Zonen-Hinweis: der ganze Rand in Zonenfarbe, dazu nur der Name der Zone. */}
      {hint?.zone && (
        <div className={"hu-hint " + hint.zone} key={hint.id} role="alert">
          <span>
            {zones[hint.zone].name} <Mark mark={zones[hint.zone].mark} />
          </span>
        </div>
      )}
      {go && (
        <div className="hu-go" role="alert">
          LOS!
        </div>
      )}
    </div>
  );
}
