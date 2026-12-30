import { describe, expect, it } from "vitest";
import { suggestedReorderQuantity } from "../shared/inventory";

describe("inventory reorder suggestions", () => {
  it("uses twice the minimum stock when no maximum is set", () => {
    expect(suggestedReorderQuantity(2, 5)).toBe(8);
  });
  it("uses the explicit maximum and never suggests a negative quantity", () => {
    expect(suggestedReorderQuantity(4, 2, 10)).toBe(6);
    expect(suggestedReorderQuantity(12, 2, 10)).toBe(0);
  });
});
