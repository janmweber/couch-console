// Spukvilla: Zero-Leak-Split (Spec 2.6). Meilenstein 1 verlangt den Grundtest „Host-Payload ohne ghost außer in
// Sichtbarkeits-Ticks“; zusätzlich prüfen wir Schema-Whitelist, Wertsuche, Nichtinterferenz und Frame-Frequenz.
import test from "node:test";
import assert from "node:assert/strict";
import {
  briefTicks,
  grid,
  lit,
  opaque,
  type MansionGhostView,
  type MansionHunterView,
  type MansionPublic,
} from "../src/shared/mansion.ts";
import { Mansion } from "../src/server/mansion.ts";
import { seeded } from "../src/server/tavern/rng.ts";

const players = (n: number) => Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i }));
const directory = () => players(5);

// Whitelists: Ein neues Feld muss hier bewusst eingetragen werden.
const publicKeys = new Set([
  "id", "role", "map", "phase", "round", "rounds", "tick", "seconds", "paused", "waited", "hp", "maxHp", "hunters",
  "packs", "flash", "flicker", "ghost", "scare", "events", "banner", "members", "watchers", "setup", "board", "ready",
  "timeLeft", "next", "outcome", "reveal",
]);
const hunterKeys = new Set([
  "id", "role", "map", "phase", "round", "rounds", "seconds", "paused", "hp", "maxHp", "flash", "flicker", "self",
  "members", "outcome", "next",
]);
const hunterSelfKeys = new Set([
  "seat", "x", "z", "yaw", "lamp", "battery", "state", "online", "revive", "shield", "help", "hearts", "proximity",
  "hitting", "targeted", "color",
]);
const ghostOnly = [
  "self", "corner", "corners", "nextFlash", "canScare", "sprint", "scareCool", "mirrorCool", "flickers", "flickerCool",
  "slow", "gliding", "visible", "proximity", "trail", "stick",
];

function keysDeep(value: unknown, out = new Set<string>()) {
  if (value && typeof value === "object")
    for (const [key, child] of Object.entries(value)) {
      out.add(key);
      keysDeep(child, out);
    }
  return out;
}
const pattern = (c: number) => new RegExp("[:,\\[]" + String(c).replace(".", "\\.") + "[,}\\]]");

type Run = {
  host: string[];
  hunters: string[];
  flash: boolean[];
  phase: string[];
};

// Simuliert eine Runde: Jäger laufen zufällig (Seed `team`), der Geist zufällig (Seed `spook`).
// `lamps`: Jäger schalten ihre Lampen zufällig; sonst bleiben sie aus.
function simulate(opts: { team: number; spook: number; corner: number; lamps: boolean; check?: boolean }) {
  const offline = new Set<number>();
  let frames = 0;
  const m = new Mansion(players(4), () => frames++, (s) => !offline.has(s), {
    ghost: 1,
    timer: false,
    rng: seeded(99),
    seconds: 120,
    manual: true,
  }, [5], directory);
  const team = seeded(opts.team),
    spook = seeded(opts.spook);
  const solid = opaque(grid("villa"));
  const run: Run = { host: [], hunters: [], flash: [], phase: [] };
  m.command(0, m.id, 1, { type: "begin" });
  m.command(1, m.id, 1, { type: "corner", corner: opts.corner });
  let ghostAim = { x: 0, y: 0 };
  const shown = new Map<number, { x: number; z: number; why: string }>();
  for (let t = 0; t < briefTicks + 120 * 20 + 160; t++) {
    // Eingaben: dürfen keinen eigenen Frame erzeugen (Spec 2.6.2).
    const before = frames;
    for (const h of [2, 3, 4]) {
      if (team.int(6) === 0) m.stick(h, m.id, 1, team.int(201) / 100 - 1, team.int(201) / 100 - 1);
      if (opts.lamps && team.int(15) === 0) m.command(h, m.id, 1, { type: "lamp", on: team.int(2) === 0 });
    }
    if (spook.int(12) === 0) ghostAim = { x: spook.int(201) / 100 - 1, y: spook.int(201) / 100 - 1 };
    m.stick(1, m.id, 1, ghostAim.x, ghostAim.y);
    m.command(1, m.id, 1, { type: "sprint" });
    m.command(1, m.id, 1, { type: "scare" });
    assert.equal(frames, before, "Eingaben erzeugen keinen Frame");
    m.step();
    if (m.phase === "brief" || m.phase === "hunt") assert.equal(frames, before + 1, "genau ein Frame pro Tick");
    const host = m.view(0) as MansionPublic;
    const spectator = m.view(5) as MansionPublic;
    const hunters = [2, 3, 4].map((s) => m.view(s) as MansionHunterView);
    const g = m.view(1) as MansionGhostView;
    // Die Spiel-ID ist je Instanz zufällig; für den Vergleich zweier Läufe neutralisiert.
    run.host.push(JSON.stringify(host).replaceAll(m.id, "ID"));
    run.hunters.push(JSON.stringify(hunters).replaceAll(m.id, "ID"));
    run.flash.push(host.flash > 0);
    run.phase.push(host.phase);
    if (!opts.check) continue;
    const where = "Tick " + host.tick + " (" + host.phase + ")";
    assert.equal(spectator.role, "spectator");
    // --- Schema ---
    for (const v of [host, spectator]) {
      for (const key of Object.keys(v)) assert(publicKeys.has(key), where + ": unbekanntes Feld " + key);
      const found = keysDeep(v);
      for (const key of ghostOnly) assert(!found.has(key), where + ": geheimes Feld " + key);
    }
    for (const v of hunters) {
      assert.equal(v.role, "hunter");
      for (const key of Object.keys(v)) assert(hunterKeys.has(key), where + ": Jäger-Feld " + key);
      for (const key of Object.keys(v.self)) assert(hunterSelfKeys.has(key), where + ": Jäger-self-Feld " + key);
      const found = keysDeep(v);
      // members[].ghost ist nur das öffentliche Rollen-Flag; ein GhostSeen hätte why/beams.
      for (const key of ["why", "beams", "hunters", "events", "reveal", "corner", "corners", "nextFlash", "canScare"])
        assert(!found.has(key), where + ": Jäger erhält " + key);
    }
    assert.equal(g.role, "ghost");
    // --- Grundtest: ghost nur in Sichtbarkeits-Ticks ---
    if (host.phase !== "hunt") {
      assert.equal(host.ghost, undefined, where);
      if (host.phase === "brief") assert.equal(host.reveal, undefined, where);
      continue;
    }
    const self = g.self!;
    const beams = host.hunters.filter((h) => h.lamp === "on" && h.online && lit(h, self.x, self.z, solid)).length;
    const visible = beams > 0 || host.flash > 0;
    assert.equal(host.ghost !== undefined, visible, where + ": ghost-Sichtbarkeit");
    assert.equal(self.visible, visible, where);
    if (host.ghost) {
      assert.deepEqual([host.ghost.x, host.ghost.z], [self.x, self.z], where);
      assert.equal(host.ghost.why, beams > 0 ? "licht" : "blitz", where);
      assert.equal(host.ghost.beams, beams, where);
    }
    assert.equal(host.reveal, undefined, where);
    if (host.ghost) shown.set(host.tick, { x: host.ghost.x, z: host.ghost.z, why: host.ghost.why });
    // Ein Treffer-Ereignis trägt genau die Position seines eigenen Ticks, und der war ein Licht-Tick.
    for (const e of host.events) {
      if (e.kind === "treffer") assert.deepEqual(shown.get(e.tick), { x: e.x, z: e.z, why: "licht" }, where);
      else assert(e.x === undefined && e.z === undefined, where + ": Ereignis mit Position");
    }
    // --- Wertsuche: exakte Geist-Koordinaten nur in ghost und in Treffer-Ereignissen (Licht-Ticks) ---
    const rest = JSON.stringify({
      ...host,
      ghost: 0,
      hunters: 0, // nachweislich unabhängig vom Geist (Nichtinterferenz unten)
      events: host.events.filter((e) => e.kind !== "treffer"),
    });
    const theirs = JSON.stringify(hunters.map((v) => ({ ...v, self: { ...v.self, x: 0, z: 0, yaw: 0 } })));
    for (const c of [self.x, self.z]) {
      if (Number.isInteger(c * 2)) continue; // Kachelmitten und -kanten kollidieren zufällig mit Startwerten
      assert(!pattern(c).test(rest), where + ": Koordinate " + c + " im Host-Payload");
      assert(!pattern(c).test(theirs), where + ": Koordinate " + c + " im Jäger-Payload");
    }
  }
  return { run, m };
}

test("Zero-Leak-Grundtest: Host- und Zuschauer-Payload enthalten ghost nur in Sichtbarkeits-Ticks", () => {
  let lit = 0,
    flashes = 0;
  for (const seed of [1, 2, 3]) {
    const { run, m } = simulate({ team: seed, spook: seed + 100, corner: seed, lamps: true, check: true });
    // Das Szenario muss beide Sichtbarkeitsarten tatsächlich enthalten.
    lit += run.host.filter((j) => j.includes('"why":"licht"')).length;
    flashes += run.flash.filter(Boolean).length;
    assert.equal(m.phase, "finished");
    // Ab der Auflösung ist der Weg der Runde öffentlich, vorher nie.
    const result = JSON.parse(run.host[run.phase.indexOf("result")]) as MansionPublic;
    assert(result.reveal && result.reveal.length > 1);
  }
  assert(lit > 20, "zu wenige Licht-Treffer im Szenario: " + lit);
  assert(flashes > 50, "zu wenige Blitz-Ticks im Szenario: " + flashes);
});

test("Nichtinterferenz: verschiedene Geist-Wege und Startecken ergeben bytegleiche Host- und Jäger-Payloads", () => {
  const a = simulate({ team: 7, spook: 1, corner: 0, lamps: false }).run;
  const b = simulate({ team: 7, spook: 2, corner: 3, lamps: false }).run;
  assert.equal(a.host.length, b.host.length);
  let compared = 0,
    differs = 0;
  for (let i = 0; i < a.host.length; i++) {
    assert.equal(a.phase[i], b.phase[i]);
    assert.equal(a.flash[i], b.flash[i], "Blitz-Zeitplan hängt nicht vom Geist ab");
    // Jäger sehen den Geist nie: ihre Payloads sind in jedem Tick bytegleich (proximity folgt mit M2).
    assert.equal(a.hunters[i], b.hunters[i], "Jäger-Payload Tick " + i);
    if (a.phase[i] === "result" || a.phase[i] === "finished") continue; // reveal ist dort gewollt verschieden
    if (a.flash[i]) {
      if (a.host[i] !== b.host[i]) differs++;
      continue; // im Blitz ist ghost gewollt verschieden
    }
    assert.equal(a.host[i], b.host[i], "Host-Payload Tick " + i);
    compared++;
  }
  assert(compared > 2000);
  assert(differs > 0, "die Läufe unterscheiden sich tatsächlich im Geist");
});
