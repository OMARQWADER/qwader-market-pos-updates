import { fetch, Headers, Request, Response, FormData, File } from "undici";
import Blob from "undici";
import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "./routers";
import { createContext } from "./_core/context";
import { serveStatic } from "./_core/static";
import { writeAutomaticBackup } from "./backup";

// Electron 22 uses a Node runtime without the web-fetch globals expected by
// some modern dependencies. Install them before loading the application router.
Object.assign(globalThis, { fetch, Headers, Request, Response, FormData, File, Blob });

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const probe = net.createServer();
    probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
    probe.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number) {
  for (let port = startPort; port < startPort + 20; port += 1) {
    if (await isPortAvailable(port)) return port;
  }
  throw new Error("No available local port found");
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  let backupInProgress = false;
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.post("/api/maintenance/backup", async (req, res) => {
    let responseClosed = false;
    const markClosed = () => { responseClosed = true; };
    req.once("aborted", markClosed);
    res.once("close", markClosed);
    res.once("error", error => { markClosed(); if ((error as NodeJS.ErrnoException)?.code !== "ERR_STREAM_WRITE_AFTER_END") console.error("Backup response stream failed", error); });
    const canRespond = () => !responseClosed && !req.destroyed && !res.destroyed && !res.headersSent && !res.writableEnded;
    const sendJson = (status: number, body: Record<string, unknown>) => {
      if (!canRespond()) return;
      try { res.status(status).json(body); } catch (error) { if ((error as NodeJS.ErrnoException)?.code !== "ERR_STREAM_WRITE_AFTER_END") console.error("Backup response failed", error); }
    };
    if (backupInProgress) { sendJson(409, { success: false, error: "backup_in_progress" }); return; }
    backupInProgress = true;
    try { const result = await writeAutomaticBackup("program-close"); sendJson(200, { success: true, ...result }); }
    catch (error) { console.error("Automatic backup failed", error); sendJson(500, { success: false }); }
    finally { backupInProgress = false; }
  });
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));
  serveStatic(app);
  const port = await findAvailablePort(Number(process.env.PORT || 3210));
  process.env.LOCAL_POS_PORT = String(port);
  server.listen(port, "127.0.0.1", () => console.log(`Local POS server started on port ${port}`));
}

startServer().catch(error => {
  console.error("Local POS server failed:", error);
  process.exitCode = 1;
});
