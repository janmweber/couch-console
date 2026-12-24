import { categories, type Category } from "../shared/protocol.ts";
import {
  canStartGame,
  filterGames,
  gameCategories,
  pickRandomPlayable,
  playerFit,
  type GameCategoryId,
  type GameMeta,
} from "../shared/gameCatalog.ts";
import { PlatformerGame } from "./Platformer.tsx";
import { HuntGame } from "./Hunt.tsx";
import { Avatar, Picker } from "./Character.tsx";
import { QuizScreen, QuizPad } from "./Quiz.tsx";
import { DuelScreen, DuelPad } from "./Duel.tsx";
import { BombGame } from "./Bomb.tsx";
import { HeistGame } from "./Heist.tsx";
import { MansionGame } from "./Mansion.tsx";
import { TavernGame } from "./tavern/TavernGame.tsx";
import { KniffelGame } from "./kniffel/KniffelGame.tsx";
import { CahGame } from "./cah/CahGame.tsx";
import { ScaleGame } from "./scale/ScaleGame.tsx";
import { CasinoGame } from "./casino/CasinoGame.tsx";
import { DrawGame } from "./draw/DrawGame.tsx";
import { IceGame } from "./ice/IceGame.tsx";
import { EyesGame } from "./eyes/EyesGame.tsx";
import { unlock } from "./bomb/sound.ts";
import { unlockMusic, useHostMusic } from "./music.ts";
import { GameMenu } from "./GameMenu.tsx";
import { BotSeats, BotTag } from "./BotTag.tsx";
import { useEffect, useState, useRef, type CSSProperties } from "react";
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
  const onlineCount = view.players.filter((p) => p.online).length;
  const botCount = view.bots?.length ?? 0;
  const picker = useRef<HTMLDialogElement>(null);
  const bombPicker = useRef<HTMLDialogElement>(null);
  const [hard, setHard] = useState(false);
  const [topics, setTopics] = useState<Category[]>([]);
  const [category, setCategory] = useState<GameCategoryId | "all">("all");
  const [onlyPlayable, setOnlyPlayable] = useState(false);
  const [copy, setCopy] = useState("Link kopieren");
  const [picked, pick] = useState("");
  const links = [view.link, ...(view.alternatives ?? [])];
  const link = links.includes(picked) ? picked : view.link;
  const local = new URL(link).hostname === "localhost";

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopy("Kopiert!");
    } catch {
      window.prompt("Link zum Kopieren", link);
    }
    setTimeout(() => setCopy("Link kopieren"), 2000);
  }

  function launchGame(game: GameMeta) {
    unlockMusic();
    if (game.kind === "quiz") picker.current?.showModal();
    else if (game.kind === "bomb") bombPicker.current?.showModal();
    else socket.emit("start", null, game.kind);
  }

  const playableCount = filterGames({ onlyPlayable: true, onlineCount }).length;
  const visibleGames = filterGames({ category, onlyPlayable, onlineCount });
  const grouped = (
    category === "all"
      ? gameCategories
      : gameCategories.filter((c) => c.id === category)
  )
    .map((group) => ({
      ...group,
      games: visibleGames.filter((g) => g.category === group.id),
    }))
    .filter((group) => group.games.length > 0);

  return (
    <div className="lobby">
      <section className="invite">
        <small>Raumcode</small>
        <h1>{view.code}</h1>
        {links.length > 1 && (
          <label>
            WLAN-Adresse des Laptops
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
            <p>
              Scanne den QR-Code für den ersten Platz.
              {view.botPace && " Oder teste allein mit Bots."}
            </p>
          </div>
        )}
        <ol aria-live="polite">
          {view.players.map((p) => (
            <li key={p.seat}>
              <Avatar id={p.character} />
              <strong>{p.name}</strong>
              {p.bot ? (
                <>
                  <BotTag seat={p.seat} />
                  <button
                    type="button"
                    className="bot-remove"
                    aria-label={p.name + " entfernen"}
                    disabled={!available}
                    onClick={() => socket.emit("bot", { type: "remove", name: p.name })}
                  >
                    ×
                  </button>
                </>
              ) : (
                <em className={p.online ? "on" : ""}>
                  {p.online ? "Online" : "Offline"}
                </em>
              )}
            </li>
          ))}
        </ol>
        {view.botPace && (
          <div className="bot-bar">
            <button
              type="button"
              disabled={!available || !botCount}
              onClick={() => socket.emit("bot", { type: "remove" })}
            >
              − Bot
            </button>
            <button
              type="button"
              disabled={!available || view.players.length >= 8}
              onClick={() => socket.emit("bot", { type: "add" })}
            >
              + Bot
            </button>
            {botCount > 0 && (
              <div className="bot-pace" role="group" aria-label="Tempo der Bots">
                Tempo
                {(["normal", "fast"] as const).map((pace) => (
                  <button
                    key={pace}
                    type="button"
                    aria-pressed={view.botPace === pace}
                    disabled={!available}
                    onClick={() => socket.emit("bot", { type: "pace", pace })}
                  >
                    {pace === "fast" ? "Schnell" : "Normal"}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <dialog className="topics" ref={picker} aria-labelledby="topics-title">
          <h2 id="topics-title">Quizduell</h2>
          <p>5 Fragen · je 15 Sekunden</p>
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
          <button
            disabled={!available || onlineCount < 2}
            onClick={() => {
              unlockMusic();
              socket.emit("start", null, "quiz", topics);
            }}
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
          <h2 id="bomb-title">Keep Talking and Nobody Explodes</h2>
          <p>Regeln am Fernseher, Module auf den Handys. Redet miteinander!</p>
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
              ? "Schwerer: Ab Zünder 2 nennen die Regeln Symbole statt Namen."
              : "3 Zünder, 3 Fehler erlaubt."}
          </p>
          <button
            disabled={!available || onlineCount < 2}
            onClick={() => {
              unlock();
              unlockMusic();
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

        <div className="game-header">
          <p className="game-heading">Spiel wählen</p>
          <button
            type="button"
            className="game-random"
            disabled={!available || playableCount === 0}
            onClick={() => {
              const randomGame = pickRandomPlayable(onlineCount);
              if (randomGame) launchGame(randomGame);
            }}
          >
            Zufallsspiel
          </button>
        </div>

        <div
          className="game-filters"
          role="toolbar"
          aria-label="Spiele filtern"
        >
          <button
            type="button"
            className="game-chip"
            aria-pressed={category === "all"}
            onClick={() => setCategory("all")}
          >
            Alle
          </button>
          {gameCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className="game-chip"
              aria-pressed={category === cat.id}
              onClick={() => setCategory(cat.id)}
            >
              {cat.label}
            </button>
          ))}
          <button
            type="button"
            className="game-chip game-chip-fit"
            aria-pressed={onlyPlayable}
            onClick={() => setOnlyPlayable((value) => !value)}
          >
            Startbar ({playableCount})
          </button>
        </div>

        {grouped.length === 0 ? (
          <p className="game-empty">
            Kein Spiel in dieser Auswahl passt gerade zu {onlineCount}{" "}
            {onlineCount === 1 ? "Person" : "Personen"}.
          </p>
        ) : (
          <div className="game-groups">
            {grouped.map((group) => (
              <div className="game-group" key={group.id}>
                <div className="game-group-head">
                  <h3>{group.label}</h3>
                  <span>{group.description}</span>
                </div>
                <div className="games">
                  {group.games.map((game) => {
                    const playable = canStartGame(game, onlineCount);
                    const fit = playerFit(game, onlineCount);
                    // Super Mario Bros. verlangt genau eine Person, dort sind Bots im Weg.
                    const crowded = !playable && botCount > 0 && canStartGame(game, onlineCount - botCount);
                    return (
                      <button
                        key={game.kind}
                        type="button"
                        className={`game-card game-fit-${fit}`}
                        style={{ "--card-accent": game.accent } as CSSProperties}
                        disabled={!available || !playable}
                        onClick={() => launchGame(game)}
                      >
                        <span className="game-card-top">
                          <span className="game-card-title">
                            {game.title} starten
                          </span>
                          <span className="game-badge">
                            {crowded
                              ? "Erst Bots entfernen"
                              : fit === "spectators"
                                ? `${game.maxPlayers} aktiv + Zuschauer`
                                : game.playersLabel}
                          </span>
                        </span>
                        <span className="game-card-summary">{game.summary}</span>
                        <span className="game-tags">
                          <span>{game.duration}</span>
                          {game.tags.map((tag) => (
                            <span key={tag}>{tag}</span>
                          ))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
        {onlineCount < 2 && (
          <p className="game-hint">
            Super Mario Bros. braucht genau eine Person, Augenmaß und Casino
            gehen ab einer, Cards Against Humanity und Drawful ab drei, alle
            anderen Spiele ab zwei.
          </p>
        )}
      </section>
    </div>
  );
}

const noBots: number[] = [];

function Root() {
  const [view, setView] = useState<View>();
  return (
    <BotSeats.Provider value={view?.bots ?? noBots}>
      <App view={view} setView={setView} />
    </BotSeats.Provider>
  );
}

function App({ view, setView }: { view?: View; setView: (view?: View) => void }) {
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState(initial.toUpperCase());
  const [character, choose] = useState<number>();
  const [name, setName] = useState("");
  useHostMusic(view);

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
      history.replaceState(null, "", path);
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
  // Einstellungsmenü (Ton, Musik, Spiel beenden): am TV immer erreichbar (auch in der Spielauswahl).
  const gameId =
    view?.platformer?.id ??
    view?.tavern?.id ??
    view?.cah?.id ??
    view?.kniffel?.id ??
    view?.scale?.id ??
    view?.casino?.id ??
    view?.draw?.id ??
    view?.ice?.id ??
    view?.eyes?.id ??
    view?.bomb?.id ??
    view?.heist?.id ??
    view?.mansion?.id ??
    view?.hunt?.id ??
    view?.quiz?.id ??
    view?.duel?.id;
  const menu =
    view?.role === "host" ? (
      <GameMenu gameId={gameId} socket={socket} available={available} />
    ) : null;
  if (view?.platformer)
    return (
      <>
        <PlatformerGame
          key={view.platformer.id}
          game={view.platformer}
          view={view}
          socket={socket}
          available={available}
        />
        {menu}
      </>
    );
  if (view?.tavern)
    return (
      <>
        <TavernGame
          key={view.tavern.id}
          game={view.tavern}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.cah)
    return (
      <>
        <CahGame
          key={view.cah.id}
          game={view.cah}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.kniffel)
    return (
      <>
        <KniffelGame
          key={view.kniffel.id}
          game={view.kniffel}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.scale)
    return (
      <>
        <ScaleGame
          key={view.scale.id}
          game={view.scale}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.casino)
    return (
      <>
        <CasinoGame
          key={view.casino.id}
          game={view.casino}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.draw)
    return (
      <>
        <DrawGame
          key={view.draw.id}
          game={view.draw}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.ice)
    return (
      <>
        <IceGame
          key={view.ice.id}
          game={view.ice}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.eyes)
    return (
      <>
        <EyesGame
          key={view.eyes.id}
          game={view.eyes}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.bomb)
    return (
      <>
        <BombGame
          key={view.bomb.id}
          game={view.bomb}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.heist)
    return (
      <>
        <HeistGame
          key={view.heist.id}
          game={view.heist}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.mansion)
    return (
      <>
        <MansionGame
          key={view.mansion.id}
          game={view.mansion}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.hunt)
    return (
      <>
        <HuntGame
          key={view.hunt.id}
          game={view.hunt}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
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
        {menu}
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
createRoot(document.getElementById("root")!).render(<Root />);
