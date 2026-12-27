import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "@/lib/firebase";
import type { BookingStart, GuestDetails } from "./bookingService";
import type { SelectedAddOnInput } from "../../functions/src/domain/addOns";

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
  minBathrooms?: number | null;
  minBedrooms?: number | null;
  minPrice?: number | null;
  maxPrice?: number | null;
}) {
  const payload: Record<string, unknown> = {
    propertyIds: input.propertyIds,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    guests: input.guests,
  };
  if (typeof input.minBathrooms === "number" && input.minBathrooms > 0) {
    payload.minBathrooms = input.minBathrooms;
  }
  if (typeof input.minBedrooms === "number" && input.minBedrooms > 0) {
    payload.minBedrooms = input.minBedrooms;
  }
  if (typeof input.minPrice === "number" && input.minPrice > 0) {
    payload.minPrice = input.minPrice;
  }
  if (typeof input.maxPrice === "number" && input.maxPrice > 0) {
    payload.maxPrice = input.maxPrice;
  }
  return individualCommand<{ propertyIds: string[] }>("search", payload);
}
export type AvailableUnit = {
  unitId: string;
  unitTypeId: string;
  unitName: string;
  totalAmount: number;
  available: boolean;
  cancellationPolicy: { name: string };
  quote?: {
    accommodation?: number;
    cleaningFee?: number;
    extraGuestFee?: number;
    serviceFee?: number;
    addOnsTotal?: number;
    taxPercent?: number;
    taxes?: number;
    discount?: number;
    nights?: number;
  };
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
  selectedAddOns?: SelectedAddOnInput[];
};

export async function startIndividualBooking(
  input: IndividualBookingInput,
  onProgress?: (message: string) => void,
) {
  onProgress?.("Preparing payment...");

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
  if (input.selectedAddOns?.length) payload.selectedAddOns = input.selectedAddOns;
  if (input.specialRequests?.trim()) payload.specialRequests = input.specialRequests.trim();
  if (input.estimatedArrivalTime?.trim())
    payload.estimatedArrivalTime = input.estimatedArrivalTime.trim();

  const created = await individualCommand<{
    bookingId: string;
    mode?: "instant" | "request";
    orderId?: string;
    amount?: number;
    currency?: string;
    keyId?: string;
  }>("create", payload);

  if (created.orderId && created.amount && created.keyId) {
    onProgress?.("Opening payment window...");
    return {
      bookingId: created.bookingId,
      orderId: created.orderId,
      amount: created.amount,
      currency: created.currency ?? "INR",
      keyId: created.keyId,
      mode: "instant",
    };
  }

  onProgress?.("Generating payment order...");
  return await individualCommand<BookingStart>("startPayment", { bookingId: created.bookingId });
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
  selectedAddOns?: SelectedAddOnInput[];
};

export async function startMultiIndividualBooking(
  input: MultiIndividualBookingInput,
  onProgress?: (message: string) => void,
) {
  onProgress?.("Preparing payment...");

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
  if (input.selectedAddOns?.length) payload.selectedAddOns = input.selectedAddOns;
  if (input.specialRequests?.trim()) payload.specialRequests = input.specialRequests.trim();
  if (input.estimatedArrivalTime?.trim())
    payload.estimatedArrivalTime = input.estimatedArrivalTime.trim();

  const created = await individualCommand<{
    bookingId: string;
    mode?: "instant" | "request";
    orderId?: string;
    amount?: number;
    currency?: string;
    keyId?: string;
  }>("create", payload);

  if (created.orderId && created.amount && created.keyId) {
    onProgress?.("Opening payment window...");
    return {
      bookingId: created.bookingId,
      orderId: created.orderId,
      amount: created.amount,
      currency: created.currency ?? "INR",
      keyId: created.keyId,
      mode: "instant",
    };
  }

  onProgress?.("Generating payment order...");
  return await individualCommand<BookingStart>("startPayment", { bookingId: created.bookingId });
}

export async function cancelGuestBooking(bookingId: string) {
  return individualCommand<{ outcome: string }>("cancel", { bookingId });
}

export async function previewCancellationRefund(bookingId: string) {
  return individualCommand<{ status: string; refundAmount: number }>("cancelPreview", {
    bookingId,
  });
}

export async function fetchAuthoritativeBookingInvoice(bookingId: string) {
  return individualCommand<{
    booking: Record<string, unknown>;
    property: Record<string, unknown> | null;
    payment: Record<string, unknown> | null;
    refund: Record<string, unknown> | null;
  }>("getInvoice", { bookingId });
}

export type AuthoritativeBookingDetailsResponse = {
  booking: Record<string, unknown>;
  property: Record<string, unknown> | null;
  contact?: { propertyPhone?: string; propertyEmail?: string } | null;
  payment: Record<string, unknown> | null;
  refund: Record<string, unknown> | null;
  events?: Array<{
    id: string;
    type: string;
    label: string;
    timestamp: string;
    actorRole?: string;
  }>;
};

export async function fetchAuthoritativeBookingDetails(bookingId: string) {
  return individualCommand<AuthoritativeBookingDetailsResponse>("getBookingDetails", {
    bookingId,
  });
}
