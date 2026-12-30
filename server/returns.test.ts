import { describe, expect, it } from "vitest";
import { proratedAmount } from "../shared/returns";

describe("return calculations", () => {
  it("calculates a proportional partial refund exactly", () => {
    expect(proratedAmount(1000, 1, 3)).toBe(333);
    expect(proratedAmount(2500, 2, 5)).toBe(1000);
  });

  it("rejects a return larger than the original quantity", () => {
    expect(() => proratedAmount(1000, 4, 3)).toThrow("Invalid return quantity");
  });
});
