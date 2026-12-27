import { useEffect, useRef, useState, type CSSProperties } from "react";
import { countMs, outTexts, roundOptions, sides, tempos, type FlagsAction, type FlagsTvView } from "../../shared/flags.ts";
import { gameCatalog } from "../../shared/gameCatalog.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { Encore, hue, Setup } from "../show/parts.tsx";
import { FlagArt, sideTexts } from "./FlagArt.tsx";
import { Stage } from "./Stage.tsx";

export const title = gameCatalog.find((g) => g.kind === "flags")!.title;
const listed = new Intl.ListFormat("de", { type: "conjunction" });

const nameOf = (game: FlagsTvView, seat: number) => game.seats.find((s) => s.seat === seat)?.name ?? "";
function won(game: FlagsTvView, seats: number[], what: string) {
  const names = seats.map((s) => nameOf(game, s));
  return names.length === 1 ? `${names[0]} gewinnt${what}!` : `${listed.format(names)} teilen sich ${what ? "die Runde" : "den Sieg"}!`;
}

// Restzeit des laufenden Abschnitts. Der Server schickt sie nur bei Änderungen, dazwischen läuft sie hier weiter.
function useLeft(game: FlagsTvView, online: boolean) {
  const at = useRef({ game, time: performance.now() });
  if (at.current.game !== game) at.current = { game, time: performance.now() };
  const running = game.phase === "countdown" && online && !game.paused;
  const [, draw] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => draw((n) => n + 1), 50);
    return () => clearInterval(id);
  }, [running]);
  return Math.max(0, (game.clock?.left ?? 0) - (running ? performance.now() - at.current.time : 0));
}

// Eine Zeile unter dem Ansager.
function useNews(game: FlagsTvView) {
  const { phase, beat, tempo, sudden, winners } = game;
  // Tempo des letzten offenen Takts: Steigt es danach, kündigt die Zeile die neue Stufe an.
  const played = useRef(tempo);
  if (beat?.open || phase !== "play") played.current = tempo;
  if (game.paused === "players") return "Warten auf Mitspieler …";
  if (winners && phase !== "countdown") return won(game, winners, " die Runde");
  if (sudden) return "Stechen! Der Langsamste fliegt.";
  if (phase === "countdown") return "Macht euch bereit!";
  if (tempo > played.current) return "Schneller!";
  return beat?.open ? "" : "Welche Flagge kommt?";
}

// Rangliste: bei einer Runde nach dem Ausscheiden, sonst nach Punkten.
function Order({ game }: { game: FlagsTvView }) {
  const single = game.rounds === 1;
  const place = (s: FlagsTvView["seats"][number]) =>
    single ? (s.place ?? game.seats.length) : 1 + game.seats.filter((o) => o.points > s.points).length;
  return (
    <ol className="show-ranks fl-order" aria-label="Rangliste">
      {[...game.seats]
        .sort((a, b) => place(a) - place(b) || a.seat - b.seat)
        .map((s) => (
          <li key={s.seat} className={(game.champions ?? game.winners)?.includes(s.seat) ? "first" : ""} style={hue(s.seat)}>
            <span className="show-place">{place(s)}.</span>
            <Avatar id={s.character} seat={s.seat} />
            <span className="show-name">{s.name}</span>
            <BotTag seat={s.seat} />
            {single ? (
              <small>{s.out ? outTexts[s.out] : "Übrig geblieben"}</small>
            ) : (
              <>
                {!!s.gain && game.phase === "roundEnd" && <small>+{s.gain}</small>}
                <strong>{s.points}</strong>
              </>
            )}
          </li>
        ))}
    </ol>
  );
}

// Schnipsel über der Siegerehrung. Bei weniger Bewegung bleiben sie weg (CSS).
function Confetti() {
  return (
    <div className="fl-confetti" aria-hidden="true">
      {Array.from({ length: 42 }, (_, i) => (
        <span
          key={i}
          style={
            {
              ...hue(1 + (i % 8)),
              left: `${(i * 61.8) % 100}%`,
              "--late": `${-((i * 1.37) % 7)}s`,
              "--long": `${5 + ((i * 0.77) % 4)}s`,
              "--sway": `${((i * 29) % 13) - 6}vh`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function Final({
  game,
  players,
  online,
  again,
  lobby,
}: {
  game: FlagsTvView;
  players: Player[];
  online: boolean;
  again: () => void;
  lobby: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  // Eingabe oder Leertaste genügt für die nächste Partie.
  useEffect(() => root.current?.querySelector<HTMLButtonElement>(".show-go")?.focus({ preventScroll: true }), []);
  const champions = game.champions ?? [];
  return (
    <div ref={root} className="fl-final">
      <Confetti />
      <h1>{won(game, champions, "")}</h1>
      <div className="fl-champions" data-many={champions.length > 2 || undefined}>
        <FlagArt side="left" />
        {champions.map((seat, i) => (
          <span key={seat} style={{ ...hue(seat), "--i": i } as CSSProperties}>
            <Avatar id={game.seats.find((s) => s.seat === seat)?.character ?? 0} seat={seat} />
          </span>
        ))}
        <FlagArt side="right" />
      </div>
      <Order game={game} />
      <Encore label="Revanche" players={players} online={online} again={again} lobby={lobby} />
    </div>
  );
}

export function FlagsScreen({
  game,
  players,
  online,
  send,
  back,
  again,
  lobby,
}: {
  game: FlagsTvView;
  players: Player[];
  online: boolean;
  send: (action: FlagsAction) => void;
  back: () => void;
  again: () => void;
  lobby: () => void;
}) {
  const { phase, rounds, round, tempo } = game;
  const left = useLeft(game, online);
  const news = useNews(game);

  if (phase === "setup")
    return (
      <Setup
        title={title}
        tagline="Heb dieselbe Flagge wie der Ansager. Aber fall nicht auf ihn herein!"
        players={players}
        online={online}
        back={back}
        begin={() => send({ type: "begin" })}
      >
        <div className="show-group" role="group" aria-label="Runden">
          <h2>Runden</h2>
          {roundOptions.map((n) => (
            <button
              key={n}
              className="show-chip"
              aria-pressed={rounds === n}
              disabled={!online}
              onClick={() => send({ type: "setup", rounds: n })}
            >
              {n}
            </button>
          ))}
        </div>
      </Setup>
    );

  if (phase === "finished") return <Final game={game} players={players} online={online} again={again} lobby={lobby} />;

  return (
    <>
      <Stage key={round} game={game} online={online} />
      <div className="fl-bar">
        <span>{rounds > 1 ? `Runde ${round}/${rounds}` : ""}</span>
        <span className="fl-tempo" role="img" aria-label={`Tempo ${tempo} von ${tempos.length}`}>
          Tempo
          {tempos.map((_, i) => (
            <span key={i} data-on={i < tempo || undefined} style={{ "--i": i } as CSSProperties} />
          ))}
        </span>
      </div>
      <p className="fl-news" role="status" data-hot={game.sudden}>
        {news && <span key={news}>{news}</span>}
      </p>
      {phase === "countdown" &&
        (left > countMs ? (
          <div className="fl-card">
            <h2>{title}</h2>
            <div className="fl-rule">
              {sides.map((side) => (
                <div key={side}>
                  <FlagArt side={side} />
                  <strong>{sideTexts[side].side}</strong>
                </div>
              ))}
              <div>
                <span>
                  {sides.map((side) => (
                    <FlagArt key={side} side={side} />
                  ))}
                </span>
                <strong>NICHT DRÜCKEN</strong>
              </div>
            </div>
            <p>Zieht der Ansager eine Flagge zurück, gilt sie nicht. Falsch oder zu langsam: raus!</p>
          </div>
        ) : (
          <div key={Math.ceil(left / 1000)} className="fl-count">
            {Math.max(1, Math.ceil(left / 1000))}
          </div>
        ))}
      {phase === "roundEnd" && (
        <div className="fl-card">
          <h2>{won(game, game.winners ?? [], " die Runde")}</h2>
          <Order game={game} />
        </div>
      )}
    </>
  );
}
