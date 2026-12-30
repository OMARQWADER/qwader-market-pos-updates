export type NormalizedPersonRow = { name: string; phone?: string; openingBalanceFils?: number; creditLimitFils?: number; productCategory?: string; notes?: string };

const aliases = {
  name: ["الاسم", "اسم المورد", "اسم العميل", "name", "اسم"],
  phone: ["الهاتف", "رقم الهاتف", "phone", "mobile"],
  balance: ["الرصيد_المستحق", "الرصيد المستحق", "الرصيد", "openingBalance", "opening_balance", "balance"],
  creditLimit: ["حد_الدين", "حد الدين", "سقف الدين", "creditLimit", "credit_limit"],
  productCategory: ["تصنيف_المورد", "تصنيف المورد", "طبيعة المنتجات", "productCategory"],
  notes: ["ملاحظات", "notes", "ملاحظة"],
};

export function normalizePersonRow(source: Record<string, unknown>, rowNumber: number): { row?: NormalizedPersonRow; error?: string } {
  const value = (keys: string[]) => {
    const key = Object.keys(source).find(item => keys.includes(item.trim()));
    return key ? String(source[key] ?? "").trim() : "";
  };
  const name = value(aliases.name);
  const phone = value(aliases.phone);
  const balanceText = value(aliases.balance);
  const creditLimitText = value(aliases.creditLimit);
  const productCategory = value(aliases.productCategory);
  const notes = value(aliases.notes);
  const balance = balanceText ? Number(balanceText.replace(",", ".")) : 0;
  const creditLimit = creditLimitText ? Number(creditLimitText.replace(",", ".")) : 0;
  if (!name) return { error: `الصف ${rowNumber}: الاسم مطلوب` };
  if (!Number.isFinite(balance) || balance < 0) return { error: `الصف ${rowNumber}: الرصيد غير صالح` };
  if (!Number.isFinite(creditLimit) || creditLimit < 0) return { error: `الصف ${rowNumber}: سقف الدين غير صالح` };
  const row: NormalizedPersonRow = { name, phone: phone || undefined, openingBalanceFils: Math.round(balance * 1000), notes: notes || undefined };
  if (creditLimitText) row.creditLimitFils = Math.round(creditLimit * 1000);
  if (productCategory) row.productCategory = productCategory;
  return { row };
}
