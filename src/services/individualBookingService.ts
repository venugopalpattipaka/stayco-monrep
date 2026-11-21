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
export type IndividualBookingInput = {
  propertyId: string;
  unitId: string;
  unitTypeId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  guestDetails: GuestDetails;
  idempotencyKey: string;
  specialRequests?: string;
  estimatedArrivalTime?: string;
  couponCode?: string;
};

export async function startIndividualBooking(
  input: IndividualBookingInput,
  onProgress?: (message: string) => void,
) {
  onProgress?.("Checking availability and reserving your unit...");
  const timer1 = setTimeout(() => {
    onProgress?.("Securing your reservation hold...");
  }, 1000);
  const timer2 = setTimeout(() => {
    onProgress?.("Preparing secure payment gateway...");
  }, 2200);

  try {
    const payload: Record<string, unknown> = {
      propertyId: input.propertyId,
      unitId: input.unitId,
      unitTypeId: input.unitTypeId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      guests: input.guests,
      guestDetails: {
        fullName: input.guestDetails.fullName.trim(),
        email: input.guestDetails.email.trim(),
        phone: input.guestDetails.phone.trim(),
      },
      idempotencyKey: input.idempotencyKey,
      acceptedTerms: true,
      acceptedCancellation: true,
    };
    if (input.couponCode?.trim()) payload.couponCode = input.couponCode.trim().toUpperCase();
    if (input.specialRequests?.trim()) payload.specialRequests = input.specialRequests.trim();
    if (input.estimatedArrivalTime?.trim()) payload.estimatedArrivalTime = input.estimatedArrivalTime.trim();

    const created = await individualCommand<{
      bookingId: string;
      mode?: "instant" | "request";
      orderId?: string;
      amount?: number;
      currency?: string;
      keyId?: string;
    }>("create", payload);

    if (created.orderId && created.amount && created.keyId) {
      return {
        bookingId: created.bookingId,
        orderId: created.orderId,
        amount: created.amount,
        currency: created.currency ?? "INR",
        keyId: created.keyId,
        mode: "instant",
      };
    }

    onProgress?.("Preparing your secure payment order...");
    return await individualCommand<BookingStart>("startPayment", { bookingId: created.bookingId });
  } finally {
    clearTimeout(timer1);
    clearTimeout(timer2);
  }
}

export type MultiIndividualBookingInput = {
  propertyId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  guestDetails: GuestDetails;
  unitSelections: { unitId: string; unitTypeId: string }[];
  idempotencyKey: string;
  specialRequests?: string;
  estimatedArrivalTime?: string;
  couponCode?: string;
};

export async function startMultiIndividualBooking(
  input: MultiIndividualBookingInput,
  onProgress?: (message: string) => void,
) {
  onProgress?.("Checking availability and reserving your selected units...");
  const timer1 = setTimeout(() => {
    onProgress?.("Securing your units reservation hold...");
  }, 1000);
  const timer2 = setTimeout(() => {
    onProgress?.("Preparing secure payment gateway...");
  }, 2200);

  try {
    const payload: Record<string, unknown> = {
      propertyId: input.propertyId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      guests: input.guests,
      unitSelections: input.unitSelections,
      guestDetails: {
        fullName: input.guestDetails.fullName.trim(),
        email: input.guestDetails.email.trim(),
        phone: input.guestDetails.phone.trim(),
      },
      idempotencyKey: input.idempotencyKey,
      acceptedTerms: true,
      acceptedCancellation: true,
    };
    if (input.couponCode?.trim()) payload.couponCode = input.couponCode.trim().toUpperCase();
    if (input.specialRequests?.trim()) payload.specialRequests = input.specialRequests.trim();
    if (input.estimatedArrivalTime?.trim()) payload.estimatedArrivalTime = input.estimatedArrivalTime.trim();

    const created = await individualCommand<{
      bookingId: string;
      mode?: "instant" | "request";
      orderId?: string;
      amount?: number;
      currency?: string;
      keyId?: string;
    }>("create", payload);

    if (created.orderId && created.amount && created.keyId) {
      return {
        bookingId: created.bookingId,
        orderId: created.orderId,
        amount: created.amount,
        currency: created.currency ?? "INR",
        keyId: created.keyId,
        mode: "instant",
      };
    }

    onProgress?.("Preparing your secure payment order...");
    return await individualCommand<BookingStart>("startPayment", { bookingId: created.bookingId });
  } finally {
    clearTimeout(timer1);
    clearTimeout(timer2);
  }
}

export async function cancelGuestBooking(bookingId: string) {
  return individualCommand<{ outcome: string }>("cancel", { bookingId });
}
