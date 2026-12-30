import { and, desc, eq, like, or, sql } from "drizzle-orm";
import { customerTransactions, customers, products, saleItems, sales, supplierTransactions, suppliers } from "../drizzle/schema";
import { getDb, writeAudit } from "./db";

const defaultDueDate = () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

export type PersonKind = "supplier" | "customer";
export type CreditCategory = "cards" | "tobacco" | "other";
export type ImportPerson = { name: string; phone?: string; openingBalanceFils?: number; creditLimitFils?: number; productCategory?: string; notes?: string };

function tableFor(kind: PersonKind) {
  return kind === "supplier" ? suppliers : customers;
}

export async function listPeople(kind: PersonKind, search = "") {
  const db = await getDb();
  if (!db) return [];
  const table = tableFor(kind);
  const term = search.trim();
  return db.select().from(table).where(term ? and(eq(table.isActive, true), or(like(table.name, `%${term}%`), like(table.phone, `%${term}%`))) : eq(table.isActive, true)).orderBy(table.name);
}

export async function getAccount(kind: PersonKind, id: number) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  if (kind === "supplier") {
    const person = (await db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1))[0];
    if (!person) throw new Error("المورد غير موجود");
    const transactions = await db.select().from(supplierTransactions).where(eq(supplierTransactions.supplierId, id)).orderBy(desc(supplierTransactions.createdAt));
    return { person, transactions };
  }
  const person = (await db.select().from(customers).where(eq(customers.id, id)).limit(1))[0];
  if (!person) throw new Error("العميل غير موجود");
    const transactions = await db.select().from(customerTransactions).where(eq(customerTransactions.customerId, id)).orderBy(desc(customerTransactions.createdAt));
    const saleIds = transactions.filter(row => row.type === "sale" && row.referenceId).map(row => row.referenceId as number);
    const saleLines = saleIds.length ? await db.select({ saleId: saleItems.saleId, productName: products.name, quantity: saleItems.quantity, unitPriceFils: saleItems.unitPriceFils, lineTotalFils: saleItems.lineTotalFils, creditCategory: saleItems.creditCategory, createdAt: sales.createdAt }).from(saleItems).innerJoin(products, eq(products.id, saleItems.productId)).innerJoin(sales, eq(sales.id, saleItems.saleId)).where(sql`${saleItems.saleId} in (${sql.join(saleIds.map(value => sql`${value}`), sql`, `)})`).orderBy(desc(sales.createdAt)) : [];
    const breakdown = { cards: 0, tobacco: 0, other: 0 };
    if (Number(person.balanceFils) > 0) for (const transaction of transactions) if (transaction.type === "sale") breakdown[transaction.creditCategory] += Number(transaction.amountFils);
    return { person, transactions, saleLines, breakdown };
}

export async function createPerson(kind: PersonKind, userId: number, input: ImportPerson) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const name = input.name?.trim();
  if (!name) throw new Error(`اسم ${kind === "supplier" ? "المورد" : "العميل"} مطلوب`);
  const balance = Math.max(0, Math.round(input.openingBalanceFils ?? 0));
  const result = await db.transaction(async tx => {
    const inserted = kind === "supplier"
      ? await tx.insert(suppliers).values({ name, phone: input.phone?.trim() || null, productCategory: input.productCategory?.trim() || null, notes: input.notes?.trim() || null, balanceFils: balance })
      : await tx.insert(customers).values({ name, phone: input.phone?.trim() || null, balanceFils: balance, creditLimitFils: Math.max(0, Math.round(input.creditLimitFils ?? 0)) });
    const id = Number((inserted as any)[0]?.insertId ?? (inserted as any).insertId);
    if (balance > 0) {
      if (kind === "supplier") await tx.insert(supplierTransactions).values({ supplierId: id, type: "adjustment", amountFils: balance, note: "رصيد افتتاحي", dueDate: defaultDueDate(), userId });
      else await tx.insert(customerTransactions).values({ customerId: id, type: "adjustment", amountFils: balance, note: "رصيد افتتاحي", dueDate: defaultDueDate(), userId });
    }
    return id;
  });
  await writeAudit(userId, "create", kind, result, undefined, input);
  return { id: result };
}

export async function updatePerson(kind: PersonKind, userId: number, id: number, input: ImportPerson) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const name = input.name?.trim(); if (!name) throw new Error("الاسم مطلوب");
  if (kind === "supplier") await db.update(suppliers).set({ name, phone: input.phone?.trim() || null, productCategory: input.productCategory?.trim() || null, notes: input.notes?.trim() || null }).where(eq(suppliers.id, id));
  else await db.update(customers).set({ name, phone: input.phone?.trim() || null, creditLimitFils: Math.max(0, Math.round(input.creditLimitFils ?? 0)) }).where(eq(customers.id, id));
  await writeAudit(userId, "update", kind, id, undefined, input);
  return { success: true };
}

export async function archivePerson(kind: PersonKind, userId: number, id: number) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  await db.update(tableFor(kind)).set({ isActive: false }).where(eq(tableFor(kind).id, id));
  await writeAudit(userId, "archive", kind, id);
  return { success: true };
}

export async function recordPayment(kind: PersonKind, userId: number, id: number, amountFils: number, note?: string) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const amount = Math.round(amountFils);
  if (amount <= 0) throw new Error("مبلغ الدفعة يجب أن يكون أكبر من صفر");
  const result = await db.transaction(async tx => {
    if (kind === "supplier") {
      const person = (await tx.select().from(suppliers).where(eq(suppliers.id, id)).limit(1))[0];
      if (!person) throw new Error("المورد غير موجود");
      if (amount > person.balanceFils) throw new Error("الدفعة أكبر من الرصيد المستحق للمورد");
      await tx.insert(supplierTransactions).values({ supplierId: id, type: "payment", amountFils: amount, note: note?.trim() || null, userId });
      await tx.update(suppliers).set({ balanceFils: sql`${suppliers.balanceFils} - ${amount}` }).where(eq(suppliers.id, id));
    } else {
      const person = (await tx.select().from(customers).where(eq(customers.id, id)).limit(1))[0];
      if (!person) throw new Error("العميل غير موجود");
      if (amount > person.balanceFils) throw new Error("الدفعة أكبر من الرصيد المستحق على العميل");
      await tx.insert(customerTransactions).values({ customerId: id, type: "payment", amountFils: amount, note: note?.trim() || null, userId });
      await tx.update(customers).set({ balanceFils: sql`${customers.balanceFils} - ${amount}` }).where(eq(customers.id, id));
    }
    return id;
  });
  await writeAudit(userId, "payment", kind, result, undefined, { amountFils: amount, note });
  return { success: true };
}

export async function importPeople(kind: PersonKind, userId: number, rows: ImportPerson[]) {
  const db = await getDb();
  if (!db) throw new Error("قاعدة البيانات غير متاحة");
  const result = { imported: 0, updated: 0, errors: [] as Array<{ row: number; message: string }> };
  await db.transaction(async tx => {
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      try {
        const name = row.name?.trim();
        if (!name) throw new Error("الاسم مطلوب");
        const phone = row.phone?.trim() || null;
        const balance = Math.max(0, Math.round(row.openingBalanceFils ?? 0));
        const table = tableFor(kind);
        const existing = (await tx.select().from(table).where(phone ? or(eq(table.phone, phone), eq(table.name, name)) : eq(table.name, name)).limit(1))[0];
        if (existing) {
          if (kind === "supplier") await tx.update(suppliers).set({ name, phone, productCategory: row.productCategory?.trim() || null, notes: row.notes?.trim() || null }).where(eq(suppliers.id, existing.id));
          else await tx.update(customers).set({ name, phone, creditLimitFils: Math.max(0, Math.round(row.creditLimitFils ?? 0)) }).where(eq(customers.id, existing.id));
          if (balance > 0) {
            await tx.update(table).set({ balanceFils: sql`${table.balanceFils} + ${balance}` }).where(eq(table.id, existing.id));
            if (kind === "supplier") await tx.insert(supplierTransactions).values({ supplierId: existing.id, type: "adjustment", amountFils: balance, note: "رصيد افتتاحي مستورد", dueDate: defaultDueDate(), userId });
            else await tx.insert(customerTransactions).values({ customerId: existing.id, type: "adjustment", amountFils: balance, note: "رصيد افتتاحي مستورد", dueDate: defaultDueDate(), userId });
          }
          result.updated += 1;
        } else {
          const inserted = kind === "supplier"
            ? await tx.insert(suppliers).values({ name, phone, productCategory: row.productCategory?.trim() || null, notes: row.notes?.trim() || null, balanceFils: balance })
            : await tx.insert(customers).values({ name, phone, balanceFils: balance, creditLimitFils: Math.max(0, Math.round(row.creditLimitFils ?? 0)) });
          const id = Number((inserted as any)[0]?.insertId ?? (inserted as any).insertId);
          if (balance > 0) {
            if (kind === "supplier") await tx.insert(supplierTransactions).values({ supplierId: id, type: "adjustment", amountFils: balance, note: "رصيد افتتاحي مستورد", dueDate: defaultDueDate(), userId });
            else await tx.insert(customerTransactions).values({ customerId: id, type: "adjustment", amountFils: balance, note: "رصيد افتتاحي مستورد", dueDate: defaultDueDate(), userId });
          }
          result.imported += 1;
        }
      } catch (error) {
        result.errors.push({ row: index + 2, message: error instanceof Error ? error.message : "بيانات غير صالحة" });
      }
    }
  });
  await writeAudit(userId, "import", kind, null, undefined, { rows: rows.length, imported: result.imported, updated: result.updated, errors: result.errors.length });
  return result;
}

export async function exportPeople(kind: PersonKind) {
  const rows = await listPeople(kind);
  return rows.map(person => ({ الاسم: person.name, الهاتف: person.phone || "", الرصيد_المستحق: Number(person.balanceFils) / 1000, حد_الدين: "creditLimitFils" in person ? Number(person.creditLimitFils) / 1000 : "", تصنيف_المورد: "productCategory" in person ? person.productCategory || "" : "", ملاحظات: "notes" in person ? person.notes || "" : "", الحالة: person.isActive ? "فعال" : "مؤرشف" }));
}
