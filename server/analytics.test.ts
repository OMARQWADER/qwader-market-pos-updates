import { describe, expect, it } from "vitest";
import { calculateNetProfitFils, calculateStocktakeDifference } from "../shared/analytics";

describe("analytics calculations", () => {
  it("subtracts operating expenses and waste from gross profit", () => {
    expect(calculateNetProfitFils(25000, 4000, 1500)).toBe(19500);
  });

  it("keeps stocktake differences signed for inventory adjustments", () => {
    expect(calculateStocktakeDifference(10, 8.5)).toBe(-1.5);
    expect(calculateStocktakeDifference(10, 12)).toBe(2);
  });
});
