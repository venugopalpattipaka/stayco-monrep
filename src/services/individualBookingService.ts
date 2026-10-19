import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "@/lib/firebase";
import type { BookingStart, GuestDetails } from "./bookingService";

export async function individualCommand<T>(action: string, input: unknown): Promise<T> {
  if (!firebaseFunctions) throw new Error("Booking service is unavailable.");
  return (
    await httpsCallable<{ action: string; input: unknown }, T>(
      firebaseFunctions,
      "individualBooking",
    )({ action, input })
  ).data;
}
export async function listAvailableUnits(input: {
  propertyId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
}) {
  return individualCommand<{ units: AvailableUnit[] }>("list", input);
}
export async function listAvailableProperties(input: {
  propertyIds: string[];
  checkIn: string;
  checkOut: string;
  guests: number;
}) {
  return individualCommand<{ propertyIds: string[] }>("search", input);
}
export type AvailableUnit = {
  unitId: string;
  unitTypeId: string;
  unitName: string;
  totalAmount: number;
  available: boolean;
  cancellationPolicy: { name: string };
};
export async function startIndividualBooking(
  input: {
    propertyId: string;
    unitId: string;
    unitTypeId: string;
    checkIn: string;
    checkOut: string;
    guests: number;
    guestDetails: GuestDetails;
    idempotencyKey: string;
  },
  onProgress?: (message: string) => void,
) {
  onProgress?.("Checking availability and reserving your unit...");
  const created = await individualCommand<{ bookingId: string }>("create", {
    ...input,
    acceptedTerms: true,
    acceptedCancellation: true,
  });
  onProgress?.("Preparing your secure payment order...");
  return individualCommand<BookingStart>("startPayment", { bookingId: created.bookingId });
}

export async function startMultiIndividualBooking(
  input: {
    propertyId: string;
    checkIn: string;
    checkOut: string;
    guests: number;
    guestDetails: GuestDetails;
    unitSelections: { unitId: string; unitTypeId: string }[];
    idempotencyKey: string;
  },
  onProgress?: (message: string) => void,
) {
  onProgress?.("Checking availability and reserving your selected units...");
  const created = await individualCommand<{ bookingId: string }>("create", {
    ...input,
    acceptedTerms: true,
    acceptedCancellation: true,
  });
  onProgress?.("Preparing your secure payment order...");
  return individualCommand<BookingStart>("startPayment", { bookingId: created.bookingId });
}
