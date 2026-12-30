import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "./db";
import { productPriceTiers, products, promotions, promotionItems, productLocations, purchaseAttachments, supplierPriceHistory, suppliers } from "../drizzle/schema";

export async function listPriceTiers(productId: number) {
  const db = await getDb(); if (!db) return [];
  return db.select().from(productPriceTiers).where(and(eq(productPriceTiers.productId, productId), eq(productPriceTiers.isActive, true))).orderBy(asc(productPriceTiers.unitQuantity));
}
export async function listActivePricing() {
  const db = await getDb(); if (!db) return { tiers: [], promotions: [] };
  const tiers = await db.select().from(productPriceTiers).where(eq(productPriceTiers.isActive, true)).orderBy(asc(productPriceTiers.productId), asc(productPriceTiers.unitQuantity));
  const activePromotions = await db.select({ promotion: promotions, productId: promotionItems.productId }).from(promotions).innerJoin(promotionItems, eq(promotionItems.promotionId, promotions.id)).where(eq(promotions.isActive, true));
  return { tiers, promotions: activePromotions };
}
export async function savePriceTier(input: { productId: number; name: string; unitQuantity: number; priceFils: number }) {
  const db = await getDb(); if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const existing = (await db.select().from(productPriceTiers).where(and(eq(productPriceTiers.productId, input.productId), eq(productPriceTiers.name, input.name.trim()))).limit(1))[0];
  if (existing) { await db.update(productPriceTiers).set({ unitQuantity: input.unitQuantity.toFixed(3), priceFils: Math.round(input.priceFils), isActive: true }).where(eq(productPriceTiers.id, existing.id)); return { id: existing.id }; }
  const result = await db.insert(productPriceTiers).values({ productId: input.productId, name: input.name.trim(), unitQuantity: input.unitQuantity.toFixed(3), priceFils: Math.round(input.priceFils) });
  return { id: Number((result as any)[0]?.insertId ?? (result as any).insertId) };
}
export async function listPromotions() { const db = await getDb(); if (!db) return []; return db.select().from(promotions).where(eq(promotions.isActive, true)).orderBy(desc(promotions.createdAt)); }
export async function createPromotion(input: { name: string; type: "buy_get" | "fixed_price" | "percent"; buyQuantity?: number; getQuantity?: number; valueFils?: number; productIds: number[] }) {
  const db = await getDb(); if (!db) throw new Error("قاعدة البيانات غير متاحة");
  return db.transaction(async tx => { const result = await tx.insert(promotions).values({ name: input.name.trim(), type: input.type, buyQuantity: input.buyQuantity?.toFixed(3), getQuantity: input.getQuantity?.toFixed(3), valueFils: input.valueFils }); const id = Number((result as any)[0]?.insertId ?? (result as any).insertId); if (input.productIds.length) await tx.insert(promotionItems).values(input.productIds.map(productId => ({ promotionId: id, productId }))); return { id }; });
}
export async function saveProductLocation(input: { productId: number; warehouse: string; shelf?: string; bin?: string; quantity: number }) {
  const db = await getDb(); if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const where = and(eq(productLocations.productId, input.productId), eq(productLocations.warehouse, input.warehouse.trim()), input.shelf ? eq(productLocations.shelf, input.shelf.trim()) : sql`${productLocations.shelf} is null`, input.bin ? eq(productLocations.bin, input.bin.trim()) : sql`${productLocations.bin} is null`);
  const existing = (await db.select().from(productLocations).where(where).limit(1))[0];
  if (existing) await db.update(productLocations).set({ quantity: input.quantity.toFixed(3) }).where(eq(productLocations.id, existing.id)); else await db.insert(productLocations).values({ productId: input.productId, warehouse: input.warehouse.trim(), shelf: input.shelf?.trim() || null, bin: input.bin?.trim() || null, quantity: input.quantity.toFixed(3) });
  return { success: true };
}
export async function listProductLocations(productId: number) { const db = await getDb(); if (!db) return []; return db.select().from(productLocations).where(eq(productLocations.productId, productId)).orderBy(asc(productLocations.warehouse), asc(productLocations.shelf)); }
export async function attachPurchaseFile(input: { purchaseId: number; fileName: string; mimeType: string; fileData: string; ocrText?: string }) { const db = await getDb(); if (!db) throw new Error("قاعدة البيانات غير متاحة"); const result = await db.insert(purchaseAttachments).values(input); return { id: Number((result as any)[0]?.insertId ?? (result as any).insertId) }; }
export async function listPurchaseAttachments(purchaseId: number) { const db = await getDb(); if (!db) return []; return db.select({ id: purchaseAttachments.id, fileName: purchaseAttachments.fileName, mimeType: purchaseAttachments.mimeType, ocrText: purchaseAttachments.ocrText, createdAt: purchaseAttachments.createdAt }).from(purchaseAttachments).where(eq(purchaseAttachments.purchaseId, purchaseId)).orderBy(desc(purchaseAttachments.createdAt)); }
export async function supplierPriceCompare(productId: number) { const db = await getDb(); if (!db) return []; return db.select({ supplierId: supplierPriceHistory.supplierId, supplierName: suppliers.name, unitCostFils: sql<number>`min(${supplierPriceHistory.unitCostFils})`, lastPurchaseAt: sql<Date>`max(${supplierPriceHistory.createdAt})` }).from(supplierPriceHistory).leftJoin(suppliers, eq(suppliers.id, supplierPriceHistory.supplierId)).where(eq(supplierPriceHistory.productId, productId)).groupBy(supplierPriceHistory.supplierId, suppliers.name).orderBy(asc(sql`min(${supplierPriceHistory.unitCostFils})`)); }
export async function supplierProductHistory(supplierId: number) { const db = await getDb(); if (!db) return []; return db.select({ productId: supplierPriceHistory.productId, productName: products.name, lowestCostFils: sql<number>`min(${supplierPriceHistory.unitCostFils})`, lastCostFils: sql<number>`substring_index(group_concat(${supplierPriceHistory.unitCostFils} order by ${supplierPriceHistory.createdAt} desc), ',', 1)`, lastPurchaseAt: sql<Date>`max(${supplierPriceHistory.createdAt})` }).from(supplierPriceHistory).innerJoin(products, eq(products.id, supplierPriceHistory.productId)).where(eq(supplierPriceHistory.supplierId, supplierId)).groupBy(supplierPriceHistory.productId, products.name).orderBy(asc(products.name)); }
