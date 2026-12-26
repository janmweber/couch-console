import { useEffect, useRef, type CSSProperties } from "react";
import {
  maxStrikes,
  moduleNames,
  ruleText,
  stageCount,
  type BombView,
} from "../../shared/bomb.ts";
import type { Player } from "../../shared/protocol.ts";
import { Avatar } from "../Character.tsx";
import { colors } from "../duel/Booths.tsx";
import { useScene } from "../three/useScene.ts";
import { BadgeCard, BadgeChip } from "./Badge.tsx";
import { Device, Digits } from "./Device.tsx";
import { gestured } from "../settings.ts";
import { boom, sounds, unlock } from "./sound.ts";
import { Confetti, describe, headline, Lamps, stars, useFlash, useFresh } from "./util.tsx";
import { BotTag } from "../BotTag.tsx";

export function BombScreen({
  game,
  players,
  online,
  start,
}: {
  game: BombView;
  players: Player[];
  online: boolean;
  start: (kind: "bomb" | "lobby") => void;
}) {
  const effect = useFlash(game);
  useEffect(() => {
    if (gestured()) unlock();
  }, []);
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const plates = useRef(new Map<number, HTMLElement>());
  const latest = useRef(game);
  latest.current = game;
  // 3D-Bunker nur am TV, per import(); bis er steht und ohne WebGL bleibt die 2D-Bombe.
  const mode = useScene(
    canvas,
    () =>
      import("./scene/Scene.ts").then(
        ({ mount }) =>
          (el: HTMLCanvasElement) =>
            mount(el, () => latest.current, plates.current, () => {
              const a = area.current?.getBoundingClientRect();
              const c = el.getBoundingClientRect();
              return a
                ? { x: a.left - c.left, y: a.top - c.top, w: a.width, h: a.height }
                : { x: 0, y: 0, w: c.width, h: c.height };
            }),
      ),
    "3D-Bunker",
  );
  const { phase, team } = game;
  const running = (phase === "armed" || phase === "finale") && !game.paused;
  const name = (seat: number) => team.find((m) => m.seat === seat)?.name ?? "?";
  const hue = (seat: number) =>
    ({ "--hue": colors[team.findIndex((m) => m.seat === seat)] }) as CSSProperties;
  const ready = players.filter((p) => p.online).length;
  // Plaketten der Bots stehen in ihrer Zeile, die getrennter Spieler als Karten darunter.
  const isBot = (seat: number) => !!players[seat - 1]?.bot;
  const cards = game.open?.filter((o) => !isBot(o.seat)) ?? [];
  useFresh(running ? game.seconds : undefined, () => {
    if (running) sounds.tick(game.seconds <= 10);
  });
  useFresh(game.flash?.n, () => {
    if (game.flash) sounds[game.flash.kind]();
  });
  useFresh(phase, () => {
    if (phase === "cleared") sounds.cleared();
    if (phase === "finished") {
      if (game.outcome === "defused") sounds.defused();
      else boom();
    }
  });
  let panel;
  if (phase === "finished")
    panel = (
      <>
        <h2>
          {game.outcome === "defused" ? "Geschafft" : "Konfettialarm"}
          <span>{game.hard ? "Merkmale" : "Namen"}</span>
        </h2>
        {game.outcome === "defused" ? (
          <div className="verdict">
            <strong aria-label={maxStrikes - game.strikes + " Sterne"}>{stars(game)}</strong>
            <p>
              Restzeit {game.seconds} s · {game.strikes} Fehler
            </p>
          </div>
        ) : (
          <>
            <p>
              {game.strikes >= maxStrikes
                ? "Drei Fehler. Die Bombe ist explodiert."
                : "Die Zeit ist abgelaufen."}{" "}
              {game.solutions?.length ? "So wäre es richtig gewesen:" : ""}
            </p>
            <ol
              className={
                "rule-list solutions" +
                ((game.solutions?.length ?? 0) > 4 ? " many" : "")
              }
            >
              {game.solutions?.map((s) => (
                <li key={s.seat} style={hue(s.seat)}>
                  <Avatar id={players[s.seat - 1]?.character ?? 0} seat={s.seat} />
                  <p>
                    <strong>{name(s.seat)}</strong> {describe(s.move)}
                  </p>
                </li>
              ))}
            </ol>
          </>
        )}
        <div className="actions">
          <button disabled={!online || ready < 2} onClick={() => start("bomb")}>
            {ready < 2 ? "Zwei Spieler benötigt" : "Neue Bombe · " + ready + " Spieler"}
          </button>
          <button className="return" disabled={!online} onClick={() => start("lobby")}>
            Zur Spielauswahl
          </button>
        </div>
      </>
    );
  else if (phase === "finale")
    panel = (
      <>
        <h2>Finale</h2>
        <p className="tip">Alle gleichzeitig zwei Sekunden halten. Zählt laut: 3, 2, 1!</p>
        <ol className={"rule-list" + (team.length > 5 ? " many" : "")}>
          {team.map((m) => (
            <li key={m.seat} style={hue(m.seat)}>
              <Avatar id={players[m.seat - 1]?.character ?? 0} seat={m.seat} />
              <p>
                <strong>
                  {m.name}
                  <BotTag seat={m.seat} />
                </strong>
              </p>
              <span className={"state" + (m.holding ? " ok" : "")}>
                {!players[m.seat - 1]?.online ? "Offline" : m.holding ? "hält ✓" : "…"}
              </span>
            </li>
          ))}
        </ol>
        <div className="progress" style={{ "--p": game.hold } as CSSProperties}>
          <span />
        </div>
      </>
    );
  else
    panel = (
      <>
        <h2>
          Entschärfungsregeln
          <span>
            Zünder {game.stage} / {stageCount}
          </span>
        </h2>
        <ol
          className={
            "rule-list" + (team.length > 5 ? " many" : team.length < 5 ? " few" : "")
          }
        >
          {game.rules?.map(({ seat, rule }) => {
            const m = team.find((t) => t.seat === seat)!;
            const offline = !m.online;
            const badge = isBot(seat) && game.open?.find((o) => o.seat === seat)?.badge;
            return (
              <li key={seat} style={hue(seat)} className={m.solved || m.bypassed ? "done" : ""}>
                <Avatar id={players[seat - 1]?.character ?? 0} seat={seat} />
                <p>
                  <strong>
                    {m.name}
                    <BotTag seat={seat} /> · {moduleNames[rule.module]}
                    {badge && <BadgeChip badge={badge} />}
                  </strong>
                  {ruleText(rule, name)}
                </p>
                <span className={"state" + (m.solved ? " ok" : m.bypassed || offline ? " off" : "")}>
                  {m.solved ? "✓" : m.bypassed ? "überbrückt" : offline ? "Offline" : "…"}
                </span>
              </li>
            );
          })}
        </ol>
        {!!cards.length && (
          <div className="open-badges">
            {cards.map((o) => (
              <BadgeCard
                key={o.seat}
                badge={o.badge}
                title={
                  "Plakette von " +
                  name(o.seat) +
                  (team.find((m) => m.seat === o.seat)?.online ? "" : " · offline")
                }
              />
            ))}
          </div>
        )}
        <p className="tip">
          {game.hard && game.stage > 1
            ? "„vom Herz“ = Plakette mit Herz, „von der 5“ = Plakette mit der 5. Ruft laut!"
            : "Lest eure Zeile vor und fragt nach den Plaketten auf den Handys!"}
        </p>
      </>
    );
  const pips = (
    <div className="pips" aria-label={"Zünder " + game.stage + " von " + stageCount}>
      {Array.from({ length: stageCount }, (_, i) => (
        <span
          key={i}
          className={
            i + 1 < game.stage || (i + 1 === game.stage && (phase === "cleared" || game.outcome === "defused" || phase === "finale"))
              ? "done"
              : i + 1 === game.stage
                ? "now"
                : ""
          }
        />
      ))}
    </div>
  );
  const display = (
    <div className="display">
      <Digits
        text={String(Math.min(99, game.seconds)).padStart(2, "0")}
        label={game.seconds + " Sekunden"}
      />
      <Lamps strikes={game.strikes} />
    </div>
  );
  const three = mode === "ready";
  return (
    <div className={"bomb-tv " + phase + " " + (game.outcome ?? "") + effect + (three ? " three" : "")}>
      <canvas ref={canvas} className="bunker" hidden={!three} aria-hidden="true" />
      {three ? (
        <section className="device hud">
          <div className="hud-top">
            {pips}
            {display}
            <h1 aria-live="polite">{headline(game)}</h1>
          </div>
          <div className="stage-area" ref={area} />
          <div className="plates" aria-hidden="true">
            {team.map((m, i) => (
              <div
                key={m.seat}
                ref={(el) => {
                  if (el) plates.current.set(m.seat, el);
                  else plates.current.delete(m.seat);
                }}
                className={"plate" + (m.solved ? " ok" : m.bypassed || !m.online ? " off" : "")}
                style={{ "--hue": colors[i % colors.length] } as CSSProperties}
              >
                <Avatar id={players[m.seat - 1]?.character ?? 0} seat={m.seat} />
                <span>{m.name}</span>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="device">
          {pips}
          <Device game={game} />
          {display}
          <h1 aria-live="polite">{headline(game)}</h1>
        </section>
      )}
      <section className="rules">{panel}</section>
      {phase === "finished" && <Confetti />}
    </div>
  );
}
