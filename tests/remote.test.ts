// Host-Rechte am Handy und Kicken: Rechteprüfung über echte Verbindungen und je Spiel ein Durchlauf der Knöpfe aus
// `server/desk.ts`.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby } from "../src/server/lobby.ts";
import { gameCatalog } from "../src/shared/gameCatalog.ts";
import type {
  Action,
  ClientEvents,
  Desk,
  DeskButton,
  HostOrder,
  ServerEvents,
  SoundLevels,
  View,
} from "../src/shared/protocol.ts";

type Client = Socket<ServerEvents, ClientEvents>;
type Host = Extract<View, { role: "host" }>;
type Pad = Extract<View, { role: "player" }>;

async function lobby(t: TestContext) {
  const server = createServer();
  const running = attachLobby(server, "https://party.example");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port;
  const clients: Client[] = [];
  t.after(async () => {
    for (const socket of clients) socket.disconnect();
    await running.close();
  });
  async function enter(action: Action, socket: Client = io(url, { forceNew: true, reconnection: false })) {
    clients.push(socket);
    const seen: { view: View; kicked: number } = { view: undefined!, kicked: 0 };
    socket.on("view", (view) => (seen.view = view));
    socket.on("kicked", () => seen.kicked++);
    const reply = await socket.timeout(3000).emitWithAck("enter", action);
    if ("error" in reply) throw Error(reply.error);
    seen.view ??= reply.view;
    return { socket, seen, token: reply.token, code: reply.view.code };
  }
  const tv = await enter({ type: "create" });
  const wait = (check: () => void) => t.waitFor(check, { timeout: 5000 });
  const join = async (name: string) => {
    const phone = await enter({ type: "join", code: tv.code, name });
    return { ...phone, pad: () => phone.seen.view as Pad };
  };
  const host = () => tv.seen.view as Host;
  return { tv, enter, join, wait, host };
}
const names = (view: Host) => view.players.map((p) => p.name);
const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

test("Kicken: Platz frei, Sitzung gelöscht, Handy kann neu beitreten", { timeout: 20_000 }, async (t) => {
  const { tv, enter, join, wait, host } = await lobby(t);
  const ada = await join("Ada");
  const ben = await join("Ben");
  const cem = await join("Cem");
  await wait(() => assert.deepEqual(names(host()), ["Ada", "Ben", "Cem"]));

  // Handys dürfen das nicht, und der Name muss zum Platz passen.
  ada.socket.emit("kick", { seat: 2, name: "Ben" });
  tv.socket.emit("kick", { seat: 2, name: "Ada" });
  tv.socket.emit("kick", { seat: 0, name: "" });
  for (const junk of [null, undefined, 7, "Ben", {}]) tv.socket.emit("kick", junk as never);
  await settle();
  assert.equal(host().players.length, 3);

  tv.socket.emit("kick", { seat: 2, name: "Ben" });
  await wait(() => assert.deepEqual(names(host()), ["Ada", "Cem"]));
  await wait(() => assert.equal(ben.seen.kicked, 1));
  await wait(() => assert.equal(cem.pad().player.seat, 2));
  assert.equal(ada.seen.kicked + cem.seen.kicked, 0);

  // Die alte Sitzung ist weg. Dieselbe Verbindung hat keine Rechte mehr, darf aber neu beitreten.
  await assert.rejects(enter({ type: "resume", token: ben.token }), /abgelaufen/);
  ben.socket.emit("character", 5);
  const again = await enter({ type: "join", code: tv.code, name: "Ben" }, ben.socket);
  await wait(() => assert.deepEqual(names(host()), ["Ada", "Cem", "Ben"]));
  assert(host().players.every((p) => p.online));
  assert.equal((again.seen.view as Pad).player.seat, 3);

  // Auch getrennte Handys lassen sich entfernen.
  cem.socket.disconnect();
  await wait(() => assert.equal(host().players[1].online, false));
  tv.socket.emit("kick", { seat: 2, name: "Cem" });
  await wait(() => assert.deepEqual(names(host()), ["Ada", "Ben"]));

  // Während einer Partie merken sich die Spiele die Plätze: Dann bleibt jeder sitzen.
  tv.socket.emit("start", null, "duel");
  await wait(() => assert(host().duel));
  tv.socket.emit("kick", { seat: 1, name: "Ada" });
  await settle();
  assert.deepEqual(names(host()), ["Ada", "Ben"]);
});

test("Host-Rechte: höchstens ein Handy, entziehen, weitergeben, Wiederverbinden", { timeout: 20_000 }, async (t) => {
  const { tv, enter, join, wait, host } = await lobby(t);
  const ada = await join("Ada");
  const ben = await join("Ben");
  tv.socket.emit("bot", { type: "add" });
  await wait(() => assert.equal(host().players.length, 3));
  const bot = host().players[2];
  const deputies = () => host().players.filter((p) => p.deputy).map((p) => p.name);

  // Ohne Rechte gibt es weder die Daten noch die Befehle; niemand ernennt sich selbst, Bots bekommen sie nie.
  ada.socket.emit("deputy", { seat: 1, name: "Ada" });
  ada.socket.emit("remote", ["start", null, "duel"]);
  tv.socket.emit("remote", ["start", null, "duel"]);
  tv.socket.emit("deputy", { seat: bot.seat, name: bot.name });
  tv.socket.emit("deputy", { seat: 1, name: "Ben" });
  await settle();
  assert.deepEqual(deputies(), []);
  assert.equal(host().duel, undefined);
  assert.equal(ada.pad().remote, undefined);

  tv.socket.emit("deputy", { seat: 1, name: "Ada" });
  await wait(() => assert(ada.pad().remote));
  assert.deepEqual(deputies(), ["Ada"]);
  assert.equal(ben.pad().remote, undefined);
  assert.equal(ada.pad().remote!.desk, undefined);
  assert(!JSON.stringify(ada.pad()).includes(tv.token) && !JSON.stringify(ada.pad()).includes(ben.token));

  const order = (...order: HostOrder) => ada.socket.emit("remote", order);
  for (const junk of [null, 7, [], ["enter"], ["remote", ["leave"]], ["__proto__"], ["kick"], ["bot"], ["sound", { volume: 9 }]])
    ada.socket.emit("remote", junk as never);
  order("kick", { seat: 1, name: "Ada" }); // sich selbst nicht
  order("bot", { type: "remove" });
  await wait(() => assert.deepEqual(names(host()), ["Ada", "Ben"]));

  // Die Rechte hängen an der Sitzung, nicht an der Verbindung.
  ada.socket.disconnect();
  await wait(() => assert.equal(host().players[0].online, false));
  const back = await enter({ type: "resume", token: ada.token });
  await wait(() => assert((back.seen.view as Pad).remote));

  // Weitergeben: danach ist das alte Handy wieder ein normales.
  back.socket.emit("remote", ["deputy", { seat: 2, name: "Ben" }]);
  await wait(() => assert.deepEqual(deputies(), ["Ben"]));
  await wait(() => assert.equal((back.seen.view as Pad).remote, undefined));
  back.socket.emit("remote", ["start", null, "duel"]);
  await settle();
  assert.equal(host().duel, undefined);

  // Mit den Rechten kicken, dabei rückt der eigene Platz nach.
  ben.socket.emit("remote", ["kick", { seat: 1, name: "Ada" }]);
  await wait(() => assert.deepEqual(names(host()), ["Ben"]));
  await wait(() => assert(ben.pad().player.seat === 1 && ben.pad().remote));
  tv.socket.emit("deputy", null);
  await wait(() => assert.equal(ben.pad().remote, undefined));

  // Wer entfernt wird, verliert die Rechte endgültig.
  tv.socket.emit("deputy", { seat: 1, name: "Ben" });
  await wait(() => assert(ben.pad().remote));
  tv.socket.emit("kick", { seat: 1, name: "Ben" });
  await wait(() => assert.equal(ben.seen.kicked, 1));
  ben.socket.emit("remote", ["bot", { type: "add" }]);
  await settle();
  assert.equal(host().players.length, 0);
});

test("Ton: Das Handy zeigt die Regler des Fernsehers und stellt sie um", { timeout: 10_000 }, async (t) => {
  const { tv, join, wait } = await lobby(t);
  const ada = await join("Ada");
  const levels: SoundLevels = { volume: 0.5, muted: false, musicVolume: 0.6, musicMuted: true };
  const asked: SoundLevels[] = [];
  tv.socket.on("sound", (value) => asked.push(value));
  tv.socket.emit("sound", levels);
  tv.socket.emit("deputy", { seat: 1, name: "Ada" });
  await wait(() => assert.deepEqual(ada.pad().remote?.sound, levels));
  ada.socket.emit("sound", { ...levels, volume: 1 }); // nur als `remote`
  ada.socket.emit("remote", ["sound", { ...levels, volume: 2 }]);
  ada.socket.emit("remote", ["sound", { ...levels, muted: true }]);
  await wait(() => assert.deepEqual(asked, [{ ...levels, muted: true }]));
  tv.socket.emit("sound", asked[0]);
  await wait(() => assert.equal(ada.pad().remote?.sound?.muted, true));
});

// Jeden Knopf der Vorphase einmal drücken: Er muss danach als gewählt erscheinen, sonst passt der Befehl nicht zum Spiel.
for (const { kind, title } of gameCatalog)
  test("Steuerung am Handy: " + title, { timeout: 30_000 }, async (t) => {
    const { tv, join, wait, host } = await lobby(t);
    const ada = await join("Ada");
    for (let n = 0; n < 7; n++) tv.socket.emit("bot", { type: "add" });
    tv.socket.emit("bot", { type: "pace", pace: "fast" });
    tv.socket.emit("deputy", { seat: 1, name: "Ada" });
    await wait(() => assert.equal(ada.pad().remote?.players.length, 8));
    const press = (button: DeskButton) => ada.socket.emit("remote", button.order);
    const desk = () => ada.pad().remote?.desk as Desk;

    ada.socket.emit("remote", ["start", null, kind]);
    await wait(() => assert(desk()?.open));
    assert.equal(desk().title, title);
    const { id } = desk();
    const count = desk().groups.length;
    for (let g = 0; g < count; g++)
      for (let o = 0; o < (desk().groups[g]?.options.length ?? 0); o++) {
        const button = desk().groups[g].options[o];
        if (button.off) continue;
        const { title: group } = desk().groups[g];
        const before = JSON.stringify(desk().groups);
        press(button);
        // Einfachauswahl: gewählt bleibt gewählt. Mehrfachauswahl und Besetzung: jeder Druck schaltet um.
        await wait(() => {
          const now = desk().groups[g].options[o];
          assert(now.on || JSON.stringify(desk().groups) !== before, group + ": " + button.label);
        });
      }
    // Zurück zu einer startbaren Besetzung: Wer aussetzt, wird wieder dazugeholt.
    for (const group of desk().groups.filter((g) => /Am Tisch|Wer spielt mit/.test(g.title)))
      for (let o = 0; o < group.options.length; o++) {
        const now = desk().groups.find((g) => /Am Tisch|Wer spielt mit/.test(g.title))?.options[o];
        if (!now || now.on || now.off) continue;
        press(now);
        await wait(() => assert(desk().groups.some((g) => g.options[o]?.label === now.label && g.options[o].on)));
      }
    assert.equal(desk().problem, undefined);
    press(desk().main!);
    // Im Casino folgt auf die Vorphase die Wahl des Tischs.
    if (kind === "casino") {
      await wait(() => assert.equal(host().casino?.phase, "lounge"));
      press(desk().groups[0].options[1]);
      await wait(() => assert.equal(host().casino?.table?.game.kind, "blackjack"));
    }
    await wait(() => assert(!desk().open));
    assert.equal(desk().id, id);

    // Ein Spielerbefehl des Handys zählt weiter für den eigenen Platz, das Beenden für den ganzen Raum.
    assert(desk().leave.ask);
    press(desk().leave);
    await wait(() => assert.equal(desk(), undefined));
    assert(!host().duel && !host().quiz);
  });

test("Revanche, Rückkehr zur Auswahl und nächster Schritt vom Handy aus", { timeout: 30_000 }, async (t) => {
  const { tv, join, wait, host } = await lobby(t);
  const ada = await join("Ada");
  const ben = await join("Ben");
  tv.socket.emit("deputy", { seat: 1, name: "Ada" });
  await wait(() => assert(ada.pad().remote));
  const press = (button?: DeskButton) => ada.socket.emit("remote", button!.order);
  const desk = () => ada.pad().remote?.desk as Desk;
  ada.socket.emit("remote", ["start", null, "duel"]);
  await wait(() => assert(desk()?.open));
  press(desk().main);
  await wait(() => assert.equal(host().duel?.phase, "waiting"));
  // Beide zu früh: Endstand. Der eigene Druck läuft als Spieler, nicht als Host.
  const { id, round } = host().duel!;
  ada.socket.emit("press", id, round);
  ben.socket.emit("press", id, round);
  await t.waitFor(() => assert.equal(host().duel?.phase, "finished"), { timeout: 15_000 });
  await wait(() => assert.equal(desk().main?.label, "Nochmal"));
  assert.equal(desk().leave.ask, undefined);
  press(desk().main);
  await wait(() => assert(host().duel!.id !== id && host().duel!.phase === "waiting"));
  press(desk().leave);
  await wait(() => assert.equal(host().duel, undefined));
});
