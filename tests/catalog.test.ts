import test from "node:test";
import assert from "node:assert/strict";
import {
  allGameKinds,
  canStartGame,
  filterGames,
  gameCatalog,
  gameCategories,
  pickRandomPlayable,
  playerFit,
} from "../src/shared/gameCatalog.ts";

test("Spielkatalog deckt alle registrierten Spielmodi vollständig und eindeutig ab", () => {
  const kinds = gameCatalog.map((g) => g.kind);
  assert.equal(new Set(kinds).size, kinds.length, "keine doppelten Spieltypen");
  assert.deepEqual(
    [...kinds].sort(),
    [...allGameKinds].sort(),
    "jeder Spieltyp aus protocol.ts steht im Katalog",
  );

  const categoryIds = new Set(gameCategories.map((c) => c.id));
  for (const game of gameCatalog) {
    assert(categoryIds.has(game.category), `unbekannte Kategorie bei ${game.kind}`);
    assert(game.title.trim().length > 0, `fehlender Titel bei ${game.kind}`);
    assert(game.summary.trim().length > 0, `fehlende Beschreibung bei ${game.kind}`);
    assert(game.duration.trim().length > 0, `fehlende Dauer bei ${game.kind}`);
    assert(game.tags.length > 0, `fehlende Tags bei ${game.kind}`);
    assert(game.minPlayers >= 1 && game.minPlayers <= game.maxPlayers);
  }
});

test("Spielerzahl-Prüfung und Zuschauer-Hinweis entsprechen den Serverregeln", () => {
  const casino = gameCatalog.find((g) => g.kind === "casino")!;
  const hunt = gameCatalog.find((g) => g.kind === "hunt")!;
  const quiz = gameCatalog.find((g) => g.kind === "quiz")!;

  assert.equal(canStartGame(casino, 0), false);
  assert.equal(canStartGame(casino, 1), true);

  assert.equal(canStartGame(hunt, 1), false);
  assert.equal(playerFit(hunt, 1), "need-more");
  assert.equal(canStartGame(hunt, 2), true);
  assert.equal(playerFit(hunt, 5), "ready");
  assert.equal(canStartGame(hunt, 7), true);
  assert.equal(playerFit(hunt, 7), "spectators");

  assert.equal(canStartGame(quiz, 8), true);
  assert.equal(playerFit(quiz, 8), "ready");
});

test("Filter und Zufallsspiel wählen nur passende Modi", () => {
  assert.equal(filterGames({ category: "all" }).length, gameCatalog.length);
  assert.equal(
    filterGames({ category: "asymmetric" }).every((g) => g.category === "asymmetric"),
    true,
  );

  const soloPlayable = filterGames({ onlyPlayable: true, onlineCount: 1 });
  assert.deepEqual(
    soloPlayable.map((g) => g.kind),
    ["casino", "scale-guess"],
  );

  const groupPlayable = filterGames({ onlyPlayable: true, onlineCount: 4 });
  assert.equal(groupPlayable.length, gameCatalog.length);

  assert.equal(pickRandomPlayable(0), undefined);
  assert.equal(pickRandomPlayable(1, () => 0.5)?.kind, "scale-guess");
  assert.equal(pickRandomPlayable(4, () => 0)?.kind, gameCatalog[0].kind);
});

test("Übersicht: „1 gegen alle“ steht zuletzt, Unterkategorien passen zu ihrer Kategorie", () => {
  assert.equal(gameCategories.at(-1)?.id, "asymmetric");
  for (const game of gameCatalog.filter((g) => g.sub))
    assert.equal(gameCategories.find((c) => c.id === game.category)?.sub?.id, game.sub, game.kind);
});
