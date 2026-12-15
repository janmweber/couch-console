// Spielt den Museums-Einbruch in Chrome headless: ein TV (1280 × 720) und drei Handys
// (390 × 844) in getrennten Browserprofilen. Eingaben laufen über die Oberfläche (Pointer-Events
// auf dem SVG-Grundriss), Prüfungen über die mitgeschnittenen Socket.IO-Frames.
//
// Voraussetzung: laufender Server (`npm start`), Chrome bzw. Chromium installiert.
//   node scripts/heist-browser.mjs [Ausgabeordner]
// Umgebung: BASE_URL (Standard http://localhost:3000), CHROME (Pfad zur Chrome-Binary).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const [, , outDir = path.join(os.tmpdir(), "couch-heist-browser")] = process.argv;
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
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "about:blank",
  ],
  { stdio: "ignore" },
);
// Alle View-Frames je Seite, für die Zero-Leak-Prüfung.
const frames = [];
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
      if (name === "view") {
        views.set(m.sessionId, view);
        frames.push({ sessionId: m.sessionId, view });
      }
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
    overflow: () => ev(`document.scrollingElement.scrollHeight > innerHeight + 1 || [...document.querySelectorAll(".heist-pad, .heist-tv, .heist-card")].some(e => e.scrollHeight > e.clientHeight + 1)`),
  };
}
const setInput = (sel, v) =>
  `(() => { const el = document.querySelector(${JSON.stringify(sel)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`;
// Tippt auf eine Kachel des Grundrisses (oder zieht dorthin) – über echte Pointer-Events am SVG.
const pointer = (type, x, z) =>
  `(() => { const svg = document.querySelector("svg.plan"); if (!svg) return false; const m = svg.querySelector("g").getScreenCTM(); const p = new DOMPoint(${x}, ${z}).matrixTransform(m); svg.dispatchEvent(new PointerEvent(${JSON.stringify(type)}, { bubbles: true, clientX: p.x, clientY: p.y, pointerId: 7, buttons: ${type === "pointerup" ? 0 : 1}, isPrimary: true })); return true; })()`;
async function tap(p, col, row) {
  await p.ev(pointer("pointerdown", col + 0.5, row + 0.5));
  await sleep(60);
  await p.ev(pointer("pointerup", col + 0.5, row + 0.5));
}
function seatOf(p) {
  return p.view().player.seat;
}

try {
  const host = await page("tv", 1280, 720, false);
  await host.go(base + "/");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Raum erstellen") && !b.disabled)`);
  await host.click("Raum erstellen");
  await host.until(`/^[A-Z]{5}$/.test(document.querySelector(".invite h1")?.textContent ?? "")`);
  const code = await host.ev(`document.querySelector(".invite h1").textContent`);
  const players = [];
  for (const name of ["Ada", "Ben", "Cem"]) {
    const p = await page(name, 390, 844, true);
    await p.go(base + "/join/" + code);
    await p.until(`!!document.querySelector("input[autocomplete=nickname]") && [...document.querySelectorAll("button")].some(b => b.textContent.includes("Beitreten") && !b.disabled)`);
    await p.ev(setInput("input[autocomplete=nickname]", name));
    await p.click("Beitreten");
    await p.until(`document.body.textContent.includes("Hi, ${name}")`);
    players.push(p);
  }
  const [thief, spots, doors] = players;
  await host.click("Museums-Einbruch starten");
  await host.until(`!!document.querySelector(".heist-card")`);
  await host.click("3:00 min");
  await host.click("2 von 5");
  await sleep(300);
  await host.shot("01-tv-setup");
  if (await host.overflow()) {
    console.log("ÜBERLAUF am TV (Setup)");
    process.exitCode = 1;
  }
  await host.click("Einbruch starten");
  await thief.until(`document.body.textContent.includes("Schacht 1")`);
  await thief.click("Schacht 1");
  await sleep(1500);
  await host.shot("02-tv-brief");
  await thief.shot("03-dieb-brief");
  await spots.shot("04-scheinwerfer-brief");
  await host.until(`!!document.querySelector(".heist-canvas")`, 4000).catch(() => console.log("Hinweis: TV nutzt den 2D-Fallback"));
  await thief.until(`document.body.textContent.includes("Schleichen")`, 15000);
  console.log("Stationen:", host.view().heist.members.map((m) => m.name + ":" + (m.thief ? "Dieb" : m.stations.join("+"))).join(" "));
  // Dieb knackt das Gemälde (20,3) von Schacht 1 (16,1) aus.
  await tap(thief, 20, 3);
  await sleep(400);
  await thief.shot("05-dieb-route");
  await thief.until(`document.body.textContent.includes("Knacken")`, 6000);
  await thief.shot("06-dieb-knacken");
  await host.until(`document.querySelector(".hud-loot strong")?.textContent.startsWith("1/")`, 6000);
  await sleep(250);
  await host.shot("07-tv-glas-ping");
  // Türen: Station schließt Tür (15,3), Scheinwerfer S2 schwenkt in den Skulpturenhof.
  await doors.until(`document.body.textContent.includes("Tür antippen")`);
  await tap(doors, 15, 3);
  await sleep(300);
  await doors.shot("08-tueren");
  // Meilenstein 2: Laser, Wachen, Kamera-Fokus, Köder und Störsender – alles über die Oberfläche.
  const check = (label, ok) => {
    console.log((ok ? "ok    " : "FEHLER") + " M2 " + label);
    if (!ok) process.exitCode = 1;
  };
  await doors.click("Laser");
  await doors.click("Takt").catch(() => {});
  await doors.ev(`[...document.querySelectorAll(".heist-laser button")].find(b => b.textContent === "A").click()`);
  await sleep(400);
  check("Lasermuster A über Handy", host.view().heist.lasers.pattern === "A");
  await doors.shot("08b-laser");
  await doors.click("Wachen");
  await tap(doors, 12, 12);
  await sleep(400);
  check("Wache losgeschickt", !!host.view().heist.guards[0].goal || host.view().heist.guards[0].row >= 9);
  await doors.shot("08c-wachen");
  await spots.click("Kameras");
  await spots.ev(`[...document.querySelectorAll(".heist-chips button")].find(b => b.textContent.includes("K1")).click()`);
  await tap(spots, 12, 5);
  await sleep(400);
  check("Kamera K1 fokussiert", host.view().heist.cams[0].focus > 0);
  await spots.shot("08d-kamera");
  await thief.click("Köder");
  await tap(thief, 12, 12);
  await sleep(300);
  await thief.shot("08e-dieb-koeder");

  const decoyEnd = Date.now() + 5000;
  while (Date.now() < decoyEnd && !host.view().heist.pings.some((p) => p.kind === "schritt" && p.room === "Antikensaal")) await sleep(100);
  check("Köder-Ping am TV in Antikensaal", host.view().heist.pings.some((p) => p.kind === "schritt" && p.room === "Antikensaal"));
  check("Köder verbraucht (nur Dieb sieht es)", thief.view().heist.decoys === 1 && !("decoys" in host.view().heist));
  await thief.click("Störsender");
  await thief.shot("08f-dieb-stoersender");
  await thief.click("Kamera 2");
  await sleep(300);
  check("Störsender legt Kamera 2 lahm", host.view().heist.cams[1].down > 0 && /KAMERA 2 GESTÖRT/.test(host.view().heist.ticker?.text ?? ""));
  await host.shot("08g-tv-emp");
  await spots.click("Scheinwerfer");
  // Dieb läuft zur Statue (20,9); S2 verfolgt ihn per Ziehen (der Harness liest dafür die Dieb-Sicht).
  await tap(thief, 20, 9);
  const s2 = { x: 22.8, z: 7.5 };
  const target = () => thief.view().heist.self;
  const end = Date.now() + 40000;
  let exposedSeen = false;
  await spots.click("Scheinwerfer Ost").catch(() => {});
  while (Date.now() < end && host.view().heist.phase === "heist") {
    const t = target();
    if (t) {
      const a = Math.atan2(t.z - s2.z, t.x - s2.x);
      await spots.ev(pointer("pointerdown", s2.x + Math.cos(a) * 3, s2.z + Math.sin(a) * 3));
      await spots.ev(pointer("pointerup", s2.x + Math.cos(a) * 3, s2.z + Math.sin(a) * 3));
    }
    if (host.view().heist.exposed && !exposedSeen) {
      exposedSeen = true;
      await sleep(300);
      await host.shot("09-tv-im-kegel");
      await spots.shot("10-scheinwerfer-erfasst");
      await thief.shot("11-dieb-erfasst");
    }
    await sleep(150);
  }
  console.log("Ausgang:", host.view().heist.outcome, "Ladungen:", host.view().heist.charges);
  await host.until(`!!document.querySelector(".hud-result")`, 5000);
  await sleep(1300);
  await host.shot("12-tv-ergebnis");
  await thief.shot("13-dieb-ergebnis");
  for (const p of players)
    if (await p.overflow()) {
      console.log("ÜBERLAUF auf Handy", p.name);
      process.exitCode = 1;
    }
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Revanche") && !b.disabled)`, 10000);
  await host.click("Revanche");
  await host.until(`!!document.querySelector(".heist-card")`);
  console.log("Revanche: neuer Dieb", host.view().heist.members.find((m) => m.thief)?.name);
  // Zero-Leak: Kein Frame an TV oder Sicherheit enthält geheime Felder.
  const thiefSession = thief.sessionId;
  let checked = 0;
  for (const f of frames) {
    if (!f.view.heist || f.view.heist.role === "thief") continue;
    checked++;
    const json = JSON.stringify(f.view.heist);
    for (const key of ['"self"', '"route"', '"waypoints"', '"entry"', '"entries"', '"ownDecoys"', '"decoys"', '"jams"'])
      if (json.includes(key)) {
        console.log("LECK", key, f.sessionId === thiefSession ? "Dieb" : "andere Sicht");
        process.exitCode = 1;
      }
  }
  console.log("Geprüfte öffentliche Frames:", checked, "· Dieb im Kegel gesehen:", exposedSeen);
  await host.click("Zur Spielauswahl").catch(() => {});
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
