// Spukvilla: Zero-Leak-Split (Spec 2.6). Meilenstein 1 verlangt den Grundtest „Host-Payload ohne ghost außer in
// Sichtbarkeits-Ticks“; zusätzlich prüfen wir Schema-Whitelist, Wertsuche, Nichtinterferenz und Frame-Frequenz.
// Meilenstein 2 ergänzt Sprint-Spur, Schreck und den persönlichen proximity-Wert (nur beim Eigentümer).
import test from "node:test";
import assert from "node:assert/strict";
import {
  briefTicks,
  grid,
  lit,
  opaque,
  proximityOf,
  scareRules,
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
  "hitting", "targeted", "color", "stun", "helpCool",
]);
const publicHunterKeys = new Set([
  "seat", "x", "z", "yaw", "lamp", "battery", "state", "online", "revive", "shield", "help", "hearts",
]);
const ghostOnly = [
  "self", "corner", "corners", "nextFlash", "canScare", "sprint", "scareCool", "mirrorCool", "flickers", "flickerCool",
  "slow", "gliding", "visible", "proximity", "trail", "stick", "stun", "helpCool", "windup", "want", "queue",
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
  hunters: string[]; // ohne proximity (die einzige gewollte Abhängigkeit vom Geist)
  full: string[]; // komplette Jäger-Payloads
  near: number[][];
  flash: boolean[];
  phase: string[];
  kinds: Set<string>;
};

type Options = {
  team: number;
  spook: number;
  corner: number;
  lamps: boolean;
  check?: boolean;
  actions?: boolean; // Geist sprintet und erschreckt, Ohnmächtige rufen um Hilfe
  still?: boolean; // Jäger stehen still
  spookStill?: boolean; // Geist bleibt in seiner Ecke
};

// Simuliert eine Runde: Jäger laufen zufällig (Seed `team`), der Geist zufällig (Seed `spook`).
// `lamps`: Jäger schalten ihre Lampen zufällig; sonst bleiben sie aus.
function simulate(opts: Options) {
  const offline = new Set<number>();
  let frames = 0;
  const m = new Mansion(players(4), () => frames++, (s) => !offline.has(s), {
    ghost: 1,
    timer: false,
    rng: seeded(99),
    seconds: 120,
    manual: true,
    rotation: false,
  }, [5], directory);
  const team = seeded(opts.team),
    spook = seeded(opts.spook);
  const solid = opaque(grid("villa"));
  const run: Run = { host: [], hunters: [], full: [], near: [], flash: [], phase: [], kinds: new Set() };
  m.command(0, m.id, 1, { type: "begin" });
  m.command(1, m.id, 1, { type: "corner", corner: opts.corner });
  let ghostAim = { x: 0, y: 0 };
  const shown = new Map<number, { x: number; z: number; why: string }>();
  let prevScare = false,
    scareEnd = -100;
  for (let t = 0; t < briefTicks + 120 * 20 + 160; t++) {
    // Eingaben: dürfen keinen eigenen Frame erzeugen (Spec 2.6.2).
    const before = frames;
    for (const h of [2, 3, 4]) {
      if (!opts.still && team.int(6) === 0) m.stick(h, m.id, 1, team.int(201) / 100 - 1, team.int(201) / 100 - 1);
      if (opts.lamps && team.int(15) === 0) m.command(h, m.id, 1, { type: "lamp", on: team.int(2) === 0 });
      if (opts.actions && team.int(30) === 0) m.command(h, m.id, 1, { type: "help" });
    }
    if (!opts.spookStill) {
      if (spook.int(12) === 0) ghostAim = { x: spook.int(201) / 100 - 1, y: spook.int(201) / 100 - 1 };
      m.stick(1, m.id, 1, ghostAim.x, ghostAim.y);
    }
    if (opts.actions) {
      if (spook.int(40) === 0) m.command(1, m.id, 1, { type: "sprint" });
      if (spook.int(10) === 0) m.command(1, m.id, 1, { type: "scare" });
    }
    assert.equal(frames, before, "Eingaben erzeugen keinen Frame");
    m.step();
    if (m.phase === "brief" || m.phase === "hunt") assert.equal(frames, before + 1, "genau ein Frame pro Tick");
    const host = m.view(0) as MansionPublic;
    const spectator = m.view(5) as MansionPublic;
    const hunters = [2, 3, 4].map((s) => m.view(s) as MansionHunterView);
    const g = m.view(1) as MansionGhostView;
    // Die Spiel-ID ist je Instanz zufällig; für den Vergleich zweier Läufe neutralisiert.
    const text = (v: unknown) => JSON.stringify(v).replaceAll(m.id, "ID");
    run.host.push(text(host));
    run.hunters.push(text(hunters.map((v) => ({ ...v, self: { ...v.self, proximity: 0 } }))));
    run.full.push(text(hunters));
    run.near.push(hunters.map((v) => v.self.proximity));
    run.flash.push(host.flash > 0);
    run.phase.push(host.phase);
    for (const e of host.events) run.kinds.add(e.kind);
    if (!opts.check) continue;
    const where = "Tick " + host.tick + " (" + host.phase + ")";
    assert.equal(spectator.role, "spectator");
    // --- Schema ---
    for (const v of [host, spectator]) {
      for (const key of Object.keys(v)) assert(publicKeys.has(key), where + ": unbekanntes Feld " + key);
      for (const h of v.hunters) for (const key of Object.keys(h)) assert(publicHunterKeys.has(key), where + ": " + key);
      const found = keysDeep(v);
      for (const key of ghostOnly) assert(!found.has(key), where + ": geheimes Feld " + key);
    }
    for (const v of hunters) {
      assert.equal(v.role, "hunter");
      for (const key of Object.keys(v)) assert(hunterKeys.has(key), where + ": Jäger-Feld " + key);
      for (const key of Object.keys(v.self)) assert(hunterSelfKeys.has(key), where + ": Jäger-self-Feld " + key);
      const found = keysDeep(v);
      // members[].ghost ist nur das öffentliche Rollen-Flag; ein GhostSeen hätte why/beams.
      for (const key of ["why", "beams", "hunters", "events", "reveal", "corner", "corners", "nextFlash", "canScare", "sprint"])
        assert(!found.has(key), where + ": Jäger erhält " + key);
      // proximity: genau einmal, in der eigenen Ansicht.
      assert.equal(JSON.stringify(v).split('"proximity"').length - 1, 1, where);
    }
    // Näherung kommt nie in Host-, Zuschauer- oder Geist-Payloads vor (Spec 2.6.3).
    for (const v of [host, spectator, g]) assert(!JSON.stringify(v).includes("proximity"), where + ": proximity beim Falschen");
    assert.equal(g.role, "ghost");
    // --- Grundtest: ghost nur in Sichtbarkeits-Ticks ---
    if (host.phase !== "hunt") {
      assert.equal(host.ghost, undefined, where);
      assert.equal(host.scare, undefined, where);
      if (host.phase === "brief") assert.equal(host.reveal, undefined, where);
      for (const v of hunters) assert.equal(v.self.proximity, 0, where);
      continue;
    }
    const self = g.self!;
    const beams = host.hunters.filter((h) => h.lamp === "on" && h.online && lit(h, self.x, self.z, solid)).length;
    if (prevScare && !host.scare) scareEnd = host.tick;
    prevScare = !!host.scare;
    const scaring = !!host.scare || host.tick - scareEnd < scareRules.after;
    const visible = beams > 0 || host.flash > 0 || scaring;
    assert.equal(host.ghost !== undefined, visible, where + ": ghost-Sichtbarkeit");
    assert.equal(self.visible, visible, where);
    if (host.ghost) {
      assert.deepEqual([host.ghost.x, host.ghost.z], [self.x, self.z], where);
      assert.equal(host.ghost.why, beams > 0 ? "licht" : scaring ? "schreck" : "blitz", where);
      assert.equal(host.ghost.beams, beams, where);
    }
    // Ausholen ist nur öffentlich, solange der Geist dabei sichtbar ist.
    if (host.scare) assert(host.ghost, where + ": scare ohne sichtbaren Geist");
    assert.equal(host.reveal, undefined, where);
    if (host.ghost) shown.set(host.tick, { x: host.ghost.x, z: host.ghost.z, why: host.ghost.why });
    // Ereignisse mit Position: treffer/schreck exakt an der sichtbaren Position ihres Ticks, spur nur auf dem
    // 0,5-m-Raster in unmittelbarer Nähe, alle anderen ohne Koordinaten.
    for (const e of host.events) {
      if (e.kind === "treffer") assert.deepEqual(shown.get(e.tick), { x: e.x, z: e.z, why: "licht" }, where);
      else if (e.kind === "schreck") {
        const s = shown.get(e.tick);
        assert(s && s.why === "schreck" && s.x === e.x && s.z === e.z, where + ": schreck-Ereignis");
      } else if (e.kind === "spur") {
        assert.equal(e.x! * 2, Math.round(e.x! * 2), where + ": Spur nicht auf dem Raster");
        assert.equal(e.z! * 2, Math.round(e.z! * 2), where + ": Spur nicht auf dem Raster");
      } else assert(e.x === undefined && e.z === undefined, where + ": Ereignis mit Position " + e.kind);
    }
    // --- Näherung: Wert des Eigentümers aus der Luftlinie (Toleranz für die Rundung der Koordinaten) ---
    for (const v of hunters) {
      const me = host.hunters.find((h) => h.seat === v.self.seat)!;
      const d = Math.hypot(me.x - self.x, me.z - self.z);
      const expected = me.online ? [proximityOf(d + 0.003), proximityOf(d - 0.003)] : [0, 0];
      assert(
        v.self.proximity >= expected[0] && v.self.proximity <= expected[1],
        where + ": proximity " + v.self.proximity + " bei " + d.toFixed(3) + " m",
      );
    }
    // --- Wertsuche: exakte Geist-Koordinaten nur in ghost und in Treffer-/Schreck-Ereignissen (sichtbare Ticks) ---
    const rest = JSON.stringify({
      ...host,
      ghost: 0,
      hunters: 0, // nachweislich unabhängig vom Geist (Nichtinterferenz unten), außer Schreck-Folgen (öffentlich)
      events: host.events.filter((e) => e.kind !== "treffer" && e.kind !== "schreck"),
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

test("Zero-Leak mit Aktionen: Sprint-Spur, Schreck, Ohnmacht, Hilfe und Näherung verraten nur Erlaubtes", () => {
  const kinds = new Set<string>();
  let schreck = 0,
    scared = 0;
  for (const seed of [4, 5, 6, 7]) {
    const { run } = simulate({ team: seed, spook: seed + 50, corner: seed, lamps: true, check: true, actions: true });
    for (const k of run.kinds) kinds.add(k);
    schreck += run.host.filter((j) => j.includes('"why":"schreck"')).length;
    scared += run.host.filter((j) => j.includes('"state":"fainted"') || j.includes('"state":"shock"')).length;
  }
  // Das Szenario muss die neuen Mechaniken tatsächlich berühren, sonst beweist es nichts.
  for (const k of ["spur", "schreck", "ohnmacht", "hilfe", "aufgesammelt", "batterie", "leer"])
    assert(kinds.has(k), "Ereignis " + k + " kam im Szenario nicht vor: " + [...kinds]);
  assert(schreck > 20, "zu wenige Schreck-Ticks: " + schreck);
  assert(scared > 20, "zu wenige Schock-/Ohnmachts-Ticks: " + scared);
});

test("Nichtinterferenz: verschiedene Geist-Wege und Startecken ergeben bytegleiche Host- und Jäger-Payloads", () => {
  const a = simulate({ team: 7, spook: 1, corner: 0, lamps: false }).run;
  const b = simulate({ team: 7, spook: 2, corner: 3, lamps: false }).run;
  assert.equal(a.host.length, b.host.length);
  let compared = 0,
    differs = 0,
    nearDiffers = 0;
  for (let i = 0; i < a.host.length; i++) {
    assert.equal(a.phase[i], b.phase[i]);
    assert.equal(a.flash[i], b.flash[i], "Blitz-Zeitplan hängt nicht vom Geist ab");
    // Jäger sehen den Geist nie: ihre Payloads sind in jedem Takt bytegleich – bis auf proximity (Spec 2.6.2/2.6.3).
    assert.equal(a.hunters[i], b.hunters[i], "Jäger-Payload Tick " + i);
    if (a.near[i].join() !== b.near[i].join()) nearDiffers++;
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
  assert(nearDiffers > 20, "die Näherung unterscheidet sich tatsächlich: " + nearDiffers);
});

test("Nichtinterferenz: gleiche Näherungsstufen ⇒ Jäger-Payloads komplett bytegleich", () => {
  // Jäger stehen in der Ahnengalerie, der Geist bleibt in zwei verschiedenen Ecken: beide mehr als 5 m entfernt.
  const a = simulate({ team: 9, spook: 1, corner: 0, lamps: false, still: true, spookStill: true }).run;
  const b = simulate({ team: 9, spook: 2, corner: 3, lamps: false, still: true, spookStill: true }).run;
  let compared = 0;
  for (let i = 0; i < a.full.length; i++) {
    assert.deepEqual(a.near[i], b.near[i]);
    assert.equal(a.full[i], b.full[i], "Jäger-Payload (komplett) Tick " + i);
    if (a.phase[i] !== "hunt" || a.flash[i]) continue;
    assert.equal(a.host[i], b.host[i], "Host-Payload Tick " + i);
    compared++;
  }
  assert(compared > 2000);
  assert(a.near.every((n) => n.every((v) => v === 0)));
});

test("Näherung ist der einzige Kanal vom Geist zu den Jägern: Jäger 2 sieht seinen Wert, nicht den der anderen", () => {
  const m = new Mansion(players(4), () => undefined, () => true, { ghost: 1, timer: false, rng: seeded(3) });
  m.command(0, m.id, 1, { type: "begin" });
  m.command(1, m.id, 1, { type: "corner", corner: 0 });
  for (let i = 0; i < briefTicks; i++) m.step();
  const [h2, h3, h4] = [2, 3, 4].map((s) => m.hunters.find((h) => h.seat === s)!);
  Object.assign(h2, { x: 3.5, z: 1.5 }); // 2,0 m
  Object.assign(h3, { x: 4.5, z: 1.5 }); // 3,0 m
  Object.assign(h4, { x: 9.5, z: 7.5 }); // weit weg
  m.step();
  const own = (s: number) => (m.view(s) as MansionHunterView).self.proximity;
  assert.deepEqual([own(2), own(3), own(4)], [0.75, 0.5, 0]);
  // Der Payload von Jäger 2 enthält nur seinen eigenen Wert und keine Liste der anderen Jäger.
  const v = JSON.stringify(m.view(2));
  assert(!v.includes('"hunters"'), "keine fremden Jäger im Jäger-Payload");
  assert.equal(v.split('"proximity"').length - 1, 1);
  assert(!JSON.stringify(m.view(0)).includes("proximity"));
  assert(!JSON.stringify(m.view(1)).includes("proximity"));
  assert(!JSON.stringify(m.view(5)).includes("proximity"));
});
