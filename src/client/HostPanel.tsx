import { useState, type CSSProperties } from "react";
import {
  canStartGame,
  filterGames,
  gameCategories,
  pickRandomPlayable,
  playerFit,
  type GameCategory,
  type GameCategoryId,
  type GameMeta,
} from "../shared/gameCatalog.ts";
import type { BotPace, HostOrder, Player } from "../shared/protocol.ts";
import { BotTag } from "./BotTag.tsx";
import { Avatar } from "./Character.tsx";
import "./hostPanel.css";

// Raum verwalten und Spiel wählen: am Fernseher und auf dem Handy mit den Host-Rechten. `order` schickt den Befehl,
// am Fernseher direkt, am Handy als `remote`.
export type Order = (...order: HostOrder) => void;
type Props = {
  players: Player[];
  botPace?: BotPace;
  available: boolean;
  order: Order;
  me?: number; // eigener Platz am Handy
};

export function Crown() {
  return (
    <svg className="crown" viewBox="0 0 24 20" aria-hidden="true">
      <path
        d="M3 16 1.5 5l5.7 4L12 2l4.8 7 5.7-4L21 16Z"
        fill="#ffca53"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Roster({ players, botPace, available, order, me }: Props) {
  // Offene Rückfrage in einer Zeile: jemanden entfernen oder am Handy die eigenen Rechte abgeben. Sitzt dort
  // inzwischen jemand anderes, verfällt sie.
  const [asking, ask] = useState<{ seat: number; name: string }>();
  const botCount = players.filter((p) => p.bot).length;
  const humans = players.some((p) => !p.bot);
  return (
    <>
      <ol className="roster" aria-live="polite">
        {players.map((p) => {
          const who = { seat: p.seat, name: p.name };
          const own = p.seat === me;
          if (!p.bot && asking?.seat === p.seat && asking.name === p.name) {
            const question = own ? "Host-Rechte abgeben?" : p.name + " entfernen?";
            return (
              <li key={p.seat} className="roster-ask" role="alertdialog" aria-label={question}>
                <strong>{question}</strong>
                <button type="button" autoFocus onClick={() => ask(undefined)}>
                  Nein
                </button>
                <button
                  type="button"
                  className="roster-kick"
                  disabled={!available}
                  onClick={() => {
                    if (own) order("deputy", null);
                    else order("kick", who);
                    ask(undefined);
                  }}
                >
                  {own ? "Abgeben" : "Entfernen"}
                </button>
              </li>
            );
          }
          return (
            <li key={p.seat}>
              <Avatar id={p.character} seat={p.seat} full={me === undefined} />
              <strong>
                {p.name}
                {p.deputy && <small className="roster-deputy">Host-Rechte</small>}
              </strong>
              {p.bot ? (
                <BotTag seat={p.seat} />
              ) : (
                <>
                  <em className={p.online ? "on" : ""}>{p.online ? "Online" : "Offline"}</em>
                  <button
                    type="button"
                    className="roster-tool roster-crown"
                    aria-pressed={!!p.deputy}
                    aria-label={"Host-Rechte für " + p.name}
                    title={p.deputy ? "Host-Rechte zurücknehmen" : "Host-Rechte geben"}
                    disabled={!available}
                    onClick={() => (own ? ask(who) : order("deputy", p.deputy ? null : who))}
                  >
                    <Crown />
                  </button>
                </>
              )}
              {!own && (
                <button
                  type="button"
                  className="roster-tool"
                  aria-label={p.name + " entfernen"}
                  title="Entfernen"
                  disabled={!available}
                  onClick={() => (p.bot ? order("bot", { type: "remove", name: p.name }) : ask(who))}
                >
                  ×
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {humans && (
        <p className="roster-hint">
          <Crown />
          {me === undefined
            ? "Gib einem Handy die Host-Rechte, dann steuert es Spielauswahl und Spiele von der Couch aus."
            : "Über die Kronen gibst du die Host-Rechte weiter."}
        </p>
      )}
      {botPace && (
        <div className="bot-bar">
          <button type="button" disabled={!available || !botCount} onClick={() => order("bot", { type: "remove" })}>
            − Bot
          </button>
          <button
            type="button"
            disabled={!available || players.length >= 8}
            onClick={() => order("bot", { type: "add" })}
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
                  aria-pressed={botPace === pace}
                  disabled={!available}
                  onClick={() => order("bot", { type: "pace", pace })}
                >
                  {pace === "fast" ? "Schnell" : "Normal"}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

// Eine Kategorie mit Unterkategorie zeigt deren Spiele zuerst, sonst gibt es nur einen Abschnitt ohne Überschrift.
function sections({ sub, games }: GameCategory & { games: GameMeta[] }) {
  if (!sub) return [{ label: "", games }];
  return [
    { label: sub.label, games: games.filter((g) => g.sub === sub.id) },
    { label: sub.rest, games: games.filter((g) => g.sub !== sub.id) },
  ].filter((section) => section.games.length > 0);
}

export function GamePicker({
  players,
  available,
  launch,
}: {
  players: Player[];
  available: boolean;
  launch: (game: GameMeta) => void;
}) {
  const onlineCount = players.filter((p) => p.online).length;
  const [category, setCategory] = useState<GameCategoryId | "all">("all");
  const [onlyPlayable, setOnlyPlayable] = useState(false);
  const playableCount = filterGames({ onlyPlayable: true, onlineCount }).length;
  const visibleGames = filterGames({ category, onlyPlayable, onlineCount });
  const grouped = (category === "all" ? gameCategories : gameCategories.filter((c) => c.id === category))
    .map((group) => ({ ...group, games: visibleGames.filter((g) => g.category === group.id) }))
    .filter((group) => group.games.length > 0);
  return (
    <>
      <div className="game-header">
        <p className="game-heading">Spiel wählen</p>
        <button
          type="button"
          className="game-random"
          disabled={!available || playableCount === 0}
          onClick={() => {
            const randomGame = pickRandomPlayable(onlineCount);
            if (randomGame) launch(randomGame);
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
              {sections(group).map((section) => (
                <div className="game-section" key={section.label}>
                  {section.label && <h4>{section.label}</h4>}
                  <div className="games">
                    {section.games.map((game) => {
                      const playable = canStartGame(game, onlineCount);
                      const fit = playerFit(game, onlineCount);
                      return (
                        <button
                          key={game.kind}
                          type="button"
                          className={`game-card game-fit-${fit}`}
                          style={{ "--card-accent": game.accent } as CSSProperties}
                          disabled={!available || !playable}
                          onClick={() => launch(game)}
                        >
                          <span className="game-card-top">
                            <span className="game-card-title">
                              {game.title}
                            </span>
                            <span className="game-badge">
                              {fit === "spectators"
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
          ))}
        </div>
      )}
      {onlineCount < 2 && (
        <p className="game-hint">
          Augenmaß und Casino gehen ab einer Person, Cards Against Humanity
          und Drawful ab drei, alle anderen Spiele ab zwei.
        </p>
      )}
    </>
  );
}
