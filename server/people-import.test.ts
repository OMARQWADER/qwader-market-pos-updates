import { describe, expect, it } from "vitest";
import { normalizePersonRow } from "../shared/people-import";

describe("people spreadsheet import normalization", () => {
  it("accepts Arabic headers and converts the opening balance to fils", () => {
    const result = normalizePersonRow({ الاسم: "مورد التجربة", الهاتف: "0790000000", الرصيد_المستحق: "12.350", ملاحظات: "مواد غذائية" }, 2);
    expect(result.error).toBeUndefined();
    expect(result.row).toEqual({ name: "مورد التجربة", phone: "0790000000", openingBalanceFils: 12350, notes: "مواد غذائية" });
  });

  it("accepts English headers for CSV/Excel templates", () => {
    const result = normalizePersonRow({ name: "Test Customer", phone: "0791111111", balance: 4.5 }, 3);
    expect(result.row?.openingBalanceFils).toBe(4500);
  });

  it("returns a row-specific error instead of importing invalid data", () => {
    expect(normalizePersonRow({ الهاتف: "0790000000", الرصيد: "not-a-number" }, 7).error).toBe("الصف 7: الاسم مطلوب");
    expect(normalizePersonRow({ الاسم: "عميل", الرصيد: "-1" }, 8).error).toBe("الصف 8: الرصيد غير صالح");
  });
});
