// Spielt „Zur letzten Kugel“ (Kartenbluff, Würfelbluff oder Kugelpoker) in Chrome headless durch: ein TV, vier Handys
// (drei am Tisch, eine Person schaut zu) in getrennten Browserprofilen. Züge laufen über die
// Oberfläche (Touch auf Karten, Halten des Abzugs), Entscheidungen aus den Socket.IO-Frames.
// Prüft außerdem: kein Three.js auf Handys, kein Überlauf, Revanche mit flachem Fallback ohne WebGL.
//
// Voraussetzung: laufender Server (`npm start`), Chrome bzw. Chromium installiert.
//   node scripts/tavern-browser.mjs [Ausgabeordner] [basic|devil|chaos|dice|dice-trad|full|poker]
// Umgebung: BASE_URL (Standard http://localhost:3000), CHROME (Pfad zur Chrome-Binary).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const [, , outDir = path.join(os.tmpdir(), "couch-tavern-browser"), variant = "basic"] = process.argv;
if (!["basic", "devil", "chaos", "dice", "dice-trad", "full", "poker"].includes(variant))
  throw Error("Variante: basic | devil | chaos | dice | dice-trad | full | poker");
// Würfelbluff: großer Tisch mit sechs Gästen, eine siebte Person schaut zu.
const dice = variant.startsWith("dice");
const full = variant === "full"; // Kartenbluff mit echtem 52er-Deck, sechs am Tisch, zwei Joker
const poker = variant === "poker"; // Kugelpoker mit sechs am Tisch, eine siebte Person schaut zu
const big = dice || full || poker;
const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const chromePath =
  process.env.CHROME ??
  {
    win32: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  }[process.platform] ??
  "google-chrome";
const debugPort = 9334;
fs.mkdirSync(outDir, { recursive: true });
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--remote-debugging-port=" + debugPort,
    "--user-data-dir=" + outDir + "/profile",
    "--no-first-run",
    "--autoplay-policy=no-user-gesture-required",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "about:blank",
  ],
  { stdio: "ignore" },
);
let info;
for (let i = 0; i < 50 && !info; i++) {
  try {
    info = await (await fetch("http://127.0.0.1:" + debugPort + "/json/version")).json();
  } catch {
    await sleep(200);
  }
}
if (!info) {
  chrome.kill();
  throw Error("Chrome antwortet nicht. Pfad per CHROME setzen: " + chromePath);
}
const ws = new WebSocket(info.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let next = 0;
const pending = new Map();
const views = new Map();
const logs = [];
const requests = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  } else if (m.method === "Network.requestWillBeSent") {
    const list = requests.get(m.sessionId) ?? [];
    list.push(m.params.request.url);
    requests.set(m.sessionId, list);
  } else if (m.method === "Network.webSocketFrameReceived") {
    const p = m.params.response.payloadData;
    if (p.startsWith("42")) {
      const [name, view] = JSON.parse(p.slice(2));
      if (name === "view") views.set(m.sessionId, view);
    }
  } else if (m.method === "Runtime.exceptionThrown" || (m.method === "Runtime.consoleAPICalled" && m.params.type === "error"))
    logs.push(JSON.stringify(m.params).slice(0, 400));
};
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => {
    const id = ++next;
    pending.set(id, (m) => (m.error ? rej(Error(method + ": " + m.error.message)) : res(m.result)));
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}
async function page(name, width, height, mobile) {
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile }, sessionId);
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId);
  if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true }, sessionId);
  for (const d of ["Page", "Runtime", "Network"]) await send(d + ".enable", {}, sessionId);
  const ev = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw Error(name + ": " + JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result.value;
  };
  return {
    name,
    sessionId,
    ev,
    view: () => views.get(sessionId),
    go: (url) => send("Page.navigate", { url }, sessionId),
    shot: async (file) => {
      const { data } = await send("Page.captureScreenshot", { format: "png" }, sessionId);
      fs.writeFileSync(outDir + "/" + file + ".png", Buffer.from(data, "base64"));
    },
    until: async (expr, ms = 8000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (await ev(expr).catch(() => false)) return;
        await sleep(100);
      }
      throw Error(name + " wartet vergeblich auf: " + expr);
    },
    click: (text) =>
      ev(`(() => { const b = [...document.querySelectorAll("button")].find(b => b.textContent.includes(${JSON.stringify(text)}) && !b.disabled); if (!b) throw Error("Knopf fehlt: " + ${JSON.stringify(text)}); b.click(); return true; })()`),
    overflow: () => ev(`document.scrollingElement.scrollHeight > innerHeight + 1 || [...document.querySelectorAll(".bar-pad, .tavern-tv")].some(e => e.scrollHeight > e.clientHeight + 1)`),
  };
}
const setInput = (sel, v) =>
  `(() => { const el = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`;
// Mittelpunkt eines Elements im Handy-Viewport.
const center = (p, sel, i = 0) =>
  p.ev(`(() => { const r = document.querySelectorAll(${JSON.stringify(sel)})[${i}].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
async function touch(p, { x, y }, holdMs = 60, during) {
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }, p.sessionId);
  await sleep(holdMs);
  if (during) await during();
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }, p.sessionId);
}
// Karten per Knopf aufdecken: bleiben ohne Finger offen und lassen sich wieder verdecken.
async function toggleHand(p) {
  await touch(p, await center(p, ".fan-toggle"));
  await p.until(`!!document.querySelector(".fan.open")`, 3000);
  await sleep(500);
  if (!(await p.ev(`!!document.querySelector(".fan.open")`))) throw Error("Karten bleiben nicht offen");
  await p.shot("04-pad-peek");
  await touch(p, await center(p, ".fan-toggle"));
  await p.until(`!document.querySelector(".fan.open")`, 3000);
}
async function waitFor(pred, ms = 15000, what = "Bedingung") {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (pred()) return;
    await sleep(80);
  }
  throw Error("Zeitüberschreitung: " + what);
}

try {
  const host = await page("tv", 1280, 720, false);
  await host.go(base + "/");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Raum erstellen") && !b.disabled)`);
  await host.click("Raum erstellen");
  await host.until(`/^[A-Z]{5}$/.test(document.querySelector(".invite h1")?.textContent ?? "")`);
  const code = await host.ev(`document.querySelector(".invite h1").textContent`);
  const names = big ? ["Ada", "Ben", "Cem", "Dana", "Eli", "Fynn", "Gül"] : ["Ada", "Ben", "Cem", "Dana"];
  const players = [];
  for (const [i, name] of names.entries()) {
    const p = await page(name, 390, 844, true);
    await p.go(base + "/join/" + code);
    await p.until(`!!document.querySelector("input[autocomplete=nickname]") && [...document.querySelectorAll("button")].some(b => b.textContent.includes("Beitreten") && !b.disabled)`);
    await p.ev(setInput("input[autocomplete=nickname]", name));
    await p.ev(`document.querySelectorAll(".picker button")[${[0, 2, 5, 7, 1, 3, 4][i]}].click(), true`);
    await p.click("Beitreten");
    await p.until(`document.body.textContent.includes("Hi, ${name}")`);
    players.push(p);
  }
  const bySeat = (seat) => players[seat - 1];
  await host.click("Zur letzten Kugel starten");
  await host.until(`!!document.querySelector(".setup")`);
  const tile = async (label) => {
    await host.ev(`[...document.querySelectorAll(".tile")].find(b => b.textContent.includes(${JSON.stringify(label)})).click(), true`);
    await host.until(`[...document.querySelectorAll(".tile[aria-pressed=true]")].some(b => b.textContent.includes(${JSON.stringify(label)}))`);
  };
  const guest = (name) => host.ev(`[...document.querySelectorAll(".guest")].find(b => b.textContent.includes(${JSON.stringify(name)})).click(), true`);
  if (poker) {
    await tile("Kugelpoker");
    for (const name of ["Eli", "Fynn"]) {
      await guest(name);
      await sleep(250);
    }
    await host.until(`document.body.textContent.includes("Am Tisch 6/6")`);
  } else if (dice) {
    await tile("Würfelbluff");
    if (variant === "dice-trad") await tile("Traditionell");
    for (const name of ["Eli", "Fynn"]) {
      await guest(name);
      await sleep(250);
    }
    await host.until(`document.body.textContent.includes("Am Tisch 6/6")`);
  } else if (full) {
    const chip = async (label) => {
      await host.ev(`[...document.querySelectorAll(".deck-choice .tile, .deck-jokers .chip-btn")].find(b => b.textContent.includes(${JSON.stringify(label)})).click(), true`);
      await sleep(250);
    };
    await chip("Echtes Deck");
    await host.until(`document.body.textContent.includes("Am Tisch 4/6")`);
    for (const name of ["Eli", "Fynn"]) {
      await guest(name);
      await sleep(250);
    }
    await host.until(`document.body.textContent.includes("Am Tisch 6/6")`);
    // Zurück auf Klassisch: Eli und Fynn gehen an den Tresen.
    await chip("Klassisch");
    await host.until(`document.body.textContent.includes("Am Tisch 4/4")`);
    await host.shot("01-tv-setup-classic");
    await chip("Echtes Deck");
    await host.until(`document.body.textContent.includes("Am Tisch 4/6")`);
    for (const name of ["Eli", "Fynn"]) {
      await guest(name);
      await sleep(250);
    }
    await host.until(`document.body.textContent.includes("Am Tisch 6/6")`);
    await chip("+2 Joker");
    await host.until(`document.body.textContent.includes("Am Tisch 6/6") && document.body.textContent.includes("+2 Joker: an")`);
  } else {
    // Dana an den Tresen: schaut zu.
    await guest("Dana");
    await host.until(`document.body.textContent.includes("Am Tisch 3/4")`);
  }
  if (!dice && !full && !poker && variant !== "basic") {
    const label = { devil: "Teufelskarte", chaos: "Chaos" }[variant];
    await host.ev(`[...document.querySelectorAll(".tile")].find(b => b.textContent.includes(${JSON.stringify(label)})).click(), true`);
    await host.until(`[...document.querySelectorAll(".tile[aria-pressed=true]")].some(b => b.textContent.includes(${JSON.stringify(label)}))`);
  }
  await host.shot("01-tv-setup");
  await players[0].shot("02-pad-setup");
  await host.click("Runde geben");
  await host.until(`!!document.querySelector(".tv-stage")`);
  const live = await host.until(`!!document.querySelector(".tv-stage.live")`, big ? 45000 : 15000).then(
    () => true,
    () => false,
  );
  console.log("3D-Szene:", live ? "läuft" : "Fallback");
  const tv = () => host.view().tavern;
  await waitFor(() => tv()?.phase === "turn" && tv().actors.length === 1, 8000, "erster Zug");
  await sleep(600);
  await host.shot("03-tv-turn");

  const shots = new Set();
  const once = async (key, fn) => {
    if (shots.has(key)) return;
    shots.add(key);
    await fn();
  };
  let plays = 0;
  let specialLast = false;
  const deadline = Date.now() + (full || poker ? 12 : 6) * 60_000;
  const did = new Set();
  while (tv().phase !== "finished") {
    if (Date.now() > deadline) throw Error("Partie endet nicht");
    const g = tv();
    const beat = g.beat?.kind;
    if (g.phase === "reveal" && beat) await once("tv-" + beat, () => sleep(beat === "flip" ? 900 : 350).then(() => host.shot("05-tv-" + beat)));
    if (g.phase === "resolve" && beat) await once("tv-" + beat, () => sleep(beat === "bang" ? 120 : 400).then(() => host.shot("07-tv-" + beat)));
    if (poker && g.phase === "turn" && g.actors.length === 1) {
      const seat = g.actors[0];
      const pad = bySeat(seat);
      await waitFor(() => pad.view()?.tavern?.turn === g.turn, 4000, "Handy-Ansicht");
      const legal = pad.view().tavern.me.legal.poker;
      await once("pad-peek", () => toggleHand(pad));
      if (legal.swap && !did.has("swap") && g.poker.street === "flop") {
        // Tausch: Karte antippen, dann tauschen – der Zug geht weiter.
        did.add("swap");
        await touch(pad, await center(pad, ".fan-card", 1));
        await pad.until(`document.querySelectorAll(".fan-card.chosen").length === 1`, 3000);
        await once("pad-swap", () => pad.shot("04-pad-swap"));
        await pad.click("Karte tauschen");
      } else if (legal.coward && g.round === 2 && !did.has("coward")) {
        did.add("coward");
        await pad.click("Feige raus");
        await once("tv-coward", () => sleep(400).then(() => host.shot("04-tv-coward")));
      } else if (legal.fold <= 2 && g.turn % 7 === 0) {
        await once("pad-fold", () => pad.shot("04-pad-before-fold"));
        await touch(pad, await center(pad, ".fold-hold"), 1000);
      } else if (legal.allin && g.poker.bet < 5 && g.round % 3 === 0 && g.poker.street === "preflop") {
        await pad.click("ALL-IN");
        await once("tv-allin", () => sleep(350).then(() => host.shot("04-tv-allin")));
      } else if (legal.raise && g.turn % 5 === 0) {
        await pad.click("Erhöhen");
        await once("tv-raise", () => sleep(350).then(() => host.shot("04-tv-raise")));
      } else {
        await once("pad-bet", () => pad.shot("04-pad-bet"));
        await pad.click(legal.check ? "Schieben" : "Mitgehen");
      }
      await waitFor(() => tv().turn !== g.turn, 5000, "Zug verarbeitet");
      continue;
    }
    if (poker && g.phase === "turn" && g.beat?.kind === "board" && g.poker.board.length === 5)
      await once("tv-river", () => sleep(1000).then(() => host.shot("05-tv-river")));
    if (dice && g.phase === "turn" && g.actors.length === 1) {
      const seat = g.actors[0];
      const pad = bySeat(seat);
      await waitFor(() => pad.view()?.tavern?.turn === g.turn, 4000, "Handy-Ansicht");
      const me = pad.view().tavern.me;
      const bids = g.dice.history.length;
      if (me.legal.forcedLiar || (me.legal.liar && bids >= 2 + (g.round % 3))) {
        await once("pad-liar", () => pad.shot("04-pad-before-call"));
        const spot = me.legal.spotOn && g.round % 2 === 0;
        await pad.click(spot ? "PUNKTGENAU" : "LÜGNER");
      } else {
        const first = !shots.has("pad-peek");
        await touch(pad, await center(pad, ".cup-peek"), first ? 500 : 60, first ? () => once("pad-peek", () => pad.shot("04-pad-peek")) : undefined);
        // Augenzahl über die Würfelknöpfe, gelegentlich einen Würfel mehr.
        const face = 2 + ((g.turn + seat) % 5);
        await pad.ev(`document.querySelectorAll(".bid-face")[${face - 1}]?.click(), true`);
        if (g.turn % 4 === 0) await pad.ev(`document.querySelector('[aria-label="Ein Würfel mehr"]:not(:disabled)')?.click(), true`);
        await sleep(120);
        await once("pad-bid", () => pad.shot("04-pad-bid"));
        await pad.until(`[...document.querySelectorAll("button")].some(b => b.textContent.startsWith("Bieten") && !b.disabled)`, 3000);
        await pad.click("Bieten");
        await once("tv-bid", () => sleep(350).then(() => host.shot("04-tv-bid")));
      }
      await waitFor(() => tv().turn !== g.turn, 5000, "Zug verarbeitet");
      continue;
    }
    if (dice && g.phase === "reveal" && beat === "count")
      await once("pad-count", () => bySeat(g.dice.reveal.caller).shot("05-pad-count"));
    if (dice && g.phase === "deal") await once("tv-roll", () => sleep(500).then(() => host.shot("03-tv-roll")));
    if (g.phase === "turn" && g.actors.length === 1) {
      const seat = g.actors[0];
      const pad = bySeat(seat);
      await waitFor(() => pad.view()?.tavern?.turn === g.turn, 4000, "Handy-Ansicht");
      const me = pad.view().tavern.me;
      // Varianten: Sonderkarten bevorzugt legen und sofort anzweifeln, damit ihre Wirkung sicher vorkommt.
      const special = (me.hand ?? []).findIndex((c) => ["devil", "master", "chaos"].includes(c.rank));
      if (me.legal.forcedLiar || (me.legal.liar && g.deck.last && (plays % (full ? 2 : 3) === (full ? 1 : 2) || specialLast))) {
        await once("pad-liar", () => pad.shot("04-pad-before-liar"));
        await pad.click("LÜGNER");
        specialLast = false;
      } else {
        await once("pad-peek", () => toggleHand(pad));
        const index = special >= 0 ? special : 0;
        specialLast = special >= 0;
        await touch(pad, await center(pad, ".fan-card", index));
        await pad.until(`document.querySelectorAll(".fan-card.chosen").length === 1`, 3000);
        await once("pad-chosen", () => pad.shot("04-pad-chosen"));
        await pad.click("legen");
        plays++;
        await once("tv-play", () => sleep(350).then(() => host.shot("04-tv-play")));
      }
      await waitFor(() => tv().turn !== g.turn, 5000, "Zug verarbeitet");
      continue;
    }
    if (g.phase === "aim") {
      for (const seat of g.actors) {
        const pad = bySeat(seat);
        await pad.until(`!!document.querySelector(".aim-target:not(:disabled)")`, 4000);
        await pad.ev(`document.querySelector(".aim-target").click(), true`);
        await pad.until(`!!document.querySelector(".trigger:not(:disabled)")`, 3000);
        await once("aim", async () => {
          await sleep(500);
          await host.shot("06-tv-aim");
          await pad.shot("06-pad-aim");
        });
        await touch(pad, await center(pad, ".trigger"), 1000);
      }
      await waitFor(() => tv().phase !== "aim", 4000, "Zielen verarbeitet");
      continue;
    }
    if (g.phase === "trigger") {
      if (g.actors.length > 1) await once("trigger-group", () => sleep(700).then(() => host.shot("06-tv-trigger-group")));
      for (const seat of g.actors) {
        const pad = bySeat(seat);
        await pad.until(`!!document.querySelector(".trigger:not(:disabled)")`, 4000);
        await once("trigger", async () => {
          await sleep(500);
          await host.shot("06-tv-trigger");
          await pad.shot("06-pad-trigger");
        });
        await touch(pad, await center(pad, ".trigger"), 1000);
      }
      await waitFor(() => tv().phase !== "trigger", 4000, "Abzug verarbeitet");
      continue;
    }
    if (g.phase === "roundEnd") await once("roundEnd", () => host.shot("08-tv-roundEnd"));
    await sleep(80);
  }
  await sleep(1500);
  await host.shot("09-tv-finished");
  const end = tv();
  console.log("Sieger:", end.seats.find((s) => s.seat === end.winner)?.name ?? "das Haus", "· Runden:", end.round);
  console.log("Gesehene Beats:", [...shots].filter((k) => k.startsWith("tv-")).join(" "));
  for (const [i, p] of players.entries()) await p.shot("10-pad-end-" + names[i]);
  for (const p of [host, ...players])
    if (await p.overflow()) {
      console.log("ÜBERLAUF:", p.name);
      process.exitCode = 1;
    }
  const three = (p) => (requests.get(p.sessionId) ?? []).some((u) => /three-.*\.js/.test(u));
  console.log("Three.js geladen – TV:", three(host), "· Handys:", players.map(three));
  if (players.some(three)) process.exitCode = 1;

  // Revanche ohne WebGL: TV neu laden mit abgeschaltetem WebGL → flacher Fallback.
  await send(
    "Page.addScriptToEvaluateOnNewDocument",
    { source: `HTMLCanvasElement.prototype.getContext = ((get) => function (type, ...a) { return /webgl/.test(type) ? null : get.call(this, type, ...a); })(HTMLCanvasElement.prototype.getContext);` },
    host.sessionId,
  );
  await send("Page.reload", {}, host.sessionId);
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Revanche") && !b.disabled)`, 10000);
  await host.click("Revanche");
  await host.until(`!!document.querySelector(".setup")`);
  await host.click("Runde geben");
  await waitFor(() => tv()?.phase === "turn", 8000, "Revanche-Zug");
  await host.until(`!!document.querySelector(".bar-hud.hud-flat") && !document.querySelector(".loading")`, 8000);
  await sleep(400);
  await host.shot("11-tv-fallback");
  console.log(
    "Revanche: neue Partie",
    tv().id !== end.id,
    dice ? "· Flaschen voll" : poker ? "· alle leben mit Ante" : "· Abzüge zurückgesetzt",
    tv().seats.every((s) => (dice ? s.lives === 2 : poker ? s.alive && s.stake === 1 : s.pulls === 0)),
  );
  if (full) console.log("Revanche: echtes Deck", JSON.stringify(tv().deck?.full), "· Plätze", tv().seats.length);
  // Im Fallback-Teil ist WebGL absichtlich abgeschaltet; diese Meldung von Three.js ist erwartet.
  const real = logs.filter((l) => !l.includes("Error creating WebGL context"));
  console.log("Fehler im Browser:", real.length ? real : "keine");
  console.log("Screenshots:", outDir);
  if (real.length) process.exitCode = 1;
} catch (e) {
  console.error("ABBRUCH", e.message, logs);
  process.exitCode = 1;
} finally {
  ws.close();
  chrome.kill();
}
