import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import {
  expenses,
  inventoryMovements,
  products,
  purchaseItems,
  purchases,
  saleItems,
  sales,
  stocktakeItems,
  stocktakes,
  waste,
  cashMovements,
  shifts,
  categories,
  suppliers,
} from "../drizzle/schema";
import { getDb, writeAudit } from "./db";
import { calculateNetProfitFils, calculateStocktakeDifference } from "../shared/analytics";

export type DateRange = { from: Date; to: Date };

const aggregate = (value: unknown) => Number(value || 0);

export async function getMarginAnalysis(range: DateRange) {
  const db = await getDb(); if (!db) return { byProduct: [], byCategory: [], bySupplier: [] };
  const base = and(eq(sales.status, "completed"), gte(sales.createdAt, range.from), lte(sales.createdAt, range.to));
  const byProduct = await db.select({ name: products.name, salesFils: sql<number>`coalesce(sum(${saleItems.lineTotalFils}), 0)`, costFils: sql<number>`coalesce(sum(${saleItems.costFils}), 0)`, profitFils: sql<number>`coalesce(sum(${saleItems.lineTotalFils} - ${saleItems.costFils}), 0)`, quantity: sql<number>`coalesce(sum(${saleItems.quantity}), 0)` }).from(saleItems).innerJoin(sales, eq(sales.id, saleItems.saleId)).innerJoin(products, eq(products.id, saleItems.productId)).where(base).groupBy(products.id, products.name).orderBy(desc(sql`sum(${saleItems.lineTotalFils} - ${saleItems.costFils})`)).limit(50);
  const byCategory = await db.select({ name: sql<string>`coalesce(${categories.name}, 'بدون تصنيف')`, salesFils: sql<number>`coalesce(sum(${saleItems.lineTotalFils}), 0)`, costFils: sql<number>`coalesce(sum(${saleItems.costFils}), 0)`, profitFils: sql<number>`coalesce(sum(${saleItems.lineTotalFils} - ${saleItems.costFils}), 0)` }).from(saleItems).innerJoin(sales, eq(sales.id, saleItems.saleId)).innerJoin(products, eq(products.id, saleItems.productId)).leftJoin(categories, eq(categories.id, products.categoryId)).where(base).groupBy(categories.id, categories.name).orderBy(desc(sql`sum(${saleItems.lineTotalFils} - ${saleItems.costFils})`));
  const bySupplier = await db.select({ name: sql<string>`coalesce(${suppliers.name}, 'بدون مورد')`, salesFils: sql<number>`coalesce(sum(${saleItems.lineTotalFils}), 0)`, costFils: sql<number>`coalesce(sum(${saleItems.costFils}), 0)`, profitFils: sql<number>`coalesce(sum(${saleItems.lineTotalFils} - ${saleItems.costFils}), 0)` }).from(saleItems).innerJoin(sales, eq(sales.id, saleItems.saleId)).innerJoin(products, eq(products.id, saleItems.productId)).leftJoin(suppliers, eq(suppliers.id, products.supplierId)).where(base).groupBy(suppliers.id, suppliers.name).orderBy(desc(sql`sum(${saleItems.lineTotalFils} - ${saleItems.costFils})`));
  const normalize = (rows: any[]) => rows.map(row => { const salesFils = aggregate(row.salesFils); const costFils = aggregate(row.costFils); const profitFils = aggregate(row.profitFils); return { ...row, salesFils, costFils, profitFils, marginPercent: salesFils ? Number(((profitFils / salesFils) * 100).toFixed(1)) : 0, quantity: row.quantity === undefined ? undefined : aggregate(row.quantity) }; });
  return { byProduct: normalize(byProduct), byCategory: normalize(byCategory), bySupplier: normalize(bySupplier) };
}

export async function getCurrentCashBalance(userId: number) {
  const db = await getDb(); if (!db) return { shift: null, balanceFils: 0 };
  const shift = (await db.select().from(shifts).where(and(eq(shifts.userId, userId), eq(shifts.status, "open"))).orderBy(desc(shifts.openedAt)).limit(1))[0]; if (!shift) return { shift: null, balanceFils: 0 };
  const rows = await db.select({ cashRegister: cashMovements.cashRegister, balanceFils: sql<number>`coalesce(sum(case when ${cashMovements.type} in ('sale','deposit','opening') then ${cashMovements.amountFils} else -${cashMovements.amountFils} end), 0)` }).from(cashMovements).where(eq(cashMovements.shiftId, shift.id)).groupBy(cashMovements.cashRegister);
  const balances = { other: 0, cards: 0, tobacco: 0 }; for (const row of rows) balances[row.cashRegister] = Number(row.balanceFils || 0);
  return { shift, balanceFils: balances.other + balances.cards + balances.tobacco, balances };
}

export async function getBusinessReport(range: DateRange) {
  const db = await getDb();
  if (!db) return emptyReport(range);
  const [salesAgg, purchaseAgg, expenseAgg, wasteAgg, movementAgg, stockAgg, soldProducts, boughtProducts, paymentBreakdown, expenseCategories, dailySales, shiftMovements, cashRegisterMovements] = await Promise.all([
    db.select({ totalFils: sql<number>`coalesce(sum(${sales.totalFils}), 0)`, costFils: sql<number>`coalesce(sum(${sales.costFils}), 0)`, profitFils: sql<number>`coalesce(sum(${sales.profitFils}), 0)`, invoiceCount: sql<number>`count(*)` }).from(sales).where(and(eq(sales.status, "completed"), gte(sales.createdAt, range.from), lte(sales.createdAt, range.to))),
    db.select({ totalFils: sql<number>`coalesce(sum(${purchases.totalFils}), 0)`, paidFils: sql<number>`coalesce(sum(${purchases.paidFils}), 0)`, dueFils: sql<number>`coalesce(sum(${purchases.dueFils}), 0)`, purchaseCount: sql<number>`count(*)` }).from(purchases).where(and(eq(purchases.status, "received"), gte(purchases.createdAt, range.from), lte(purchases.createdAt, range.to))),
    db.select({ totalFils: sql<number>`coalesce(sum(${expenses.amountFils}), 0)`, count: sql<number>`count(*)` }).from(expenses).where(and(gte(expenses.createdAt, range.from), lte(expenses.createdAt, range.to))),
    db.select({ lossFils: sql<number>`coalesce(sum(${waste.lossFils}), 0)`, quantity: sql<number>`coalesce(sum(${waste.quantity}), 0)`, count: sql<number>`count(*)` }).from(waste).where(and(gte(waste.createdAt, range.from), lte(waste.createdAt, range.to))),
    db.select({
      incomingQuantity: sql<number>`coalesce(sum(case when ${inventoryMovements.type} in ('purchase','return','count','adjustment') and ${inventoryMovements.quantity} > 0 then ${inventoryMovements.quantity} else 0 end), 0)`,
      outgoingQuantity: sql<number>`coalesce(sum(case when ${inventoryMovements.type} in ('sale','waste','count','adjustment') and ${inventoryMovements.quantity} < 0 then abs(${inventoryMovements.quantity}) else 0 end), 0)`,
      movementCount: sql<number>`count(*)`,
    }).from(inventoryMovements).where(and(gte(inventoryMovements.createdAt, range.from), lte(inventoryMovements.createdAt, range.to))),
    db.select({ productCount: sql<number>`count(*)`, stockValueFils: sql<number>`coalesce(sum(${products.stockQuantity} * ${products.purchasePriceFils}), 0)`, units: sql<number>`coalesce(sum(${products.stockQuantity}), 0)`, lowStock: sql<number>`coalesce(sum(case when ${products.stockQuantity} <= ${products.minStock} then 1 else 0 end), 0)` }).from(products).where(eq(products.isActive, true)),
    db.select({ productId: products.id, productName: products.name, quantity: sql<number>`coalesce(sum(${saleItems.quantity}), 0)`, salesFils: sql<number>`coalesce(sum(${saleItems.lineTotalFils}), 0)`, profitFils: sql<number>`coalesce(sum(${saleItems.lineTotalFils} - ${saleItems.costFils}), 0)` }).from(saleItems).innerJoin(sales, eq(sales.id, saleItems.saleId)).innerJoin(products, eq(products.id, saleItems.productId)).where(and(eq(sales.status, "completed"), gte(sales.createdAt, range.from), lte(sales.createdAt, range.to))).groupBy(products.id, products.name).orderBy(desc(sql`sum(${saleItems.lineTotalFils})`)).limit(20),
    db.select({ productId: products.id, productName: products.name, quantity: sql<number>`coalesce(sum(${purchaseItems.quantity}), 0)`, purchaseFils: sql<number>`coalesce(sum(${purchaseItems.lineTotalFils}), 0)` }).from(purchaseItems).innerJoin(purchases, eq(purchases.id, purchaseItems.purchaseId)).innerJoin(products, eq(products.id, purchaseItems.productId)).where(and(eq(purchases.status, "received"), gte(purchases.createdAt, range.from), lte(purchases.createdAt, range.to))).groupBy(products.id, products.name).orderBy(desc(sql`sum(${purchaseItems.lineTotalFils})`)).limit(20),
    db.select({ method: sales.paymentMethod, totalFils: sql<number>`coalesce(sum(${sales.totalFils}), 0)`, count: sql<number>`count(*)` }).from(sales).where(and(eq(sales.status, "completed"), gte(sales.createdAt, range.from), lte(sales.createdAt, range.to))).groupBy(sales.paymentMethod),
    db.select({ category: expenses.category, totalFils: sql<number>`coalesce(sum(${expenses.amountFils}), 0)`, count: sql<number>`count(*)` }).from(expenses).where(and(gte(expenses.createdAt, range.from), lte(expenses.createdAt, range.to))).groupBy(expenses.category).orderBy(desc(sql`sum(${expenses.amountFils})`)),
    db.select({ day: sql<string>`date(${sales.createdAt})`, totalFils: sql<number>`coalesce(sum(${sales.totalFils}), 0)`, invoiceCount: sql<number>`count(*)` }).from(sales).where(and(eq(sales.status, "completed"), gte(sales.createdAt, range.from), lte(sales.createdAt, range.to))).groupBy(sql`date(${sales.createdAt})`).orderBy(sql`date(${sales.createdAt})`),
    db.select({ type: cashMovements.type, amountFils: sql<number>`coalesce(sum(${cashMovements.amountFils}), 0)`, count: sql<number>`count(*)` }).from(cashMovements).where(and(gte(cashMovements.createdAt, range.from), lte(cashMovements.createdAt, range.to))).groupBy(cashMovements.type),
    db.select({ cashRegister: cashMovements.cashRegister, type: cashMovements.type, amountFils: sql<number>`coalesce(sum(${cashMovements.amountFils}), 0)`, count: sql<number>`count(*)` }).from(cashMovements).where(and(gte(cashMovements.createdAt, range.from), lte(cashMovements.createdAt, range.to))).groupBy(cashMovements.cashRegister, cashMovements.type),
  ]);
  const s = salesAgg[0] || {}; const p = purchaseAgg[0] || {}; const e = expenseAgg[0] || {}; const w = wasteAgg[0] || {}; const m = movementAgg[0] || {}; const stock = stockAgg[0] || {};
  return {
    range,
    sales: { totalFils: aggregate(s.totalFils), costFils: aggregate(s.costFils), profitFils: aggregate(s.profitFils), invoiceCount: aggregate(s.invoiceCount) },
    purchases: { totalFils: aggregate(p.totalFils), paidFils: aggregate(p.paidFils), dueFils: aggregate(p.dueFils), count: aggregate(p.purchaseCount) },
    expenses: { totalFils: aggregate(e.totalFils), count: aggregate(e.count) },
    waste: { lossFils: aggregate(w.lossFils), quantity: aggregate(w.quantity), count: aggregate(w.count) },
    movements: { incomingQuantity: aggregate(m.incomingQuantity), outgoingQuantity: aggregate(m.outgoingQuantity), movementCount: aggregate(m.movementCount) },
    inventory: { productCount: aggregate(stock.productCount), stockValueFils: aggregate(stock.stockValueFils), units: aggregate(stock.units), lowStock: aggregate(stock.lowStock) },
    netProfitFils: calculateNetProfitFils(aggregate(s.profitFils), aggregate(e.totalFils), aggregate(w.lossFils)),
    soldProducts: soldProducts.map(row => ({ ...row, quantity: aggregate(row.quantity), salesFils: aggregate(row.salesFils), profitFils: aggregate(row.profitFils) })),
    boughtProducts: boughtProducts.map(row => ({ ...row, quantity: aggregate(row.quantity), purchaseFils: aggregate(row.purchaseFils) })),
    paymentBreakdown: paymentBreakdown.map(row => ({ ...row, totalFils: aggregate(row.totalFils), count: aggregate(row.count) })),
    expenseCategories: expenseCategories.map(row => ({ ...row, totalFils: aggregate(row.totalFils), count: aggregate(row.count) })),
    dailySales: dailySales.map(row => ({ ...row, totalFils: aggregate(row.totalFils), invoiceCount: aggregate(row.invoiceCount) })),
    shiftMovements: shiftMovements.map(row => ({ ...row, amountFils: aggregate(row.amountFils), count: aggregate(row.count) })),
    cashRegisterMovements: cashRegisterMovements.map(row => ({ ...row, amountFils: aggregate(row.amountFils), count: aggregate(row.count) })),
  };
}

export async function getSmartAnalysis(range: DateRange) {
  const db = await getDb(); if (!db) return { recommendations: [], insights: [], forecastDays: 14, generatedAt: new Date().toISOString() };
  const days = Math.max(1, Math.ceil((range.to.getTime() - range.from.getTime()) / 86400000));
  const rows = await db.select({ productId: products.id, productName: products.name, stockQuantity: products.stockQuantity, minStock: products.minStock, purchasePriceFils: products.purchasePriceFils, salePriceFils: products.salePriceFils, soldQuantity: sql<number>`coalesce(sum(case when ${sales.status} = 'completed' then ${saleItems.quantity} else 0 end), 0)` }).from(products).leftJoin(saleItems, eq(saleItems.productId, products.id)).leftJoin(sales, and(eq(sales.id, saleItems.saleId), gte(sales.createdAt, range.from), lte(sales.createdAt, range.to))).where(eq(products.isActive, true)).groupBy(products.id);
  const recommendations = rows.map(row => { const sold = Number(row.soldQuantity || 0); const daily = sold / days; const target = Math.max(Number(row.minStock || 0) * 2, Math.ceil(daily * 14)); const need = Math.max(0, target - Number(row.stockQuantity || 0)); const daysLeft = daily > 0 ? Number(row.stockQuantity || 0) / daily : null; const priority = need > 0 && (daysLeft !== null && daysLeft <= 3 || Number(row.stockQuantity || 0) <= Number(row.minStock || 0)) ? 'عاجل' : need > 0 ? 'قريب' : 'ممتاز'; return { productId: row.productId, productName: row.productName, currentStock: Number(row.stockQuantity || 0), soldQuantity: sold, dailyAverage: Number(daily.toFixed(3)), suggestedQuantity: need, estimatedDaysLeft: daysLeft === null ? null : Number(daysLeft.toFixed(1)), priority, estimatedCostFils: Math.round(need * Number(row.purchasePriceFils || 0)), estimatedSalesFils: Math.round(need * Number(row.salePriceFils || 0)) }; }).filter(row => row.suggestedQuantity > 0).sort((a,b) => (a.priority === 'عاجل' ? -1 : b.priority === 'عاجل' ? 1 : b.suggestedQuantity - a.suggestedQuantity));
  const insights = []; const totalSales = recommendations.reduce((sum, row) => sum + row.soldQuantity, 0); if (recommendations.length) insights.push(`في ${recommendations.length} أصناف بدها إعادة تخزين خلال أسبوعين حسب حركة البيع الحالية.`); if (recommendations.filter(row => row.priority === 'عاجل').length) insights.push(`في ${recommendations.filter(row => row.priority === 'عاجل').length} أصناف وضعها عاجل؛ ممكن تخلص خلال 3 أيام أو أقل.`); if (!recommendations.length) insights.push('المخزون الحالي كافي حسب الفترة المختارة وتوقع الأسبوعين الجايين.'); if (totalSales === 0) insights.push('ما في مبيعات مسجلة بالفترة؛ جرّب توسيع التاريخ قبل اتخاذ قرار شراء.'); return { recommendations, insights, forecastDays: 14, generatedAt: new Date().toISOString() };
}

export async function listInventoryMovements(range: DateRange, limit = 200) {
  const db = await getDb();
  if (!db) return [];
  return db.select({ movement: inventoryMovements, productName: products.name }).from(inventoryMovements).leftJoin(products, eq(products.id, inventoryMovements.productId)).where(and(gte(inventoryMovements.createdAt, range.from), lte(inventoryMovements.createdAt, range.to))).orderBy(desc(inventoryMovements.createdAt)).limit(limit);
}

export async function listStocktakes(limit = 50) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(stocktakes).orderBy(desc(stocktakes.createdAt)).limit(limit);
}

export async function createStocktake(userId: number, periodType: "daily" | "weekly" | "monthly" | "yearly" | "custom", startDate: Date, endDate: Date, notes?: string) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const result = await db.transaction(async tx => {
    const inserted = await tx.insert(stocktakes).values({ periodType, startDate, endDate, notes: notes?.trim() || null, userId, status: "draft" });
    const stocktakeId = Number((inserted as any)[0]?.insertId ?? (inserted as any).insertId);
    const activeProducts = await tx.select({ id: products.id, stockQuantity: products.stockQuantity }).from(products).where(eq(products.isActive, true)).orderBy(asc(products.name));
    if (activeProducts.length) await tx.insert(stocktakeItems).values(activeProducts.map(product => ({ stocktakeId, productId: product.id, expectedQuantity: String(product.stockQuantity), actualQuantity: null, differenceQuantity: null, countedAt: null })));
    return { id: stocktakeId, itemCount: activeProducts.length };
  });
  await writeAudit(userId, "create", "stocktake", result.id, undefined, { periodType, startDate, endDate, itemCount: result.itemCount });
  return result;
}

export async function getStocktake(id: number) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const session = (await db.select().from(stocktakes).where(eq(stocktakes.id, id)).limit(1))[0];
  if (!session) throw new Error("جلسة الجرد غير موجودة");
  const items = await db.select({ item: stocktakeItems, productName: products.name, unit: products.unit, salePriceFils: products.salePriceFils, categoryId: products.categoryId, categoryName: categories.name }).from(stocktakeItems).innerJoin(products, eq(products.id, stocktakeItems.productId)).leftJoin(categories, eq(categories.id, products.categoryId)).where(eq(stocktakeItems.stocktakeId, id)).orderBy(asc(products.name));
  return { session, items };
}

export async function completeStocktake(userId: number, id: number, counts: Array<{ productId: number; actualQuantity: number }>) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const result = await db.transaction(async tx => {
    const session = (await tx.select().from(stocktakes).where(eq(stocktakes.id, id)).limit(1))[0];
    if (!session || session.status !== "draft") throw new Error("جلسة الجرد غير قابلة للإغلاق");
    const items = await tx.select().from(stocktakeItems).where(eq(stocktakeItems.stocktakeId, id));
    const countByProduct = new Map(counts.map(count => [count.productId, count.actualQuantity]));
    if (items.some(item => !countByProduct.has(item.productId))) throw new Error("أدخل الكمية الفعلية لكل المنتجات قبل اعتماد الجرد");
    let differences = 0;
    for (const item of items) {
      const actual = Number(countByProduct.get(item.productId));
      if (!Number.isFinite(actual) || actual < 0) throw new Error("توجد كمية فعلية غير صالحة");
      const difference = calculateStocktakeDifference(Number(item.expectedQuantity), actual);
      differences += Math.abs(difference);
      await tx.update(stocktakeItems).set({ actualQuantity: actual.toFixed(3), differenceQuantity: difference.toFixed(3), countedAt: new Date() }).where(eq(stocktakeItems.id, item.id));
      if (difference !== 0) {
        await tx.update(products).set({ stockQuantity: sql`${products.stockQuantity} + ${difference}` }).where(eq(products.id, item.productId));
        await tx.insert(inventoryMovements).values({ productId: item.productId, type: "count", quantity: difference.toFixed(3), referenceType: "stocktake", referenceId: id, reason: `تسوية جرد #${id}`, userId });
      }
    }
    await tx.update(stocktakes).set({ status: "completed", completedAt: new Date() }).where(eq(stocktakes.id, id));
    return { id, differences };
  });
  await writeAudit(userId, "complete", "stocktake", id, undefined, result);
  return result;
}

function emptyReport(range: DateRange) {
  return { range, sales: { totalFils: 0, costFils: 0, profitFils: 0, invoiceCount: 0 }, purchases: { totalFils: 0, paidFils: 0, dueFils: 0, count: 0 }, expenses: { totalFils: 0, count: 0 }, waste: { lossFils: 0, quantity: 0, count: 0 }, movements: { incomingQuantity: 0, outgoingQuantity: 0, movementCount: 0 }, inventory: { productCount: 0, stockValueFils: 0, units: 0, lowStock: 0 }, netProfitFils: 0, soldProducts: [], boughtProducts: [], paymentBreakdown: [], expenseCategories: [], dailySales: [], shiftMovements: [], cashRegisterMovements: [] };
}
