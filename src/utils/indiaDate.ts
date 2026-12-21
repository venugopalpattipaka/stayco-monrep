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

export function extractIndiaTime(value?: string): string | undefined {
  if (!value) return undefined;
  const match = value.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (!match) return undefined;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? "00");
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute < 0 || minute > 59) {
    return undefined;
  }
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  if (hour < 0 || hour > 23) return undefined;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function formatClockTime(value: string): string {
  const normalized = extractIndiaTime(value) ?? value;
  const [hourValue, minute] = normalized.split(":").map(Number);
  if (!Number.isFinite(hourValue) || !Number.isFinite(minute)) return value;
  const suffix = hourValue >= 12 ? "PM" : "AM";
  const hour = hourValue % 12 || 12;
  return `${hour}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export type TimestampLike =
  | { toDate?: () => Date; seconds?: number }
  | Date
  | string
  | number
  | null
  | undefined;

export function formatIndiaDateTime(value: TimestampLike): string {
  if (!value) return "";
  let date: Date | null = null;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === "string" || typeof value === "number") {
    date = new Date(value);
  } else if (typeof value === "object") {
    if (typeof value.toDate === "function") {
      date = value.toDate();
    } else if (typeof value.seconds === "number") {
      date = new Date(value.seconds * 1000);
    }
  }
  if (!date || Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: indiaTimeZone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}
