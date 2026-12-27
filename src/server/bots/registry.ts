import { blast } from "./games/blast.ts";
import { balloon } from "./games/balloon.ts";
import { bomb } from "./games/bomb.ts";
import { cah } from "./games/cah.ts";
import { casino } from "./games/casino.ts";
import { draw } from "./games/draw.ts";
import { duel } from "./games/duel.ts";
import { eyes } from "./games/eyes.ts";
import { flags } from "./games/flags.ts";
import { heist } from "./games/heist.ts";
import { hunt } from "./games/hunt.ts";
import { ice } from "./games/ice.ts";
import { kniffel } from "./games/kniffel.ts";
import { lookaway } from "./games/lookaway.ts";
import { mansion } from "./games/mansion.ts";
import { monopoly } from "./games/monopoly.ts";
import { uno } from "./games/uno.ts";
import { party } from "./games/party.ts";
import { potato } from "./games/potato.ts";
import { pinpoint } from "./games/pinpoint.ts";
import { quiz } from "./games/quiz.ts";
import { scale } from "./games/scale.ts";
import { scribble } from "./games/scribble.ts";
import { stopwatch } from "./games/stopwatch.ts";
import { slice } from "./games/slice.ts";
import { tavern } from "./games/tavern.ts";
import type { BotAdapter, GameField, GameOf } from "./types.ts";

// Das Gedächtnis kennt nur der Adapter selbst, deshalb `any`.
export type BotAdapters = { [F in GameField]?: BotAdapter<GameOf<F>, any> };

// Fehlt ein Spiel, starten seine Partien trotzdem; die Bots tun dann nur nichts.
export const adapters: BotAdapters = {
  blast,
  balloon,
  bomb,
  cah,
  casino,
  draw,
  duel,
  eyes,
  flags,
  heist,
  hunt,
  ice,
  kniffel,
  lookaway,
  mansion,
  monopoly,
  uno,
  party,
  potato,
  pinpoint,
  quiz,
  scale,
  scribble,
  stopwatch,
  slice,
  tavern,
};
