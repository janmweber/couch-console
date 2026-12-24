// Spielt die Bombenentschärfung in Chrome headless durch: ein TV, mehrere Handys
// in getrennten Browserprofilen. Die Lösungen berechnet das Skript aus den
// Socket.IO-Frames (TV-Regeln + Handy-Plaketten), die Eingaben laufen über die Oberfläche.
// Prüft außerdem den 3D-Bunker am TV: Namensschilder im Bild, kein Three.js auf Handys,
// fünfmal Spielauswahl ↔ Bombe mit vollständig freigegebenem Grafikspeicher und den 2D-Fallback ohne WebGL.
//
// Voraussetzung: laufender Server (`npm start`), Chrome bzw. Chromium installiert.
//   node scripts/bomb-browser.mjs [full|eight] [Ausgabeordner]
// Umgebung: BASE_URL (Standard http://localhost:3000), CHROME (Pfad zur Chrome-Binary), DEBUG_PORT (Standard 9333).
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
const title = "Keep Talking and Nobody Explodes";
const debugPort = Number(process.env.DEBUG_PORT ?? 9333);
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
// Antwortet Chrome nicht, bricht das Skript ab, statt endlos zu warten.
function send(method, params = {}, sessionId, ms = 20000) {
  return new Promise((res, rej) => {
    const id = ++next;
    const timer = setTimeout(() => (pending.delete(id), rej(Error(method + ": keine Antwort von Chrome"))), ms);
    pending.set(id, (m) => {
      clearTimeout(timer);
      if (m.error) rej(Error(method + ": " + m.error.message));
      else res(m.result);
    });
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
      // Bei stehenden Seiten bleibt die erste Aufnahme gelegentlich aus, die zweite kommt dann.
      const take = () => send("Page.captureScreenshot", { format: "png" }, sessionId, 4000);
      const { data } = await take().catch(take);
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
    keys: `for (const k of ${JSON.stringify(move.order)}) { document.querySelectorAll(".key")[k].click(); await w(); }`,
    code: `const t = ${JSON.stringify(move.digits)}; for (const [i, col] of [...document.querySelectorAll(".wheel-col")].entries()) { while (+col.querySelector("output").textContent !== t[i]) { col.querySelector("button").click(); await w(); } }`,
  }[move.kind];
  await p.ev(`(async () => { const w = () => new Promise(r => setTimeout(r, 30)); ${js} document.querySelector(".confirm").click(); return true; })()`);
}
const loadsThree = (p) => (requests.get(p.sessionId) ?? []).some((u) => /three-.*\.js/.test(u));
// Wartet auf den 3D-Bunker und zählt die sichtbaren Namensschilder.
async function bunker(host, count) {
  await host.until(`document.querySelector(".bomb-tv")?.classList.contains("three")`, 10000);
  await sleep(500);
  const shown = await host.ev(
    `[...document.querySelectorAll(".plate")].filter(p => p.style.getPropertyValue("--x") && getComputedStyle(p).opacity !== "0").length`,
  );
  if (shown !== count) {
    console.log("NAMENSSCHILDER:", shown, "statt", count);
    process.exitCode = 1;
  }
  // Schilder dürfen sich nicht überdecken – sonst stimmt die Kamera nicht.
  const overlaps = await host.ev(`(() => {
    const r = [...document.querySelectorAll(".plate")].map(p => p.getBoundingClientRect());
    let n = 0;
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++)
      if (r[i].left < r[j].right - 4 && r[j].left < r[i].right - 4 && r[i].top < r[j].bottom - 4 && r[j].top < r[i].bottom - 4) n++;
    return n;
  })()`);
  if (overlaps) {
    console.log("NAMENSSCHILDER überlappen:", overlaps);
    process.exitCode = 1;
  }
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
  if (move.kind === "keys")
    return { kind: "keys", order: move.order.length > 1 ? [...move.order].reverse() : [(move.order[0] + 1) % 4] };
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
  await host.click(title);
  await host.until(`!!document.querySelector(".bomb-prep")`);
  if (mode === "eight") await host.click("Mit Merkmalen");
  await sleep(300);
  await host.shot("01-tv-setup");
  await players[0].shot("01-pad-setup");
  await host.click("Los geht");
  await host.until(`!!document.querySelector(".bomb-tv")`);
  await sleep(400);
  await host.shot("02-tv-intro");
  await players[0].shot("03-pad-intro");
  await host.until(`document.querySelector(".bomb-tv")?.classList.contains("armed")`, 5000);
  await bunker(host, players.length);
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
    for (const [i, p] of players.entries())
      if (i < 3 || p.view().bomb.module.kind === "keypad") await p.shot("07-pad-stage2-" + i + "-" + p.view().bomb.module.kind);
    // Tastenfeld mit zwei angetippten Tasten (noch nicht bestätigt).
    const keyPad = players.find((p) => p.view().bomb.module.kind === "keypad");
    if (keyPad) {
      await keyPad.ev(`(async () => { const k = document.querySelectorAll(".key"); k[2].click(); await new Promise(r => setTimeout(r, 50)); k[0].click(); await new Promise(r => setTimeout(r, 80)); return true; })()`);
      await keyPad.shot("07-pad-keypad-pressed");
      if (await keyPad.overflow()) {
        console.log("ÜBERLAUF auf Handy", keyPad.name);
        process.exitCode = 1;
      }
      await keyPad.click("Löschen");
    }
    moves = solve(host, players);
    await perform(players[0], wrong(moves[0]));
    await sleep(150);
    await host.shot("08-tv-strike");
    await players[0].shot("09-pad-strike");
    await perform(players[1], wrong(moves[1]));
    await sleep(700);
    await perform(players[2], wrong(moves[2]));
    await host.until(`document.querySelector(".bomb-tv")?.classList.contains("exploded")`);
    await sleep(600);
    await host.shot("10-tv-exploded-3d");
    await sleep(1300);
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
    // Fünfmal Spielauswahl ↔ Bombe: jede Szene muss beim Abbau ihren Grafikspeicher ganz freigeben.
    for (let round = 0; round < 5; round++) {
      await host.until(`document.querySelector(".bomb-tv")?.classList.contains("armed")`, 8000);
      await bunker(host, players.length);
      const moves = solve(host, players);
      for (let i = 0; i < 3; i++) await perform(players[i], wrong(moves[i]));
      await host.until(`document.querySelector(".bomb-tv")?.classList.contains("exploded")`);
      await sleep(300);
      await host.click("Zur Spielauswahl");
      await host.until(`!document.querySelector(".bomb-tv") && [...document.querySelectorAll("button")].some(b => b.textContent.includes("${title}"))`);
      await host.click(title);
      await host.until(`!!document.querySelector(".bomb-prep")`);
      await host.click("Los geht");
      await host.until(`!!document.querySelector(".bomb-tv")`);
    }
    // Erst zählen, wenn auch die letzte Szene steht.
    await host.until(`document.querySelector(".bomb-tv")?.classList.contains("armed")`, 8000);
    await bunker(host, players.length);
    const stats = JSON.parse(await host.ev(`JSON.stringify(window.__couch3d ?? null)`));
    const leaks = stats?.releases.filter((r) => r.geometries || r.textures) ?? [];
    console.log("3D-Szenen aufgebaut:", stats?.mounts, "· abgebaut:", stats?.releases.length, "· Reste:", leaks.length ? leaks : "keine");
    if (!stats || stats.mounts < 7 || stats.releases.length < 6 || leaks.length) process.exitCode = 1;

    // Ohne WebGL: TV neu laden, die laufende Bombe erscheint als 2D-Fallback.
    await send(
      "Page.addScriptToEvaluateOnNewDocument",
      { source: `HTMLCanvasElement.prototype.getContext = ((get) => function (type, ...a) { return /webgl/.test(type) ? null : get.call(this, type, ...a); })(HTMLCanvasElement.prototype.getContext);` },
      host.sessionId,
    );
    await send("Page.reload", {}, host.sessionId);
    await host.until(`!!document.querySelector(".bomb-tv .bomb-art") && !document.querySelector(".bomb-tv.three")`, 10000);
    await sleep(1500);
    if (await host.ev(`!!document.querySelector(".bomb-tv.three") || !document.querySelector("canvas.bunker[hidden]")`)) {
      console.log("FALLBACK: 3D trotz abgeschaltetem WebGL");
      process.exitCode = 1;
    }
    await host.shot("16-tv-fallback");
    await host.until(`document.querySelector(".bomb-tv")?.classList.contains("armed")`, 8000);
    const moves = solve(host, players);
    await perform(players[0], moves[0]);
    await host.until(`!!document.querySelector(".rule-list li.done")`, 4000);
    console.log("Fallback ohne WebGL spielbar: Modul gelöst");
  }
  console.log("Three.js geladen – TV:", loadsThree(host), "· Handys:", players.map(loadsThree));
  if (!loadsThree(host) || players.some(loadsThree)) process.exitCode = 1;
  // Ohne WebGL meldet Three.js den fehlenden Kontext; das ist im Fallback-Teil erwartet.
  const real = logs.filter((l) => !l.includes("WebGL"));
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
