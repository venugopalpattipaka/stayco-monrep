import { firebaseFunctions, isFirebaseConfigured } from "@/lib/firebase";
import { launchRazorpayCheckout, preloadRazorpaySdk } from "@/platform";
import { httpsCallable } from "firebase/functions";
import type { SelectedAddOnInput } from "../../functions/src/domain/addOns";

export type GuestDetails = {
  fullName: string;
  email: string;
  phone: string;
};
export type BookingStart = {
  bookingId: string;
  mode: "instant" | "request";
  orderId?: string;
  amount?: number;
  currency?: string;
  keyId?: string;
};

export async function startBooking(input: {
  propertyId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  guestDetails: GuestDetails;
  idempotencyKey?: string;
  specialRequests?: string;
  estimatedArrivalTime?: string;
  couponCode?: string;
  selectedAddOns?: SelectedAddOnInput[];
}) {
  if (!firebaseFunctions || !isFirebaseConfigured)
    throw new Error("Bookings need a configured Firebase project.");
  const callable = httpsCallable<
    typeof input & {
      acceptedTerms: true;
      acceptedCancellation: true;
    },
    BookingStart
  >(firebaseFunctions, "createBooking");
  const result = await callable({
    ...input,
    acceptedTerms: true,
    acceptedCancellation: true,
  });
  return result.data;
}

export async function resumeBookingPayment(bookingId: string): Promise<BookingStart> {
  if (!firebaseFunctions || !isFirebaseConfigured)
    throw new Error("Payments need a configured Firebase project.");
  const callable = httpsCallable<{ bookingId: string }, BookingStart>(
    firebaseFunctions,
    "startBookingPayment",
  );
  return (await callable({ bookingId })).data;
}

export async function verifyBookingPayment(input: {
  bookingId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}) {
  if (!firebaseFunctions) throw new Error("Payments need a configured Firebase project.");
  const callable = httpsCallable<
    typeof input,
    {
      bookingId: string;
      status: string;
    }
  >(firebaseFunctions, "verifyBookingPayment");
  return (await callable(input)).data;
}

export async function decideBookingRequest(input: {
  bookingId: string;
  decision: "accept" | "reject";
}) {
  if (!firebaseFunctions) throw new Error("Booking decisions need a configured Firebase project.");
  const callable = httpsCallable<
    typeof input,
    {
      bookingId: string;
      status: string;
    }
  >(firebaseFunctions, "decideBookingRequest");
  return (await callable(input)).data;
}

export async function checkInBooking(input: { bookingId: string; code: string }) {
  if (!firebaseFunctions) throw new Error("Check-in service is unavailable.");
  const callable = httpsCallable<
    typeof input,
    { bookingId: string; checkedIn: boolean; alreadyCheckedIn?: boolean }
  >(firebaseFunctions, "checkInBooking");
  return (await callable(input)).data;
}

export async function loadRazorpay() {
  return preloadRazorpaySdk();
}

export type RazorpayCheckoutResult = {
  bookingId: string;
  status: string;
  verified: boolean;
  paymentId?: string;
  orderId?: string;
  error?: string;
};

export async function openRazorpayCheckout(
  order: Required<Pick<BookingStart, "bookingId" | "orderId" | "amount" | "currency" | "keyId">>,
  guest: GuestDetails,
  onProgress?: (message: string) => void,
  onPaymentSuccess?: (paymentData: { orderId: string; paymentId: string; signature: string }) => void,
): Promise<RazorpayCheckoutResult> {
  const response = await launchRazorpayCheckout({
    key: order.keyId,
    orderId: order.orderId,
    amount: order.amount,
    currency: order.currency,
    name: "StayCo",
    description: "Stay booking",
    prefill: {
      name: guest.fullName,
      email: guest.email,
      contact: guest.phone,
    },
  });

  if (onPaymentSuccess) {
    try {
      onPaymentSuccess({
        orderId: response.razorpay_order_id,
        paymentId: response.razorpay_payment_id,
        signature: response.razorpay_signature,
      });
    } catch {
      // ignore navigation errors in handler
    }
  }

  try {
    if (onProgress) onProgress("Confirming booking...");
    const verified = await verifyBookingPayment({
      bookingId: order.bookingId,
      razorpayOrderId: response.razorpay_order_id,
      razorpayPaymentId: response.razorpay_payment_id,
      razorpaySignature: response.razorpay_signature,
    });
    return {
      bookingId: order.bookingId,
      status: verified.status ?? "confirmed",
      verified: true,
      paymentId: response.razorpay_payment_id,
      orderId: response.razorpay_order_id,
    };
  } catch (error) {
    // The payment was accepted by Razorpay, so do not leave the guest stranded.
    // The backend webhook or asynchronous reconciliation will confirm the booking.
    console.error("Booking payment verification callback error:", error);
    return {
      bookingId: order.bookingId,
      status: "payment_processing",
      verified: false,
      paymentId: response.razorpay_payment_id,
      orderId: response.razorpay_order_id,
      error: error instanceof Error ? error.message : "Verification is pending.",
    };
  }
}
