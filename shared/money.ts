export function jodToFils(value: string | number): number {
  const numeric = typeof value === "string" ? Number(value.replace(",", ".")) : value;
  if (!Number.isFinite(numeric) || numeric < 0) throw new Error("Invalid monetary value");
  return Math.round(numeric * 1000);
}

export function multiplyFils(unitPriceFils: number, quantity: number): number {
  if (!Number.isFinite(unitPriceFils) || !Number.isFinite(quantity) || quantity < 0) throw new Error("Invalid monetary calculation");
  return Math.round(unitPriceFils * quantity);
}

export function subtractFils(totalFils: number, ...discounts: number[]): number {
  return Math.max(0, Math.round(totalFils - discounts.reduce((sum, value) => sum + Math.max(0, Math.round(value)), 0)));
}
