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
  if (!checkIn || !checkOut || checkOut < checkIn) {
    return "Check-out cannot be before check-in.";
  }
  const nights = stayNights(checkIn, checkOut);
  if (checkIn !== checkOut && nights < rules.minimumStay)
    return `This stay requires at least ${rules.minimumStay} night${
      rules.minimumStay === 1 ? "" : "s"
    }.`;
  if (rules.allowSameDayBooking === false && checkIn === today)
    return "Same-day bookings are not available.";
  if (rules.advanceBookingDays) {
    const lastBookable = new Date(`${today}T00:00:00Z`);
    lastBookable.setUTCDate(lastBookable.getUTCDate() + rules.advanceBookingDays);
    if (checkIn > lastBookable.toISOString().slice(0, 10))
      return "These dates are beyond this stay's advance-booking window.";
  }
  return null;
}

export function validateSearchDateRange(
  checkIn: string,
  checkOut: string,
  today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()),
) {
  if (checkIn && checkIn < today) return "Check-in cannot be before today.";
  if (checkOut && !checkIn && checkOut <= today) return "Check-out must be after today.";
  if (!checkIn || !checkOut) return null;
  if (checkOut <= checkIn) return "Check-out must be after check-in.";
  return null;
}

export function hasUnavailableNight(
  days: AvailabilityDayDocument[],
  checkIn: string,
  checkOut: string,
  unitCount = 1,
) {
  return indiaDateRange(checkIn, checkOut).some((date) => {
    const blockedDays = days.filter(
      (day) =>
        day.date === date &&
        (day.status === "held" ||
          day.status === "booked" ||
          day.status === "blocked" ||
          day.blockReason === "owner" ||
          day.blockReason === "admin" ||
          Boolean(day.bookingId)),
    );

    if (!blockedDays.length) return false;

    // Check if there is an entire property block or booking:
    // When day has no specific unitId, or unitId equals propertyId,
    // or unitId includes "entire_property", or doc id is `${propertyId}_${date}`
    const hasEntirePropertyBlock = blockedDays.some(
      (day) =>
        !day.unitId ||
        day.unitId === day.propertyId ||
        day.unitId.includes("entire_property") ||
        day.id === `${day.propertyId}_${date}`,
    );
    if (hasEntirePropertyBlock) return true;

    // Unit-level blocks: collect distinct blocked unit IDs
    const unavailableUnits = new Set(blockedDays.map((day) => day.unitId).filter(Boolean));
    return unavailableUnits.size >= Math.max(1, unitCount);
  });
}

export async function getPropertyAvailability(propertyId: string) {
  if (!firestore || !isFirebaseConfigured) return [] as AvailabilityDayDocument[];
  const result = await getDocs(
    query(collection(firestore, "availabilityDays"), where("propertyId", "==", propertyId)),
  );
  return result.docs.map((item) => ({ id: item.id, ...item.data() }) as AvailabilityDayDocument);
}

export async function getPropertiesAvailability(
  propertyIds: string[],
  checkIn: string,
  checkOut: string,
) {
  const result = new Map<string, AvailabilityDayDocument[]>();
  const ids = [...new Set(propertyIds.filter(Boolean))];
  ids.forEach((propertyId) => result.set(propertyId, []));
  if (!firestore || !isFirebaseConfigured || !ids.length || !checkIn || !checkOut) return result;

  // Firestore `in` supports at most 30 values. The existing propertyId/date
  // composite index keeps this bounded to the requested date range.
  for (let index = 0; index < ids.length; index += 30) {
    const batch = ids.slice(index, index + 30);
    const snapshot = await getDocs(
      query(
        collection(firestore, "availabilityDays"),
        where("propertyId", "in", batch),
        where("date", ">=", checkIn),
        where("date", "<=", checkOut),
      ),
    );
    snapshot.docs.forEach((item) => {
      const day = { id: item.id, ...item.data() } as AvailabilityDayDocument;
      result.get(day.propertyId)?.push(day);
    });
  }
  return result;
}
