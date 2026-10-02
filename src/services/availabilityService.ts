import { firestore, isFirebaseConfigured } from "@/lib/firebase";
import { indiaDateRange, stayNights } from "@/utils/indiaDate";
import { collection, getDocs, query, where } from "firebase/firestore";
import type { AvailabilityDayDocument } from "@/types/firestore";

export type AvailabilityRules = {
  minimumStay: number;
  advanceBookingDays?: number | null;
  allowSameDayBooking?: boolean;
};

export function validateStayRules(
  checkIn: string,
  checkOut: string,
  rules: AvailabilityRules,
  today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()),
) {
  if (!checkIn || !checkOut || checkOut <= checkIn) {
    return "Check-out must be after check-in.";
  }
  const nights = stayNights(checkIn, checkOut);
  if (nights < rules.minimumStay)
    return `This stay requires at least ${rules.minimumStay} night${
      rules.minimumStay === 1 ? "" : "s"
    }.`;
  if (!rules.allowSameDayBooking && checkIn <= today) return "Same-day bookings are not available.";
  if (rules.advanceBookingDays) {
    const lastBookable = new Date(`${today}T00:00:00Z`);
    lastBookable.setUTCDate(lastBookable.getUTCDate() + rules.advanceBookingDays);
    if (checkIn > lastBookable.toISOString().slice(0, 10))
      return "These dates are beyond this stay's advance-booking window.";
  }
  return null;
}

export function hasUnavailableNight(
  days: AvailabilityDayDocument[],
  checkIn: string,
  checkOut: string,
) {
  const byDate = new Map(days.map((day) => [day.date, day]));
  return indiaDateRange(checkIn, checkOut).some((date) => {
    const day = byDate.get(date);
    return day?.status === "held" || day?.status === "booked";
  });
}

export async function getPropertyAvailability(propertyId: string) {
  if (!firestore || !isFirebaseConfigured) return [] as AvailabilityDayDocument[];
  const result = await getDocs(
    query(collection(firestore, "availabilityDays"), where("propertyId", "==", propertyId)),
  );
  return result.docs.map((item) => ({ id: item.id, ...item.data() }) as AvailabilityDayDocument);
}
