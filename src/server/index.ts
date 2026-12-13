import express from "express";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { attachLobby, publicBase } from "./lobby.ts";
const app = express();
app.use(express.static("dist"));
app.get(["/join/:code", "/host/:code"], (_, res) =>
  res.sendFile(resolve("dist/index.html")),
);
const port = Number(process.env.PORT ?? 3000);
const base = publicBase(port, process.env.PUBLIC_BASE_URL);
const server = createServer(app);
attachLobby(server, base);
server.listen(port, "0.0.0.0", () =>
  console.log("Laptop http://localhost:" + port + "  ·  Beitritt " + base),
);
