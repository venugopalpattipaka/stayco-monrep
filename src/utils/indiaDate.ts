export const indiaTimeZone = "Asia/Kolkata";

export function parseDateOnly(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error("Expected a YYYY-MM-DD date.");
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}
export function formatDateOnly(parts: { year: number; month: number; day: number }) {
  return `${parts.year.toString().padStart(4, "0")}-${parts.month.toString().padStart(2, "0")}-${parts.day.toString().padStart(2, "0")}`;
}
export function addIndiaDays(value: string, days: number) {
  const { year, month, day } = parseDateOnly(value);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return formatDateOnly({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  });
}
export function stayNights(checkIn: string, checkOut: string) {
  const nights = Math.round(
    (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000,
  );
  if (nights < 0) throw new Error("Check-out cannot be before check-in.");
  return nights || 1;
}
export function indiaDateRange(checkIn: string, checkOut: string) {
  const nights = stayNights(checkIn, checkOut);
  return Array.from({ length: nights }, (_, index) => addIndiaDays(checkIn, index));
}
export function isWeekendIndia(value: string) {
  const { year, month, day } = parseDateOnly(value);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 || weekday === 6;
}
