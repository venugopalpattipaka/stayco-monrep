import { firebaseFunctions, isFirebaseConfigured } from "@/lib/firebase";
import { httpsCallable } from "firebase/functions";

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
  specialRequests?: string;
  estimatedArrivalTime?: string;
  couponCode?: string;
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

type RazorpayResponse = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};
type RazorpayWindow = Window & {
  Razorpay?: new (options: Record<string, unknown>) => { open(): void };
};

let razorpayLoading: Promise<void> | undefined;
export async function loadRazorpay() {
  if ((window as RazorpayWindow).Razorpay) return;
  if (razorpayLoading) return razorpayLoading;
  razorpayLoading = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      reject(
        new Error(
          "Payment window could not load. Check your connection or content blocker and try again.",
        ),
      );
    };
    const timer = setTimeout(fail, 15000);
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    script.onerror = fail;
    document.head.append(script);
  }).catch((error) => {
    razorpayLoading = undefined;
    throw error;
  });
  return razorpayLoading;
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
  await loadRazorpay();
  const Checkout = (window as RazorpayWindow).Razorpay;
  if (!Checkout) throw new Error("Razorpay checkout is unavailable.");
  return new Promise<RazorpayCheckoutResult>((resolve, reject) => {
    const checkout = new Checkout({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: "StayCo",
      description: "Stay booking",
      prefill: {
        name: guest.fullName,
        email: guest.email,
        contact: guest.phone,
      },
      handler: async (response: RazorpayResponse) => {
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
          if (onProgress) onProgress("Verifying payment with StayCo...");
          const verified = await verifyBookingPayment({
            bookingId: order.bookingId,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
          resolve({
            bookingId: order.bookingId,
            status: verified.status ?? "confirmed",
            verified: true,
            paymentId: response.razorpay_payment_id,
            orderId: response.razorpay_order_id,
          });
        } catch (error) {
          // The payment was accepted by Razorpay, so do not leave the guest stranded.
          // The backend webhook or asynchronous reconciliation will confirm the booking.
          console.error("Booking payment verification callback error:", error);
          resolve({
            bookingId: order.bookingId,
            status: "payment_processing",
            verified: false,
            paymentId: response.razorpay_payment_id,
            orderId: response.razorpay_order_id,
            error: error instanceof Error ? error.message : "Verification is pending.",
          });
        }
      },
      modal: {
        ondismiss: () => reject(new Error("Payment was cancelled by user.")),
      },
    });
    checkout.open();
  });
}
