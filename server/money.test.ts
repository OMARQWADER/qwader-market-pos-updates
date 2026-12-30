import { describe, expect, it } from "vitest";
import { jodToFils, multiplyFils, subtractFils } from "../shared/money";

describe("JOD monetary arithmetic", () => {
  it("converts decimal JOD to integer fils without floating point drift", () => {
    expect(jodToFils("0.350")).toBe(350);
    expect(jodToFils("1.05")).toBe(1050);
    expect(jodToFils(7.5)).toBe(7500);
  });

  it("calculates weighted quantities in integer fils", () => {
    expect(multiplyFils(5000, 0.25)).toBe(1250);
    expect(multiplyFils(350, 3)).toBe(1050);
  });

  it("never produces a negative invoice total", () => {
    expect(subtractFils(1000, 250, 900)).toBe(0);
    expect(subtractFils(1000, 200, 300)).toBe(500);
  });
});
