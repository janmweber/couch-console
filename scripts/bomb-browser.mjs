// Spielt die Bombenentschärfung in Chrome headless durch: ein TV, mehrere Handys
// in getrennten Browserprofilen. Die Lösungen berechnet das Skript aus den
// Socket.IO-Frames (TV-Regeln + Handy-Plaketten), die Eingaben laufen über die Oberfläche.
//
// Voraussetzung: laufender Server (`npm start`), Chrome bzw. Chromium installiert.
//   node scripts/bomb-browser.mjs [full|eight] [Ausgabeordner]
// Umgebung: BASE_URL (Standard http://localhost:3000), CHROME (Pfad zur Chrome-Binary).
// Screenshots landen im Ausgabeordner (Standard: <tmp>/couch-bomb-browser).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { answer } from "../src/server/bombGen.ts";

const [, , mode = "full", outDir = path.join(os.tmpdir(), "couch-bomb-browser")] = process.argv;
if (mode !== "full" && mode !== "eight") {
  console.error("Modus muss full oder eight sein.");
  process.exit(2);
}
const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const chromePath =
  process.env.CHROME ??
  {
    win32: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  }[process.platform] ??
  "google-chrome";
const debugPort = 9333;
fs.mkdirSync(outDir, { recursive: true });
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--remote-debugging-port=" + debugPort,
    "--user-data-dir=" + outDir + "/profile",
    "--no-first-run",
    "--autoplay-policy=no-user-gesture-required",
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
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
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
    overflow: () => ev(`document.scrollingElement.scrollHeight > innerHeight + 1 || [...document.querySelectorAll(".bomb-pad, .bomb-tv")].some(e => e.scrollHeight > e.clientHeight + 1)`),
  };
}
const setInput = (sel, v) =>
  `(() => { const el = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`;

async function perform(p, move) {
  const js = {
    cut: `document.querySelectorAll(".wire")[${move.wire}].click(); await w();`,
    switches: `const t = ${JSON.stringify(move.up)}; for (const [i, b] of [...document.querySelectorAll(".toggle")].entries()) if ((b.getAttribute("aria-pressed") === "true") !== t[i]) { b.click(); await w(); }`,
    code: `const t = ${JSON.stringify(move.digits)}; for (const [i, col] of [...document.querySelectorAll(".wheel-col")].entries()) { while (+col.querySelector("output").textContent !== t[i]) { col.querySelector("button").click(); await w(); } }`,
  }[move.kind];
  await p.ev(`(async () => { const w = () => new Promise(r => setTimeout(r, 30)); ${js} document.querySelector(".confirm").click(); return true; })()`);
}
function solve(host, players) {
  const tv = host.view().bomb;
  const badges = new Map(players.map((p) => [p.view().player.seat, p.view().bomb.badge]));
  return players.map((p) => {
    const seat = p.view().player.seat;
    const rule = tv.rules.find((r) => r.seat === seat).rule;
    return answer({ seat, rule, module: p.view().bomb.module }, badges);
  });
}
function wrong(move) {
  if (move.kind === "cut") return { kind: "cut", wire: move.wire ? 0 : 1 };
  if (move.kind === "switches") return { kind: "switches", up: move.up.map((u, i) => (i ? u : !u)) };
  return { kind: "code", digits: move.digits.map((d, i) => (i ? d : (d % 9) + 1)) };
}

try {
  const host = await page("tv", 1280, 720, false);
  await host.go(base + "/");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Raum erstellen") && !b.disabled)`);
  await host.click("Raum erstellen");
  await host.until(`/^[A-Z]{5}$/.test(document.querySelector(".invite h1")?.textContent ?? "")`);
  const code = await host.ev(`document.querySelector(".invite h1").textContent`);
  const names = mode === "eight" ? ["Ada", "Ben", "Cem", "Dana", "Eli", "Finn", "Gül", "Hannelore-Sophie"] : ["Ada", "Ben", "Cem"];
  const players = [];
  for (const name of names) {
    const p = await page(name, 390, 844, true);
    await p.go(base + "/join/" + code);
    await p.until(`!!document.querySelector("input[autocomplete=nickname]") && [...document.querySelectorAll("button")].some(b => b.textContent.includes("Beitreten") && !b.disabled)`);
    await p.ev(setInput("input[autocomplete=nickname]", name));
    await p.click("Beitreten");
    await p.until(`document.body.textContent.includes("Hi, ${name}")`);
    players.push(p);
  }
  await host.click("Bombenentschärfung starten");
  await sleep(300);
  if (mode === "eight") await host.click("Mit Merkmalen");
  await host.shot("01-dialog");
  await host.click("Bombe scharf machen");
  await host.until(`!!document.querySelector(".bomb-tv")`);
  await sleep(400);
  await host.shot("02-tv-intro");
  await players[0].shot("03-pad-intro");
  await host.until(`document.querySelector(".bomb-tv")?.classList.contains("armed")`, 5000);
  await sleep(300);
  await host.shot("04-tv-armed");
  for (const [i, p] of players.entries()) {
    await p.shot("05-pad-" + i + "-" + p.view().bomb.module.kind);
    if (await p.overflow()) {
      console.log("ÜBERLAUF auf Handy", p.name);
      process.exitCode = 1;
    }
  }
  if (await host.overflow()) {
    console.log("ÜBERLAUF am TV");
    process.exitCode = 1;
  }
  if (mode === "eight") {
    // Zweiter Zünder mit Merkmal-Regeln, dann drei Fehler.
    let moves = solve(host, players);
    for (const [i, p] of players.entries()) await perform(p, moves[i]);
    await host.until(`document.querySelector(".bomb-tv")?.classList.contains("armed") && document.body.textContent.includes("Zünder 2 / 3")`, 9000);
    await sleep(300);
    await host.shot("06-tv-stage2-merkmale");
    for (const [i, p] of players.slice(0, 3).entries()) await p.shot("07-pad-stage2-" + i + "-" + p.view().bomb.module.kind);
    moves = solve(host, players);
    await perform(players[0], wrong(moves[0]));
    await sleep(150);
    await host.shot("08-tv-strike");
    await players[0].shot("09-pad-strike");
    await perform(players[1], wrong(moves[1]));
    await sleep(700);
    await perform(players[2], wrong(moves[2]));
    await host.until(`document.querySelector(".bomb-tv")?.classList.contains("exploded")`);
    await sleep(1900);
    await host.shot("10-tv-exploded");
    await players[0].shot("11-pad-exploded");
  } else {
    for (let stage = 1; stage <= 3; stage++) {
      const moves = solve(host, players);
      if (stage === 1) {
        await perform(players[0], wrong(moves[0]));
        await sleep(120);
        await host.shot("06-tv-strike");
        await players[0].shot("07-pad-strike");
        await sleep(700);
      }
      for (const [i, p] of players.entries()) {
        await perform(p, moves[i]);
        if (i === 0 && stage === 2) {
          await sleep(150);
          await p.shot("08-pad-solved");
        }
      }
      if (stage < 3) {
        await sleep(200);
        await host.shot("09-tv-cleared-" + stage);
        await host.until(`document.querySelector(".bomb-tv")?.classList.contains("armed") && document.body.textContent.includes("Zünder ${stage + 1} / 3")`, 9000);
        await sleep(200);
        await host.shot("10-tv-stage-" + (stage + 1));
        for (const [i, p] of players.entries()) await p.shot("11-pad-stage" + (stage + 1) + "-" + i + "-" + p.view().bomb.module.kind);
      }
    }
    await host.until(`document.querySelector(".bomb-tv")?.classList.contains("finale")`);
    await players[0].ev(`(() => { document.querySelector(".hold").dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })); return true; })()`);
    await players[1].ev(`(() => { document.querySelector(".hold").dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })); return true; })()`);
    await sleep(400);
    await host.shot("12-tv-finale");
    await players[0].shot("13-pad-finale");
    await players[2].ev(`(() => { document.querySelector(".hold").dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })); return true; })()`);
    await host.until(`document.querySelector(".bomb-tv")?.classList.contains("defused")`, 5000);
    await sleep(1900);
    await host.shot("14-tv-defused");
    await players[1].shot("15-pad-defused");
    await host.click("Neue Bombe");
    await host.until(`document.querySelector(".bomb-tv")?.classList.contains("intro")`);
    console.log("Revanche gestartet, Zünder:", host.view().bomb.stage, "Fehler:", host.view().bomb.strikes);
    await host.click("Zur Spielauswahl").catch(() => {});
  }
  console.log("Fehler im Browser:", logs.length ? logs : "keine");
  console.log("Screenshots:", outDir);
  if (logs.length) process.exitCode = 1;
} catch (e) {
  console.error("ABBRUCH", e.message, logs);
  process.exitCode = 1;
} finally {
  ws.close();
  chrome.kill();
}
