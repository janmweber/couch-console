// Spielt den Boxkampf in Chrome headless: ein TV (1280 × 720) und ein bzw. zwei Handys (390 × 844)
// in getrennten Browserprofilen. Schläge, Deckung und Ausweichen laufen als echte Touch-Events über die
// Oberfläche. Am Ende wird dreimal zwischen Lobby und Boxen gewechselt und geprüft, dass die 3D-Szene
// alles freigibt (renderer.info.memory = 0) und keine WebGL-Kontexte liegen bleiben.
//
// Voraussetzung: laufender Server (`npm start`), Chrome bzw. Chromium installiert.
//   node scripts/boxing-browser.mjs [ai|duel|motion] [Ausgabeordner]
// Umgebung: BASE_URL (Standard http://localhost:3000), CHROME (Pfad zur Chrome-Binary).
import { spawn } from "node:child_process";
import { createClassifier } from "../src/client/boxing/gesture.ts";
import { isMove } from "../src/shared/boxing.ts";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const [, , scenario = "ai", outDir = path.join(os.tmpdir(), "couch-boxing-browser")] = process.argv;
const motion = scenario === "motion";
const mode = motion ? "duel" : scenario;
if (mode !== "ai" && mode !== "duel") {
  console.error("Modus muss ai, duel oder motion sein.");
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
const debugPort = 9334;
fs.mkdirSync(outDir, { recursive: true });
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--remote-debugging-port=" + debugPort,
    "--user-data-dir=" + outDir + "/profile",
    "--no-first-run",
    "--enable-unsafe-swiftshader",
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
const moves = [];
const logs = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  } else if (motion && m.method === "Network.webSocketFrameSent") {
    const p = m.params.response.payloadData;
    if (p.startsWith('42["box",')) moves.push(JSON.parse(p.slice(2))[3]);
  } else if (m.method === "Network.webSocketFrameReceived") {
    const p = m.params.response.payloadData;
    if (p.startsWith("42")) {
      const [name, view] = JSON.parse(p.slice(2));
      if (name === "view") views.set(m.sessionId, view);
    }
  } else if (
    m.method === "Runtime.exceptionThrown" ||
    (m.method === "Runtime.consoleAPICalled" && m.params.type === "error")
  )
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
  if (motion && mobile)
    await send("Browser.setDownloadBehavior", { browserContextId, behavior: "allow", downloadPath: path.resolve(outDir) });
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile }, sessionId);
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId);
  if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sessionId);
  for (const d of ["Page", "Runtime", "Network"]) await send(d + ".enable", {}, sessionId);
  const ev = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw Error(name + ": " + JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result.value;
  };
  const box = (sel) =>
    ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); if (!r) throw Error("fehlt: ${sel}"); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
  const touch = (type, points) => send("Input.dispatchTouchEvent", { type, touchPoints: points }, sessionId);
  return {
    name,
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
      ev(`(() => { const b = [...document.querySelectorAll("button")].find(b => b.textContent.includes(${JSON.stringify(text)}) && !b.disabled && b.offsetParent); if (!b) throw Error("Knopf fehlt: " + ${JSON.stringify(text)}); b.click(); return true; })()`),
    overflow: () =>
      ev(`document.scrollingElement.scrollHeight > innerHeight + 1 || [...document.querySelectorAll(".box-pad, .box-tv, .box-panel")].some(e => e.scrollHeight > e.clientHeight + 1)`),
    // Touch-Geste in einem Element: rx/ry relativ (0..1), dx/dy in Pixeln.
    async gesture(sel, rx, ry, dx = 0, dy = 0, hold = 30, id = 1) {
      const r = await box(sel);
      const x = r.x + r.w * rx,
        y = r.y + r.h * ry;
      await touch("touchStart", [{ x, y, id }]);
      await sleep(hold / 2);
      if (dx || dy) await touch("touchMove", [{ x: x + dx, y: y + dy, id }]);
      await sleep(hold / 2);
      await touch("touchEnd", []);
    },
    async press(sel, id = 2) {
      const r = await box(sel);
      await touch("touchStart", [{ x: r.x + r.w / 2, y: r.y + r.h / 2, id }]);
    },
    release: () => touch("touchEnd", []),
  };
}
const setInput = (sel, v) =>
  `(() => { const el = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`;
const fighter = (p, corner) => p.view().boxing.corners[corner];
function check(ok, text) {
  if (!ok) {
    console.log("FEHLER:", text);
    process.exitCode = 1;
  } else console.log("ok:", text);
}

try {
  const host = await page("tv", 1280, 720, false);
  await host.go(base + "/");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Raum erstellen") && !b.disabled)`);
  await host.click("Raum erstellen");
  await host.until(`/^[A-Z]{5}$/.test(document.querySelector(".invite h1")?.textContent ?? "")`);
  const code = await host.ev(`document.querySelector(".invite h1").textContent`);
  const names = mode === "duel" ? ["Ada", "Ben"] : ["Ada"];
  const players = [];
  for (const name of names) {
    const p = await page(name, 390, 844, true);
    await p.go(base + "/join/" + code + (motion && name === "Ada" ? "?motionDebug=1" : ""));
    await p.until(`!!document.querySelector("input[autocomplete=nickname]") && [...document.querySelectorAll("button")].some(b => b.textContent.includes("Beitreten") && !b.disabled)`);
    await p.ev(setInput("input[autocomplete=nickname]", name));
    await p.click("Beitreten");
    await p.until(`document.body.textContent.includes("Hi, ${name}")`);
    players.push(p);
  }
  const [ada, ben] = players;

  async function open(round) {
    await host.click("Boxkampf starten");
    await sleep(250);
    await host.click(mode === "duel" ? "60 s" : "Leicht");
    if (mode === "ai") await host.click("60 s");
    if (round === 0) await host.shot("01-dialog");
    await host.click("Ring frei!");
    await host.until(`!!document.querySelector(".box-tv")`);
    for (const p of players) await p.until(`!!document.querySelector(".box-pad")`);
  }
  if (motion) {
    // Freigabe und Messreihen lokal simulieren. Ben lehnt die Freigabe ab.
    for (const p of players)
      await p.ev(`(() => {
        window.prompts = 0;
        for (const sensor of [DeviceMotionEvent, DeviceOrientationEvent])
          sensor.requestPermission = async () => { prompts++; return "${p === ada ? "granted" : "denied"}"; };
      })()`);
    await ada.ev(`(() => {
      window.tilt = 0;
      window.strike = axis => { window.axis = axis; window.remaining = 5; };
      setInterval(() => {
        const a = {x: 0, y: 0, z: 0};
        if (window.remaining > 0) { a[axis] = axis === "z" ? -33 : 33; window.remaining--; }
        dispatchEvent(new DeviceOrientationEvent("deviceorientation", {beta: 75, gamma: tilt}));
        dispatchEvent(new DeviceMotionEvent("devicemotion", {interval: 16, acceleration: a,
          accelerationIncludingGravity: {...a, y: a.y + 9.81}}));
      }, 16);
    })()`);
  }
  await open(0);
  await sleep(1200);
  await host.shot("02-tv-brief");
  await ada.shot("03-pad-brief");
  if (motion) {
    check(await ada.ev("prompts === 0"), "Freigabe erst beim Klick");
    await ben.click("Bereit!");
    await ben.until('document.body.textContent.includes("nicht erlaubt")');
    await ben.shot("03-pad-denied");
    await ada.click("Bereit!");
    await ada.until('document.body.textContent.includes("Probeschläge 0/3")');
    check(await ada.ev("prompts === 2"), "Beide Freigaben");
    for (const [i, axis] of ["z", "x", "y"].entries()) {
      await ada.ev("strike('" + axis + "')");
      await ada.until('document.body.textContent.includes("Probeschläge ' + (i + 1) + '/3")');
      await sleep(350);
    }
    await ada.shot("03-pad-practice");
    check(!moves.length, "Keine Aktionen bei Probeschlägen");
  } else {
    for (const p of players) await p.click("Touch");
  }
  for (const p of players) await p.click("Bereit!");
  await host.until(`document.querySelector(".box-tv")?.classList.contains("intro")`);
  await sleep(500);
  await host.shot("04-tv-intro");
  await host.until(`document.querySelector(".box-tv")?.classList.contains("fight")`, 6000);
  await sleep(600);
  await host.shot("05-tv-fight");
  await ada.shot("06-pad-fight");
  check(!(await ada.overflow()), "Handy ohne Überlauf");
  check(!(await host.overflow()), "TV ohne Überlauf");
  const tiles = await host.ev(`document.querySelectorAll(".box-tile").length`);
  check(tiles === (mode === "duel" ? 2 : 1), (mode === "duel" ? "Split-Screen" : "Vollbild") + " mit " + tiles + " Kachel(n)");

  if (motion) {
    const before = new Set(fs.readdirSync(outDir));
    await ada.click("Aufnahme starten");
    await ada.until('document.body.textContent.includes("Aufnahme stoppen")');
    await ada.ev("strike('z')");
    await sleep(400);
    check(fighter(host, 0).stats.thrown === 1, "Bewegung ergibt genau einen Schlag");
    await ada.ev("tilt = -25");
    await sleep(250);
    check(fighter(host, 0).lean === -1, "Neigung nach links");
    await ada.ev("tilt = 0");
    await sleep(250);
    await ada.press(".box-hold.guard");
    await sleep(250);
    check(fighter(host, 0).guard && !fighter(host, 0).lean, "Deckung nach Ausweichen");
    await ada.release();
    await sleep(250);
    await ada.click("Aufnahme stoppen");
    await sleep(400);
    const file = fs.readdirSync(outDir).find(f => !before.has(f) && /^boxing-motion-.*\.json$/.test(f));
    const trace = JSON.parse(fs.readFileSync(path.join(outDir, file), "utf8"));
    check(trace.motion.length > 10 && trace.orientation.length > 10 && trace.calibration.g0.length === 3 &&
      trace.events.map(e => e.move.t).join() === "punch,lean,lean,guard,guard", "Lokaler JSON-Download");
    const classifier = createClassifier(trace);
    const replay = trace.motion.flatMap(sample => classifier.push(sample).map(move => ({ t: sample.t, move })));
    check(JSON.stringify(replay) === JSON.stringify(trace.events.filter(e => e.move.t !== "guard")),
      "Replay entspricht lokalen Gesten mit Zeitstempeln");
    check(moves.map(m => m.t).join() === "ready,ready,punch,lean,lean,guard,guard" && moves.every(isMove),
      "Nur diskrete Socket-Aktionen");
    await ada.click("Touch");
    await ada.until('!!document.querySelector(".box-strike")');
    await ada.shot("06-pad-touch");
  }

  // Touch: Gerade (Tipp), Haken (seitlich), Uppercut (nach oben), Körper (unteres Band).
  // Gegen die KI kann Ada gerade benommen sein (dann verfällt ein Schlag): bis zu dreimal tippen.
  const thrown0 = fighter(host, 0).stats.thrown;
  for (let i = 0; i < 3 && fighter(host, 0).stats.thrown === thrown0; i++) {
    await ada.gesture(".box-strike.left", 0.5, 0.3);
    await sleep(500);
  }
  check(fighter(host, 0).stats.thrown === thrown0 + 1, "Tipp oben links = Schlag");
  check(host.view().boxing.corners[0].action?.kind === "jab", "Tipp = Gerade");
  await ada.gesture(".box-strike.right", 0.4, 0.3, 70, 4);
  await sleep(120);
  check(host.view().boxing.corners[0].action?.kind === "hook", "seitlich wischen = Haken");
  await host.shot("07-tv-hook");
  await sleep(700);
  await ada.gesture(".box-strike.left", 0.5, 0.45, 2, -80);
  await sleep(150);
  check(host.view().boxing.corners[0].action?.kind === "upper", "nach oben wischen = Uppercut");
  await sleep(900);
  await ada.gesture(".box-strike.right", 0.5, 0.85);
  await sleep(120);
  check(host.view().boxing.corners[0].action?.zone === "body", "unteres Band = Körper");
  await sleep(600);
  // Deckung halten und gleichzeitig ausweichen (Multi-Touch).
  await ada.press(".box-hold.guard", 2);
  await sleep(250);
  check(fighter(host, 0).guard === true, "Deckung gehalten");
  await ada.shot("08-pad-guard");
  await host.shot("09-tv-guard");
  await ada.release();
  await sleep(250);
  check(fighter(host, 0).guard === false, "Deckung losgelassen");
  await ada.press(".box-hold.lean-left", 3);
  await sleep(200);
  check(fighter(host, 0).lean === -1, "Ausweichen links");
  await host.shot("10-tv-lean");
  await ada.release();
  await sleep(200);
  check(fighter(host, 0).lean === 0, "Ausweichen beendet");
  if (ben) {
    await ben.gesture(".box-strike.left", 0.5, 0.3);
    await sleep(80);
    await host.shot("11-tv-ben-jab");
    await sleep(500);
    check(fighter(host, 1).stats.thrown >= 1, "Ben schlägt für Ecke 1");
    await ben.shot("12-pad-ben");
  } else {
    await sleep(4000);
    check(fighter(host, 1).stats.thrown > 0, "KI schlägt");
    await host.shot("11-tv-ai");
  }
  // Tastatur am Handy.
  const thrown1 = fighter(host, 0).stats.thrown;
  await ada.ev(`(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "q" })); return true; })()`);
  await sleep(200);
  check(fighter(host, 0).stats.thrown === thrown1 + 1, "Taste Q = Haken links");

  // Pause durch den Host, dann Abbruch → Endstand.
  await host.click("Pause");
  await host.until(`!!document.querySelector(".box-pause")`);
  await host.shot("13-tv-paused");
  await ada.shot("14-pad-paused");
  await host.click("Kampf abbrechen");
  await host.until(`document.querySelector(".box-tv")?.classList.contains("finished")`);
  await sleep(400);
  await host.shot("15-tv-finished");
  await ada.shot("16-pad-finished");

  // Drei Wechsel Lobby ↔ Boxen: Szene vollständig freigegeben, keine Kontexte übrig.
  for (let round = 1; round <= 3; round++) {
    await host.click("Zur Spielauswahl");
    await host.until(`!!document.querySelector(".games")`);
    await sleep(200);
    const dbg = await host.ev(`JSON.stringify(window.__boxing)`);
    const d = JSON.parse(dbg);
    check(d.memory.geometries === 0 && d.memory.textures === 0, "Freigabe vor renderer.dispose(): " + dbg);
    check(d.contexts === 0, "keine WebGL-Kontexte übrig (Wechsel " + round + ")");
    if (round === 3) break;
    await open(round);
    if (motion && round === 1) {
      await ben.ev("DeviceMotionEvent.requestPermission = DeviceOrientationEvent.requestPermission = undefined");
      await ben.click("Bereit!");
      await ben.until('document.body.textContent.includes("keine Bewegungsdaten")');
      check(await ben.ev('document.querySelector(".box-modes button:last-child").ariaPressed === "true"'),
        "Ohne Messwerte automatisch Touch");
    }
    await sleep(1500);
    await host.click("Pause");
    await host.until(`!!document.querySelector(".box-pause")`);
    await host.click("Kampf abbrechen");
    await host.until(`document.querySelector(".box-tv")?.classList.contains("finished")`);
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
