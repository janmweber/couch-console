import { HuntGame } from "./Hunt.tsx";
import { Avatar, AvatarLooks } from "./Character.tsx";
import { JoinFigurePicker, LobbyFigurePicker } from "./mii/FigurePicker.tsx";
import { useWardrobe } from "./mii/wardrobe.ts";
import { readMii, type MiiConfig } from "../shared/mii.ts";
import { QuizGame } from "./quiz/QuizGame.tsx";
import { DuelGame } from "./duel/DuelGame.tsx";
import { BombGame } from "./Bomb.tsx";
import { HeistGame } from "./Heist.tsx";
import { MansionGame } from "./Mansion.tsx";
import { TavernGame } from "./tavern/TavernGame.tsx";
import { KniffelGame } from "./kniffel/KniffelGame.tsx";
import { CahGame } from "./cah/CahGame.tsx";
import { ScaleGame } from "./scale/ScaleGame.tsx";
import { CasinoGame } from "./casino/CasinoGame.tsx";
import { DrawGame } from "./draw/DrawGame.tsx";
import { ScribbleGame } from "./scribble/ScribbleGame.tsx";
import { IceGame } from "./ice/IceGame.tsx";
import { EyesGame } from "./eyes/EyesGame.tsx";
import { PotatoGame } from "./potato/PotatoGame.tsx";
import { BlastGame } from "./blast/BlastGame.tsx";
import { PinpointGame } from "./pinpoint/PinpointGame.tsx";
import { StopwatchGame } from "./stopwatch/StopwatchGame.tsx";
import { SliceGame } from "./slice/SliceGame.tsx";
import { MonopolyGame } from "./monopoly/MonopolyGame.tsx";
import { UnoGame } from "./uno/UnoGame.tsx";
import { FlagsGame } from "./flags/FlagsGame.tsx";
import { LookGame } from "./lookaway/LookGame.tsx";
import { BalloonGame } from "./balloon/BalloonGame.tsx";
import { PartyGame } from "./party/PartyGame.tsx";
import { unlockMusic, useHostMusic } from "./music.ts";
import { GameMenu } from "./GameMenu.tsx";
import { BotSeats } from "./BotTag.tsx";
import { GamePicker, Roster, type Order } from "./HostPanel.tsx";
import { RemoteBar, RemoteLobby } from "./Remote.tsx";
import { useTvSound } from "./tvSound.ts";
import { useEffect, useMemo, useState } from "react";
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

const socket: Socket<ServerEvents, ClientEvents> = io({ autoConnect: false });
const [, route, initial = ""] = location.pathname.split("/");
const tokens = new Map<string, string | null>();
const unsavedTokens = new Set<string>();
function getToken(path: string) {
  if (unsavedTokens.has(path)) return tokens.get(path);
  try {
    return localStorage.getItem("couch:" + path);
  } catch {
    return tokens.get(path);
  }
}
function rememberToken(path: string, token: string | null) {
  tokens.set(path, token);
  try {
    if (token) localStorage.setItem("couch:" + path, token);
    else localStorage.removeItem("couch:" + path);
    unsavedTokens.delete(path);
  } catch {
    // Die Sitzung lässt sich in diesem Tab weiterhin wiederverbinden.
    unsavedTokens.add(path);
  }
}
// Befehle des Hosts: vom Fernseher direkt, vom Handy mit den Host-Rechten über `remote`.
const order: Order = (...args) => void (socket.emit as (...all: unknown[]) => unknown).apply(socket, args);
const remoteOrder: Order = (...args) => void socket.emit("remote", args);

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
        <Roster players={view.players} botPace={view.botPace} available={available} order={order} />
        <GamePicker
          players={view.players}
          available={available}
          launch={(game) => {
            unlockMusic();
            order("start", null, game.kind);
          }}
        />
      </section>
    </div>
  );
}

const noBots: number[] = [];

function Root() {
  const [view, setView] = useState<View>();
  const looks = useMemo(() => {
    const result: Partial<Record<number, MiiConfig>> = {};
    if (!view) return result;
    if (view.role === "player") {
      for (const [seat, selection] of Object.entries(view.miis ?? {})) {
        const mii = readMii(selection);
        if (mii) result[Number(seat)] = mii;
      }
    }
    const players = view.role === "host" ? view.players : view.remote?.players ?? [view.player];
    for (const player of players) {
      const mii = readMii(player.mii);
      if (mii) result[player.seat] = mii;
    }
    return result;
  }, [view]);
  return (
    <BotSeats.Provider value={view?.bots ?? noBots}>
      {/* Mit Host-Rechten sitzt im Spiel oben die Steuerleiste. Der Rahmen rückt das Spiel darunter und bleibt immer
          stehen, damit es beim Wechsel der Rechte nicht neu lädt. */}
      <div className={view?.role === "player" && view.remote?.desk ? "remote-frame" : "frame"}>
        <AvatarLooks.Provider value={looks}>
          <App view={view} setView={setView} />
        </AvatarLooks.Provider>
      </div>
    </BotSeats.Provider>
  );
}

function App({ view, setView }: { view?: View; setView: (view?: View) => void }) {
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState(initial.toUpperCase());
  const wardrobe = useWardrobe();
  const [name, setName] = useState("");
  useHostMusic(view);
  const available = online && !busy;
  useTvSound(socket, available && view?.role === "host");

  function enter(action: Action, storagePath = location.pathname) {
    setBusy(true);
    setError("");
    socket.emit("enter", action, (result) => {
      setBusy(false);
      if ("error" in result) {
        if (action.type === "resume") {
          rememberToken(storagePath, null);
          setView(undefined);
        }
        setError(result.error);
        return;
      }
      const { view, token } = result;
      const path =
        "/" + (view.role === "host" ? "host" : "join") + "/" + view.code;
      rememberToken(path, token);
      history.replaceState(null, "", path);
      setView(view);
    });
  }
  useEffect(() => {
    socket.on("view", setView);
    socket.on("kicked", () => {
      rememberToken(location.pathname, null);
      setView(undefined);
      setError("Du wurdest aus der Runde entfernt.");
    });
    socket.on("connect", () => {
      setOnline(true);
      const token = getToken(location.pathname);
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
  // Einstellungsmenü (Ton, Musik, Spiel beenden): am TV immer erreichbar (auch in der Spielauswahl).
  const gameId =
    view?.tavern?.id ??
    view?.cah?.id ??
    view?.kniffel?.id ??
    view?.scale?.id ??
    view?.casino?.id ??
    view?.draw?.id ??
    view?.scribble?.id ??
    view?.ice?.id ??
    view?.eyes?.id ??
    view?.potato?.id ??
    view?.pinpoint?.id ??
    view?.stopwatch?.id ??
    view?.blast?.id ??
    view?.slice?.id ??
    view?.monopoly?.id ??
    view?.uno?.id ??
    view?.flags?.id ??
    view?.lookaway?.id ??
    view?.balloon?.id ??
    view?.party?.id ??
    view?.bomb?.id ??
    view?.heist?.id ??
    view?.mansion?.id ??
    view?.hunt?.id ??
    view?.quiz?.id ??
    view?.duel?.id;
  const menu =
    view?.role === "host" ? (
      <GameMenu gameId={gameId} socket={socket} available={available} />
    ) : view?.remote?.desk ? (
      // Eigener Schlüssel: Das Spiel daneben trägt schon seine ID, bei gleichen Schlüsseln bliebe es nach dem Ende stehen.
      <RemoteBar
        key={"remote-" + gameId}
        remote={view.remote}
        desk={view.remote.desk}
        available={available}
        order={remoteOrder}
      />
    ) : null;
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
  if (view?.scribble)
    return (
      <>
        <ScribbleGame
          key={view.scribble.id}
          game={view.scribble}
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
  if (view?.potato)
    return (
      <>
        <PotatoGame
          key={view.potato.id}
          game={view.potato}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.pinpoint)
    return (
      <>
        <PinpointGame
          key={view.pinpoint.id}
          game={view.pinpoint}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.stopwatch)
    return (
      <>
        <StopwatchGame
          key={view.stopwatch.id}
          game={view.stopwatch}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.blast)
    return (
      <>
        <BlastGame
          key={view.blast.id}
          game={view.blast}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.slice)
    return (
      <>
        <SliceGame
          key={view.slice.id}
          game={view.slice}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.uno)
    return (
      <>
        <UnoGame
          key={view.uno.id}
          game={view.uno}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.monopoly)
    return (
      <>
        <MonopolyGame
          key={view.monopoly.id}
          game={view.monopoly}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.flags)
    return (
      <>
        <FlagsGame
          key={view.flags.id}
          game={view.flags}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.lookaway)
    return (
      <>
        <LookGame
          key={view.lookaway.id}
          game={view.lookaway}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.balloon)
    return (
      <>
        <BalloonGame
          key={view.balloon.id}
          game={view.balloon}
          view={view}
          socket={socket}
          online={available}
        />
        {menu}
      </>
    );
  if (view?.party)
    return (
      <>
        <PartyGame
          key={view.party.id}
          game={view.party}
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
  if (view?.quiz)
    return (
      <>
        <QuizGame key={view.quiz.id} game={view.quiz} view={view} socket={socket} online={available} />
        {menu}
      </>
    );
  if (view?.duel)
    return (
      <>
        <DuelGame key={view.duel.id} game={view.duel} view={view} socket={socket} online={available} />
        {menu}
      </>
    );
  return (
    <>
      <header>
        <a href="/">
          {view?.role === "player" ? (
            <Avatar id={view.player.character} seat={view.player.seat} />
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
        {view?.role === "host" ? (
          <Host view={view} available={available} />
        ) : view ? (
          <>
            {view.remote && (
              <RemoteLobby remote={view.remote} seat={view.player.seat} available={available} order={remoteOrder} />
            )}
            <section className="card">
              <small>
                Raum {view.code} · Platz {view.player.seat}
              </small>
              <div className="portrait">
                <Avatar id={view.player.character} seat={view.player.seat} />
              </div>
              <h1>Hi, {view.player.name}!</h1>
              <p>{available ? "Du bist dabei!" : "Verbindung unterbrochen"}</p>
              <p>{view.count} von 8 Plätzen belegt</p>
              <LobbyFigurePicker
                key={view.code}
                player={view.player}
                wardrobe={wardrobe}
                socket={socket}
                available={available}
              />
              <a href="/">Zur Startseite</a>
            </section>
          </>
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
                const token = getToken("/join/" + normalized);
                enter(
                  token
                    ? { type: "resume", token }
                    : {
                        type: "join", code: normalized, name, character: wardrobe.animal,
                        ...(wardrobe.mode === "mii" && wardrobe.mii && { mii: wardrobe.mii }),
                      },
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
              <JoinFigurePicker wardrobe={wardrobe} busy={busy} />
              <button disabled={!available}>
                Beitreten <span>→</span>
              </button>
            </form>
          </section>
        )}
        {menu}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Root />);
