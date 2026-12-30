import { and, asc, eq, gt, lte, sql } from "drizzle-orm";
import { customerTransactions, customers, products, supplierTransactions, suppliers } from "../drizzle/schema";
import { getDb } from "./db";
import { debtNotificationSeverity } from "../shared/notifications";

const DAY_MS = 24 * 60 * 60 * 1000;
const effectiveDueDate = (dueDate: Date | null, createdAt: Date) => dueDate ? new Date(dueDate) : new Date(new Date(createdAt).getTime() + 30 * DAY_MS);

export async function getDashboardNotifications() {
  const db = await getDb();
  if (!db) return { items: [], counts: { total: 0, critical: 0, warning: 0, info: 0 } };
  const now = new Date();
  const soon = new Date(now.getTime() + 7 * DAY_MS);
  const [lowStockRows, supplierDebtRows, customerDebtRows] = await Promise.all([
    db.select({ id: products.id, name: products.name, stockQuantity: products.stockQuantity, minStock: products.minStock, unit: products.unit }).from(products).where(and(eq(products.isActive, true), lte(products.stockQuantity, products.minStock))).orderBy(asc(products.stockQuantity)).limit(30),
    db.select({ transaction: supplierTransactions, supplierName: suppliers.name, balanceFils: suppliers.balanceFils }).from(supplierTransactions).innerJoin(suppliers, eq(suppliers.id, supplierTransactions.supplierId)).where(and(eq(supplierTransactions.type, "purchase"), gt(supplierTransactions.amountFils, 0), gt(suppliers.balanceFils, 0))).orderBy(asc(sql`coalesce(${supplierTransactions.dueDate}, date_add(${supplierTransactions.createdAt}, interval 30 day))`)).limit(80),
    db.select({ transaction: customerTransactions, customerName: customers.name, balanceFils: customers.balanceFils }).from(customerTransactions).innerJoin(customers, eq(customers.id, customerTransactions.customerId)).where(and(eq(customerTransactions.type, "sale"), gt(customerTransactions.amountFils, 0), gt(customers.balanceFils, 0))).orderBy(asc(sql`coalesce(${customerTransactions.dueDate}, date_add(${customerTransactions.createdAt}, interval 30 day))`)).limit(80),
  ]);
  const items: Array<{ id: string; kind: "stock" | "supplier-debt" | "customer-debt"; severity: "critical" | "warning" | "info"; title: string; description: string; amountFils?: number; dueDate?: Date; href: string }> = [];
  for (const product of lowStockRows) {
    const stock = Number(product.stockQuantity); const minimum = Number(product.minStock);
    items.push({ id: `stock-${product.id}`, kind: "stock", severity: stock <= 0 ? "critical" : "warning", title: stock <= 0 ? `نفد مخزون ${product.name}` : `مخزون منخفض: ${product.name}`, description: `المتاح ${stock.toLocaleString("ar-JO")} ${product.unit} · الحد الأدنى ${minimum.toLocaleString("ar-JO")}`, href: "/products" });
  }
  for (const row of supplierDebtRows) {
    const dueDate = effectiveDueDate(row.transaction.dueDate, row.transaction.createdAt);
    if (dueDate <= soon) { const severity = debtNotificationSeverity(dueDate, now); items.push({ id: `supplier-debt-${row.transaction.id}`, kind: "supplier-debt", severity, title: severity === "critical" ? `دين متأخر للمورد ${row.supplierName}` : `استحقاق مورد قريب: ${row.supplierName}`, description: severity === "critical" ? `متأخر منذ ${dueDate.toLocaleDateString("ar-JO")}` : `يستحق في ${dueDate.toLocaleDateString("ar-JO")}`, amountFils: Number(row.transaction.amountFils), dueDate, href: "/people" }); }
  }
  for (const row of customerDebtRows) {
    const dueDate = effectiveDueDate(row.transaction.dueDate, row.transaction.createdAt);
    if (dueDate <= soon) { const severity = debtNotificationSeverity(dueDate, now); items.push({ id: `customer-debt-${row.transaction.id}`, kind: "customer-debt", severity, title: severity === "critical" ? `دين متأخر على العميل ${row.customerName}` : `استحقاق عميل قريب: ${row.customerName}`, description: severity === "critical" ? `متأخر منذ ${dueDate.toLocaleDateString("ar-JO")}` : `يستحق في ${dueDate.toLocaleDateString("ar-JO")}`, amountFils: Number(row.transaction.amountFils), dueDate, href: "/people" }); }
  }
  const counts = { total: items.length, critical: items.filter(item => item.severity === "critical").length, warning: items.filter(item => item.severity === "warning").length, info: items.filter(item => item.severity === "info").length };
  return { items: items.sort((a, b) => severityRank(a.severity) - severityRank(b.severity)), counts };
}

function severityRank(severity: "critical" | "warning" | "info") { return severity === "critical" ? 0 : severity === "warning" ? 1 : 2; }
