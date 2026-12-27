import { BotTag } from "../BotTag.tsx";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { Player } from "../../shared/protocol.ts";
import { factor, type ScaleAction, type ScalePair, type ScaleView, type ScaleWindow } from "../../shared/scale.ts";
import { objectOf } from "../../shared/scaleCatalog.ts";
import { Avatar } from "../Character.tsx";
import { Plaque } from "./Plaque.tsx";
import { PadStage, Portrait } from "./Stage.tsx";
import { deviation, deviationText, kindLabel, lengthText, placeOf, ranking, seatColor, title, useClock } from "./util.ts";

const nudge = 0.005;
const holdMs = 400; // ab dann wiederholt ein gehaltener Knopf
const repeatMs = 80;
const draftMs = 300;

export function ScalePad({
  game,
  player,
  online,
  send,
}: {
  game: ScaleView;
  player: Player;
  online: boolean;
  send: (action: ScaleAction) => void;
}) {
  const { me, pair, phase } = game;
  const seat = game.seats.find((s) => s.seat === player.seat);
  const spectator = me?.spectator ?? !seat;
  const active = !!me?.window && phase === "guess" && !!pair;
  const banner = phase !== "finished" && kindLabel(game);
  return (
    <div className="sg-hand" style={{ "--hue": seatColor(player.seat) } as CSSProperties}>
      <div className="sg-bar">
        <Avatar id={player.character} seat={player.seat} />
        <span className="sg-name">{player.name}</span>
        {phase !== "setup" && phase !== "finished" && game.rounds > 1 && (
          <span>
            Runde {game.round}/{game.rounds}
          </span>
        )}
      </div>
      {banner && (
        <div className="sg-kind" data-kind={game.kind}>
          {banner}
        </div>
      )}
      {active ? (
        <Guess
          key={game.step}
          game={game}
          pair={pair}
          range={me.window!}
          initial={me.draft ?? me.start ?? 0.5}
          touched={me.draft !== undefined}
          enabled={online && !game.paused}
          send={send}
        />
      ) : spectator && phase !== "setup" ? (
        <Watch game={game} />
      ) : (
        <Wait game={game} player={player} />
      )}
      {game.paused && (
        <div className="sg-pause" role="status">
          {game.paused === "tv" ? "Pause – der Fernseher fehlt" : "Pause"}
        </div>
      )}
    </div>
  );
}

function Guess({
  game,
  pair,
  range,
  initial,
  touched,
  enabled,
  send,
}: {
  game: ScaleView;
  pair: ScalePair;
  range: ScaleWindow;
  initial: number;
  touched: boolean;
  enabled: boolean;
  send: (action: ScaleAction) => void;
}) {
  const position = useRef(initial);
  const redraw = useRef<() => void>(() => {});
  const [moved, setMoved] = useState(touched);
  const clock = useClock(game);
  const over = !clock?.left;
  // Immer die aktuelle Sendefunktion, auch aus verzögerten Entwürfen heraus.
  const latest = useRef(send);
  latest.current = send;
  const ready = useRef(enabled);
  ready.current = enabled;
  const pending = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dirty = useRef(false);

  const flush = useCallback(() => {
    clearTimeout(pending.current);
    if (!dirty.current || !ready.current) return;
    dirty.current = false;
    latest.current({ type: "draft", s: position.current });
  }, []);
  // Kurzes Zucken bei jeder Verdopplung, wo der Browser es kann.
  const doubling = (s: number) => Math.floor(Math.log2(factor(s, range)));
  const change = useCallback((s: number) => {
    if (doubling(s) !== doubling(position.current)) navigator.vibrate?.(8);
    position.current = s;
    dirty.current = true;
    setMoved(true);
    redraw.current();
  }, [range.fMin, range.fMax]);
  const settle = useCallback(() => {
    clearTimeout(pending.current);
    pending.current = setTimeout(flush, draftMs);
  }, [flush]);
  useEffect(() => () => clearTimeout(pending.current), []);
  // Wer beim Ablauf noch zieht, gibt den Stand genau dieses Moments ab. Nach Funkloch oder Pause geht der Stand
  // noch einmal raus: Was kurz vor dem Abriss gesendet wurde, kam vielleicht nie an.
  useEffect(() => {
    if (enabled) flush();
    else if (moved) dirty.current = true;
  }, [over, enabled, flush]);

  const lock = () => {
    clearTimeout(pending.current);
    dirty.current = false;
    if (navigator.vibrate) navigator.vibrate(30);
    send({ type: "lock", s: position.current });
  };
  return (
    <div className="sg-guess">
      <div className="sg-view">
        <PadStage pair={pair} range={range} position={position} redraw={redraw} />
        <strong className="sg-clock" data-low={(clock?.seconds ?? 0) <= 5 || undefined} role="timer">
          {clock?.seconds ?? 0}
        </strong>
      </div>
      <div className="sg-names">
        <span>{objectOf(pair.ref).name}</span>
        <strong>{objectOf(pair.target).name}</strong>
      </div>
      <Slider position={position} disabled={!enabled || over} change={change} settle={settle} label={objectOf(pair.target).name} />
      <button className="sg-go" disabled={!enabled || over || !moved} onClick={lock}>
        {moved ? "Einloggen" : "Erst ziehen"}
      </button>
    </div>
  );
}

const clamp = (s: number) => Math.max(0, Math.min(1, s));

// Eigener Regler: Gezogen wird relativ, der Griff springt also nie zum Finger. Quer liegt er senkrecht, oben ist größer.
function Slider({
  position,
  disabled,
  change,
  settle,
  label,
}: {
  position: { current: number };
  disabled: boolean;
  change: (s: number) => void;
  settle: () => void;
  label: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined);
  const drag = useRef<{ id: number; at: number; from: number; length: number; upright: boolean }>(undefined);
  const show = useCallback(() => {
    const element = track.current;
    if (!element) return;
    const percent = Math.round(position.current * 100);
    element.style.setProperty("--s", String(position.current));
    element.setAttribute("aria-valuenow", String(percent));
    element.setAttribute("aria-valuetext", percent + " Prozent des Reglers");
  }, [position]);
  useLayoutEffect(show, [show]);
  const bump = (by: number) => {
    change(clamp(position.current + by));
    show();
  };
  const release = () => {
    if (hold.current === undefined) return;
    clearTimeout(hold.current);
    hold.current = undefined;
    settle();
  };
  useEffect(() => {
    if (!disabled) return;
    drag.current = undefined;
    release();
  }, [disabled]);
  useEffect(() => () => clearTimeout(hold.current), []);

  // Feintuning: ein Schritt beim Drücken, gehalten wiederholt. `detail === 0` ist die Tastatur.
  const step = (by: number, sign: string, name: string) => {
    const press = (e: PointerEvent<HTMLButtonElement>) => {
      if (disabled || e.button !== 0 || hold.current !== undefined) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      bump(by);
      const repeat = (delay: number) => {
        hold.current = setTimeout(() => {
          bump(by);
          repeat(repeatMs);
        }, delay);
      };
      repeat(holdMs);
    };
    return (
      <button
        className="sg-step"
        aria-label={name}
        disabled={disabled}
        onPointerDown={press}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onClick={(e) => {
          if (e.detail !== 0) return;
          bump(by);
          settle();
        }}
      >
        {sign}
      </button>
    );
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || drag.current) return;
    const { width, height } = e.currentTarget.getBoundingClientRect();
    const upright = height > width;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      id: e.pointerId,
      at: upright ? e.clientY : e.clientX,
      from: position.current,
      length: Math.max(1, Math.max(width, height) - Math.min(width, height)),
      upright,
    };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const way = d.upright ? d.at - e.clientY : e.clientX - d.at;
    if (!way && position.current === d.from) return;
    change(clamp(d.from + way / d.length));
    show();
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = undefined;
    settle();
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowUp: nudge, ArrowRight: nudge, ArrowDown: -nudge, ArrowLeft: -nudge, PageUp: 0.05, PageDown: -0.05 }[e.key];
    if (!by || disabled) return;
    e.preventDefault();
    bump(by);
    settle();
  };
  return (
    <div className="sg-control">
      {step(-nudge, "−", "Etwas kleiner")}
      <div
        ref={track}
        className="sg-slider"
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={"Größe: " + label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position.current * 100)}
        aria-disabled={disabled}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
      >
        <span className="sg-knob" />
      </div>
      {step(nudge, "+", "Etwas größer")}
    </div>
  );
}

// Alles außer dem Tippen selbst. Nach dem Einloggen bleibt die Bühne weg, damit niemand abguckt.
// Zwei Blöcke je Ansicht: hochkant untereinander, quer nebeneinander.
function Wait({ game, player }: { game: ScaleView; player: Player }) {
  const { phase, pair, reveal } = game;
  const names = pair && `${objectOf(pair.ref).name} und ${objectOf(pair.target).name}`;
  const seat = game.seats.find((s) => s.seat === player.seat);
  const solo = game.seats.length === 1;
  if (phase === "setup")
    return (
      <div className="sg-wait" role="status">
        <div className="sg-part">
          <h1>{title}</h1>
          <p>Zieh das zweite Objekt so groß, wie es neben dem ersten wirklich wäre.</p>
          <p>Gleich geht es am Fernseher los.</p>
        </div>
      </div>
    );
  if (phase === "finished") {
    const own = (game.awards ?? []).filter((a) => a.seat === player.seat);
    return (
      <div className="sg-wait" role="status">
        <div className="sg-part">
          <h1>{!seat ? "Die Partie ist vorbei" : solo ? "Geschafft!" : `Platz ${placeOf(game, seat.points)}`}</h1>
          {seat && <strong className="sg-big">{seat.points} Punkte</strong>}
          {solo && game.average !== undefined && (
            <p>Mittlere Abweichung: {game.average.toLocaleString("de-DE")} %</p>
          )}
          <p>Die Revanche startet am Fernseher.</p>
        </div>
        {own.length > 0 && (
          <ul className="sg-part" aria-label="Deine Auszeichnungen">
            {own.map((award) => (
              <Plaque key={award.kind} game={game} award={award} />
            ))}
          </ul>
        )}
      </div>
    );
  }
  if (phase === "guess") {
    const waiting = game.seats.filter((s) => s.online && !s.locked).length;
    return (
      <div className="sg-wait" role="status">
        <div className="sg-part">
          <h1>Eingeloggt</h1>
          <p>{waiting ? `Warte auf ${waiting === 1 ? "eine Person" : waiting + " Personen"}` : "Gleich kommt die Auflösung."}</p>
        </div>
      </div>
    );
  }
  if (phase === "reveal" && reveal && pair) {
    const tip = reveal.tips.find((t) => t.seat === player.seat);
    return (
      <div className="sg-wait" role="status">
        <div className="sg-part sg-result">
          <h1>{tip ? deviationText(tip.factor, reveal.ratio) : "Kein Tipp"}</h1>
          {tip?.bullseye && deviation(tip.factor, reveal.ratio) > 0 && <strong className="sg-stamp">Punktlandung!</strong>}
          <strong className="sg-big">+{tip?.points ?? 0}</strong>
          {tip?.bonus && <p>Knappster Tipp der Runde, 100 Punkte sind schon dabei.</p>}
        </div>
        <div className="sg-part">
          <p>
            {objectOf(pair.ref).name}: {lengthText(reveal.refMm, reveal.refApprox)}
            <br />
            {objectOf(pair.target).name}: {lengthText(reveal.targetMm, reveal.targetApprox)}
          </p>
          {seat && !solo && (
            <p>
              Platz {placeOf(game, seat.points)} mit {seat.points} Punkten
            </p>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="sg-wait" role="status">
      <div className="sg-part">
        <h1>{phase === "reveal" ? "Schau auf den Fernseher" : names}</h1>
        {phase === "intro" && <p>Gleich darfst du ziehen.</p>}
      </div>
    </div>
  );
}

// Zuschauer (Nachzügler): beide Objekte, wer schon eingeloggt ist, und nach dem Einrasten Ergebnis und Rangliste.
// Nie eine Bühne oder ein Regler, sonst könnten Mitspielende abgucken.
function Watch({ game }: { game: ScaleView }) {
  const { phase, pair, reveal } = game;
  const done = phase === "finished";
  const solved = phase === "reveal" && !!reveal;
  const rows = solved || done ? ranking(game) : game.seats;
  return (
    <div className="sg-wait">
      <div className="sg-part">
        <span className="sg-role">Du schaust zu</span>
        {done && <h1>Die Partie ist vorbei</h1>}
        {phase === "reveal" && !solved && <h1>Schau auf den Fernseher</h1>}
        {pair && (
          <div className="sg-duo">
            {[pair.ref, pair.target].map((id, i) => (
              <figure key={id}>
                <Portrait id={id} />
                <figcaption>{objectOf(id).name}</figcaption>
                {solved && (
                  <strong>
                    {i
                      ? lengthText(reveal.targetMm, reveal.targetApprox)
                      : lengthText(reveal.refMm, reveal.refApprox)}
                  </strong>
                )}
              </figure>
            ))}
          </div>
        )}
      </div>
      <div className="sg-part" role="status">
        <ul className="sg-list" aria-label={solved || done ? "Rangliste" : "Mitspieler"}>
          {rows.map((s) => {
            const tip = solved ? reveal.tips.find((t) => t.seat === s.seat) : undefined;
            return (
              <li key={s.seat} style={{ "--hue": seatColor(s.seat) } as CSSProperties}>
                {(solved || done) && <span>{placeOf(game, s.points)}.</span>}
                <span className="sg-name">{s.name}</span>
                <BotTag seat={s.seat} />
                {solved && <span>{tip ? deviationText(tip.factor, reveal.ratio) : "kein Tipp"}</span>}
                <strong>
                  {solved || done ? s.points : !s.online ? "offline" : phase === "guess" ? (s.locked ? "✓" : "…") : s.points}
                </strong>
              </li>
            );
          })}
        </ul>
        <p className="sg-note">Du bist bei der nächsten Partie dabei.</p>
      </div>
    </div>
  );
}
