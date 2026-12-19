export function formatINR(value: number) {
  return `₹${value.toLocaleString("en-IN")}`;
}

export function withCommission(value: number, _commissionPercent = 0) {
  return Math.round(value);
}

export function formatDateDisplay(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
}
