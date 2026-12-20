import { useEffect, useState, type ReactNode } from "react";
import {
  capital,
  cleanText,
  maxInsider,
  maxText,
  reactionMs,
  reactions,
  type CahAction,
  type CahAuthor,
  type CahView,
} from "../../shared/cah.ts";
import { Sentence } from "./Card.tsx";
import { reactionLabel } from "./Reactions.ts";

type Send = (action: CahAction) => void;
type Part = { game: CahView; ready: boolean; send: Send };
type Entry = { card: string } | { blank: string };

const time = (seconds: number) => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");

export function CahPad({
  game,
  seat,
  online,
  send,
}: {
  game: CahView;
  seat: number;
  online: boolean;
  send: Send;
}) {
  const own = game.seats.find((p) => p.seat === seat);
  if (!game.me || !own)
    return <Wait title="Kein Anstand" text="Du bist bei der nächsten Partie dabei." />;
  if (game.paused) return <Wait title="Pause" text="Der Fernseher ist getrennt." />;

  const part = { game, send, ready: online };
  const vote = game.mode === "vote";
  const czar = game.seats.find((p) => p.seat === game.czar)?.name ?? "Der Zar";
  const judge = !vote && seat === game.czar;
  const points = "Du hast " + own.points + (own.points === 1 ? " Punkt." : " Punkte.");
  const react = <Reactions ready={online} send={send} />;
  const clock = game.clock && (
    <div className={"cah-clock" + (game.clock.left <= 10 ? " low" : "")} role="timer">
      {time(game.clock.left)}
    </div>
  );

  const screen = () => {
    switch (game.phase) {
      case "setup":
        return game.setup?.insider ? (
          <Insider game={game} ready={online} send={send} />
        ) : (
          <Wait title="Kein Anstand" text="Gleich geht’s los. Gute Erziehung bitte ablegen." />
        );
      case "select":
        if (judge)
          return (
            <Wait title="Du bist der Zar" text="Die anderen suchen gerade ihre schlimmste Karte.">
              <Prompt game={game} />
            </Wait>
          );
        if (game.me!.submitted)
          return (
            <Wait title="Liegt auf dem Tisch" text="Jetzt gibt es kein Zurück.">
              <Prompt game={game} answers={game.me!.submitted} />
            </Wait>
          );
        return <Choose key={game.round} {...part} />;
      case "reveal":
        if (judge) return <Reveal {...part} />;
        return (
          <Wait
            title="Augen auf den Fernseher"
            text={vote ? "Der Host blättert auf." : czar + " liest vor."}
          >
            {react}
          </Wait>
        );
      case "judge":
        if (judge) return <Judge key={game.round} {...part} />;
        if (vote && !game.me!.voted) return <Vote key={game.round} {...part} />;
        return (
          <Wait
            title={vote ? "Stimme abgegeben" : "Das Urteil fällt"}
            text={vote ? "Warten auf die anderen." : czar + " entscheidet."}
          >
            {react}
          </Wait>
        );
      case "result": {
        const winners = game.submissions.filter((s) => s.id && game.winners?.includes(s.id));
        const names = winners.map((s) => name(game, s.author) ?? "");
        const mine = winners.some((s) => s.author === seat);
        const title = mine
          ? "Du bist furchtbar. Punkt!"
          : names.length
            ? names.join(" und ") + " punktet"
            : "Kein Punkt";
        const mock = winners.some((s) => s.author === "rando")
          ? "Rando hat nicht mal gelesen, was er spielt."
          : "";
        return (
          <Wait title={title} text={game.waiting ? "Warten auf Mitspieler …" : mock || points}>
            {react}
            {judge && !game.waiting && (
              <button className="cah-go" disabled={!online} onClick={() => send({ type: "next" })}>
                Weiter
              </button>
            )}
          </Wait>
        );
      }
      case "finished":
        return (
          <Wait
            title={game.champions?.includes(seat) ? "Gewonnen. Schäm dich." : "Verloren, aber mit Würde"}
            text={game.champions?.includes("rando") ? "Rando hat gewonnen. Denk darüber nach." : points}
          />
        );
    }
  };
  return (
    <>
      {clock}
      {screen()}
    </>
  );
}

const name = (game: CahView, author?: CahAuthor) =>
  author === "rando" ? "Rando" : game.seats.find((p) => p.seat === author)?.name;

function Wait({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="cah-wait">
      <div role="status">
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
      {children}
    </div>
  );
}

function Prompt({ game, answers }: { game: CahView; answers?: readonly string[] }) {
  return (
    <div className="cah-prompt" aria-live="polite">
      <Sentence black={game.black!.text} answers={answers} />
    </div>
  );
}

// Drei Reaktionen, danach kurze Pause (der Server erzwingt dieselben zwei Sekunden).
function Reactions({ ready, send }: { ready: boolean; send: Send }) {
  const [cool, setCool] = useState(false);
  useEffect(() => {
    if (!cool) return;
    const timer = setTimeout(() => setCool(false), reactionMs);
    return () => clearTimeout(timer);
  }, [cool]);
  return (
    <div className={"cah-reacts" + (cool ? " cool" : "")} role="group" aria-label="Reaktionen">
      {reactions.map((kind) => (
        <button
          key={kind}
          className="cah-react"
          disabled={!ready || cool}
          onClick={() => {
            send({ type: "react", kind });
            setCool(true);
          }}
        >
          {reactionLabel[kind]}
        </button>
      ))}
    </div>
  );
}

// Setup mit Insider-Karten: bis zu drei eigene weiße Karten anonym in den Stapel werfen.
function Insider({ game, ready, send }: Part) {
  const saved = game.me!.insider ?? [];
  const [draft, setDraft] = useState(() => Array.from({ length: maxInsider }, (_, i) => saved[i] ?? ""));
  const parsed = draft.map((text) => (text.trim() ? cleanText(text) : ""));
  const invalid = parsed.some((text) => text === undefined);
  const texts = parsed.filter((text): text is string => !!text);
  const same = JSON.stringify(texts) === JSON.stringify(saved);
  return (
    <div className="cah-wait">
      <div role="status">
        <h1>Insider-Karten</h1>
        <p>Wirf bis zu drei eigene Antworten ein. Niemand erfährt, von wem sie sind.</p>
      </div>
      <div className="cah-insider">
        {draft.map((text, i) => (
          <label key={i}>
            <input
              className="cah-field"
              value={text}
              maxLength={maxText * 2}
              placeholder={"Karte " + (i + 1) + " (ohne Satzzeichen am Ende)"}
              aria-invalid={parsed[i] === undefined}
              onChange={(e) => setDraft(draft.map((t, j) => (j === i ? e.target.value : t)))}
            />
            <span className={"cah-count" + (parsed[i] === undefined ? " bad" : "")}>
              {[...text.trim()].length}/{maxText}
            </span>
          </label>
        ))}
      </div>
      <button
        className="cah-go"
        disabled={!ready || invalid || same}
        onClick={() => send({ type: "insider", texts })}
      >
        {same ? (texts.length ? "Eingeworfen ✓" : "Nichts eingeworfen") : "Einwerfen"}
      </button>
    </div>
  );
}

function Choose({ game, ready, send }: Part) {
  const [chosen, choose] = useState<Entry[]>([]);
  const [editing, edit] = useState(false);
  const [draft, setDraft] = useState("");
  const [asking, ask] = useState(false);
  const { pick } = game.black!;
  const { hand, blanks, mulligan } = game.me!;
  // Karten, die nach einem Hand-Reset nicht mehr da sind, fallen heraus.
  const entries = chosen.filter((e) => "blank" in e || hand.some((c) => c.id === e.card));
  const missing = pick - entries.length;
  const joker = entries.find((e): e is { blank: string } => "blank" in e);
  const cleaned = cleanText(draft);
  // Erneutes Antippen nimmt zurück; ist alles belegt, ersetzt die neue Karte die letzte.
  const toggle = (id: string) =>
    choose(
      entries.some((e) => "card" in e && e.card === id)
        ? entries.filter((e) => !("card" in e && e.card === id))
        : [...entries.slice(0, pick - 1), { card: id }],
    );
  const place = () => {
    if (cleaned === undefined) return;
    const rest = entries.filter((e) => !("blank" in e));
    choose([...rest.slice(0, pick - 1), { blank: cleaned }]);
    setDraft("");
    edit(false);
  };
  const texts = entries.map((e) => ("blank" in e ? e.blank : (hand.find((c) => c.id === e.card)?.text ?? "")));
  const numbered = (index: number) => (
    <span className="cah-num">{pick === 2 ? index + 1 : "✓"}</span>
  );
  return (
    <div className="cah-choose">
      <Prompt game={game} answers={texts} />
      <div className="cah-hand">
        {joker && (
          <button
            className="cah-option cah-joker"
            aria-pressed="true"
            disabled={!ready}
            onClick={() => choose(entries.filter((e) => !("blank" in e)))}
          >
            <span>{joker.blank}</span>
            {numbered(entries.indexOf(joker))}
          </button>
        )}
        {hand.map((card) => {
          const index = entries.findIndex((e) => "card" in e && e.card === card.id);
          return (
            <button
              key={card.id}
              className="cah-option"
              aria-pressed={index >= 0}
              disabled={!ready}
              onClick={() => toggle(card.id)}
            >
              <span>{capital(card.text)}</span>
              {index >= 0 && numbered(index)}
            </button>
          );
        })}
      </div>
      {blanks > 0 &&
        (editing ? (
          <div className="cah-tool">
            <input
              className="cah-field"
              autoFocus
              value={draft}
              maxLength={maxText * 2}
              placeholder="Deine eigene Antwort"
              aria-label="Blanko-Joker"
              onChange={(e) => setDraft(e.target.value)}
            />
            <span className={"cah-count" + (draft.trim() && cleaned === undefined ? " bad" : "")}>
              {[...draft.trim()].length}/{maxText}
            </span>
            <div className="cah-pair-buttons">
              <button className="cah-quiet" onClick={() => edit(false)}>
                Abbrechen
              </button>
              <button className="cah-go" disabled={!ready || cleaned === undefined} onClick={place}>
                Einsetzen
              </button>
            </div>
          </div>
        ) : (
          <button className="cah-quiet cah-tool-button" disabled={!ready} onClick={() => edit(true)}>
            Blanko-Joker (noch {blanks})
          </button>
        ))}
      {mulligan &&
        (asking ? (
          <div className="cah-tool">
            <p>Alle Karten auf der Hand gegen neue tauschen? Das geht nur einmal.</p>
            <div className="cah-pair-buttons">
              <button className="cah-quiet" onClick={() => ask(false)}>
                Behalten
              </button>
              <button
                className="cah-go"
                disabled={!ready}
                onClick={() => {
                  ask(false);
                  choose([]);
                  send({ type: "mulligan" });
                }}
              >
                Tauschen
              </button>
            </div>
          </div>
        ) : (
          <button className="cah-quiet cah-tool-button" disabled={!ready} onClick={() => ask(true)}>
            Hand neu ziehen (1×)
          </button>
        ))}
      <button
        className="cah-go"
        disabled={!ready || missing > 0}
        onClick={() =>
          send({
            type: "submit",
            cards: entries.map((e) => ("blank" in e ? { blank: e.blank } : { card: e.card })),
          })
        }
      >
        {missing === 0 ? "Abschicken" : missing === 1 ? "Noch eine Karte" : "Zwei Karten wählen"}
      </button>
    </div>
  );
}

function Reveal({ game, ready, send }: Part) {
  const opened = game.submissions.filter((s) => s.texts);
  return (
    <div className="cah-choose">
      <p className="cah-hint">
        {opened.length
          ? "Vorlesen: Karte " + opened.length + " von " + game.submissions.length
          : "Lies erst die schwarze Karte vor"}
      </p>
      <div className="cah-read">
        <Prompt game={game} answers={opened.at(-1)?.texts} />
      </div>
      <button className="cah-go" disabled={!ready} onClick={() => send({ type: "reveal" })}>
        Nächste Karte aufdecken
      </button>
    </div>
  );
}

function Judge({ game, ready, send }: Part) {
  const [chosen, choose] = useState<string>();
  return (
    <div className="cah-choose">
      <Prompt game={game} answers={game.submissions.find((s) => s.id === chosen)?.texts} />
      <div className="cah-hand">
        {game.submissions.map((s, i) => (
          <button
            key={s.id}
            className="cah-option"
            aria-pressed={chosen === s.id}
            disabled={!ready}
            onClick={() => choose(s.id)}
          >
            <span className="cah-num">{i + 1}</span>
            <span>{s.texts?.map(capital).join(" / ")}</span>
          </button>
        ))}
      </div>
      <button
        className="cah-go"
        disabled={!ready || !chosen}
        onClick={() => chosen && send({ type: "pick", submission: chosen })}
      >
        {chosen ? "Zum Sieger küren" : "Sieger wählen"}
      </button>
    </div>
  );
}

// Demokratie: anonym abstimmen, die eigene Karte ist gesperrt (der Server lehnt sie ebenfalls ab).
function Vote({ game, ready, send }: Part) {
  const [chosen, choose] = useState<string>();
  const own = game.me!.own;
  return (
    <div className="cah-choose">
      <Prompt game={game} answers={game.submissions.find((s) => s.id === chosen)?.texts} />
      <div className="cah-hand">
        {game.submissions.map((s, i) => (
          <button
            key={s.id}
            className="cah-option"
            aria-pressed={chosen === s.id}
            disabled={!ready || s.id === own}
            onClick={() => choose(s.id)}
          >
            <span className="cah-num">{i + 1}</span>
            <span>{s.texts?.map(capital).join(" / ")}</span>
            {s.id === own && <span className="cah-own">deine</span>}
          </button>
        ))}
      </div>
      <button
        className="cah-go"
        disabled={!ready || !chosen}
        onClick={() => chosen && send({ type: "pick", submission: chosen })}
      >
        {chosen ? "Stimme abgeben" : "Favorit wählen"}
      </button>
    </div>
  );
}
