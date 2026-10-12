export function discountPercent(
  originalAmount: string | number | null | undefined,
  discountAmount: string | number | null | undefined,
): string {
  const original = Number(originalAmount ?? 0);
  const discount = Number(discountAmount ?? 0);
  if (original <= 0 || discount <= 0) return '0.00';
  return Math.min(100, (discount / original) * 100).toFixed(2);
}
