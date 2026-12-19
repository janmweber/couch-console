import express from "express";
import { extname, resolve } from "node:path";

// Express-App ohne Listener: Health-Check, statische Dateien aus dist/ und SPA-Fallback.
// Socket.IO hängt am selben HTTP-Server (siehe index.ts) und fängt /socket.io/ vor Express ab.
export function createApp(dist = "dist") {
  const app = express();
  app.disable("x-powered-by");
  // Hinter dem Ingress von Azure Container Apps (TLS wird dort beendet): x-forwarded-* vertrauen.
  app.set("trust proxy", true);
  app.get("/health", (_, res) => {
    res.set("Cache-Control", "no-store").json({ ok: true });
  });
  app.use(express.static(dist));
  const index = resolve(dist, "index.html");
  app.get(["/join/:code", "/host/:code"], (_, res) => res.sendFile(index));
  // Übrige Seitenaufrufe (ohne Dateiendung) liefern die App; fehlende Dateien bleiben 404.
  app.use((req, res, next) => {
    if (req.method !== "GET" || extname(req.path) || !req.accepts("html"))
      return next();
    res.sendFile(index);
  });
  return app;
}
