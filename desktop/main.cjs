const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const http = require("http");
const https = require("https");
const { execFile } = require("child_process");
const crypto = require("crypto");

const PORT = 3210;

function loadConfig() {
  const candidates = [
    process.env.GROCERY_POS_CONFIG,
    path.join(app.getPath("userData"), "config.env"),
    path.join(__dirname, "..", ".env"),
  ].filter(Boolean);
  const configPath = candidates.find(candidate => fs.existsSync(candidate));
  if (!configPath) return;
  for (const line of fs.readFileSync(configPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
  }
}

function downloadJsonOrBuffer(url, binary = false) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("https://") ? https : http;
    const request = client.get(url, response => {
      if (response.statusCode && response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        response.resume();
        downloadJsonOrBuffer(new URL(response.headers.location, url).toString(), binary).then(resolve).catch(reject);
        return;
      }
      if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
        response.resume();
        reject(new Error(`Update server returned HTTP ${response.statusCode || "unknown"}`));
        return;
      }
      const chunks = [];
      response.on("data", chunk => chunks.push(Buffer.from(chunk)));
      response.on("end", () => {
        const buffer = Buffer.concat(chunks);
        resolve(binary ? buffer : JSON.parse(buffer.toString("utf8")));
      });
    });
    request.setTimeout(15000, () => request.destroy(new Error("Update server timed out")));
    request.on("error", reject);
  });
}

async function applyContentUpdate() {
  const manifestUrl = String(process.env.GROCERY_POS_CONTENT_URL || "").trim();
  const contentRoot = path.join(app.getPath("userData"), "content");
  const active = path.join(contentRoot, "active");
  if (!manifestUrl) {
    if (fs.existsSync(path.join(active, "index.html"))) process.env.GROCERY_POS_CONTENT_ROOT = active;
    return false;
  }
  try {
    const manifest = await downloadJsonOrBuffer(manifestUrl, false);
    if (!manifest || typeof manifest.version !== "string" || typeof manifest.url !== "string" || typeof manifest.sha256 !== "string") {
      throw new Error("Invalid content update manifest");
    }
    fs.mkdirSync(contentRoot, { recursive: true });
    const versionFile = path.join(active, "version.json");
    let currentVersion = "";
    if (fs.existsSync(versionFile)) {
      try { currentVersion = JSON.parse(fs.readFileSync(versionFile, "utf8")).version || ""; } catch {}
    }
    if (currentVersion === manifest.version) {
      if (fs.existsSync(path.join(active, "index.html"))) process.env.GROCERY_POS_CONTENT_ROOT = active;
      return false;
    }

    const archiveUrl = manifest.url.startsWith("http") ? manifest.url : new URL(manifest.url, manifestUrl).toString();
    const archive = await downloadJsonOrBuffer(archiveUrl, true);
    const checksum = crypto.createHash("sha256").update(archive).digest("hex");
    if (checksum !== String(manifest.sha256).toLowerCase()) throw new Error("Content update checksum mismatch");
    if (archive.length > 100 * 1024 * 1024) throw new Error("Content update archive is too large");

    const AdmZip = require("adm-zip");
    const staging = path.join(contentRoot, ".staging");
    fs.rmSync(staging, { recursive: true, force: true });
    fs.mkdirSync(staging, { recursive: true });
    const zip = new AdmZip(archive);
    zip.extractAllTo(staging, true);
    if (!fs.existsSync(path.join(staging, "index.html"))) throw new Error("Content update does not contain index.html");

    const rollback = path.join(contentRoot, "rollback");
    fs.rmSync(rollback, { recursive: true, force: true });
    if (fs.existsSync(active)) fs.renameSync(active, rollback);
    try {
      fs.renameSync(staging, active);
      fs.writeFileSync(path.join(active, "version.json"), JSON.stringify({ version: manifest.version, updatedAt: new Date().toISOString() }));
    } catch (error) {
      if (fs.existsSync(rollback)) fs.renameSync(rollback, active);
      throw error;
    }
    process.env.GROCERY_POS_CONTENT_ROOT = active;
    return true;
  } catch (error) {
    console.warn("[ContentUpdate] Using the last known-good content:", error instanceof Error ? error.message : String(error));
    if (fs.existsSync(path.join(active, "index.html"))) process.env.GROCERY_POS_CONTENT_ROOT = active;
    return false;
  }
}

function setupAppUpdates(window) {
  const updateUrl = String(process.env.GROCERY_POS_UPDATE_URL || "").trim();
  if (process.env.GROCERY_POS_CONTENT_URL) {
    setInterval(async () => {
      if (await applyContentUpdate()) window.reload();
    }, 15 * 60 * 1000);
  }
  if (!updateUrl) return;
  try {
    const { autoUpdater } = require("electron-updater");
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    if (updateUrl.includes("github.com/")) {
      const match = updateUrl.match(/github\.com\/([^/]+)\/([^/]+)/i);
      if (match) autoUpdater.setFeedURL({ provider: "github", owner: match[1], repo: match[2].replace(/\.git$/, "") });
      else autoUpdater.setFeedURL({ provider: "generic", url: updateUrl });
    } else {
      autoUpdater.setFeedURL({ provider: "generic", url: updateUrl });
    }
    autoUpdater.on("error", error => console.error("[AppUpdate]", error));
    autoUpdater.on("update-available", info => console.log("[AppUpdate] Available:", info.version));
    autoUpdater.on("update-not-available", info => console.log("[AppUpdate] Current:", info.version));
    autoUpdater.on("update-downloaded", info => {
      console.log("[AppUpdate] Downloaded:", info.version);
      autoUpdater.quitAndInstall(false, true);
    });
    autoUpdater.checkForUpdates();
    setInterval(() => autoUpdater.checkForUpdates(), 30 * 60 * 1000);
  } catch (error) {
    console.error("[AppUpdate] Auto update is unavailable:", error);
  }
}

async function start() {
  loadConfig();
  process.env.NODE_ENV = "production";
  process.env.OFFLINE_MODE = "true";
  process.env.PORT = String(PORT);
  const appRoot = app.isPackaged ? app.getAppPath() : path.join(__dirname, "..");
  process.env.GROCERY_POS_ROOT = appRoot;
  process.env.GROCERY_POS_BACKUP_DIR = path.join(app.getPath("userData"), "backups");
  await applyContentUpdate();
  const serverEntry = path.join(appRoot, "dist", "desktop-index.cjs");
  try {
    fs.appendFileSync(path.join(app.getPath("userData"), "startup.log"), `${new Date().toISOString()} appRoot=${appRoot} serverEntry=${serverEntry}\n`);
  } catch {}
  if (!fs.existsSync(serverEntry)) throw new Error(`Missing server build: ${serverEntry}`);
  await import(pathToFileURL(serverEntry).href);
  await new Promise(resolve => setTimeout(resolve, 900));

  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: "بقالة قويدر · Qwader Market POS",
    backgroundColor: "#f5f7f8",
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: false, preload: path.join(__dirname, "preload.cjs") },
  });
  window.removeMenu();
  await window.loadURL(`http://127.0.0.1:${PORT}/`);
  setupAppUpdates(window);
}

ipcMain.handle("desktop:print-receipt", async (_event, payload) => {
  const html = String(payload?.html || "");
  if (!html) return { ok: false, error: "empty_receipt" };
  const printer = String(payload?.printerName || "").trim();
  const width = String(payload?.paperWidth || "80") === "58" ? 58000 : 80000;
  const printWindow = new BrowserWindow({ show: false, width: Math.round(width / 100), height: 900, webPreferences: { sandbox: false } });
  try {
    await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const copies = Math.max(1, Math.min(3, Number(payload?.copies || 1)));
    for (let index = 0; index < copies; index += 1) {
      const result = await new Promise(resolve => printWindow.webContents.print({ silent: true, printBackground: true, deviceName: printer || undefined, copies: 1, pageSize: { width, height: 200000 } }, (success, failureReason) => resolve({ success, failureReason })));
      if (!result.success) return { ok: false, error: result.failureReason || "print_failed" };
    }
    return { ok: true, copies };
  } finally { if (!printWindow.isDestroyed()) printWindow.close(); }
});

ipcMain.handle("desktop:list-printers", async event => {
  const printers = await event.sender.getPrintersAsync();
  return printers.map(printer => ({ name: printer.name, displayName: printer.displayName, description: printer.description, isDefault: printer.isDefault, status: printer.status }));
});

ipcMain.handle("desktop:test-print", async (event, payload) => {
  const html = String(payload?.html || "<html><body><h2>اختبار طابعة Qwader Market</h2><p>تم الاتصال بالطابعة بنجاح.</p></body></html>");
  const printer = String(payload?.printerName || ""); const width = String(payload?.paperWidth || "80") === "58" ? 58000 : 80000; const win = new BrowserWindow({ show: false, width: Math.round(width / 100), height: 500, webPreferences: { sandbox: false } });
  try { await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`); return await new Promise(resolve => win.webContents.print({ silent: true, printBackground: true, deviceName: printer || undefined, copies: 1, pageSize: { width, height: 120000 } }, (success, failureReason) => resolve(success ? { ok: true } : { ok: false, error: failureReason || "print_failed" }))); } finally { if (!win.isDestroyed()) win.close(); }
});

ipcMain.handle("desktop:open-cash-drawer", async (_event, payload) => {
  const printer = String(payload?.printerName || "").trim();
  if (!printer) return { ok: false, error: "printer_not_selected" };
  const script = `$ErrorActionPreference='Stop'; Add-Type @'\nusing System; using System.Runtime.InteropServices; public class RawPrinter { [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public class DOCINFO { public string pDocName; public string pOutputFile; public string pDataType; } [DllImport("winspool.drv", SetLastError=true, CharSet=CharSet.Unicode)] public static extern bool OpenPrinter(string n, out IntPtr h, IntPtr p); [DllImport("winspool.drv", SetLastError=true)] public static extern bool ClosePrinter(IntPtr h); [DllImport("winspool.drv", SetLastError=true, CharSet=CharSet.Unicode)] public static extern int StartDocPrinter(IntPtr h, int l, DOCINFO d); [DllImport("winspool.drv", SetLastError=true)] public static extern bool EndDocPrinter(IntPtr h); [DllImport("winspool.drv", SetLastError=true)] public static extern bool StartPagePrinter(IntPtr h); [DllImport("winspool.drv", SetLastError=true)] public static extern bool EndPagePrinter(IntPtr h); [DllImport("winspool.drv", SetLastError=true)] public static extern bool WritePrinter(IntPtr h, byte[] b, int c, out int w); public static bool Send(string n, byte[] b) { IntPtr h; if(!OpenPrinter(n,out h,IntPtr.Zero)) return false; try { var d=new DOCINFO(); d.pDocName="Qwader Market Cash Drawer"; d.pDataType="RAW"; if(StartDocPrinter(h,1,d)==0) return false; try { if(!StartPagePrinter(h)) return false; try { int w; return WritePrinter(h,b,b.Length,out w) && w==b.Length; } finally { EndPagePrinter(h); } } finally { EndDocPrinter(h); } } finally { ClosePrinter(h); } } }\n'@; $bytes=[byte[]](0x1B,0x70,0x00,0x19,0xFA); if(-not [RawPrinter]::Send($env:QWADER_PRINTER,$bytes)){ throw 'cash_drawer_command_failed' }`;
  return await new Promise(resolve => execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script], { windowsHide: true, env: { ...process.env, QWADER_PRINTER: printer }, timeout: 8000 }, (error, _stdout, stderr) => resolve(error ? { ok: false, error: String(stderr || error.message).trim() } : { ok: true })));
});

app.whenReady().then(start).catch(error => {
  const message = error instanceof Error ? error.stack || error.message : String(error);
  try { fs.appendFileSync(path.join(app.getPath("userData"), "startup.log"), `${new Date().toISOString()} START_ERROR=${message}\n`); } catch {}
  dialog.showErrorBox("تعذر تشغيل بقالة قويدر", message);
  app.quit();
});

let quitting = false;
app.on("before-quit", event => {
  if (quitting) return;
  event.preventDefault();
  quitting = true;
  const port = Number(process.env.LOCAL_POS_PORT || PORT);
  let finished = false;
  const finish = () => { if (finished) return; finished = true; app.quit(); };
  const request = http.request({ hostname: "127.0.0.1", port, path: "/api/maintenance/backup", method: "POST", timeout: 10000 }, response => {
    response.resume();
    response.once("end", finish);
    response.once("error", finish);
  });
  request.once("error", finish);
  request.once("timeout", () => { request.destroy(); finish(); });
  request.end();
});
app.on("window-all-closed", () => app.quit());
