import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import {
  addCashMovement,
  addExpense,
  closeShift,
  createProduct,
  updateProduct,
  archiveProduct,
  createCategory,
  createPurchase,
  createCustomerReturn,
  createSupplierReturn,
  createSale,
  getDashboardSummary,
  getOwnerPocketReport,
  getOpenShift,
  getStoreSettings,
  exportProducts,
  importProducts,
  listRecentShifts,
  findPurchaseForReturn,
  findSaleForReturn,
  findSaleForReturnByBarcode,
  getSaleReceipt,
  voidSale,
  listProducts,
  listWarehouse,
  receiveStock,
  listCategories,
  listReorderSuggestions,
  listSlowMovingProducts,
  openShift,
  recentSales,
  searchProducts,
  updateStoreSettings,
} from "./db";
import { archivePerson, createPerson, exportPeople, getAccount, importPeople, listPeople, recordPayment, updatePerson } from "./people";
import { completeStocktake, createStocktake, getBusinessReport, getCurrentCashBalance, getMarginAnalysis, getSmartAnalysis, getStocktake, listInventoryMovements, listStocktakes } from "./analytics";
import { getDashboardNotifications } from "./notifications";
import { exportBackup, restoreBackup, writeAutomaticBackup } from "./backup";
import { attachPurchaseFile, createPromotion, listActivePricing, listPriceTiers, listProductLocations, listPromotions, listPurchaseAttachments, savePriceTier, saveProductLocation, supplierPriceCompare, supplierProductHistory } from "./advanced";

const money = z.number().int().min(0);
// التطبيق محلي لمالك المحل فقط؛ لا يوجد نظام موظفين أو حسابات متعددة.
const managerProcedure = protectedProcedure;
const rangeInput = z.object({ from: z.coerce.date(), to: z.coerce.date() }).refine(value => value.from <= value.to, { message: "تاريخ البداية يجب أن يسبق تاريخ النهاية" });

export const appRouter = router({
  system: systemRouter,
  dashboard: router({
    summary: protectedProcedure.query(() => getDashboardSummary()),
    ownerPocketReport: protectedProcedure.query(() => getOwnerPocketReport()),
    recentSales: protectedProcedure.query(() => recentSales(8)),
    notifications: protectedProcedure.query(() => getDashboardNotifications()),
  }),
  products: router({
    search: protectedProcedure.input(z.object({ query: z.string().default(""), limit: z.number().int().min(1).max(100).default(20) })).query(({ input }) => searchProducts(input.query, input.limit)),
    list: protectedProcedure.input(z.object({ search: z.string().default(""), limit: z.number().int().min(1).max(1000).default(100) })).query(({ input }) => listProducts(input.search, input.limit)),
    reorder: protectedProcedure.input(z.object({ limit: z.number().int().min(1).max(200).default(100) })).query(({ input }) => listReorderSuggestions(input.limit)),
    slowMoving: protectedProcedure.input(z.object({ days: z.number().int().min(1).max(365).default(30), limit: z.number().int().min(1).max(100).default(50) })).query(({ input }) => listSlowMovingProducts(input.days, input.limit)),
    export: managerProcedure.query(() => exportProducts()),
    import: managerProcedure.input(z.object({ rows: z.array(z.object({ name: z.string(), barcode: z.string().optional(), unit: z.string().optional(), purchasePriceJod: z.coerce.number().min(0).optional(), salePriceJod: z.coerce.number().min(0).optional(), stockQuantity: z.coerce.number().min(0).optional(), minStock: z.coerce.number().min(0).optional(), maxStock: z.union([z.coerce.number().min(0), z.string()]).optional() })).max(5000) })).mutation(({ ctx, input }) => importProducts(ctx.user.id, input.rows)),
    categories: protectedProcedure.query(() => listCategories()),
    createCategory: managerProcedure.input(z.object({ name: z.string().min(1).max(120) })).mutation(({ ctx, input }) => createCategory(ctx.user.id, input.name)),
    create: managerProcedure.input(z.object({ name: z.string().min(1).max(240), barcode: z.string().max(80).optional(), salePriceFils: money, purchasePriceFils: money, unit: z.string().min(1).max(32), minStock: z.number().min(0).default(0), initialStock: z.number().min(0).default(0), categoryId: z.number().int().optional(), imageUrl: z.string().max(2_000_000).optional(), creditCategory: z.enum(["cards", "tobacco", "other"]).optional() })).mutation(({ ctx, input }) => createProduct({ ...input, userId: ctx.user.id })),
    update: managerProcedure.input(z.object({ id: z.number().int(), name: z.string().min(1).max(240), barcode: z.string().max(80).optional(), salePriceFils: money, purchasePriceFils: money, unit: z.string().min(1).max(32), minStock: z.number().min(0), categoryId: z.number().int().optional(), imageUrl: z.string().max(2_000_000).optional(), creditCategory: z.enum(["cards", "tobacco", "other"]).optional() })).mutation(({ ctx, input }) => updateProduct({ ...input, userId: ctx.user.id })),
    archive: managerProcedure.input(z.object({ id: z.number().int() })).mutation(({ ctx, input }) => archiveProduct(ctx.user.id, input.id)),
    warehouse: protectedProcedure.input(z.object({ search: z.string().default(""), limit: z.number().int().min(1).max(500).default(200) })).query(({ input }) => listWarehouse(input.search, input.limit)),
    receive: managerProcedure.input(z.object({ productId: z.number().int(), quantity: z.number().positive(), unitCostFils: money, supplierId: z.number().int().optional(), batchNumber: z.string().max(100).optional(), expiryDate: z.coerce.date().optional(), reason: z.string().max(240).optional() })).mutation(({ ctx, input }) => receiveStock({ ...input, userId: ctx.user.id })),
  }),
  pos: router({
    checkout: protectedProcedure.input(z.object({
      items: z.array(z.object({ productId: z.number().int(), quantity: z.number().positive(), discountFils: money.optional() })).min(1),
      paymentMethod: z.enum(["cash", "cliq", "card", "credit", "other"]),
      paidFils: money,
      customerId: z.number().int().optional(),
      discountFils: money.optional(),
    })).mutation(({ ctx, input }) => createSale({ ...input, userId: ctx.user.id })),
  }),
  sales: router({
    receipt: protectedProcedure.input(z.object({ id: z.number().int() })).query(({ input }) => getSaleReceipt(input.id)),
    void: managerProcedure.input(z.object({ id: z.number().int(), reason: z.string().max(500).optional() })).mutation(({ ctx, input }) => voidSale(ctx.user.id, input.id, input.reason)),
  }),
  shifts: router({
    current: protectedProcedure.query(({ ctx }) => getOpenShift(ctx.user.id)),
    cashBalance: protectedProcedure.query(({ ctx }) => getCurrentCashBalance(ctx.user.id)),
    history: protectedProcedure.query(({ ctx }) => listRecentShifts(ctx.user.id)),
    open: protectedProcedure.input(z.object({ openingAmountFils: money, openingByRegister: z.object({ other: money, cards: money, tobacco: money }).optional() })).mutation(({ ctx, input }) => openShift(ctx.user.id, input.openingAmountFils, input.openingByRegister)),
    close: protectedProcedure.input(z.object({ closingAmountFils: money, closingByRegister: z.object({ other: money, cards: money, tobacco: money }).optional() })).mutation(async ({ ctx, input }) => { const result = await closeShift(ctx.user.id, input.closingAmountFils, input.closingByRegister); await writeAutomaticBackup("shift-close"); return result; }),
  }),
  cash: router({
    move: managerProcedure.input(z.object({ type: z.enum(["withdrawal", "deposit"]), cashRegister: z.enum(["other", "cards", "tobacco"]).default("other"), amountFils: money, note: z.string().max(500).optional() })).mutation(({ ctx, input }) => addCashMovement(ctx.user.id, input.type, input.amountFils, input.cashRegister, input.note)),
  }),
  expenses: router({
    create: managerProcedure.input(z.object({ category: z.string().min(1).max(80), cashRegister: z.enum(["other", "cards", "tobacco"]).default("other"), paymentSource: z.enum(["register", "owner_pocket"]).default("register"), amountFils: money, notes: z.string().max(500).optional() })).mutation(({ ctx, input }) => addExpense(ctx.user.id, input.category, input.amountFils, input.cashRegister, input.notes, input.paymentSource)),
  }),
  settings: router({
    get: protectedProcedure.query(() => getStoreSettings()),
    update: managerProcedure.input(z.object({ storeName: z.string().max(160), englishStoreName: z.string().max(160).optional(), address: z.string().max(300), phone: z.string().max(40), taxRate: z.string().regex(/^\d+(\.\d{1,3})?$/), receiptHeader: z.string().max(500).optional(), receiptFooter: z.string().max(300), receiptNotes: z.string().max(500).optional(), backupDir: z.string().max(500).optional(), printReceipt: z.enum(["true", "false"]).optional(), scannerSound: z.enum(["true", "false"]).optional(), scannerVolume: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(), printerName: z.string().max(160).optional(), paperWidth: z.enum(["58", "80"]).optional(), printCopies: z.enum(["1", "2"]).optional(), cashDrawer: z.enum(["true", "false"]).optional(), currency: z.literal("JOD") })).mutation(({ ctx, input }) => updateStoreSettings(ctx.user.id, input)),
  }),
  backup: router({
    export: managerProcedure.query(() => exportBackup()),
    restore: managerProcedure.input(z.unknown()).mutation(({ input }) => restoreBackup(input)),
  }),
  purchases: router({
    create: managerProcedure.input(z.object({ supplierId: z.number().int().optional(), invoiceNumber: z.string().max(80).optional(), paidFils: money, paymentSource: z.enum(["register", "owner_pocket"]).default("register"), notes: z.string().max(500).optional(), attachment: z.object({ fileName: z.string().max(240), mimeType: z.string().max(120), fileData: z.string().max(8_000_000), ocrText: z.string().max(100_000).optional() }).optional(), items: z.array(z.object({ productId: z.number().int(), quantity: z.number().positive(), unitCostFils: money, batchNumber: z.string().max(100).optional(), expiryDate: z.coerce.date().optional() })).min(1) })).mutation(({ ctx, input }) => createPurchase({ ...input, userId: ctx.user.id })),
    attachments: protectedProcedure.input(z.object({ purchaseId: z.number().int() })).query(({ input }) => listPurchaseAttachments(input.purchaseId)),
    attach: managerProcedure.input(z.object({ purchaseId: z.number().int(), fileName: z.string().max(240), mimeType: z.string().max(120), fileData: z.string().max(8_000_000), ocrText: z.string().max(100_000).optional() })).mutation(({ input }) => attachPurchaseFile(input)),
  }),
  returns: router({
    sale: protectedProcedure.input(z.object({ invoiceNumber: z.string().min(1).max(80) })).query(({ input }) => findSaleForReturn(input.invoiceNumber)),
    saleByBarcode: protectedProcedure.input(z.object({ barcode: z.string().min(3).max(80) })).query(({ input }) => findSaleForReturnByBarcode(input.barcode)),
    purchase: protectedProcedure.input(z.object({ invoiceNumber: z.string().min(1).max(80) })).query(({ input }) => findPurchaseForReturn(input.invoiceNumber)),
    customer: managerProcedure.input(z.object({ saleId: z.number().int(), refundMethod: z.enum(["cash", "cliq", "card", "credit", "other"]), reason: z.string().max(500).optional(), items: z.array(z.object({ saleItemId: z.number().int(), quantity: z.number().positive() })).min(1) })).mutation(({ ctx, input }) => createCustomerReturn({ ...input, userId: ctx.user.id })),
    supplier: managerProcedure.input(z.object({ purchaseId: z.number().int(), reason: z.string().max(500).optional(), items: z.array(z.object({ purchaseItemId: z.number().int(), quantity: z.number().positive() })).min(1) })).mutation(({ ctx, input }) => createSupplierReturn({ ...input, userId: ctx.user.id })),
  }),
  people: router({
    list: protectedProcedure.input(z.object({ kind: z.enum(["supplier", "customer"]), search: z.string().default("") })).query(({ input }) => listPeople(input.kind, input.search)),
    account: protectedProcedure.input(z.object({ kind: z.enum(["supplier", "customer"]), id: z.number().int() })).query(({ input }) => getAccount(input.kind, input.id)),
    create: managerProcedure.input(z.object({ kind: z.enum(["supplier", "customer"]), name: z.string().min(1).max(160), phone: z.string().max(40).optional(), openingBalanceFils: money.optional(), creditLimitFils: money.optional(), productCategory: z.string().max(120).optional(), notes: z.string().max(1000).optional() })).mutation(({ ctx, input }) => createPerson(input.kind, ctx.user.id, input)),
    update: managerProcedure.input(z.object({ kind: z.enum(["supplier", "customer"]), id: z.number().int(), name: z.string().min(1).max(160), phone: z.string().max(40).optional(), creditLimitFils: money.optional(), productCategory: z.string().max(120).optional(), notes: z.string().max(1000).optional() })).mutation(({ ctx, input }) => updatePerson(input.kind, ctx.user.id, input.id, input)),
    remove: managerProcedure.input(z.object({ kind: z.enum(["supplier", "customer"]), id: z.number().int() })).mutation(({ ctx, input }) => archivePerson(input.kind, ctx.user.id, input.id)),
    payment: managerProcedure.input(z.object({ kind: z.enum(["supplier", "customer"]), id: z.number().int(), amountFils: money, note: z.string().max(500).optional() })).mutation(({ ctx, input }) => recordPayment(input.kind, ctx.user.id, input.id, input.amountFils, input.note)),
    import: managerProcedure.input(z.object({ kind: z.enum(["supplier", "customer"]), rows: z.array(z.object({ name: z.string(), phone: z.string().optional(), openingBalanceFils: money.optional(), creditLimitFils: money.optional(), productCategory: z.string().optional(), notes: z.string().optional() })).max(2000) })).mutation(({ ctx, input }) => importPeople(input.kind, ctx.user.id, input.rows)),
    export: managerProcedure.input(z.object({ kind: z.enum(["supplier", "customer"]) })).query(({ input }) => exportPeople(input.kind)),
    supplierHistory: protectedProcedure.input(z.object({ supplierId: z.number().int() })).query(({ input }) => supplierProductHistory(input.supplierId)),
  }),
  analytics: router({
    report: protectedProcedure.input(rangeInput).query(({ input }) => getBusinessReport(input)),
    marginAnalysis: protectedProcedure.input(rangeInput).query(({ input }) => getMarginAnalysis(input)),
    smartAnalysis: protectedProcedure.input(rangeInput).query(({ input }) => getSmartAnalysis(input)),
    movements: protectedProcedure.input(rangeInput.safeExtend({ limit: z.number().int().min(1).max(500).default(200) })).query(({ input }) => listInventoryMovements(input, input.limit)),
    supplierPrices: protectedProcedure.input(z.object({ productId: z.number().int() })).query(({ input }) => supplierPriceCompare(input.productId)),
  }),
  advanced: router({
    activePricing: protectedProcedure.query(() => listActivePricing()),
    priceTiers: protectedProcedure.input(z.object({ productId: z.number().int() })).query(({ input }) => listPriceTiers(input.productId)),
    savePriceTier: managerProcedure.input(z.object({ productId: z.number().int(), name: z.string().min(1).max(40), unitQuantity: z.number().positive(), priceFils: money })).mutation(({ input }) => savePriceTier(input)),
    promotions: protectedProcedure.query(() => listPromotions()),
    createPromotion: managerProcedure.input(z.object({ name: z.string().min(1).max(160), type: z.enum(["buy_get", "fixed_price", "percent"]), buyQuantity: z.number().positive().optional(), getQuantity: z.number().positive().optional(), valueFils: money.optional(), productIds: z.array(z.number().int()).min(1) })).mutation(({ input }) => createPromotion(input)),
    locations: protectedProcedure.input(z.object({ productId: z.number().int() })).query(({ input }) => listProductLocations(input.productId)),
    saveLocation: managerProcedure.input(z.object({ productId: z.number().int(), warehouse: z.string().min(1).max(120), shelf: z.string().max(120).optional(), bin: z.string().max(120).optional(), quantity: z.number().min(0) })).mutation(({ input }) => saveProductLocation(input)),
  }),
  stocktakes: router({
    list: protectedProcedure.query(() => listStocktakes()),
    get: protectedProcedure.input(z.object({ id: z.number().int() })).query(({ input }) => getStocktake(input.id)),
    create: managerProcedure.input(z.object({ periodType: z.enum(["daily", "weekly", "monthly", "yearly", "custom"]), startDate: z.coerce.date(), endDate: z.coerce.date(), notes: z.string().max(500).optional() }).refine(value => value.startDate <= value.endDate, { message: "تاريخ البداية يجب أن يسبق تاريخ النهاية" })).mutation(({ ctx, input }) => createStocktake(ctx.user.id, input.periodType, input.startDate, input.endDate, input.notes)),
    complete: managerProcedure.input(z.object({ id: z.number().int(), counts: z.array(z.object({ productId: z.number().int(), actualQuantity: z.number().min(0) })).min(1) })).mutation(({ ctx, input }) => completeStocktake(ctx.user.id, input.id, input.counts)),
  }),
});

export type AppRouter = typeof appRouter;
