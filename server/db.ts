import { and, asc, desc, eq, gte, like, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  auditLogs,
  cashMovements,
  categories,
  customerTransactions,
  customers,
  expenses,
  inventoryMovements,
  inventoryBatches,
  ownerTransactions,
  productBarcodes,
  products,
  purchaseItems,
  purchases,
  purchaseReturns,
  purchaseReturnItems,
  returns,
  returnItems,
  saleItems,
  sales,
  settings,
  shifts,
  supplierTransactions,
  suppliers,
  users,
  productPriceTiers,
  promotions,
  promotionItems,
  purchaseAttachments,
  productLocations,
  supplierPriceHistory,
  type InsertUser,
} from "../drizzle/schema";
import { multiplyFils, subtractFils } from "../shared/money";
import { proratedAmount } from "../shared/returns";
import { suggestedReorderQuantity } from "../shared/inventory";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) return;
  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  (['name', 'email', 'loginMethod'] as const).forEach(field => {
    if (user[field] !== undefined) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  });
  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === "local-owner") {
    values.role = "admin";
    updateSet.role = "admin";
  }
  values.lastSignedIn ??= new Date();
  updateSet.lastSignedIn ??= new Date();
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

const dayStart = () => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
};
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
export type CashRegister = "other" | "cards" | "tobacco";
const cashRegisters: CashRegister[] = ["other", "cards", "tobacco"];
const registerLabel = (register: CashRegister) => register === "cards" ? "البطاقات" : register === "tobacco" ? "الدخان" : "البضاعة العادية";

export async function getDashboardSummary() {
  const db = await getDb();
  if (!db) return { salesTodayFils: 0, costTodayFils: 0, profitTodayFils: 0, expensesTodayFils: 0, invoiceCount: 0, productCount: 0, stockValueFils: 0, lowStockCount: 0, expirySoonCount: 0, openShift: null };
  const start = dayStart();
  const [salesAgg, expenseAgg, productAgg, openShift] = await Promise.all([
    db.select({
      salesFils: sql<number>`coalesce(sum(${sales.totalFils}), 0)`,
      costFils: sql<number>`coalesce(sum(${sales.costFils}), 0)`,
      profitFils: sql<number>`coalesce(sum(${sales.profitFils}), 0)`,
      invoiceCount: sql<number>`count(*)`,
    }).from(sales).where(and(eq(sales.status, "completed"), gte(sales.createdAt, start))),
    db.select({ expensesFils: sql<number>`coalesce(sum(${expenses.amountFils}), 0)` }).from(expenses).where(gte(expenses.createdAt, start)),
    db.select({
      productCount: sql<number>`count(*)`,
      stockValueFils: sql<number>`coalesce(sum(${products.stockQuantity} * ${products.purchasePriceFils}), 0)`,
      lowStockCount: sql<number>`coalesce(sum(case when ${products.stockQuantity} <= ${products.minStock} then 1 else 0 end), 0)`,
      expirySoonCount: sql<number>`coalesce(sum(case when ${products.expiryDate} is not null and ${products.expiryDate} <= date_add(now(), interval 30 day) and ${products.expiryDate} >= now() then 1 else 0 end), 0)`,
    }).from(products).where(eq(products.isActive, true)),
    db.select().from(shifts).where(eq(shifts.status, "open")).orderBy(desc(shifts.openedAt)).limit(1),
  ]);
  const s = salesAgg[0] ?? { salesFils: 0, costFils: 0, profitFils: 0, invoiceCount: 0 };
  const e = expenseAgg[0] ?? { expensesFils: 0 };
  const p = productAgg[0] ?? { productCount: 0, stockValueFils: 0, lowStockCount: 0, expirySoonCount: 0 };
  return {
    salesTodayFils: Number(s.salesFils ?? 0),
    costTodayFils: Number(s.costFils ?? 0),
    profitTodayFils: Number(s.profitFils ?? 0),
    expensesTodayFils: Number(e.expensesFils ?? 0),
    invoiceCount: Number(s.invoiceCount ?? 0),
    productCount: Number(p.productCount ?? 0),
    stockValueFils: Number(p.stockValueFils ?? 0),
    lowStockCount: Number(p.lowStockCount ?? 0),
    expirySoonCount: Number(p.expirySoonCount ?? 0),
    openShift: openShift[0] ?? null,
  };
}

export async function searchProducts(query: string, limit = 20) {
  const db = await getDb();
  if (!db) return [];
  const q = query.trim();
  if (!q) return db.select({ product: products, barcode: productBarcodes.barcode }).from(products).leftJoin(productBarcodes, eq(productBarcodes.productId, products.id)).where(eq(products.isActive, true)).orderBy(products.name).limit(limit);
  return db.select({ product: products, barcode: productBarcodes.barcode }).from(products).leftJoin(productBarcodes, eq(productBarcodes.productId, products.id)).where(and(eq(products.isActive, true), or(like(products.name, `%${q}%`), like(productBarcodes.barcode, `%${q}%`)))).orderBy(products.name).limit(limit);
}

export async function listProducts(search = "", limit = 100) {
  const db = await getDb();
  if (!db) return [];
  const condition = search.trim()
    ? and(eq(products.isActive, true), or(like(products.name, `%${search.trim()}%`), sql`exists (select 1 from product_barcodes pb where pb.productId = ${products.id} and pb.barcode like ${`%${search.trim()}%`})`))
    : eq(products.isActive, true);
  return db.select({ product: products, barcode: productBarcodes.barcode }).from(products).leftJoin(productBarcodes, and(eq(productBarcodes.productId, products.id), eq(productBarcodes.isPrimary, true))).where(condition).orderBy(products.name).limit(limit);
}

export async function listReorderSuggestions(limit = 100) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({ product: products, supplierName: suppliers.name }).from(products).leftJoin(suppliers, eq(suppliers.id, products.supplierId)).where(and(eq(products.isActive, true), sql`${products.stockQuantity} <= coalesce(${products.reorderPoint}, ${products.minStock})`)).orderBy(asc(products.stockQuantity)).limit(limit);
  return rows.map(row => ({ ...row, suggestedQuantity: suggestedReorderQuantity(Number(row.product.stockQuantity), Number(row.product.minStock), row.product.maxStock ? Number(row.product.maxStock) : null) }));
}

export async function listSlowMovingProducts(days = 30, limit = 50) {
  const db = await getDb();
  if (!db) return [];
  const since = addDays(new Date(), -Math.max(1, days));
  const rows = await db.select({ product: products, lastSoldAt: sql<Date | null>`max(${sales.createdAt})`, soldQuantity: sql<number>`coalesce(sum(${saleItems.quantity}), 0)` }).from(products).leftJoin(saleItems, eq(saleItems.productId, products.id)).leftJoin(sales, and(eq(sales.id, saleItems.saleId), eq(sales.status, "completed"))).where(eq(products.isActive, true)).groupBy(products.id).having(sql`max(${sales.createdAt}) is null or max(${sales.createdAt}) < ${since}`).orderBy(desc(products.stockQuantity)).limit(limit);
  return rows.map(row => ({ ...row, soldQuantity: Number(row.soldQuantity || 0) }));
}

export async function getStoreSettings() {
  const db = await getDb();
  if (!db) return {};
  const rows = await db.select().from(settings);
  return Object.fromEntries(rows.map(row => [row.key, row.value ?? ""]));
}

export async function listCategories() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(categories).where(eq(categories.isActive, true)).orderBy(categories.name);
}

export async function createCategory(userId: number, name: string) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const clean = name.trim(); if (!clean) throw new Error("اكتب اسم التصنيف");
  const inserted = await db.insert(categories).values({ name: clean });
  const id = Number((inserted as any)[0]?.insertId ?? (inserted as any).insertId);
  await writeAudit(userId, "create", "category", id, undefined, { name: clean });
  return { id, name: clean };
}

export async function updateStoreSettings(userId: number, values: Record<string, string>) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  await db.transaction(async tx => {
    for (const [key, value] of Object.entries(values)) await tx.insert(settings).values({ key, value }).onDuplicateKeyUpdate({ set: { value, updatedAt: new Date() } });
    await tx.insert(auditLogs).values({ userId, action: "update", entityType: "settings", afterData: JSON.stringify(values) });
  });
  return getStoreSettings();
}

export async function exportProducts() {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({ product: products, barcode: productBarcodes.barcode }).from(products).leftJoin(productBarcodes, and(eq(productBarcodes.productId, products.id), eq(productBarcodes.isPrimary, true))).orderBy(products.name);
  return rows.map(row => ({ name: row.product.name, barcode: row.barcode || "", unit: row.product.unit, purchasePriceJod: Number(row.product.purchasePriceFils) / 1000, salePriceJod: Number(row.product.salePriceFils) / 1000, stockQuantity: Number(row.product.stockQuantity), minStock: Number(row.product.minStock), maxStock: row.product.maxStock ? Number(row.product.maxStock) : "", expiryDate: row.product.expiryDate || "", batchNumber: row.product.batchNumber || "", isActive: row.product.isActive }));
}

export async function importProducts(userId: number, rows: Array<{ name: string; barcode?: string; unit?: string; purchasePriceJod?: number; salePriceJod?: number; stockQuantity?: number; minStock?: number; maxStock?: number | string }>) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  let created = 0; let updated = 0;
  await db.transaction(async tx => {
    for (const row of rows) {
      const name = row.name?.trim(); if (!name) continue;
      const barcode = row.barcode?.trim();
      const existing = barcode ? (await tx.select({ product: products }).from(products).innerJoin(productBarcodes, eq(productBarcodes.productId, products.id)).where(eq(productBarcodes.barcode, barcode)).limit(1))[0]?.product : undefined;
      const values = { name, unit: row.unit?.trim() || "piece", purchasePriceFils: Math.max(0, Math.round(Number(row.purchasePriceJod || 0) * 1000)), salePriceFils: Math.max(0, Math.round(Number(row.salePriceJod || 0) * 1000)), stockQuantity: Math.max(0, Number(row.stockQuantity || 0)).toFixed(3), minStock: Math.max(0, Number(row.minStock || 0)).toFixed(3), maxStock: row.maxStock === undefined || row.maxStock === null || row.maxStock === "" ? null : Math.max(0, Number(row.maxStock)).toFixed(3) };
      if (existing) { const previous = Number(existing.stockQuantity); const next = Number(values.stockQuantity); await tx.update(products).set(values).where(eq(products.id, existing.id)); if (next !== previous) await tx.insert(inventoryMovements).values({ productId: existing.id, type: "adjustment", quantity: (next - previous).toFixed(3), reason: "تحديث رصيد من استيراد الكتالوج", userId }); updated++; }
      else { const inserted = await tx.insert(products).values(values); const productId = Number((inserted as any)[0]?.insertId ?? (inserted as any).insertId); if (barcode) await tx.insert(productBarcodes).values({ productId, barcode, isPrimary: true }); if (Number(row.stockQuantity || 0) > 0) await tx.insert(inventoryMovements).values({ productId, type: "adjustment", quantity: Number(row.stockQuantity).toFixed(3), reason: "رصيد افتتاحي من الاستيراد", userId }); created++; }
    }
    await tx.insert(auditLogs).values({ userId, action: "import", entityType: "products", afterData: JSON.stringify({ created, updated, rows: rows.length }) });
  });
  return { created, updated };
}

export async function recentSales(limit = 10) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(sales).orderBy(desc(sales.createdAt)).limit(limit);
}

export async function getSaleReceipt(id: number) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const sale = (await db.select().from(sales).where(eq(sales.id, id)).limit(1))[0];
  if (!sale) throw new Error("الفاتورة غير موجودة");
  const items = await db.select({ item: saleItems, productName: products.name }).from(saleItems).innerJoin(products, eq(products.id, saleItems.productId)).where(eq(saleItems.saleId, id));
  return { sale, items };
}
export async function voidSale(userId: number, saleId: number, reason?: string) {
  const db = await getDb(); if (!db) throw new Error("قاعدة البيانات غير متاحة");
  return db.transaction(async tx => {
    const sale = (await tx.select().from(sales).where(eq(sales.id, saleId)).limit(1))[0];
    if (!sale) throw new Error("الفاتورة غير موجودة");
    if (sale.status !== "completed") throw new Error("لا يمكن إلغاء فاتورة غير مكتملة");
    const items = await tx.select().from(saleItems).where(eq(saleItems.saleId, saleId));
    for (const item of items) {
      const quantity = Number(item.quantity);
      await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} + ${quantity}` }).where(eq(products.id, item.productId));
      const movements = await tx.select().from(inventoryMovements).where(and(eq(inventoryMovements.productId, item.productId), eq(inventoryMovements.referenceType, "sale"), eq(inventoryMovements.referenceId, saleId), sql`${inventoryMovements.quantity} < 0`));
      let remaining = quantity;
      for (const movement of movements) {
        if (!movement.batchId || remaining <= 0) continue;
        const restored = Math.min(remaining, Math.abs(Number(movement.quantity)));
        await tx.update(inventoryBatches).set({ remainingQuantity: sql`${inventoryBatches.remainingQuantity} + ${restored}` }).where(eq(inventoryBatches.id, movement.batchId));
        await tx.insert(inventoryMovements).values({ productId: item.productId, batchId: movement.batchId, type: "return", quantity: restored.toFixed(3), unitCostFils: movement.unitCostFils ?? item.unitCostFils, referenceType: "sale_void", referenceId: saleId, reason: reason || "إلغاء فاتورة", userId });
        remaining -= restored;
      }
      if (remaining > 0) await tx.insert(inventoryMovements).values({ productId: item.productId, type: "return", quantity: remaining.toFixed(3), unitCostFils: item.unitCostFils, referenceType: "sale_void", referenceId: saleId, reason: reason || "إلغاء فاتورة", userId });
    }
    if (sale.paymentMethod === "cash") {
      const openShift = (await tx.select({ id: shifts.id }).from(shifts).where(and(eq(shifts.userId, userId), eq(shifts.status, "open"))).orderBy(desc(shifts.openedAt)).limit(1))[0];
      const totalsByRegister = items.reduce((result, item) => { result[item.creditCategory] = (result[item.creditCategory] || 0) + Number(item.lineTotalFils); return result; }, {} as Record<CashRegister, number>);
      totalsByRegister.other += Number(sale.totalFils) - Object.values(totalsByRegister).reduce((sum, value) => sum + value, 0);
      for (const cashRegister of cashRegisters) if (totalsByRegister[cashRegister] > 0) await tx.insert(cashMovements).values({ shiftId: openShift?.id, type: "return", cashRegister, amountFils: totalsByRegister[cashRegister], referenceId: saleId, userId, note: reason || `إلغاء فاتورة ${registerLabel(cashRegister)}` });
    }
    if (sale.paymentMethod === "credit" && sale.customerId) { await tx.insert(customerTransactions).values({ customerId: sale.customerId, type: "adjustment", amountFils: Number(sale.totalFils), referenceId: saleId, note: reason || "إلغاء فاتورة آجلة", dueDate: null, userId }); await tx.update(customers).set({ balanceFils: sql`greatest(0, ${customers.balanceFils} - ${Number(sale.totalFils)})` }).where(eq(customers.id, sale.customerId)); }
    await tx.update(sales).set({ status: "voided", profitFils: 0 }).where(eq(sales.id, saleId));
    await tx.insert(auditLogs).values({ userId, action: "void", entityType: "sale", entityId: saleId, beforeData: JSON.stringify(sale), afterData: JSON.stringify({ status: "voided", reason }) });
    return { saleId };
  });
}

export async function writeAudit(userId: number | null, action: string, entityType: string, entityId: number | null, beforeData?: unknown, afterData?: unknown) {
  const db = await getDb();
  if (!db) return;
  await db.insert(auditLogs).values({ userId, action, entityType, entityId, beforeData: beforeData ? JSON.stringify(beforeData) : null, afterData: afterData ? JSON.stringify(afterData) : null });
}

export async function createSale(input: {
  userId: number;
  items: Array<{ productId: number; quantity: number; discountFils?: number }>;
  paymentMethod: "cash" | "cliq" | "card" | "credit" | "other";
  paidFils: number;
  customerId?: number;
  discountFils?: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  if (!input.items.length) throw new Error("أضف منتجًا واحدًا على الأقل");
  const ids = input.items.map(item => item.productId);
  const rows = await db.select().from(products).where(and(eq(products.isActive, true), sql`${products.id} in (${sql.join(ids.map(id => sql`${id}`), sql`, `)})`));
  const byId = new Map(rows.map(row => [row.id, row]));
  const promotionRows = await db.select({ productId: promotionItems.productId, type: promotions.type, buyQuantity: promotions.buyQuantity, getQuantity: promotions.getQuantity, valueFils: promotions.valueFils }).from(promotionItems).innerJoin(promotions, eq(promotions.id, promotionItems.promotionId)).where(and(eq(promotions.isActive, true), sql`${promotionItems.productId} in (${sql.join(ids.map(id => sql`${id}`), sql`, `)})`));
  const promotionByProduct = new Map<number, typeof promotionRows[number]>();
  for (const promotion of promotionRows) if (!promotionByProduct.has(promotion.productId)) promotionByProduct.set(promotion.productId, promotion);
  const tierRows = await db.select().from(productPriceTiers).where(and(eq(productPriceTiers.isActive, true), sql`${productPriceTiers.productId} in (${sql.join(ids.map(id => sql`${id}`), sql`, `)})`));
  let subtotalFils = 0;
  let costFils = 0;
  const normalized = input.items.map(item => {
    const product = byId.get(item.productId);
    if (!product) throw new Error("أحد المنتجات غير موجود أو مؤرشف");
    const quantity = Number(item.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("الكمية غير صحيحة");
    if (Number(product.stockQuantity) < quantity) throw new Error(`المخزون غير كافٍ للمنتج: ${product.name}`);
    const matchingTiers = tierRows.filter(tier => tier.productId === item.productId && Number(tier.unitQuantity) <= quantity).sort((a, b) => Number(b.unitQuantity) - Number(a.unitQuantity));
    const tier = matchingTiers[0];
    const unitPriceFils = tier ? Math.round(Number(tier.priceFils) / Number(tier.unitQuantity)) : Number(product.salePriceFils);
    const promotion = promotionByProduct.get(item.productId);
    const buy = Number(promotion?.buyQuantity || 0); const get = Number(promotion?.getQuantity || 0);
    const freeUnits = promotion?.type === "buy_get" && buy > 0 && get > 0 ? Math.floor(quantity / (buy + get)) * get : 0;
    const promotionDiscount = freeUnits * unitPriceFils;
    const discount = Math.max(0, Math.round(item.discountFils ?? 0) + promotionDiscount);
    const lineTotal = subtractFils(multiplyFils(unitPriceFils, quantity), discount);
    const lineCost = multiplyFils(product.purchasePriceFils, quantity);
    subtotalFils += multiplyFils(unitPriceFils, quantity);
    costFils += lineCost;
    return { ...item, product, quantity, unitPriceFils, discount, lineTotal, lineCost };
  });
  const discountFils = Math.max(0, Math.round(input.discountFils ?? 0));
  const totalFils = Math.max(0, subtotalFils - normalized.reduce((sum, item) => sum + item.discount, 0) - discountFils);
  const taxSetting = (await db.select({ value: settings.value }).from(settings).where(eq(settings.key, "taxRate")).limit(1))[0]?.value;
  const taxRate = Number(taxSetting || 0);
  const taxFils = taxRate > 0 ? Math.round(totalFils * taxRate / 100) : 0;
  const grandTotalFils = totalFils + taxFils;
  const paidFils = input.paymentMethod === "cash" ? Math.round(input.paidFils) : grandTotalFils;
  if (input.paymentMethod === "cash" && paidFils < grandTotalFils) throw new Error("المبلغ المدفوع أقل من الإجمالي");
  if (input.paymentMethod === "credit") {
    if (!input.customerId) throw new Error("اختر العميل عند البيع الآجل");
    const creditCustomer = (await db.select().from(customers).where(eq(customers.id, input.customerId)).limit(1))[0];
    if (!creditCustomer) throw new Error("العميل المحدد غير موجود");
    if (Number(creditCustomer.creditLimitFils) > 0 && Number(creditCustomer.balanceFils) + grandTotalFils > Number(creditCustomer.creditLimitFils)) throw new Error(`تجاوز سقف الدين. المتاح ${((Number(creditCustomer.creditLimitFils) - Number(creditCustomer.balanceFils)) / 1000).toFixed(3)} د.أ`);
  }
  const invoiceNumber = `INV-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 90 + 10)}`;
  const changeFils = input.paymentMethod === "cash" ? paidFils - grandTotalFils : 0;
  const result = await db.transaction(async tx => {
    const inserted = await tx.insert(sales).values({ invoiceNumber, cashierId: input.userId, customerId: input.customerId, subtotalFils, discountFils: discountFils + normalized.reduce((sum, item) => sum + item.discount, 0), taxFils, totalFils: grandTotalFils, costFils, profitFils: totalFils - costFils, paymentMethod: input.paymentMethod, paidFils, changeFils });
    const saleId = Number((inserted as any)[0]?.insertId ?? (inserted as any).insertId);
    for (const item of normalized) {
      await tx.insert(saleItems).values({ saleId, productId: item.productId, creditCategory: item.product.creditCategory, quantity: item.quantity.toFixed(3), unitPriceFils: item.unitPriceFils, discountFils: item.discount, lineTotalFils: item.lineTotal, unitCostFils: item.product.purchasePriceFils, costFils: item.lineCost });
      await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} - ${item.quantity}` }).where(eq(products.id, item.productId));
      let remaining = item.quantity;
      const batches = await tx.select().from(inventoryBatches).where(and(eq(inventoryBatches.productId, item.productId), sql`${inventoryBatches.remainingQuantity} > 0`)).orderBy(sql`case when ${inventoryBatches.expiryDate} is null then 1 else 0 end`, asc(inventoryBatches.expiryDate), asc(inventoryBatches.createdAt));
      for (const batch of batches) {
        if (remaining <= 0) break;
        const available = Number(batch.remainingQuantity);
        const consumed = Math.min(available, remaining);
        if (consumed <= 0) continue;
        await tx.update(inventoryBatches).set({ remainingQuantity: sql`${inventoryBatches.remainingQuantity} - ${consumed}` }).where(eq(inventoryBatches.id, batch.id));
        await tx.insert(inventoryMovements).values({ productId: item.productId, batchId: batch.id, type: "sale", quantity: (-consumed).toFixed(3), unitCostFils: batch.unitCostFils, referenceType: "sale", referenceId: saleId, userId: input.userId });
        remaining -= consumed;
      }
      if (remaining > 0) await tx.insert(inventoryMovements).values({ productId: item.productId, type: "sale", quantity: (-remaining).toFixed(3), unitCostFils: item.product.purchasePriceFils, referenceType: "sale", referenceId: saleId, reason: "رصيد افتتاحي غير مرتبط بدفعة", userId: input.userId });
    }
    if (input.paymentMethod === "credit") {
      if (!input.customerId) throw new Error("اختر العميل عند البيع الآجل");
      const customer = (await tx.select().from(customers).where(eq(customers.id, input.customerId)).limit(1))[0];
      if (!customer) throw new Error("العميل المحدد غير موجود");
      const totalsByCategory = normalized.reduce((result, item) => { result[item.product.creditCategory] = (result[item.product.creditCategory] || 0) + item.lineTotal; return result; }, {} as Record<"cards" | "tobacco" | "other", number>);
      for (const creditCategory of ["cards", "tobacco", "other"] as const) if (totalsByCategory[creditCategory]) await tx.insert(customerTransactions).values({ customerId: input.customerId, type: "sale", amountFils: totalsByCategory[creditCategory], creditCategory, referenceId: saleId, note: invoiceNumber, dueDate: addDays(new Date(), 30), userId: input.userId });
      await tx.update(customers).set({ balanceFils: sql`${customers.balanceFils} + ${grandTotalFils}` }).where(eq(customers.id, input.customerId));
    }
    if (input.paymentMethod === "cash") {
      const openShift = (await tx.select({ id: shifts.id }).from(shifts).where(and(eq(shifts.userId, input.userId), eq(shifts.status, "open"))).orderBy(desc(shifts.openedAt)).limit(1))[0];
      const totalsByRegister = normalized.reduce((result, item) => { result[item.product.creditCategory] = (result[item.product.creditCategory] || 0) + item.lineTotal; return result; }, {} as Record<CashRegister, number>);
      totalsByRegister.other += grandTotalFils - Object.values(totalsByRegister).reduce((sum, value) => sum + value, 0);
      for (const cashRegister of cashRegisters) if (totalsByRegister[cashRegister] > 0) await tx.insert(cashMovements).values({ shiftId: openShift?.id, type: "sale", cashRegister, amountFils: totalsByRegister[cashRegister], referenceId: saleId, userId: input.userId, note: `بيع ${registerLabel(cashRegister)}` });
    }
    await tx.insert(auditLogs).values({ userId: input.userId, action: "create", entityType: "sale", entityId: saleId, afterData: JSON.stringify({ invoiceNumber, totalFils: grandTotalFils, taxFils, paymentMethod: input.paymentMethod }) });
    return { saleId, invoiceNumber, totalFils: grandTotalFils, taxFils, changeFils };
  });
  return result;
}

export async function getOpenShift(userId: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(shifts).where(and(eq(shifts.userId, userId), eq(shifts.status, "open"))).orderBy(desc(shifts.openedAt)).limit(1);
  return result[0] ?? null;
}
export async function listRecentShifts(userId: number, limit = 14) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(shifts).where(eq(shifts.userId, userId)).orderBy(desc(shifts.openedAt)).limit(limit);
}
export async function openShift(userId: number, openingAmountFils: number, openingByRegister?: Record<CashRegister, number>) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const existing = await getOpenShift(userId);
  if (existing) return existing;
  const result = await db.transaction(async tx => {
    const opening = { other: Math.max(0, openingByRegister?.other ?? openingAmountFils), cards: Math.max(0, openingByRegister?.cards ?? 0), tobacco: Math.max(0, openingByRegister?.tobacco ?? 0) };
    const inserted = await tx.insert(shifts).values({ userId, openingAmountFils: opening.other + opening.cards + opening.tobacco, openingOtherFils: opening.other, openingCardsFils: opening.cards, openingTobaccoFils: opening.tobacco, status: "open" });
    const shiftId = Number((inserted as any)[0]?.insertId ?? (inserted as any).insertId);
    for (const cashRegister of cashRegisters) if (opening[cashRegister] > 0) await tx.insert(cashMovements).values({ shiftId, type: "opening", cashRegister, amountFils: opening[cashRegister], userId, note: `رصيد افتتاحي ${registerLabel(cashRegister)}` });
    await tx.insert(auditLogs).values({ userId, action: "open", entityType: "shift", entityId: shiftId, afterData: JSON.stringify({ openingAmountFils }) });
    return shiftId;
  });
  return { id: result };
}

export async function closeShift(userId: number, closingAmountFils: number, closingByRegister?: Record<CashRegister, number>) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const current = await getOpenShift(userId);
  if (!current) throw new Error("لا توجد وردية مفتوحة");
  const cash = await db.select({ cashRegister: cashMovements.cashRegister, amount: sql<number>`coalesce(sum(case when ${cashMovements.type} in ('sale','deposit','opening') then ${cashMovements.amountFils} else -${cashMovements.amountFils} end), 0)` }).from(cashMovements).where(eq(cashMovements.shiftId, current.id)).groupBy(cashMovements.cashRegister);
  const expectedByRegister = { other: 0, cards: 0, tobacco: 0 }; for (const row of cash) expectedByRegister[row.cashRegister] = Number(row.amount || 0);
  const actual = { other: Math.max(0, closingByRegister?.other ?? closingAmountFils), cards: Math.max(0, closingByRegister?.cards ?? 0), tobacco: Math.max(0, closingByRegister?.tobacco ?? 0) };
  const expected = expectedByRegister.other + expectedByRegister.cards + expectedByRegister.tobacco; const actualTotal = actual.other + actual.cards + actual.tobacco; const difference = Math.round(actualTotal - expected);
  await db.update(shifts).set({ status: "closed", closingAmountFils: actualTotal, closingOtherFils: actual.other, closingCardsFils: actual.cards, closingTobaccoFils: actual.tobacco, expectedAmountFils: expected, differenceFils: difference, closedAt: new Date() }).where(eq(shifts.id, current.id));
  await writeAudit(userId, "close", "shift", current.id, current, { actual, expectedByRegister, expected, difference });
  return { ...current, closingAmountFils: actualTotal, closingOtherFils: actual.other, closingCardsFils: actual.cards, closingTobaccoFils: actual.tobacco, expectedAmountFils: expected, differenceFils: difference, expectedByRegister, status: "closed" as const };
}

export async function addCashMovement(userId: number, type: "withdrawal" | "deposit", amountFils: number, cashRegister: CashRegister = "other", note?: string) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const shift = await getOpenShift(userId);
  await db.transaction(async tx => {
    const result = await tx.insert(cashMovements).values({ shiftId: shift?.id, type, cashRegister, amountFils, note, userId });
    const id = Number((result as any)[0]?.insertId ?? (result as any).insertId);
    await tx.insert(ownerTransactions).values({ type, amountFils, note, userId });
    await tx.insert(auditLogs).values({ userId, action: type, entityType: "cash_movement", entityId: id, afterData: JSON.stringify({ type, amountFils }) });
  });
  return { success: true };
}

export async function addExpense(userId: number, category: string, amountFils: number, cashRegister: CashRegister = "other", notes?: string, paymentSource: "register" | "owner_pocket" = "register") {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const result = await db.transaction(async tx => {
    const inserted = await tx.insert(expenses).values({ category, amountFils, paymentSource, notes, userId });
    const expenseId = Number((inserted as any)[0]?.insertId ?? (inserted as any).insertId);
    if (paymentSource === "register") { const shift = await getOpenShift(userId); await tx.insert(cashMovements).values({ shiftId: shift?.id, type: "expense", cashRegister, amountFils, referenceId: expenseId, userId, note: category }); }
    else await tx.insert(ownerTransactions).values({ type: "withdrawal", amountFils, note: `دفع من جيبة المالك: ${category}`, userId });
    await tx.insert(auditLogs).values({ userId, action: "create", entityType: "expense", entityId: expenseId, afterData: JSON.stringify({ category, amountFils }) });
    return expenseId;
  });
  return { id: result };
}

export async function getOwnerPocketReport(limit = 100) {
  const db = await getDb();
  if (!db) return { totalPaidFils: 0, totalAddedFils: 0, balanceFils: 0, rows: [] };
  const rows = await db.select().from(ownerTransactions).orderBy(desc(ownerTransactions.createdAt)).limit(limit);
  const totals = await db.select({ type: ownerTransactions.type, amountFils: sql<number>`coalesce(sum(${ownerTransactions.amountFils}), 0)` }).from(ownerTransactions).groupBy(ownerTransactions.type);
  const totalPaidFils = Number(totals.find(row => row.type === "withdrawal")?.amountFils || 0);
  const totalAddedFils = Number(totals.find(row => row.type === "deposit")?.amountFils || 0);
  return { totalPaidFils, totalAddedFils, balanceFils: totalAddedFils - totalPaidFils, rows };
}

export async function createProduct(input: { userId: number; name: string; barcode?: string; salePriceFils: number; purchasePriceFils: number; unit: string; minStock: number; initialStock?: number; categoryId?: number; imageUrl?: string; creditCategory?: "cards" | "tobacco" | "other" }) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const result = await db.transaction(async tx => {
    const inserted = await tx.insert(products).values({ name: input.name.trim(), salePriceFils: input.salePriceFils, purchasePriceFils: input.purchasePriceFils, unit: input.unit, minStock: input.minStock.toFixed(3), categoryId: input.categoryId, imageUrl: input.imageUrl, creditCategory: input.creditCategory || "other" });
    const id = Number((inserted as any)[0]?.insertId ?? (inserted as any).insertId);
    if (input.barcode?.trim()) await tx.insert(productBarcodes).values({ productId: id, barcode: input.barcode.trim(), isPrimary: true });
    if (Number(input.initialStock || 0) > 0) {
      const quantity = Number(input.initialStock);
      const batch = await tx.insert(inventoryBatches).values({ productId: id, unitCostFils: input.purchasePriceFils, receivedQuantity: quantity.toFixed(3), remainingQuantity: quantity.toFixed(3) });
      const batchId = Number((batch as any)[0]?.insertId ?? (batch as any).insertId);
      await tx.update(products).set({ stockQuantity: quantity.toFixed(3) }).where(eq(products.id, id));
      await tx.insert(inventoryMovements).values({ productId: id, batchId, type: "purchase", quantity: quantity.toFixed(3), unitCostFils: input.purchasePriceFils, reason: "رصيد افتتاحي عند إضافة المنتج", userId: input.userId });
    }
    await tx.insert(auditLogs).values({ userId: input.userId, action: "create", entityType: "product", entityId: id, afterData: JSON.stringify(input) });
    return id;
  });
  return { id: result };
}

export async function updateProduct(input: { userId: number; id: number; name: string; barcode?: string; salePriceFils: number; purchasePriceFils: number; unit: string; minStock: number; categoryId?: number; imageUrl?: string; creditCategory?: "cards" | "tobacco" | "other" }) {
  const db = await getDb(); if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const before = (await db.select().from(products).where(eq(products.id, input.id)).limit(1))[0]; if (!before) throw new Error("المنتج غير موجود");
  await db.transaction(async tx => { await tx.update(products).set({ name: input.name.trim(), salePriceFils: input.salePriceFils, purchasePriceFils: input.purchasePriceFils, unit: input.unit, minStock: input.minStock.toFixed(3), categoryId: input.categoryId ?? null, imageUrl: input.imageUrl ?? before.imageUrl, creditCategory: input.creditCategory || "other" }).where(eq(products.id, input.id)); if (input.barcode?.trim()) await tx.update(productBarcodes).set({ barcode: input.barcode.trim(), isPrimary: true }).where(and(eq(productBarcodes.productId, input.id), eq(productBarcodes.isPrimary, true))); await tx.insert(auditLogs).values({ userId: input.userId, action: "update", entityType: "product", entityId: input.id, beforeData: JSON.stringify(before), afterData: JSON.stringify(input) }); });
  return { id: input.id };
}

export async function archiveProduct(userId: number, id: number) { const db = await getDb(); if (!db) throw new Error("قاعدة البيانات غير متاحة"); const product = (await db.select().from(products).where(eq(products.id, id)).limit(1))[0]; if (!product) throw new Error("المنتج غير موجود"); await db.update(products).set({ isActive: false, archivedAt: new Date() }).where(eq(products.id, id)); await writeAudit(userId, "archive", "product", id, product, { isActive: false }); return { id }; }

export async function listWarehouse(search = "", limit = 200) {
  const db = await getDb();
  if (!db) return [];
  const term = search.trim();
  return db.select({ product: products, barcode: productBarcodes.barcode, categoryName: categories.name, supplierName: suppliers.name }).from(products).leftJoin(productBarcodes, and(eq(productBarcodes.productId, products.id), eq(productBarcodes.isPrimary, true))).leftJoin(categories, eq(categories.id, products.categoryId)).leftJoin(suppliers, eq(suppliers.id, products.supplierId)).where(term ? and(eq(products.isActive, true), like(products.name, `%${term}%`)) : eq(products.isActive, true)).orderBy(asc(products.name)).limit(limit);
}

export async function receiveStock(input: { userId: number; productId: number; quantity: number; unitCostFils: number; supplierId?: number; batchNumber?: string; expiryDate?: Date; reason?: string }) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  if (input.quantity <= 0) throw new Error("الكمية يجب أن تكون أكبر من صفر");
  const product = (await db.select().from(products).where(eq(products.id, input.productId)).limit(1))[0];
  if (!product) throw new Error("المنتج غير موجود");
  return db.transaction(async tx => {
    const batch = await tx.insert(inventoryBatches).values({ productId: input.productId, supplierId: input.supplierId, batchNumber: input.batchNumber?.trim() || null, expiryDate: input.expiryDate, unitCostFils: Math.round(input.unitCostFils), receivedQuantity: input.quantity.toFixed(3), remainingQuantity: input.quantity.toFixed(3) });
    const batchId = Number((batch as any)[0]?.insertId ?? (batch as any).insertId);
    await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} + ${input.quantity}`, purchasePriceFils: Math.round(input.unitCostFils), supplierId: input.supplierId ?? product.supplierId, batchNumber: input.batchNumber?.trim() || product.batchNumber, expiryDate: input.expiryDate ?? product.expiryDate }).where(eq(products.id, input.productId));
    await tx.insert(inventoryMovements).values({ productId: input.productId, batchId, type: "purchase", quantity: input.quantity.toFixed(3), unitCostFils: Math.round(input.unitCostFils), reason: input.reason?.trim() || "إضافة كمية للمستودع", userId: input.userId });
    await tx.insert(auditLogs).values({ userId: input.userId, action: "receive", entityType: "warehouse", entityId: input.productId, afterData: JSON.stringify(input) });
    return { batchId };
  });
}


export async function createPurchase(input: {
  userId: number;
  supplierId?: number;
  items: Array<{ productId: number; quantity: number; unitCostFils: number; batchNumber?: string; expiryDate?: Date }>;
  paidFils: number;
  paymentSource?: "register" | "owner_pocket";
  invoiceNumber?: string;
  notes?: string;
  attachment?: { fileName: string; mimeType: string; fileData: string; ocrText?: string };
}) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  if (!input.items.length) throw new Error("أضف منتجًا واحدًا على الأقل للمشتريات");
  const ids = input.items.map(item => item.productId);
  const productRows = await db.select().from(products).where(sql`${products.id} in (${sql.join(ids.map(id => sql`${id}`), sql`, `)})`);
  const productById = new Map(productRows.map(product => [product.id, product]));
  const normalized = input.items.map(item => {
    const product = productById.get(item.productId);
    if (!product) throw new Error("أحد المنتجات غير موجود");
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) throw new Error(`الكمية غير صالحة للمنتج: ${product.name}`);
    if (!Number.isInteger(item.unitCostFils) || item.unitCostFils < 0) throw new Error(`التكلفة غير صالحة للمنتج: ${product.name}`);
    return { ...item, product, lineTotalFils: Math.round(item.quantity * item.unitCostFils) };
  });
  const totalFils = normalized.reduce((sum, item) => sum + item.lineTotalFils, 0);
  const paidFils = Math.min(Math.max(0, Math.round(input.paidFils)), totalFils);
  const dueFils = totalFils - paidFils;
  const result = await db.transaction(async tx => {
    if (input.supplierId) {
      const supplier = (await tx.select().from(suppliers).where(eq(suppliers.id, input.supplierId)).limit(1))[0];
      if (!supplier) throw new Error("المورد المحدد غير موجود");
    }
    const paymentSource = input.paymentSource || "register";
    const inserted = await tx.insert(purchases).values({ supplierId: input.supplierId, invoiceNumber: input.invoiceNumber?.trim() || null, totalFils, paidFils, paymentSource, dueFils, notes: input.notes?.trim() || null, userId: input.userId, status: "received" });
    const purchaseId = Number((inserted as any)[0]?.insertId ?? (inserted as any).insertId);
    for (const item of normalized) {
      const batchInsert = await tx.insert(inventoryBatches).values({ productId: item.productId, supplierId: input.supplierId, batchNumber: item.batchNumber?.trim() || null, expiryDate: item.expiryDate, unitCostFils: item.unitCostFils, receivedQuantity: item.quantity.toFixed(3), remainingQuantity: item.quantity.toFixed(3) });
      const batchId = Number((batchInsert as any)[0]?.insertId ?? (batchInsert as any).insertId);
      await tx.insert(purchaseItems).values({ purchaseId, productId: item.productId, quantity: item.quantity.toFixed(3), unitCostFils: item.unitCostFils, lineTotalFils: item.lineTotalFils, batchId });
      await tx.insert(supplierPriceHistory).values({ supplierId: input.supplierId, productId: item.productId, purchaseId, unitCostFils: item.unitCostFils });
      await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} + ${item.quantity}`, purchasePriceFils: item.unitCostFils }).where(eq(products.id, item.productId));
      await tx.insert(inventoryMovements).values({ productId: item.productId, batchId, type: "purchase", quantity: item.quantity.toFixed(3), unitCostFils: item.unitCostFils, referenceType: "purchase", referenceId: purchaseId, userId: input.userId });
    }
    if (input.attachment) await tx.insert(purchaseAttachments).values({ purchaseId, fileName: input.attachment.fileName, mimeType: input.attachment.mimeType, fileData: input.attachment.fileData, ocrText: input.attachment.ocrText });
    if (input.supplierId && dueFils > 0) {
      await tx.insert(supplierTransactions).values({ supplierId: input.supplierId, type: "purchase", amountFils: dueFils, referenceId: purchaseId, note: input.invoiceNumber ? `فاتورة ${input.invoiceNumber}` : "مشتريات آجلة", dueDate: addDays(new Date(), 30), userId: input.userId });
      await tx.update(suppliers).set({ balanceFils: sql`${suppliers.balanceFils} + ${dueFils}` }).where(eq(suppliers.id, input.supplierId));
    }
    if (paidFils > 0 && paymentSource === "register") {
      const openShift = (await tx.select({ id: shifts.id }).from(shifts).where(and(eq(shifts.userId, input.userId), eq(shifts.status, "open"))).orderBy(desc(shifts.openedAt)).limit(1))[0];
      const byRegister = normalized.reduce((result, item) => { result[item.product.creditCategory] = (result[item.product.creditCategory] || 0) + item.lineTotalFils; return result; }, {} as Record<CashRegister, number>);
      const ratio = totalFils || 1;
      for (const cashRegister of cashRegisters) { const allocated = cashRegister === cashRegisters[cashRegisters.length - 1] ? paidFils - cashRegisters.slice(0, -1).reduce((sum, key) => sum + Math.round(paidFils * (byRegister[key] || 0) / ratio), 0) : Math.round(paidFils * (byRegister[cashRegister] || 0) / ratio); if (allocated > 0) await tx.insert(cashMovements).values({ shiftId: openShift?.id, type: "expense", cashRegister, amountFils: allocated, referenceId: purchaseId, note: input.invoiceNumber ? `دفع فاتورة شراء ${input.invoiceNumber}` : "دفع مشتريات", userId: input.userId }); }
    }
    if (paidFils > 0 && paymentSource === "owner_pocket") await tx.insert(ownerTransactions).values({ type: "withdrawal", amountFils: paidFils, note: input.invoiceNumber ? `شراء من جيبة المالك · ${input.invoiceNumber}` : "شراء من جيبة المالك", userId: input.userId });
    await tx.insert(auditLogs).values({ userId: input.userId, action: "create", entityType: "purchase", entityId: purchaseId, afterData: JSON.stringify({ totalFils, paidFils, dueFils, paymentSource, itemCount: normalized.length }) });
    return { purchaseId, totalFils, paidFils, dueFils };
  });
  return result;
}

export async function findSaleForReturn(invoiceNumber: string) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const sale = (await db.select().from(sales).where(eq(sales.invoiceNumber, invoiceNumber.trim())).limit(1))[0];
  if (!sale) throw new Error("الفاتورة غير موجودة");
  const items = await db.select({ item: saleItems, productName: products.name, returnedQuantity: sql<number>`coalesce((select sum(ri.quantity) from return_items ri where ri.saleItemId = ${saleItems.id}), 0)` }).from(saleItems).innerJoin(products, eq(products.id, saleItems.productId)).where(eq(saleItems.saleId, sale.id));
  return { sale, items: items.map(item => ({ ...item, returnedQuantity: Number(item.returnedQuantity) })) };
}

export async function findPurchaseForReturn(invoiceNumber: string) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const purchase = (await db.select().from(purchases).where(eq(purchases.invoiceNumber, invoiceNumber.trim())).limit(1))[0];
  if (!purchase) throw new Error("فاتورة الشراء غير موجودة");
  const items = await db.select({ item: purchaseItems, productName: products.name, returnedQuantity: sql<number>`coalesce((select sum(pri.quantity) from purchase_return_items pri where pri.purchaseItemId = ${purchaseItems.id}), 0)` }).from(purchaseItems).innerJoin(products, eq(products.id, purchaseItems.productId)).where(eq(purchaseItems.purchaseId, purchase.id));
  return { purchase, items: items.map(item => ({ ...item, returnedQuantity: Number(item.returnedQuantity) })) };
}

export async function findSaleForReturnByBarcode(barcode: string) { const db = await getDb(); if (!db) throw new Error("قاعدة البيانات غير متاحة"); const row = (await db.select({ sale: sales }).from(sales).innerJoin(saleItems, eq(saleItems.saleId, sales.id)).innerJoin(productBarcodes, eq(productBarcodes.productId, saleItems.productId)).where(and(eq(productBarcodes.barcode, barcode.trim()), eq(sales.status, "completed"))).orderBy(desc(sales.createdAt)).limit(1))[0]; if (!row) throw new Error("ما لقينا فاتورة فيها هذا الباركود"); return findSaleForReturn(row.sale.invoiceNumber); }
export async function createCustomerReturn(input: { userId: number; saleId: number; items: Array<{ saleItemId: number; quantity: number }>; refundMethod: "cash" | "cliq" | "card" | "credit" | "other"; reason?: string }) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const result = await db.transaction(async tx => {
    const sale = (await tx.select().from(sales).where(eq(sales.id, input.saleId)).limit(1))[0];
    if (!sale) throw new Error("الفاتورة غير موجودة");
    let refundFils = 0;
    const refundByRegister = { other: 0, cards: 0, tobacco: 0 };
    let returnedCostFils = 0;
    const itemRows = await tx.select().from(saleItems).where(eq(saleItems.saleId, input.saleId));
    const requested = new Map(input.items.map(item => [item.saleItemId, item.quantity]));
    for (const item of itemRows) {
      const quantity = Number(requested.get(item.id) ?? 0);
      if (!quantity) continue;
      const already = Number((await tx.select({ quantity: sql<number>`coalesce(sum(${returnItems.quantity}), 0)` }).from(returnItems).where(eq(returnItems.saleItemId, item.id)))[0]?.quantity ?? 0);
      if (quantity <= 0 || quantity > Number(item.quantity) - already) throw new Error("كمية المرتجع أكبر من الكمية المتاحة");
      const amount = proratedAmount(Number(item.lineTotalFils), quantity, Number(item.quantity));
      refundFils += amount; refundByRegister[item.creditCategory] += amount; returnedCostFils += proratedAmount(Number(item.costFils), quantity, Number(item.quantity));
    }
    if (!refundFils) throw new Error("حدد منتجًا واحدًا على الأقل للمرتجع");
    const inserted = await tx.insert(returns).values({ saleId: input.saleId, refundFils, refundMethod: input.refundMethod, reason: input.reason?.trim() || null, userId: input.userId });
    const returnId = Number((inserted as any)[0]?.insertId ?? (inserted as any).insertId);
    for (const item of itemRows) {
      const quantity = Number(requested.get(item.id) ?? 0); if (!quantity) continue;
      const amount = proratedAmount(Number(item.lineTotalFils), quantity, Number(item.quantity));
      await tx.insert(returnItems).values({ returnId, saleItemId: item.id, productId: item.productId, quantity: quantity.toFixed(3), amountFils: amount });
      await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} + ${quantity}` }).where(eq(products.id, item.productId));
      let remaining = quantity;
      const saleMovements = await tx.select().from(inventoryMovements).where(and(eq(inventoryMovements.productId, item.productId), eq(inventoryMovements.referenceType, "sale"), eq(inventoryMovements.referenceId, input.saleId), sql`${inventoryMovements.quantity} < 0`)).orderBy(asc(inventoryMovements.createdAt));
      for (const movement of saleMovements) {
        if (remaining <= 0 || !movement.batchId) continue;
        const restored = Math.min(remaining, Math.abs(Number(movement.quantity)));
        await tx.update(inventoryBatches).set({ remainingQuantity: sql`${inventoryBatches.remainingQuantity} + ${restored}` }).where(eq(inventoryBatches.id, movement.batchId));
        await tx.insert(inventoryMovements).values({ productId: item.productId, batchId: movement.batchId, type: "return", quantity: restored.toFixed(3), unitCostFils: movement.unitCostFils ?? item.unitCostFils, referenceType: "return", referenceId: returnId, reason: input.reason || "مرتجع عميل", userId: input.userId });
        remaining -= restored;
      }
      if (remaining > 0) await tx.insert(inventoryMovements).values({ productId: item.productId, type: "return", quantity: remaining.toFixed(3), unitCostFils: item.unitCostFils, referenceType: "return", referenceId: returnId, reason: input.reason || "مرتجع عميل", userId: input.userId });
    }
    if (input.refundMethod === "cash") {
      const openShift = (await tx.select({ id: shifts.id }).from(shifts).where(and(eq(shifts.userId, input.userId), eq(shifts.status, "open"))).orderBy(desc(shifts.openedAt)).limit(1))[0];
      for (const cashRegister of cashRegisters) if (refundByRegister[cashRegister] > 0) await tx.insert(cashMovements).values({ shiftId: openShift?.id, type: "return", cashRegister, amountFils: refundByRegister[cashRegister], referenceId: returnId, userId: input.userId, note: "مرتجع مبيعات" });
    }
    if (input.refundMethod === "credit" && sale.customerId) {
      await tx.insert(customerTransactions).values({ customerId: sale.customerId, type: "adjustment", amountFils: refundFils, referenceId: returnId, note: "تخفيض مرتجع", dueDate: null, userId: input.userId });
      await tx.update(customers).set({ balanceFils: sql`greatest(0, ${customers.balanceFils} - ${refundFils})` }).where(eq(customers.id, sale.customerId));
    }
    if (refundFils >= Number(sale.totalFils)) await tx.update(sales).set({ status: "returned", profitFils: 0 }).where(eq(sales.id, sale.id));
    else await tx.update(sales).set({ profitFils: sql`${sales.profitFils} - ${refundFils - returnedCostFils}` }).where(eq(sales.id, sale.id));
    return { returnId, refundFils };
  });
  await writeAudit(input.userId, "create", "customer_return", result.returnId, undefined, result);
  return result;
}

export async function createSupplierReturn(input: { userId: number; purchaseId: number; items: Array<{ purchaseItemId: number; quantity: number }>; reason?: string }) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const result = await db.transaction(async tx => {
    const purchase = (await tx.select().from(purchases).where(eq(purchases.id, input.purchaseId)).limit(1))[0];
    if (!purchase) throw new Error("فاتورة الشراء غير موجودة");
    const itemRows = await tx.select().from(purchaseItems).where(eq(purchaseItems.purchaseId, input.purchaseId));
    let refundFils = 0; const requested = new Map(input.items.map(item => [item.purchaseItemId, item.quantity]));
    for (const item of itemRows) { const quantity = Number(requested.get(item.id) ?? 0); if (!quantity) continue; const already = Number((await tx.select({ quantity: sql<number>`coalesce(sum(${purchaseReturnItems.quantity}), 0)` }).from(purchaseReturnItems).where(eq(purchaseReturnItems.purchaseItemId, item.id)))[0]?.quantity ?? 0); if (quantity <= 0 || quantity > Number(item.quantity) - already) throw new Error("كمية مرتجع المورد أكبر من المتاح"); refundFils += Math.round(Number(item.unitCostFils) * quantity); }
    if (!refundFils) throw new Error("حدد منتجًا واحدًا على الأقل للمرتجع");
    const inserted = await tx.insert(purchaseReturns).values({ purchaseId: input.purchaseId, supplierId: purchase.supplierId, refundFils, reason: input.reason?.trim() || null, userId: input.userId });
    const returnId = Number((inserted as any)[0]?.insertId ?? (inserted as any).insertId);
    for (const item of itemRows) { const quantity = Number(requested.get(item.id) ?? 0); if (!quantity) continue; const amount = Math.round(Number(item.unitCostFils) * quantity); await tx.insert(purchaseReturnItems).values({ returnId, purchaseItemId: item.id, productId: item.productId, quantity: quantity.toFixed(3), amountFils: amount }); await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} - ${quantity}` }).where(eq(products.id, item.productId)); if (item.batchId) { const batch = (await tx.select().from(inventoryBatches).where(eq(inventoryBatches.id, item.batchId)).limit(1))[0]; if (!batch || Number(batch.remainingQuantity) < quantity) throw new Error("الكمية المتاحة في الدفعة لا تكفي للمرتجع"); await tx.update(inventoryBatches).set({ remainingQuantity: sql`${inventoryBatches.remainingQuantity} - ${quantity}` }).where(eq(inventoryBatches.id, item.batchId)); } await tx.insert(inventoryMovements).values({ productId: item.productId, batchId: item.batchId, type: "return", quantity: (-quantity).toFixed(3), unitCostFils: item.unitCostFils, referenceType: "purchase_return", referenceId: returnId, reason: input.reason || "مرتجع للمورد", userId: input.userId }); }
    if (purchase.supplierId && purchase.dueFils > 0) { const reduction = Math.min(refundFils, Number(purchase.dueFils)); await tx.update(suppliers).set({ balanceFils: sql`greatest(0, ${suppliers.balanceFils} - ${reduction})` }).where(eq(suppliers.id, purchase.supplierId)); await tx.insert(supplierTransactions).values({ supplierId: purchase.supplierId, type: "adjustment", amountFils: reduction, referenceId: returnId, note: "تخفيض مرتجع للمورد", dueDate: null, userId: input.userId }); }
    return { returnId, refundFils };
  });
  await writeAudit(input.userId, "create", "supplier_return", result.returnId, undefined, result);
  return result;
}
