export function suggestedReorderQuantity(stock: number, minStock: number, maxStock?: number | null) {
  const target = maxStock != null && Number(maxStock) > 0 ? Number(maxStock) : Number(minStock) * 2;
  return Math.max(0, target - Number(stock));
}
