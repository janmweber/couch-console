import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/server/app.ts";

test("Health-Check, statische Dateien und SPA-Fallback", async (t) => {
  const dist = await mkdtemp(join(tmpdir(), "couch-dist-"));
  await writeFile(join(dist, "index.html"), "<!doctype html><p>app</p>");
  await writeFile(join(dist, "a.js"), "1");
  const server = createServer(createApp(dist));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.close();
    await rm(dist, { recursive: true, force: true });
  });
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port;
  const html = { headers: { accept: "text/html" } };

  const health = await fetch(url + "/health");
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true });

  assert.match(await (await fetch(url + "/", html)).text(), /app/);
  assert.match(await (await fetch(url + "/join/ABCDE", html)).text(), /app/);
  assert.match(await (await fetch(url + "/host/ABCDE", html)).text(), /app/);
  assert.match(await (await fetch(url + "/irgendwo", html)).text(), /app/);
  assert.equal((await fetch(url + "/a.js")).status, 200);
  assert.equal((await fetch(url + "/fehlt.js", html)).status, 404);
});
