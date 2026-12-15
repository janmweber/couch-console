import { categories, type Category } from "../shared/protocol.ts";
import { HuntGame } from "./hunt/HuntGame.tsx";
import { Avatar, Picker } from "./Character.tsx";
import { QuizScreen, QuizPad } from "./Quiz.tsx";
import { DuelScreen, DuelPad } from "./Duel.tsx";
import { BombGame } from "./Bomb.tsx";
import { BoxingGame } from "./Boxing.tsx";
import { joinLinks } from "./joinLinks.ts";
import { unlock } from "./bomb/sound.ts";
import { unlock as unlockBoxing } from "./boxing/sound.ts";
import {
  aiNames,
  defaultOptions,
  type BoxingOptions,
} from "../shared/boxing.ts";
import { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { io, type Socket } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import type {
  Action,
  ClientEvents,
  ServerEvents,
  View,
} from "../shared/protocol.ts";
import "./style.css";
import "./studio.css";
import "./duel/duel.css";

const socket: Socket<ServerEvents, ClientEvents> = io({ autoConnect: false });
const [, route, initial = ""] = location.pathname.split("/");
const key = (path: string) => "couch:" + path;

function Sofa() {
  return (
    <svg className="sofa" viewBox="0 0 300 180" aria-hidden="true">
      <g
        stroke="currentColor"
        strokeWidth="5"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <ellipse cx="149" cy="158" rx="110" ry="9" fill="currentColor" />
        <path
          fill="#ffc94e"
          d="M37 18q3 21 21 23-18 2-21 23-3-21-21-23 18-2 21-23ZM256 30q2 15 15 17-13 2-15 17-2-15-15-17 13-2 15-17Z"
        />
        <path d="M139 31l-12-17m27 14 5-20m12 26 15-15" fill="none" />
        <path fill="currentColor" d="M64 130h22v24H64zm150 0h22v24h-22z" />
        <rect x="57" y="46" width="186" height="86" rx="32" fill="#ae94ff" />
        <path
          fill="#8969e8"
          d="M42 126V98a18 18 0 0 1 36 0v19h144V98a18 18 0 0 1 36 0v28q0 17-18 17H60q-18 0-18-17Z"
        />
        <rect x="78" y="105" width="144" height="24" rx="12" fill="#ccbaff" />
        <path d="M125 71v9m50-9v9m-33 2q8 11 16 0" fill="none" />
        <path stroke="#ff8978" strokeWidth="7" d="M108 87h8m68 0h8" />
      </g>
    </svg>
  );
}

function Host({
  view,
  available,
}: {
  available: boolean;
  view: Extract<View, { role: "host" }>;
}) {
  const picker = useRef<HTMLDialogElement>(null);
  const bombPicker = useRef<HTMLDialogElement>(null);
  const boxPicker = useRef<HTMLDialogElement>(null);
  const [boxing, setBoxing] = useState<BoxingOptions>(defaultOptions);
  const [hard, setHard] = useState(false);
  const [topics, setTopics] = useState<Category[]>([]);
  const [copy, setCopy] = useState("Link kopieren");
  const [picked, pick] = useState("");
  const links = joinLinks(view, window.location);
  const link = links.includes(picked) ? picked : links[0];
  const local = new URL(link).hostname === "localhost";
  const onlineCount = view.players.filter((p) => p.online).length;
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopy("Kopiert!");
    } catch {
      window.prompt("Link zum Kopieren", link);
    }
    setTimeout(() => setCopy("Link kopieren"), 2000);
  }
  return (
    <div className="lobby">
      <section className="invite">
        <small>Raumcode</small>
        <h1>{view.code}</h1>
        {links.length > 1 && (
          <label>
            Adresse für den Beitritt
            <select value={link} onChange={(event) => pick(event.target.value)}>
              {links.map((url) => (
                <option key={url} value={url}>
                  {new URL(url).host}
                </option>
              ))}
            </select>
          </label>
        )}
        {local ? (
          <p>
            Keine WLAN-Adresse gefunden. Verbinde den Laptop mit dem WLAN und
            prüfe PUBLIC_BASE_URL.
          </p>
        ) : (
          <>
            <QRCodeSVG
              value={link}
              size={226}
              marginSize={4}
              title="Zum Beitreten scannen"
            />
            <p>Mit dem Handy scannen</p>
            <button onClick={copyLink}>{copy}</button>
            <div className="url">{link}</div>
          </>
        )}
      </section>
      <section className="list">
        <h2>
          Deine Runde <span>{view.players.length} / 8</span>
        </h2>
        {!view.players.length && (
          <div className="empty">
            <Sofa />
            <h3>Noch ist die Couch frei</h3>
            <p>Scanne den QR-Code für den ersten Platz.</p>
          </div>
        )}
        <ol aria-live="polite">
          {view.players.map((p) => (
            <li key={p.seat}>
              <Avatar id={p.character} />
              <strong>{p.name}</strong>
              <em className={p.online ? "on" : ""}>
                {p.online ? "Online" : "Offline"}
              </em>
            </li>
          ))}
        </ol>
        <dialog className="topics" ref={picker} aria-labelledby="topics-title">
          <h2 id="topics-title">Quizduell</h2>
          <p>Wähle eine oder mehrere Kategorien.</p>
          <button aria-pressed={!topics.length} onClick={() => setTopics([])}>
            Alles gemischt
          </button>
          <div>
            {categories.map((topic) => (
              <button
                key={topic}
                aria-pressed={topics.includes(topic)}
                onClick={() =>
                  setTopics(
                    topics.includes(topic)
                      ? topics.filter((t) => t !== topic)
                      : [...topics, topic],
                  )
                }
              >
                {topic}
              </button>
            ))}
          </div>
          <p>5 Fragen · je 15 Sekunden</p>
          <button
            disabled={
              !available || view.players.filter((p) => p.online).length < 2
            }
            onClick={() => socket.emit("start", null, "quiz", topics)}
          >
            Quiz starten
          </button>
          <button className="cancel" onClick={() => picker.current?.close()}>
            Zurück
          </button>
        </dialog>
        <dialog
          className="topics"
          ref={bombPicker}
          aria-labelledby="bomb-title"
        >
          <h2 id="bomb-title">Bombenentschärfung</h2>
          <p>
            Die Regeln stehen am Fernseher, Module und Plaketten auf den
            Handys. Nur wer redet, entschärft.
          </p>
          <div>
            <button aria-pressed={!hard} onClick={() => setHard(false)}>
              Mit Namen
            </button>
            <button aria-pressed={hard} onClick={() => setHard(true)}>
              Mit Merkmalen
            </button>
          </div>
          <p>
            {hard
              ? "Ab Zünder 2 heißt es „vom Herz“ statt „von Ben“. Wer hat das Herz?"
              : "Jede Regel nennt, wessen Plakette ihr braucht."}
          </p>
          <p>3 Zünder · 45, 35 und 30 Sekunden · 3 Fehler erlaubt</p>
          <button
            disabled={
              !available || view.players.filter((p) => p.online).length < 2
            }
            onClick={() => {
              unlock();
              socket.emit("start", null, "bomb", undefined, hard);
            }}
          >
            Bombe scharf machen
          </button>
          <button
            className="cancel"
            onClick={() => bombPicker.current?.close()}
          >
            Zurück
          </button>
        </dialog>
        <dialog
          className="topics"
          ref={boxPicker}
          aria-labelledby="boxing-title"
        >
          <h2 id="boxing-title">Boxkampf</h2>
          <p>
            {onlineCount <= 1
              ? "Allein gegen die KI im Vollbild."
              : onlineCount === 2
                ? "1 gegen 1 im Split-Screen."
                : "Die ersten zwei Spieler boxen, die anderen schauen zu. Turniere folgen."}
          </p>
          <p>Runden</p>
          <div>
            {([1, 2, 3] as const).map((rounds) => (
              <button
                key={rounds}
                aria-pressed={boxing.rounds === rounds}
                onClick={() => setBoxing({ ...boxing, rounds })}
              >
                {rounds}
              </button>
            ))}
          </div>
          <p>Rundenlänge</p>
          <div>
            {([60, 90, 120] as const).map((seconds) => (
              <button
                key={seconds}
                aria-pressed={boxing.seconds === seconds}
                onClick={() => setBoxing({ ...boxing, seconds })}
              >
                {seconds} s
              </button>
            ))}
          </div>
          {onlineCount <= 1 && (
            <>
              <p>KI-Stufe</p>
              <div>
                {(["easy", "normal", "hard"] as const).map((ai) => (
                  <button
                    key={ai}
                    aria-pressed={boxing.ai === ai}
                    onClick={() => setBoxing({ ...boxing, ai })}
                  >
                    {aiNames[ai]}
                  </button>
                ))}
              </div>
            </>
          )}
          <button
            disabled={!available || onlineCount < 1}
            onClick={() => {
              unlockBoxing();
              socket.emit("start", null, "boxing", undefined, undefined, boxing);
            }}
          >
            Ring frei!
          </button>
          <button className="cancel" onClick={() => boxPicker.current?.close()}>
            Zurück
          </button>
        </dialog>
        <p>Spiel wählen</p>
        <div className="games">
          {(
            [
              ["hunt", "Lampionjagd", "3D-Fangspiel · 2–5 Personen"],
              ["quiz", "Quizduell", "Kategorien wählen · 15 Sekunden"],
              ["estimate", "Schätzspiel", "Wer am nächsten liegt, punktet"],
              ["duel", "Reaktionsduell", "Erst bei „JETZT“ drücken"],
              ["bomb", "Bombenentschärfung", "Koop · Regeln am TV, Module am Handy"],
              ["boxing", "Boxkampf", "3D-Ring · allein gegen die KI oder 1 gegen 1"],
            ] as const
          ).map(([kind, title, info]) => (
            <button
              key={kind}
              disabled={
                !available ||
                onlineCount < (kind === "boxing" ? 1 : 2) ||
                (kind === "hunt" &&
                  view.players.filter((p) => p.online).length > 5)
              }
              onClick={() =>
                kind === "quiz"
                  ? picker.current?.showModal()
                  : kind === "bomb"
                    ? bombPicker.current?.showModal()
                    : kind === "boxing"
                      ? boxPicker.current?.showModal()
                      : socket.emit("start", null, kind)
              }
            >
              <span>{title} starten</span>
              <span>{info}</span>
            </button>
          ))}
        </div>
        {onlineCount < 2 && (
          <p>
            Mindestens zwei Spieler müssen online sein – nur der Boxkampf geht
            schon allein gegen die KI.
          </p>
        )}
      </section>
    </div>
  );
}

function App() {
  const [view, setView] = useState<View>();
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState(initial.toUpperCase());
  const [character, choose] = useState<number>();
  const [name, setName] = useState("");
  function enter(action: Action, storagePath = location.pathname) {
    setBusy(true);
    setError("");
    socket.emit("enter", action, (result) => {
      setBusy(false);
      if ("error" in result) {
        if (action.type === "resume") {
          localStorage.removeItem(key(storagePath));
          setView(undefined);
        }
        setError(result.error);
        return;
      }
      const { view, token } = result;
      const path =
        "/" + (view.role === "host" ? "host" : "join") + "/" + view.code;
      localStorage.setItem(key(path), token);
      const params = new URLSearchParams(location.search);
      const debug = params.get("motionDebug") === "1" ? "?motionDebug=1"
        : params.get("motion") === "debug" ? "?motion=debug" : "";
      history.replaceState(null, "", path + (view.role === "player" ? debug : ""));
      setView(view);
    });
  }
  useEffect(() => {
    socket.on("view", setView);
    socket.on("connect", () => {
      setOnline(true);
      const token = localStorage.getItem(key(location.pathname));
      if (token) enter({ type: "resume", token });
      else if (route === "host")
        setError("Öffne den Raum im ursprünglichen Gastgeber-Browser.");
    });
    socket.on("disconnect", (reason) => {
      setOnline(false);
      setBusy(false);
      if (reason === "io server disconnect")
        setError("Diese Sitzung ist in einem anderen Tab aktiv.");
    });
    socket.connect();
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);
  const match = view?.quiz ?? view?.duel;
  const available = online && !busy;
  // Ohne Schlüssel auf die Spiel-ID: Bei einer Revanche bleibt der WebGL-Renderer bestehen.
  if (view?.boxing)
    return (
      <BoxingGame
        game={view.boxing}
        view={view}
        socket={socket}
        online={available}
      />
    );
  if (view?.bomb)
    return (
      <BombGame
        key={view.bomb.id}
        game={view.bomb}
        view={view}
        socket={socket}
        online={available}
      />
    );
  if (view?.hunt)
    return (
      <HuntGame
        key={view.hunt.id}
        game={view.hunt}
        view={view}
        socket={socket}
        online={available}
      />
    );
  return (
    <>
      <header>
        <a href="/">
          {view?.role === "player" ? (
            <Avatar id={view.player.character} />
          ) : (
            <i>✦</i>
          )}{" "}
          Couch Console
        </a>
        <em className={available ? "on" : ""} role="status">
          {available ? "Verbunden" : busy ? "Verbinde …" : "Offline"}
        </em>
      </header>
      <main>
        {error && <p role="alert">{error}</p>}
        {view?.quiz ? (
          view.role === "host" ? (
            <QuizScreen
              game={view.quiz}
              players={view.players}
              rematch={() => {
                if (available)
                  socket.emit("start", view.quiz!.id, view.quiz!.mode);
              }}
            />
          ) : (
            <QuizPad
              game={view.quiz}
              seat={view.player.seat}
              available={available}
              answer={(i) =>
                socket.emit("answer", view.quiz!.id, view.quiz!.round, i)
              }
            />
          )
        ) : view?.duel ? (
          view.role === "host" ? (
            <DuelScreen
              game={view.duel}
              players={view.players}
              start={() => {
                if (available) socket.emit("start", view.duel!.id);
              }}
            />
          ) : (
            <DuelPad
              game={view.duel}
              player={view.player}
              available={available}
              press={() =>
                socket.volatile.emit("press", view.duel!.id, view.duel!.round)
              }
            />
          )
        ) : view?.role === "host" ? (
          <Host view={view} available={available} />
        ) : view ? (
          <section className="card">
            <small>
              Raum {view.code} · Platz {view.player.seat}
            </small>
            <div className="portrait">
              <Avatar id={view.player.character} />
            </div>
            <h1>Hi, {view.player.name}!</h1>
            <p>{available ? "Du bist dabei!" : "Verbindung unterbrochen"}</p>
            <p>{view.count} von 8 Plätzen belegt</p>
            <Picker
              id={view.player.character}
              choose={(id) => {
                if (available) socket.emit("character", id);
              }}
            />
            <a href="/">Zur Startseite</a>
          </section>
        ) : (
          <section className="card">
            {route !== "join" && (
              <>
                <Sofa />
                <h1>Alle auf die Couch!</h1>
                <button
                  disabled={!available}
                  onClick={() => enter({ type: "create" })}
                >
                  Raum erstellen <span>→</span>
                </button>
                <hr />
              </>
            )}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const normalized = code.trim().toUpperCase();
                const token = localStorage.getItem(key("/join/" + normalized));
                enter(
                  token
                    ? { type: "resume", token }
                    : { type: "join", code: normalized, name, character },
                  "/join/" + normalized,
                );
              }}
            >
              <h2>Mitspielen</h2>
              <label>
                Raumcode
                <input
                  required
                  placeholder="ABCDE"
                  autoCapitalize="characters"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                />
              </label>
              <label>
                Dein Name
                <input
                  required
                  maxLength={20}
                  autoComplete="nickname"
                  placeholder="z. B. Alex"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <Picker id={character} choose={choose} />
              <button disabled={!available}>
                Beitreten <span>→</span>
              </button>
            </form>
          </section>
        )}
        {view?.role === "host" && match?.phase === "finished" && (
          <button
            className="back"
            disabled={!available}
            onClick={() => socket.emit("start", match.id, "lobby")}
          >
            Zur Spielauswahl
          </button>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
