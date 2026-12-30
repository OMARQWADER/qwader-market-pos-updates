import {
  boolean,
  decimal,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const categories = mysqlTable("categories", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ nameIdx: uniqueIndex("categories_name_unique").on(table.name) }));

export const suppliers = mysqlTable("suppliers", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 40 }),
  productCategory: varchar("productCategory", { length: 120 }),
  notes: text("notes"),
  balanceFils: int("balanceFils").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({ nameIdx: index("suppliers_name_idx").on(table.name) }));

export const customers = mysqlTable("customers", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 40 }),
  balanceFils: int("balanceFils").default(0).notNull(),
  creditLimitFils: int("creditLimitFils").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ nameIdx: index("customers_name_idx").on(table.name) }));

export const supplierTransactions = mysqlTable("supplier_transactions", {
  id: int("id").autoincrement().primaryKey(),
  supplierId: int("supplierId").notNull(),
  type: mysqlEnum("type", ["purchase", "payment", "adjustment"]).notNull(),
  amountFils: int("amountFils").notNull(),
  referenceId: int("referenceId"),
  note: text("note"),
  dueDate: timestamp("dueDate"),
  userId: int("userId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ supplierIdx: index("supplier_transactions_supplier_idx").on(table.supplierId), createdIdx: index("supplier_transactions_created_idx").on(table.createdAt) }));

export const customerTransactions = mysqlTable("customer_transactions", {
  id: int("id").autoincrement().primaryKey(),
  customerId: int("customerId").notNull(),
  type: mysqlEnum("type", ["sale", "payment", "adjustment"]).notNull(),
  amountFils: int("amountFils").notNull(),
  creditCategory: mysqlEnum("creditCategory", ["cards", "tobacco", "other"]).default("other").notNull(),
  referenceId: int("referenceId"),
  note: text("note"),
  dueDate: timestamp("dueDate"),
  userId: int("userId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ customerIdx: index("customer_transactions_customer_idx").on(table.customerId), createdIdx: index("customer_transactions_created_idx").on(table.createdAt) }));

export const products = mysqlTable("products", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 240 }).notNull(),
  imageUrl: text("imageUrl"),
  categoryId: int("categoryId"),
  supplierId: int("supplierId"),
  unit: varchar("unit", { length: 32 }).default("piece").notNull(),
  creditCategory: mysqlEnum("creditCategory", ["cards", "tobacco", "other"]).default("other").notNull(),
  purchasePriceFils: int("purchasePriceFils").default(0).notNull(),
  salePriceFils: int("salePriceFils").default(0).notNull(),
  wholesalePriceFils: int("wholesalePriceFils"),
  stockQuantity: decimal("stockQuantity", { precision: 14, scale: 3 }).default("0").notNull(),
  minStock: decimal("minStock", { precision: 14, scale: 3 }).default("0").notNull(),
  maxStock: decimal("maxStock", { precision: 14, scale: 3 }),
  reorderPoint: decimal("reorderPoint", { precision: 14, scale: 3 }),
  expiryDate: timestamp("expiryDate"),
  batchNumber: varchar("batchNumber", { length: 100 }),
  notes: text("notes"),
  isActive: boolean("isActive").default(true).notNull(),
  archivedAt: timestamp("archivedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  nameIdx: index("products_name_idx").on(table.name),
  categoryIdx: index("products_category_idx").on(table.categoryId),
  stockIdx: index("products_stock_idx").on(table.stockQuantity),
}));

export const productBarcodes = mysqlTable("product_barcodes", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull(),
  barcode: varchar("barcode", { length: 80 }).notNull(),
  isPrimary: boolean("isPrimary").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ barcodeIdx: uniqueIndex("product_barcodes_barcode_unique").on(table.barcode), productIdx: index("product_barcodes_product_idx").on(table.productId) }));

export const inventoryBatches = mysqlTable("inventory_batches", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull(),
  supplierId: int("supplierId"),
  batchNumber: varchar("batchNumber", { length: 100 }),
  expiryDate: timestamp("expiryDate"),
  unitCostFils: int("unitCostFils").notNull(),
  receivedQuantity: decimal("receivedQuantity", { precision: 14, scale: 3 }).notNull(),
  remainingQuantity: decimal("remainingQuantity", { precision: 14, scale: 3 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ productIdx: index("inventory_batches_product_idx").on(table.productId), expiryIdx: index("inventory_batches_expiry_idx").on(table.expiryDate) }));

export const inventoryMovements = mysqlTable("inventory_movements", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull(),
  batchId: int("batchId"),
  type: mysqlEnum("type", ["purchase", "sale", "return", "waste", "count", "adjustment"]).notNull(),
  quantity: decimal("quantity", { precision: 14, scale: 3 }).notNull(),
  unitCostFils: int("unitCostFils"),
  referenceType: varchar("referenceType", { length: 40 }),
  referenceId: int("referenceId"),
  reason: varchar("reason", { length: 240 }),
  userId: int("userId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ productIdx: index("inventory_movements_product_idx").on(table.productId), createdIdx: index("inventory_movements_created_idx").on(table.createdAt) }));

export const sales = mysqlTable("sales", {
  id: int("id").autoincrement().primaryKey(),
  invoiceNumber: varchar("invoiceNumber", { length: 40 }).notNull(),
  customerId: int("customerId"),
  cashierId: int("cashierId").notNull(),
  subtotalFils: int("subtotalFils").notNull(),
  discountFils: int("discountFils").default(0).notNull(),
  taxFils: int("taxFils").default(0).notNull(),
  totalFils: int("totalFils").notNull(),
  costFils: int("costFils").default(0).notNull(),
  profitFils: int("profitFils").default(0).notNull(),
  paymentMethod: mysqlEnum("paymentMethod", ["cash", "cliq", "card", "credit", "other"]).notNull(),
  paidFils: int("paidFils").default(0).notNull(),
  changeFils: int("changeFils").default(0).notNull(),
  status: mysqlEnum("status", ["completed", "voided", "returned"]).default("completed").notNull(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ invoiceIdx: uniqueIndex("sales_invoice_unique").on(table.invoiceNumber), createdIdx: index("sales_created_idx").on(table.createdAt), cashierIdx: index("sales_cashier_idx").on(table.cashierId) }));

export const saleItems = mysqlTable("sale_items", {
  id: int("id").autoincrement().primaryKey(),
  saleId: int("saleId").notNull(),
  productId: int("productId").notNull(),
  creditCategory: mysqlEnum("creditCategory", ["cards", "tobacco", "other"]).default("other").notNull(),
  quantity: decimal("quantity", { precision: 14, scale: 3 }).notNull(),
  unitPriceFils: int("unitPriceFils").notNull(),
  discountFils: int("discountFils").default(0).notNull(),
  lineTotalFils: int("lineTotalFils").notNull(),
  unitCostFils: int("unitCostFils").default(0).notNull(),
  costFils: int("costFils").default(0).notNull(),
}, table => ({ saleIdx: index("sale_items_sale_idx").on(table.saleId), productIdx: index("sale_items_product_idx").on(table.productId) }));

export const purchases = mysqlTable("purchases", {
  id: int("id").autoincrement().primaryKey(),
  supplierId: int("supplierId"),
  invoiceNumber: varchar("invoiceNumber", { length: 80 }),
  totalFils: int("totalFils").notNull(),
  paidFils: int("paidFils").default(0).notNull(),
  paymentSource: mysqlEnum("paymentSource", ["register", "owner_pocket"]).default("register").notNull(),
  dueFils: int("dueFils").default(0).notNull(),
  status: mysqlEnum("status", ["received", "cancelled"]).default("received").notNull(),
  notes: text("notes"),
  ocrText: text("ocrText"),
  userId: int("userId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ supplierIdx: index("purchases_supplier_idx").on(table.supplierId), createdIdx: index("purchases_created_idx").on(table.createdAt) }));

export const purchaseItems = mysqlTable("purchase_items", {
  id: int("id").autoincrement().primaryKey(),
  purchaseId: int("purchaseId").notNull(),
  productId: int("productId").notNull(),
  quantity: decimal("quantity", { precision: 14, scale: 3 }).notNull(),
  unitCostFils: int("unitCostFils").notNull(),
  lineTotalFils: int("lineTotalFils").notNull(),
  batchId: int("batchId"),
}, table => ({ purchaseIdx: index("purchase_items_purchase_idx").on(table.purchaseId) }));

export const expenses = mysqlTable("expenses", {
  id: int("id").autoincrement().primaryKey(),
  category: varchar("category", { length: 80 }).notNull(),
  amountFils: int("amountFils").notNull(),
  paymentSource: mysqlEnum("paymentSource", ["register", "owner_pocket"]).default("register").notNull(),
  notes: text("notes"),
  userId: int("userId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ createdIdx: index("expenses_created_idx").on(table.createdAt) }));

export const shifts = mysqlTable("shifts", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  openingAmountFils: int("openingAmountFils").notNull(),
  openingOtherFils: int("openingOtherFils").default(0).notNull(),
  openingCardsFils: int("openingCardsFils").default(0).notNull(),
  openingTobaccoFils: int("openingTobaccoFils").default(0).notNull(),
  closingAmountFils: int("closingAmountFils"),
  closingOtherFils: int("closingOtherFils"),
  closingCardsFils: int("closingCardsFils"),
  closingTobaccoFils: int("closingTobaccoFils"),
  expectedAmountFils: int("expectedAmountFils"),
  differenceFils: int("differenceFils"),
  status: mysqlEnum("status", ["open", "closed"]).default("open").notNull(),
  openedAt: timestamp("openedAt").defaultNow().notNull(),
  closedAt: timestamp("closedAt"),
}, table => ({ userStatusIdx: index("shifts_user_status_idx").on(table.userId, table.status) }));

export const cashMovements = mysqlTable("cash_movements", {
  id: int("id").autoincrement().primaryKey(),
  shiftId: int("shiftId"),
  type: mysqlEnum("type", ["sale", "return", "expense", "withdrawal", "deposit", "opening"]).notNull(),
  cashRegister: mysqlEnum("cashRegister", ["other", "cards", "tobacco"]).default("other").notNull(),
  amountFils: int("amountFils").notNull(),
  referenceId: int("referenceId"),
  note: text("note"),
  userId: int("userId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ shiftIdx: index("cash_movements_shift_idx").on(table.shiftId), createdIdx: index("cash_movements_created_idx").on(table.createdAt) }));

export const ownerTransactions = mysqlTable("owner_transactions", {
  id: int("id").autoincrement().primaryKey(),
  type: mysqlEnum("type", ["deposit", "withdrawal"]).notNull(),
  amountFils: int("amountFils").notNull(),
  note: text("note"),
  userId: int("userId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const returns = mysqlTable("returns", {
  id: int("id").autoincrement().primaryKey(),
  saleId: int("saleId").notNull(),
  refundFils: int("refundFils").notNull(),
  refundMethod: mysqlEnum("refundMethod", ["cash", "cliq", "card", "credit", "other"]).notNull(),
  reason: text("reason"),
  userId: int("userId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const returnItems = mysqlTable("return_items", {
  id: int("id").autoincrement().primaryKey(),
  returnId: int("returnId").notNull(),
  saleItemId: int("saleItemId").notNull(),
  productId: int("productId").notNull(),
  quantity: decimal("quantity", { precision: 14, scale: 3 }).notNull(),
  amountFils: int("amountFils").notNull(),
});

export const purchaseReturns = mysqlTable("purchase_returns", {
  id: int("id").autoincrement().primaryKey(),
  purchaseId: int("purchaseId"),
  supplierId: int("supplierId"),
  refundFils: int("refundFils").notNull(),
  reason: text("reason"),
  userId: int("userId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ purchaseIdx: index("purchase_returns_purchase_idx").on(table.purchaseId), supplierIdx: index("purchase_returns_supplier_idx").on(table.supplierId) }));

export const purchaseReturnItems = mysqlTable("purchase_return_items", {
  id: int("id").autoincrement().primaryKey(),
  returnId: int("returnId").notNull(),
  purchaseItemId: int("purchaseItemId"),
  productId: int("productId").notNull(),
  quantity: decimal("quantity", { precision: 14, scale: 3 }).notNull(),
  amountFils: int("amountFils").notNull(),
});

export const waste = mysqlTable("waste", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull(),
  quantity: decimal("quantity", { precision: 14, scale: 3 }).notNull(),
  reason: varchar("reason", { length: 120 }).notNull(),
  lossFils: int("lossFils").notNull(),
  userId: int("userId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const stocktakes = mysqlTable("stocktakes", {
  id: int("id").autoincrement().primaryKey(),
  periodType: mysqlEnum("periodType", ["daily", "weekly", "monthly", "yearly", "custom"]).notNull(),
  startDate: timestamp("startDate").notNull(),
  endDate: timestamp("endDate").notNull(),
  status: mysqlEnum("status", ["draft", "completed", "cancelled"]).default("draft").notNull(),
  notes: text("notes"),
  userId: int("userId").notNull(),
  completedAt: timestamp("completedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ periodIdx: index("stocktakes_period_idx").on(table.periodType, table.startDate), statusIdx: index("stocktakes_status_idx").on(table.status) }));

export const stocktakeItems = mysqlTable("stocktake_items", {
  id: int("id").autoincrement().primaryKey(),
  stocktakeId: int("stocktakeId").notNull(),
  productId: int("productId").notNull(),
  expectedQuantity: decimal("expectedQuantity", { precision: 14, scale: 3 }).notNull(),
  actualQuantity: decimal("actualQuantity", { precision: 14, scale: 3 }),
  differenceQuantity: decimal("differenceQuantity", { precision: 14, scale: 3 }),
  countedAt: timestamp("countedAt"),
}, table => ({ stocktakeIdx: index("stocktake_items_stocktake_idx").on(table.stocktakeId), productIdx: index("stocktake_items_product_idx").on(table.productId) }));

export const auditLogs = mysqlTable("audit_logs", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  action: varchar("action", { length: 100 }).notNull(),
  entityType: varchar("entityType", { length: 80 }).notNull(),
  entityId: int("entityId"),
  beforeData: text("beforeData"),
  afterData: text("afterData"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ createdIdx: index("audit_logs_created_idx").on(table.createdAt) }));

export const settings = mysqlTable("settings", {
  id: int("id").autoincrement().primaryKey(),
  key: varchar("key", { length: 120 }).notNull(),
  value: text("value"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({ keyIdx: uniqueIndex("settings_key_unique").on(table.key) }));

export const productPriceTiers = mysqlTable("product_price_tiers", {
  id: int("id").autoincrement().primaryKey(), productId: int("productId").notNull(), name: varchar("name", { length: 40 }).notNull(), unitQuantity: decimal("unitQuantity", { precision: 14, scale: 3 }).default("1").notNull(), priceFils: int("priceFils").notNull(), isActive: boolean("isActive").default(true).notNull(), createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ productIdx: index("price_tiers_product_idx").on(table.productId) }));

export const promotions = mysqlTable("promotions", {
  id: int("id").autoincrement().primaryKey(), name: varchar("name", { length: 160 }).notNull(), type: mysqlEnum("type", ["buy_get", "fixed_price", "percent"]).notNull(), buyQuantity: decimal("buyQuantity", { precision: 14, scale: 3 }), getQuantity: decimal("getQuantity", { precision: 14, scale: 3 }), valueFils: int("valueFils"), startsAt: timestamp("startsAt"), endsAt: timestamp("endsAt"), isActive: boolean("isActive").default(true).notNull(), createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const promotionItems = mysqlTable("promotion_items", {
  id: int("id").autoincrement().primaryKey(), promotionId: int("promotionId").notNull(), productId: int("productId").notNull(),
}, table => ({ promotionIdx: index("promotion_items_promotion_idx").on(table.promotionId), productIdx: index("promotion_items_product_idx").on(table.productId) }));

export const purchaseAttachments = mysqlTable("purchase_attachments", {
  id: int("id").autoincrement().primaryKey(), purchaseId: int("purchaseId").notNull(), fileName: varchar("fileName", { length: 240 }).notNull(), mimeType: varchar("mimeType", { length: 120 }).notNull(), fileData: text("fileData").notNull(), ocrText: text("ocrText"), createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ purchaseIdx: index("purchase_attachments_purchase_idx").on(table.purchaseId) }));

export const productLocations = mysqlTable("product_locations", {
  id: int("id").autoincrement().primaryKey(), productId: int("productId").notNull(), warehouse: varchar("warehouse", { length: 120 }).default("المحل").notNull(), shelf: varchar("shelf", { length: 120 }), bin: varchar("bin", { length: 120 }), quantity: decimal("quantity", { precision: 14, scale: 3 }).default("0").notNull(),
}, table => ({ locationIdx: uniqueIndex("product_location_unique").on(table.productId, table.warehouse, table.shelf, table.bin) }));

export const supplierPriceHistory = mysqlTable("supplier_price_history", {
  id: int("id").autoincrement().primaryKey(), supplierId: int("supplierId"), productId: int("productId").notNull(), purchaseId: int("purchaseId"), unitCostFils: int("unitCostFils").notNull(), createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({ productIdx: index("supplier_price_product_idx").on(table.productId), supplierIdx: index("supplier_price_supplier_idx").on(table.supplierId) }));

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Product = typeof products.$inferSelect;
export type Sale = typeof sales.$inferSelect;
