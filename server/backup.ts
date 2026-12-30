import { getDb } from "./db";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { eq } from "drizzle-orm";
import { auditLogs, cashMovements, categories, customerTransactions, customers, expenses, inventoryBatches, inventoryMovements, ownerTransactions, productBarcodes, products, purchaseItems, purchaseReturnItems, purchaseReturns, purchases, returnItems, returns, saleItems, sales, settings, shifts, stocktakeItems, stocktakes, supplierTransactions, suppliers, waste, productPriceTiers, promotions, promotionItems, purchaseAttachments, productLocations, supplierPriceHistory } from "../drizzle/schema";
const backupTables = { categories, suppliers, customers, products, productBarcodes, inventoryBatches, inventoryMovements, productPriceTiers, promotions, promotionItems, productLocations, supplierPriceHistory, sales, saleItems, purchases, purchaseItems, purchaseAttachments, expenses, shifts, cashMovements, ownerTransactions, returns, returnItems, purchaseReturns, purchaseReturnItems, waste, stocktakes, stocktakeItems, supplierTransactions, customerTransactions, settings, auditLogs };
const restoreNames = Object.keys(backupTables);
function backupChecksum(tables: Record<string, unknown[]>) {
  return crypto.createHash("sha256").update(JSON.stringify(tables)).digest("hex");
}
export async function exportBackup() { const db = await getDb(); if (!db) throw new Error("قاعدة البيانات غير متاحة"); const entries = await Promise.all(Object.entries(backupTables).map(async ([name, table]) => [name, await db.select().from(table as any)] as const)); const tables = Object.fromEntries(entries) as Record<string, unknown[]>; return { version: 1, exportedAt: new Date().toISOString(), note: "نسخة تشغيلية كاملة. لا تشمل حسابات تسجيل الدخول.", tables, checksum: backupChecksum(tables) }; }
export async function writeAutomaticBackup(reason: "shift-close" | "program-close" = "program-close") { const backup = await exportBackup(); const db = await getDb(); const configured = db ? (await db.select({ value: settings.value }).from(settings).where(eq(settings.key, "backupDir")).limit(1))[0]?.value : undefined; const directory = configured?.trim() || process.env.GROCERY_POS_BACKUP_DIR || path.join(process.env.GROCERY_POS_ROOT || process.cwd(), "backups"); await fs.mkdir(directory, { recursive: true }); const filename = `qawder-market-${reason}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`; const fullPath = path.join(directory, filename); await fs.writeFile(fullPath, JSON.stringify({ ...backup, reason }, null, 2), "utf8"); return { path: fullPath, filename }; }
	const restoreOrder = [auditLogs, cashMovements, returnItems, purchaseReturnItems, saleItems, purchaseAttachments, stocktakeItems, inventoryMovements, inventoryBatches, productLocations, promotionItems, supplierPriceHistory, productPriceTiers, returns, purchaseReturns, sales, purchases, purchaseItems, promotions, expenses, shifts, ownerTransactions, supplierTransactions, customerTransactions, productBarcodes, products, suppliers, customers, categories, waste, stocktakes, settings];
function reviveDates(row: Record<string, unknown>) { const result = { ...row }; for (const key of ["createdAt", "updatedAt", "lastSignedIn", "openedAt", "closedAt", "expiryDate", "dueDate", "completedAt", "countedAt"]) if (typeof result[key] === "string") result[key] = new Date(result[key] as string); return result; }
export async function restoreBackup(input: unknown) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  if (!input || typeof input !== "object") throw new Error("ملف النسخة الاحتياطية غير صالح");
  const payload = input as { version?: unknown; exportedAt?: unknown; tables?: unknown; checksum?: unknown };
  if (payload.version !== 1 || typeof payload.exportedAt !== "string" || Number.isNaN(Date.parse(payload.exportedAt)) || typeof payload.tables !== "object" || payload.tables === null || Array.isArray(payload.tables) || typeof payload.checksum !== "string") throw new Error("ملف النسخة الاحتياطية غير صالح أو قديم");
  const tables = payload.tables as Record<string, unknown>;
  if (Object.keys(tables).length !== restoreNames.length) throw new Error("ملف النسخة الاحتياطية ناقص");
  for (const name of restoreNames) {
    if (!Array.isArray(tables[name])) throw new Error(`جدول النسخة الاحتياطية ناقص: ${name}`);
    if (!(tables[name] as unknown[]).every(row => row !== null && typeof row === "object" && !Array.isArray(row))) throw new Error(`بيانات غير صالحة في جدول: ${name}`);
  }
  if (backupChecksum(tables as Record<string, unknown[]>) !== payload.checksum) throw new Error("فشل التحقق من سلامة النسخة الاحتياطية");
  const safetyBackup = await exportBackup();
  const directory = process.env.GROCERY_POS_BACKUP_DIR || path.join(process.env.GROCERY_POS_ROOT || process.cwd(), "backups");
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, `pre-restore-${new Date().toISOString().replace(/[:.]/g, "-")}.json`), JSON.stringify(safetyBackup, null, 2), "utf8");
  await db.transaction(async tx => {
    for (const table of restoreOrder) await tx.delete(table as any);
    for (const name of restoreNames) {
      const rows = tables[name] as Array<Record<string, unknown>>;
      if (rows.length) await (tx as any).insert((backupTables as any)[name]).values(rows.map(reviveDates));
    }
  });
  return { success: true, restoredTables: restoreNames.length, restoredAt: new Date().toISOString() };
}
