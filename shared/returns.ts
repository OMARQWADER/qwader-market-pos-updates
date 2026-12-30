export function proratedAmount(totalFils: number, quantity: number, originalQuantity: number) {
  if (quantity <= 0 || originalQuantity <= 0 || quantity > originalQuantity) throw new Error("Invalid return quantity");
  return Math.round(totalFils * quantity / originalQuantity);
}
