export function calculateNetProfitFils(grossProfitFils: number, expenseFils: number, wasteLossFils: number) {
  return grossProfitFils - expenseFils - wasteLossFils;
}

export function calculateStocktakeDifference(expectedQuantity: number, actualQuantity: number) {
  return actualQuantity - expectedQuantity;
}
