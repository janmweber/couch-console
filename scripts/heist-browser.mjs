// Spielt den Museums-Einbruch in Chrome headless: ein TV (1280 × 720) und sieben Handys
// (390 × 844) in getrennten Browserprofilen – sechs spielen, eines schaut zu. Eingaben laufen über
// die Oberfläche (Pointer-Events auf dem SVG-Grundriss), Prüfungen über die mitgeschnittenen
// Socket.IO-Frames und die WebGL-Kontexte des TVs.
//
// Ablauf:
//   1. Klassik-Galerie, Runde 1: Setup, Stationen, Laser, Kamera, Wache, Köder, Störsender, Spot-Lock.
//   2. Rotation: Der Zuschauer wird Dieb, der alte Dieb schaut zu (Runde 2), Serie beenden.
//   3. Neue Serie auf dem Juwelen-Tresor: Kartenwahl im Setup, Laser, Vitrine, Alarm.
//   4. Zurück in die Lobby: kein WebGL-Kontext bleibt offen; alle öffentlichen Frames sind leckfrei.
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
const names = new Map();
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
        frames.push({ sessionId: m.sessionId, who: names.get(m.sessionId), view });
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
// Zählt alle WebGL-Kontexte des TVs: erzeugt, noch lebendig – so fällt ein Leck beim Karten-/Rundenwechsel auf.
const glHook = `window.__gl = []; const orig = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...a) { const c = orig.call(this, type, ...a); if (c && /webgl/.test(String(type))) window.__gl.push(c); return c; };`;
async function page(name, width, height, mobile, hook) {
  const { browserContextId } = await send("Target.createBrowserContext");
  let targetId, sessionId;
  // Öffnet den Tab im selben Browserprofil (localStorage und damit das Sitzungstoken bleiben erhalten).
  async function open() {
    ({ targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId }));
    ({ sessionId } = await send("Target.attachToTarget", { targetId, flatten: true }));
    names.set(sessionId, name);
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile }, sessionId);
    await send("Emulation.setFocusEmulationEnabled", { enabled: true }, sessionId);
    if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true }, sessionId);
    for (const d of ["Page", "Runtime", "Network"]) await send(d + ".enable", {}, sessionId);
    if (hook) await send("Page.addScriptToEvaluateOnNewDocument", { source: hook }, sessionId);
  }
  await open();
  const ev = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw Error(name + ": " + JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result.value;
  };
  return {
    name,
    ev,
    // Tab wirklich schließen (Socket weg, Server sieht den Spieler offline) und im selben Profil neu öffnen.
    close: () => send("Target.closeTarget", { targetId }),
    reopen: open,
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
const check = (label, ok) => {
  console.log((ok ? "ok    " : "FEHLER") + " " + label);
  if (!ok) process.exitCode = 1;
  return ok;
};

try {
  const host = await page("tv", 1280, 720, false, glHook);
  await host.go(base + "/");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Raum erstellen") && !b.disabled)`);
  await host.click("Raum erstellen");
  await host.until(`/^[A-Z]{5}$/.test(document.querySelector(".invite h1")?.textContent ?? "")`);
  const code = await host.ev(`document.querySelector(".invite h1").textContent`);
  const players = [];
  for (const name of ["Ada", "Ben", "Cem", "Dia", "Eli", "Fay", "Gus"]) {
    const p = await page(name, 390, 844, true);
    await p.go(base + "/join/" + code);
    await p.until(`!!document.querySelector("input[autocomplete=nickname]") && [...document.querySelectorAll("button")].some(b => b.textContent.includes("Beitreten") && !b.disabled)`);
    await p.ev(setInput("input[autocomplete=nickname]", name));
    await p.click("Beitreten");
    await p.until(`document.body.textContent.includes("Hi, ${name}")`);
    for (let i = 0; i < 100 && !p.view()?.player; i++) await sleep(50);
    players.push(p);
  }
  const [ada, , , , , , gus] = players;
  const bySeat = new Map(players.map((p) => [p.view().player.seat, p]));
  const game = () => host.view().heist;
  const thiefPage = () => bySeat.get(game().members.find((m) => m.thief).seat);
  const owner = (station) => bySeat.get(game().members.find((m) => m.stations.includes(station)).seat);
  const gl = () => host.ev(`({ created: window.__gl.length, live: window.__gl.filter((g) => !g.isContextLost()).length, canvases: document.querySelectorAll("canvas").length })`);

  // --- 1. Klassik-Galerie ---------------------------------------------------------------------------
  await host.click("Museums-Einbruch starten");
  await host.until(`!!document.querySelector(".heist-card")`);
  check("Setup: Sieben Spieler, sechs spielen, einer schaut zu", game().members.length === 6 && game().watchers.length === 1 && gus.view().heist.role === "spectator");
  check("Setup: Rotation ist Standard", game().setup.rotation === true);
  await host.click("3:00 min");
  await host.click("2 von 5");
  await sleep(300);
  await host.shot("01-tv-setup");
  await gus.shot("01b-zuschauer-setup");
  check("Kein WebGL im Setup", (await gl()).live === 0);
  await host.click("Einbruch starten");
  await ada.until(`document.body.textContent.includes("Schacht 1")`);
  await ada.click("Schacht 1");
  await sleep(1500);
  await host.shot("02-tv-brief");
  await ada.shot("03-dieb-brief");
  await owner("S1").shot("04-scheinwerfer-brief");
  await owner("T").shot("04b-tueren-brief");
  const canvas = await host.until(`!!document.querySelector(".heist-canvas")`, 6000).then(() => true).catch(() => false);
  if (!canvas) console.log("Hinweis: TV nutzt den 2D-Fallback (kein WebGL in diesem Chrome)");
  await ada.until(`document.body.textContent.includes("Schleichen")`, 15000);
  console.log("Stationen:", game().members.map((m) => m.name + ":" + (m.thief ? "Dieb" : m.stations.join("+"))).join(" "));
  check("Fünf Sicherheitsspieler: S1 | S2 | K | T L | W", JSON.stringify(game().members.filter((m) => !m.thief).map((m) => m.stations.join("+"))) === JSON.stringify(["S1", "S2", "K", "T+L", "W"]));
  check("Zwei Wachen bei sechs Spielern", game().guards.length === 2);
  check("Zuschauer sieht die Karte, aber nichts Geheimes", gus.view().heist.role === "spectator" && !JSON.stringify(gus.view().heist).includes('"route"'));
  // Dieb knackt das Gemälde (20,3) von Schacht 1 (16,1) aus.
  await tap(ada, 20, 3);
  await sleep(400);
  await ada.shot("05-dieb-route");
  await ada.until(`document.body.textContent.includes("Knacken")`, 6000);
  await ada.shot("06-dieb-knacken");
  await host.until(`document.querySelector(".hud-loot strong")?.textContent.startsWith("1/")`, 6000);
  await sleep(250);
  await host.shot("07-tv-glas-ping");
  // Türen: Station schließt Tür (15,3).
  const doors = owner("T");
  await doors.until(`document.body.textContent.includes("Tür antippen")`);
  await tap(doors, 15, 3);
  await sleep(300);
  await doors.shot("08-tueren");
  // Meilenstein 2: Laser, Wachen, Kamera-Fokus, Köder und Störsender – alles über die Oberfläche.
  await doors.click("Laser");
  await doors.ev(`[...document.querySelectorAll(".heist-laser button")].find(b => b.textContent === "A").click()`);
  await sleep(400);
  check("Lasermuster A über Handy", game().lasers.pattern === "A");
  await doors.shot("08b-laser");
  const guards = owner("W");
  await tap(guards, 12, 12);
  await sleep(400);
  check("Wache losgeschickt", !!game().guards[0].goal || game().guards[0].row >= 9);
  await guards.shot("08c-wachen");
  const cams = owner("K");
  await cams.ev(`[...document.querySelectorAll(".heist-chips button")].find(b => b.textContent.includes("K1")).click()`);
  await tap(cams, 12, 5);
  await sleep(400);
  check("Kamera K1 fokussiert", game().cams[0].focus > 0);
  await cams.shot("08d-kamera");
  await ada.click("Köder");
  await tap(ada, 12, 12);
  await sleep(300);
  await ada.shot("08e-dieb-koeder");
  const decoyEnd = Date.now() + 5000;
  while (Date.now() < decoyEnd && !game().pings.some((p) => p.kind === "schritt" && p.room === "Antikensaal")) await sleep(100);
  check("Köder-Ping am TV in Antikensaal", game().pings.some((p) => p.kind === "schritt" && p.room === "Antikensaal"));
  check("Köder verbraucht (nur Dieb sieht es)", ada.view().heist.decoys === 1 && !("decoys" in game()));
  await ada.click("Störsender");
  await ada.shot("08f-dieb-stoersender");
  await ada.click("Kamera 2");
  await sleep(300);
  check("Störsender legt Kamera 2 lahm", game().cams[1].down > 0 && /KAMERA 2 GESTÖRT/.test(game().ticker?.text ?? ""));
  await host.shot("08g-tv-emp");
  // Dieb läuft zur Statue (20,9); S2 verfolgt ihn per Ziehen (der Harness liest dafür die Dieb-Sicht).
  await tap(ada, 20, 9);
  const s2 = { x: 22.8, z: 7.5 };
  const spots = owner("S2");
  const end = Date.now() + 40000;
  let exposedSeen = false;
  while (Date.now() < end && game().phase === "heist") {
    const t = ada.view().heist.self;
    if (t) {
      const a = Math.atan2(t.z - s2.z, t.x - s2.x);
      await spots.ev(pointer("pointerdown", s2.x + Math.cos(a) * 3, s2.z + Math.sin(a) * 3));
      await spots.ev(pointer("pointerup", s2.x + Math.cos(a) * 3, s2.z + Math.sin(a) * 3));
    }
    if (game().exposed && !exposedSeen) {
      exposedSeen = true;
      await sleep(300);
      await host.shot("09-tv-im-kegel");
      await spots.shot("10-scheinwerfer-erfasst");
      await ada.shot("11-dieb-erfasst");
    }
    await sleep(150);
  }
  console.log("Ausgang:", game().outcome, "Ladungen:", game().charges);
  await host.until(`!!document.querySelector(".hud-result")`, 5000);
  await sleep(1500);
  await host.shot("12-tv-ergebnis-zoom");
  await sleep(3500);
  await host.shot("12b-tv-ergebnis");
  await ada.shot("13-dieb-ergebnis");
  for (const p of players)
    if (await p.overflow()) {
      console.log("ÜBERLAUF auf Handy", p.name);
      process.exitCode = 1;
    }

  // --- 2. Rotation ----------------------------------------------------------------------------------
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Nächste Runde") && !b.disabled)`, 10000);
  check("Auswertung nennt den nächsten Dieb: der Zuschauer rückt nach", game().next?.thief === 7 && game().next.cast.includes(7) && !game().next.cast.includes(1));
  check("Auswertung zeigt Sieger-Grund, Restzeit und Tarnung", await host.ev(`!!document.querySelector(".hud-result .reason") && document.querySelectorAll(".hud-result .facts span").length === 3`));
  await host.shot("14-tv-naechste-runde");
  check("Zuschauer erfährt, dass er Dieb wird", await gus.ev(`document.body.textContent.includes("DU der Dieb")`));
  await gus.shot("14b-zuschauer-wird-dieb");
  await host.click("Nächste Runde");
  await host.until(`document.querySelector(".hud-round")?.textContent.includes("Runde 2")`, 5000);
  await sleep(600);
  check("Runde 2: gleiche Instanz, neuer Dieb Gus, Ada schaut zu", game().round === 2 && game().members.find((m) => m.thief).name === "Gus" && game().watchers.join() === "1");
  await gus.until(`!!document.querySelector(".heist-pad.thief")`, 5000);
  await ada.until(`!!document.querySelector(".heist-pad.watch")`, 5000);
  check("Rollenwechsel auf den Handys (Gus Dieb, Ada Zuschauerin)", gus.view().heist.role === "thief" && ada.view().heist.role === "spectator");
  await host.shot("15-tv-runde2");
  await gus.shot("15b-dieb-runde2");
  await ada.shot("15c-zuschauerin-runde2");
  if (canvas) {
    const state = await gl();
    check("WebGL beim Rundenwechsel: genau ein lebender Kontext, ein Canvas", state.live === 1 && state.canvases === 1);
    console.log("WebGL-Kontexte bisher erzeugt:", state.created);
  }
  // Meilenstein 4: Verbindungsabbrüche. Die Kamera-Station verschwindet länger als 8 Sekunden.
  await host.until(`!document.querySelector(".hud-brief")`, 16000);
  const camera = owner("K");
  const seat = camera.view().player.seat;
  await camera.close();
  const handover = Date.now() + 12000;
  while (Date.now() < handover && !(game().ticker?.text === "STATIONEN NEU VERTEILT")) await sleep(100);
  const heir = owner("K");
  check("Sicherheit weg: nach 8 s übernimmt jemand die Kameras", heir !== camera && game().paused === undefined);
  await heir.until(`document.body.textContent.includes("Du übernimmst jetzt")`, 3000);
  await heir.shot("15d-uebernahme");
  await camera.reopen();
  await camera.go(base + "/join/" + code);
  await camera.until(`!!document.querySelector(".heist-pad")`, 8000);
  await sleep(500);
  check("Rückkehr: die Kameras gehören wieder der alten Person", game().members.find((m) => m.seat === seat).stations.includes("K") && owner("K") === camera);

  // Der Dieb verschwindet: Pause, die Uhr steht; nach der Rückkehr geht es weiter.
  await gus.close();
  await host.until(`!!document.querySelector(".hud-pause")`, 8000);
  const stopped = game().seconds;
  await sleep(2500);
  await host.shot("15e-tv-dieb-weg");
  await camera.shot("15f-handy-pause");
  check("Pausenkarte am TV ist dunkel (lesbar)", /^rgba?\(11, 16, 38/.test(await host.ev(`getComputedStyle(document.querySelector(".hud-pause")).backgroundColor`)));
  check("Dieb weg: Pause am TV und auf den Handys, die Uhr steht", game().paused === "dieb" && game().seconds === stopped && game().waited >= 2 && (await camera.ev(`!!document.querySelector(".heist-paused")`)));
  await gus.reopen();
  await gus.go(base + "/join/" + code);
  await gus.until(`!!document.querySelector(".heist-pad.thief")`, 8000);
  await host.until(`!document.querySelector(".hud-pause")`, 5000);
  await sleep(1500);
  check("Dieb zurück: Spiel läuft weiter, nur er sieht sich", game().paused === undefined && game().seconds < stopped && !!gus.view().heist.self && game().self === undefined);

  // Er verschwindet erneut: Der Host bricht ab, danach beendet er die Serie.
  await gus.close();
  await host.until(`!!document.querySelector(".hud-pause")`, 8000);
  await host.click("Runde abbrechen");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Serie beenden") && !b.disabled)`, 12000);
  check("Abbruch: keine Punkte und Rundenauswertung", game().outcome === "aborted" && game().board.every((b) => b.gain === 0));
  await host.shot("16-tv-abbruch");
  await gus.reopen();
  await gus.go(base + "/join/" + code);
  await gus.until(`!!document.querySelector(".heist-pad")`, 8000);
  await host.click("Serie beenden");
  await host.until(`document.body.textContent.includes("Neue Serie starten")`, 5000);
  await host.shot("17-tv-endstand");
  await host.click("Neue Serie starten");
  await host.until(`!!document.querySelector(".heist-card")`, 5000);

  // --- 3. Zweiter Grundriss -------------------------------------------------------------------------
  check("Neue Serie übernimmt die Einstellungen, Ada beginnt wieder", game().map === "galerie" && game().setup.rotation === true && game().setup.thief === 1);
  await host.click("Juwelen-Tresor");
  await host.until(`document.querySelector(".heist-maps button[aria-pressed=true]")?.textContent.includes("Juwelen-Tresor")`, 4000);
  check("Kartenwahl im Setup: Juwelen-Tresor", game().map === "tresor" && game().doors.length === 6 && game().cams.length === 1);
  await sleep(500);
  await host.shot("18-tv-setup-tresor");
  if (await host.overflow()) {
    console.log("Hinweis: TV-Setup mit sieben Spielern scrollt (Besetzungs-Panel)");
  }
  await host.click("Einbruch starten");
  await ada.until(`document.body.textContent.includes("Schacht 2")`, 6000);
  await ada.click("Schacht 2");
  await sleep(1800);
  await host.shot("19-tv-tresor-brief");
  await ada.shot("20-dieb-tresor-brief");
  if (canvas) {
    const state = await gl();
    check("WebGL nach dem Kartenwechsel: genau ein lebender Kontext, ein Canvas", state.live === 1 && state.canvases === 1);
    console.log("WebGL-Kontexte bisher erzeugt:", state.created);
  }
  await ada.until(`document.body.textContent.includes("Schleichen")`, 15000);
  const laserOwner = owner("L");
  if (await laserOwner.ev(`!![...document.querySelectorAll(".heist-tabs button")].find(b => b.textContent.includes("Laser"))`)) await laserOwner.click("Laser");
  await laserOwner.ev(`[...document.querySelectorAll(".heist-laser button")].find(b => b.textContent === "B").click()`);
  await sleep(1500);
  check("Tresor: Lasermuster B über Handy", game().lasers.pattern === "B" && game().lasers.live === "B");
  await laserOwner.shot("21-tresor-laser");
  // Westgang hoch, durch die Tür (3,6) zur Vitrine (6,9) im Gemäldekabinett: zwei Laserkanten der Gruppe B.
  await tap(ada, 6, 9);
  const laserEnd = Date.now() + 14000;
  while (Date.now() < laserEnd && !game().pings.some((p) => p.kind === "laser")) await sleep(100);
  const ping = game().pings.find((p) => p.kind === "laser");
  check("Tresor: Laser-Ping im Westgang und Alarm am TV", !!ping && ping.room === "Westgang" && /WESTGANG/.test(game().alarm?.text ?? game().ticker?.text ?? ""));
  await sleep(300);
  await host.shot("22-tv-tresor-laser");
  const alarmed = owner("T");
  await alarmed.until(`!!document.querySelector(".heist-alert")`, 3000);
  await alarmed.shot("22b-handy-alarm");
  check("Alarmbanner auf dem Handy ist rot (lesbar)", /^rgba?\(255, 59, 79/.test(await alarmed.ev(`getComputedStyle(document.querySelector(".heist-alert")).backgroundColor`)));
  await ada.until(`document.body.textContent.includes("Knacken")`, 15000).catch(() => {});
  await host.until(`document.querySelector(".hud-loot strong")?.textContent.startsWith("1/")`, 12000).catch(() => {});
  check("Tresor: Vitrine geknackt (Glas-Ping)", game().loot.some(Boolean) && game().pings.some((p) => p.kind === "glas"));
  await sleep(300);
  await host.shot("23-tv-tresor-glas");
  await owner("T").shot("24-tresor-tuerhandy");
  // Tür-Invariante am Handy: (3,6) und (8,7) zusammen würden das Kabinett abschneiden.
  const doorOwner = owner("T");
  await doorOwner.ev(`[...document.querySelectorAll(".heist-tabs button")].find(b => b.textContent.includes("Tür"))?.click()`);
  await doorOwner.until(`document.body.textContent.includes("Tür antippen")`);
  await tap(doorOwner, 3, 6);
  await sleep(300);
  await tap(doorOwner, 8, 7);
  await sleep(300);
  check("Tresor: zweite Tür wird abgelehnt (Weg abschneiden)", game().doors[1].state !== "open" && game().doors[2].state === "open");
  await doorOwner.shot("25-tresor-tueren");
  // Runde beenden: Dieb weg, Abbruch, danach zurück in die Lobby.
  await ada.close();
  await host.until(`!!document.querySelector(".hud-pause")`, 8000);
  await host.click("Runde abbrechen");
  await host.until(`[...document.querySelectorAll("button")].some(b => b.textContent.includes("Zurück zur Lobby") && !b.disabled)`, 12000);
  await host.shot("26-tv-tresor-abbruch");
  await host.click("Zurück zur Lobby");
  await sleep(1200);
  if (canvas) {
    const state = await gl();
    check("Zurück in der Lobby: kein WebGL-Kontext bleibt offen, kein Canvas", state.live === 0 && state.canvases === 0);
    console.log("WebGL-Kontexte insgesamt erzeugt:", state.created);
  }

  // --- 4. Zero-Leak über alle öffentlichen Frames --------------------------------------------------
  let checked = 0,
    spectators = 0;
  for (const f of frames) {
    if (!f.view.heist || f.view.heist.role === "thief") continue;
    checked++;
    if (f.view.heist.role === "spectator") spectators++;
    const json = JSON.stringify(f.view.heist);
    for (const key of ['"self"', '"route"', '"waypoints"', '"entry"', '"entries"', '"ownDecoys"', '"decoys"', '"jams"'])
      if (json.includes(key)) {
        console.log("LECK", key, f.who);
        process.exitCode = 1;
      }
    if (f.view.heist.phase !== "result" && f.view.heist.phase !== "finished" && json.includes('"reveal"')) {
      console.log("LECK reveal vor der Auflösung", f.who);
      process.exitCode = 1;
    }
  }
  check("Zero-Leak: " + checked + " öffentliche Frames, davon " + spectators + " an Zuschauer", checked > 200 && spectators > 20);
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
