import { createServer } from "node:http";
import { createApp } from "./app.ts";
import { attachLobby, publicBases } from "./lobby.ts";
const app = createApp();
const port = Number(process.env.PORT || 3000);
// Azure Container Apps setzt CONTAINER_APP_HOSTNAME; eine explizite PUBLIC_BASE_URL (z. B. eigene Domain) hat Vorrang.
const publicUrl =
  process.env.PUBLIC_BASE_URL ||
  (process.env.CONTAINER_APP_HOSTNAME
    ? "https://" + process.env.CONTAINER_APP_HOSTNAME
    : undefined);
const addresses = () => publicBases(port, publicUrl);
const server = createServer(app);
attachLobby(server, publicUrl ? addresses()[0] : addresses, {
  bots: process.env.BOTS !== "off",
});
server.listen(port, "0.0.0.0", () =>
  console.log(
    "Laptop http://localhost:" + port + "  ·  Beitritt " + addresses()[0],
  ),
);
