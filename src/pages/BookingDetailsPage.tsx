import { ErrorState } from "@/components/ErrorState";
import UnitBookingActions from "@/components/UnitBookingActions";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { business } from "@/data/business";
import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import { formatINR } from "@/utils/format";
import {
  getConfiguredAppOrigins,
  getCurrentAppKey,
  isMultiDomainRoutingEnabled,
} from "@/lib/domainConfig";
import { doc, getDoc, getDocFromCache, onSnapshot } from "firebase/firestore";
import { lazy, Suspense, useEffect, useState } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, Check, Download, MessageSquare, Printer, Receipt, Star } from "lucide-react";
import { checkBookingHasReview } from "@/services/reviewService";
import { publicPropertyRepository } from "@/services/propertyService";
import { getPublicSiteOrigin, isNativePlatform, printOrShareSummary } from "@/platform";
import {
  loadRazorpay,
  openRazorpayCheckout,
  resumeBookingPayment,
} from "@/services/bookingService";
import { toast } from "sonner";

const ReviewSubmissionModal = lazy(() =>
  import("@/components/ReviewSubmissionModal").then((m) => ({ default: m.ReviewSubmissionModal })),
);
const BookingCancellationModal = lazy(() =>
  import("@/components/BookingCancellationModal").then((m) => ({
    default: m.BookingCancellationModal,
  })),
);
const BookingChatDrawer = lazy(() =>
  import("@/components/BookingChatDrawer").then((m) => ({ default: m.BookingChatDrawer })),
);
const MobileBookingPass = lazy(() => import("@/mobile/MobileBookingPass"));

type BookingQuote = {
  nights?: number;
  accommodation?: number;
  cleaningFee?: number;
  extraGuestFee?: number;
  serviceFee?: number;
  taxes?: number;
  discount?: number;
};
type CancellationPolicySnapshot = {
  name?: string;
  tiers?: Array<{ hoursBeforeCheckIn: number; refundPercent: number }>;
  checkInTime?: string;
  checkOutTime?: string;
};

type BookingView = {
  bookingReference?: string;
  inventoryVersion?: number;
  unitName?: string;
  id: string;
  status: string;
  paymentStatus?: string;
  checkIn: string;
  checkOut: string;
  guestCount:
    | number
    | { adults?: number; children?: number; infants?: number; childAges?: number[] };
  adults?: number;
  children?: number;
  infants?: number;
  childAges?: number[];
  totalAmount: number;
  currency: string;
  bookingMode: string;
  propertyId: string;
  ownerId?: string;
  guestId?: string;
  unitId?: string;
  unitTypeId?: string;
  quantity?: number;
  unitSelections?: Array<{
    unitId?: string;
    unitTypeId?: string;
    unitName?: string;
    quantity?: number;
  }>;
  guestDetails?: { fullName?: string; email?: string; phone?: string };
  specialRequests?: string;
  estimatedArrivalTime?: string;
  selectedAddOns?: Array<{ id: string; title: string; quantity: number; amount: number }>;
  addOnsTotal?: number;
  quote?: BookingQuote & {
    addOnsTotal?: number;
    selectedAddOns?: Array<{ id: string; title: string; quantity: number; amount: number }>;
  };
  cancellationPolicySnapshot?: CancellationPolicySnapshot;
  checkedIn?: boolean;
  razorpayPaymentId?: string;
  holdExpiresAt?: { toMillis?: () => number } | null;
};

type BookingProperty = {
  title?: string;
  name?: string;
  city?: string;
  state?: string;
  location?: string;
  address?: string;
  publicLocation?: string;
  checkIn?: string;
  checkOut?: string;
  phone?: string;
  email?: string;
  host?: { phone?: string; email?: string };
  images?: string[];
  amenities?: string[];
  guests?: number;
  latitude?: number;
  longitude?: number;
  slug?: string;
};

export function BookingDetailsPage() {
  const { bookingId = "" } = useParams();
  const pageLocation = useLocation();
  const { user, isLoading: authLoading } = useAuth();
  const isHostPortal = getCurrentAppKey() === "host";
  const bookingsListPath = isHostPortal ? "/host/bookings" : "/account/bookings";
  const [booking, setBooking] = useState<BookingView | null | undefined>(undefined);
  const [property, setProperty] = useState<BookingProperty | null>(null);
  const [checkInCode, setCheckInCode] = useState<string | null>(null);
  const [hasReviewed, setHasReviewed] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [payingNow, setPayingNow] = useState(false);

  useEffect(() => {
    if (
      !bookingId ||
      !user?.uid ||
      (booking?.status !== "confirmed" && booking?.status !== "completed")
    )
      return;
    void checkBookingHasReview(bookingId, user.uid).then(setHasReviewed);
  }, [bookingId, user?.uid, booking?.status]);

  useEffect(() => {
    if (!firestore || !bookingId || authLoading || !user?.uid) return;
    setBooking(undefined);

    // Fast-path: Synchronous / instant resolution from local cache (0-50ms)
    getDocFromCache(doc(firestore, "bookings", bookingId))
      .then((snapshot) => {
        if (snapshot.exists()) {
          setBooking({ id: snapshot.id, ...snapshot.data() } as BookingView);
        }
      })
      .catch(() => {
        // Cache miss is normal on first device visit; onSnapshot will deliver remote data
      });

    return onSnapshot(
      doc(firestore, "bookings", bookingId),
      (snapshot) =>
        setBooking(
          snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as BookingView) : null,
        ),
      () => setBooking(null),
    );
  }, [bookingId, authLoading, user?.uid]);

  useEffect(() => {
    if (!booking?.propertyId) return;
    // Fast-path: query memory/in-flight property cache first (0ms)
    publicPropertyRepository
      .getBySlug(booking.propertyId)
      .then((prop) => {
        if (prop) {
          setProperty(prop as unknown as BookingProperty);
        } else if (firestore) {
          getDoc(doc(firestore, "properties", booking.propertyId))
            .then((snapshot) => {
              setProperty(snapshot.exists() ? (snapshot.data() as BookingProperty) : null);
            })
            .catch(() => setProperty(null));
        }
      })
      .catch(() => {
        if (firestore) {
          getDoc(doc(firestore, "properties", booking.propertyId))
            .then((snapshot) => {
              setProperty(snapshot.exists() ? (snapshot.data() as BookingProperty) : null);
            })
            .catch(() => setProperty(null));
        }
      });
  }, [booking?.propertyId]);

  useEffect(() => {
    if (!firestore || !bookingId || booking?.status !== "confirmed") return;
    if (booking?.guestId && user?.uid && booking.guestId !== user.uid) return;
    getDocFromCache(doc(firestore, "bookingCheckInCodes", bookingId))
      .then((snapshot) => {
        if (snapshot.exists()) {
          setCheckInCode(String(snapshot.data().code ?? ""));
        }
      })
      .catch(() => {});

    void getDoc(doc(firestore, "bookingCheckInCodes", bookingId))
      .then((snapshot) => {
        setCheckInCode(snapshot.exists() ? String(snapshot.data().code ?? "") : null);
      })
      .catch(() => setCheckInCode(null));
  }, [bookingId, booking?.status, booking?.guestId, user?.uid]);

  if (authLoading)
    return (
      <section className="mx-auto max-w-5xl px-4 py-6">
        <LoadingSkeleton className="h-100" />
      </section>
    );
  if (!user) {
    const returnTo = `${pageLocation.pathname}${pageLocation.search}${pageLocation.hash}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(returnTo)}`} replace />;
  }
  if (booking === undefined)
    return (
      <section className="mx-auto max-w-5xl px-4 py-6">
        <LoadingSkeleton className="h-100" />
      </section>
    );
  if (!booking)
    return (
      <section className="mx-auto max-w-xl px-4 py-8">
        <ErrorState
          title="Booking not found"
          description="This booking may no longer be available to your account."
        />
      </section>
    );

  const status = bookingStatus(booking.status);
  const isReviewEligible =
    !isHostPortal &&
    (booking.status === "confirmed" || booking.status === "completed") &&
    (!booking.paymentStatus || booking.paymentStatus === "paid");
  const isInvoiceAvailable = Boolean(
    booking &&
    (booking.status === "confirmed" ||
      booking.status === "completed" ||
      booking.paymentStatus === "paid" ||
      Boolean((booking as unknown as { razorpayPaymentId?: string }).razorpayPaymentId) ||
      booking.status === "payment_processing" ||
      (pageLocation.state as { paymentStatus?: string } | null)?.paymentStatus ===
        "payment_processing" ||
      (pageLocation.state as { paymentStatus?: string } | null)?.paymentStatus === "confirmed" ||
      (booking.totalAmount > 0 && !["cancelled", "refund_pending"].includes(booking.status))),
  );
  const propertyName = property?.title || property?.name || "StayCo booking";
  const location =
    property?.publicLocation ||
    property?.location ||
    [property?.city, property?.state].filter(Boolean).join(", ") ||
    property?.address;
  const nights = booking.quote?.nights ?? nightsBetween(booking.checkIn, booking.checkOut);
  const discountAmount = Math.max(0, booking.quote?.discount ?? 0);
  const totalBeforeDiscount = booking.totalAmount + discountAmount;
  const unitNames = (booking.unitName ?? "Individual unit").split(",").map((name) => name.trim());
  const unitRows = booking.unitSelections?.length
    ? booking.unitSelections.map((selection, index) => ({
        name: selection.unitName ?? unitNames[index] ?? `Unit ${index + 1}`,
        unitId: selection.unitId ?? "—",
        unitTypeId: selection.unitTypeId ?? "—",
        quantity: selection.quantity ?? 1,
      }))
    : [
        {
          name: unitNames[0],
          unitId: booking.unitId ?? "—",
          unitTypeId: booking.unitTypeId ?? "—",
          quantity: booking.quantity ?? 1,
        },
      ];
  const unitCount = unitRows.reduce((sum, unit) => sum + unit.quantity, 0);
  const accommodationAmount = booking.quote?.accommodation ?? booking.totalAmount;
  const gstAmount = booking.quote?.taxes ?? 0;
  const cleaningAmount = booking.quote?.cleaningFee ?? 0;
  const bookedAddOns =
    booking.selectedAddOns ??
    (Array.isArray(booking.quote) ? undefined : booking.quote?.selectedAddOns) ??
    [];
  const quoteRows = [
    [
      `${booking.unitName ?? "Selected unit"} x ${unitCount} x ${nights} ${nights === 1 ? "night" : "nights"}`,
      accommodationAmount,
    ],
    ["Extra guest charges", booking.quote?.extraGuestFee],
    ...bookedAddOns.map((addon): [string, number] => [
      `${addon.title}${addon.quantity > 1 ? ` × ${addon.quantity}` : ""}`,
      addon.amount,
    ]),
    ["Goods & services tax", gstAmount],
    ["Cleaning charges", cleaningAmount],
  ].filter(
    ([, value]) =>
      typeof value === "number" && (value !== 0 || value === gstAmount || value === cleaningAmount),
  ) as Array<[string, number]>;
  const guestSummary = formatGuestSummary(booking);
  const unitSummary = unitRows
    .map((unit) => `${unit.quantity > 1 ? `${unit.quantity} ` : ""}${unit.name}`)
    .join(", ");
  const checkInTime = formatTime(
    booking.cancellationPolicySnapshot?.checkInTime || extractTime(property?.checkIn) || "14:00",
  );
  const checkOutTime = formatTime(
    booking.cancellationPolicySnapshot?.checkOutTime || extractTime(property?.checkOut) || "11:00",
  );
  const cancellation = getCancellationDetails(booking, booking.totalAmount);
  const propertyPhone = property?.phone || property?.host?.phone || business.supportPhone;
  const propertyEmail = property?.email || property?.host?.email || business.supportEmail;
  const unitAmenities = property?.amenities ?? [];

  function handlePrint() {
    void printOrShareSummary({
      title: `StayCo Booking - ${booking?.bookingReference || booking?.id || ""}`,
      text: `${propertyName} (${booking?.checkIn} to ${booking?.checkOut}) · Total ${formatINR(booking?.totalAmount ?? 0)}`,
      url: `${getPublicSiteOrigin()}/booking/${booking?.id ?? ""}`,
    }).catch(() => toast.error("Could not print or share booking summary."));
  }

  function handleDownload() {
    if (!isNativePlatform()) {
      toast.info(
        "In the print dialog, select 'Save as PDF' to download your confirmation document.",
      );
    }
    handlePrint();
  }

  const holdExpired = Boolean(
    booking?.holdExpiresAt?.toMillis && booking.holdExpiresAt.toMillis() <= Date.now(),
  );
  const navPaymentState = (pageLocation.state as { paymentStatus?: string } | null)?.paymentStatus;
  const isPayable = Boolean(
    user &&
    booking &&
    booking.guestId === user.uid &&
    !booking.razorpayPaymentId &&
    booking.paymentStatus !== "paid" &&
    !holdExpired &&
    (booking.status === "owner_accepted" ||
      booking.status === "payment_pending" ||
      (booking.status === "payment_processing" && navPaymentState !== "payment_processing")),
  );

  async function handlePayNow() {
    if (!booking || payingNow) return;
    setPayingNow(true);
    try {
      await loadRazorpay();
      const order = await resumeBookingPayment(booking.id);
      if (!order.orderId || !order.amount || !order.keyId) {
        throw new Error("Payment order could not be prepared.");
      }
      const res = await openRazorpayCheckout(
        {
          bookingId: order.bookingId,
          orderId: order.orderId,
          amount: order.amount,
          currency: order.currency ?? "INR",
          keyId: order.keyId,
        },
        {
          fullName: booking.guestDetails?.fullName || user?.displayName || "Guest",
          email: booking.guestDetails?.email || user?.email || "",
          phone: booking.guestDetails?.phone || "",
        },
      );
      if (res.verified || res.status === "confirmed") {
        toast.success("Payment verified and booking confirmed!");
        setBooking((prev) =>
          prev ? { ...prev, status: "confirmed", paymentStatus: "paid" } : null,
        );
      } else {
        toast.info("Payment submitted — confirming your booking shortly.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not complete payment.";
      toast.error(msg);
    } finally {
      setPayingNow(false);
    }
  }

  return (
    <section
      className={
        isNativePlatform()
          ? "pb-6"
          : "booking-confirmation booking-document mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-8"
      }
    >
      {isNativePlatform() ? (
        <Suspense fallback={<LoadingSkeleton />}>
          <MobileBookingPass
            bookingId={booking.id}
            bookingReference={booking.bookingReference}
            status={booking.status}
            paymentStatusLabel={paymentLabel(booking.paymentStatus)}
            checkInCode={checkInCode ?? undefined}
            propertyName={propertyName}
            propertySlug={property?.slug}
            propertyImage={property?.images?.[0]}
            location={location}
            propertyPhone={propertyPhone}
            propertyEmail={propertyEmail}
            checkInDateLabel={formatLongDate(booking.checkIn)}
            checkOutDateLabel={formatLongDate(booking.checkOut)}
            checkInTime={checkInTime}
            checkOutTime={checkOutTime}
            nights={nights}
            guestSummary={guestSummary}
            guestFullName={booking.guestDetails?.fullName}
            unitRows={unitRows}
            quoteRows={quoteRows}
            totalBeforeDiscount={totalBeforeDiscount}
            discountAmount={discountAmount}
            totalAmount={booking.totalAmount}
            cancellationDescription={cancellation.description}
            cancellationCosts={cancellation.costs}
            isInvoiceAvailable={isInvoiceAvailable}
            hasReviewed={hasReviewed}
            canReview={isReviewEligible}
            checkedIn={booking.checkedIn}
            estimatedArrivalTime={booking.estimatedArrivalTime}
            specialRequests={booking.specialRequests}
            bookingMode={booking.bookingMode}
            canPayNow={isPayable}
            payingNow={payingNow}
            onPayNow={() => void handlePayNow()}
            onOpenChat={() => setChatOpen(true)}
            onShare={handlePrint}
            onOpenCancel={() => setCancelModalOpen(true)}
            onOpenReview={() => setReviewModalOpen(true)}
          />
        </Suspense>
      ) : (
        <>
          {/* Top Action Bar: Back Link + Download & Print buttons */}
          <div className="booking-print-hide mb-4 flex flex-wrap items-center justify-between gap-3">
            <Link
              to={bookingsListPath}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-navy)] hover:text-[#243d64] hover:underline"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span>All bookings</span>
            </Link>
            <div className="flex items-center gap-2">
              {/* <button
            type="button"
            onClick={() => setChatOpen(true)}
            className="focus-ring inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs sm:text-sm font-bold text-blue-900 shadow-2xs hover:bg-blue-100 transition active:scale-98 cursor-pointer"
            title={isHostPortal ? "Chat with guest" : "Chat with property host"}
          >
            <MessageSquare className="size-4 text-blue-700" aria-hidden="true" />
            <span>{isHostPortal ? "Message Guest" : "Message Host"}</span>
          </button> */}
              {isInvoiceAvailable ? (
                <Link
                  to={`/booking-invoice?bookingId=${booking.id}`}
                  className="focus-ring inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition active:scale-98 cursor-pointer"
                  title="View and print official GST tax invoice"
                >
                  <Receipt className="size-4 text-slate-500" aria-hidden="true" />
                  <span>Tax Invoice</span>
                </Link>
              ) : null}
              <button
                type="button"
                onClick={handlePrint}
                className="focus-ring inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition active:scale-98 cursor-pointer"
                title="Print booking document"
              >
                <Printer className="size-4 text-slate-500" aria-hidden="true" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="focus-ring inline-flex items-center gap-2 rounded-xl bg-[var(--color-navy)] px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-[#243d64] transition active:scale-98 cursor-pointer"
                title="Save as PDF"
              >
                <Download className="size-4" aria-hidden="true" />
                <span>Download PDF</span>
              </button>
              {booking.status === "confirmed" ? (
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(true)}
                  className="focus-ring inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-rose-700 shadow-2xs hover:bg-rose-100 transition active:scale-98 cursor-pointer"
                  title="Cancel your reservation with transparent refund preview"
                >
                  <span>Cancel</span>
                </button>
              ) : null}
            </div>
          </div>
          <article className="booking-document-card">
            <header className="booking-document-header">
              <div className="booking-document-brand">StayCo</div>
              <div className="text-right">
                <h1 aria-label="Booking Confirmation">
                  {booking.status === "confirmed"
                    ? "Booking Confirmation"
                    : booking.status === "refund_pending"
                      ? "Refund Pending"
                      : booking.status === "refunded"
                        ? "Booking Refunded"
                        : booking.status === "payment_processing"
                          ? "Verifying Payment..."
                          : booking.status === "payment_failed"
                            ? "Payment Failed"
                            : booking.status === "cancelled"
                              ? "Booking Cancelled"
                              : "Booking Details"}
                </h1>
                <p>
                  CONFIRMATION NUMBER: <strong>{booking.bookingReference || booking.id}</strong>
                </p>
                {checkInCode && booking.status === "confirmed" ? (
                  <p>
                    CHECK-IN CODE: <strong>{checkInCode}</strong>
                  </p>
                ) : null}
              </div>
            </header>
            {booking.status === "refund_pending" && (
              <div className="mx-4 my-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 sm:mx-8">
                <p className="text-base font-semibold">Payment received – Room hold expired</p>
                <p className="mt-1 text-sm text-amber-800">
                  Your payment of {formatINR(booking.totalAmount)} was processed, but the
                  reservation hold window expired before completion. A full refund has been
                  automatically initiated to your original payment method. Depending on your bank,
                  it may take 5–7 business days to reflect.
                </p>
              </div>
            )}
            {booking.status === "refunded" && (
              <div className="mx-4 my-3 rounded-xl border border-slate-300 bg-slate-100 p-4 text-slate-800 sm:mx-8">
                <p className="text-base font-semibold">Booking Refunded</p>
                <p className="mt-1 text-sm text-slate-700">
                  A refund of {formatINR(booking.totalAmount)} has been processed to your original
                  payment method.
                </p>
              </div>
            )}
            {isPayable && (
              <div className="mx-4 my-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 sm:mx-8">
                <div>
                  <p className="text-base font-bold">Complete your payment to confirm this stay</p>
                  <p className="mt-0.5 text-sm text-amber-800">
                    Your reservation hold is active. Complete {formatINR(booking.totalAmount)} now
                    via Razorpay.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={payingNow}
                  onClick={() => void handlePayNow()}
                  className="rounded-xl bg-[#1b2e4b] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#243d64] disabled:opacity-60 cursor-pointer"
                >
                  {payingNow ? "Opening payment..." : `Pay ${formatINR(booking.totalAmount)} now`}
                </button>
              </div>
            )}
            {booking.status === "payment_processing" && !isPayable && (
              <div className="mx-4 my-3 rounded-xl border border-blue-300 bg-blue-50 p-4 text-blue-900 sm:mx-8">
                <p className="text-base font-semibold">Verifying your payment with bank...</p>
                <p className="mt-1 text-sm text-blue-800">
                  We have received your payment submission and are finalizing verification. This
                  page will update automatically once confirmed.
                </p>
              </div>
            )}
            {booking.status === "payment_failed" && (
              <div className="mx-4 my-3 rounded-xl border border-red-300 bg-red-50 p-4 text-red-900 sm:mx-8">
                <p className="text-base font-semibold">Payment Unsuccessful</p>
                <p className="mt-1 text-sm text-red-800">
                  Your payment could not be processed. If any amount was debited, your bank will
                  automatically reverse it within 3–5 working days. You can try booking again.
                </p>
              </div>
            )}
            <section className="booking-document-property">
              <div className="booking-document-property-info">
                {property?.images?.[0] ? (
                  <img src={property.images[0]} alt="" />
                ) : (
                  <div className="booking-document-image-placeholder" />
                )}
                <div>
                  <h2>{propertyName}</h2>
                  <p>
                    <strong>Address:</strong> {location || "Address available after reservation"}
                  </p>
                  {propertyPhone ? (
                    <p>
                      <strong>Phone:</strong>{" "}
                      <a href={`tel:${propertyPhone}`} className="hover:underline">
                        {propertyPhone}
                      </a>
                    </p>
                  ) : propertyEmail ? (
                    <p>
                      <strong>Support email:</strong>{" "}
                      <a href={`mailto:${propertyEmail}`} className="hover:underline">
                        {propertyEmail}
                      </a>
                    </p>
                  ) : (
                    <p>
                      <strong>Support:</strong>{" "}
                      <Link to="/contact" className="text-[var(--color-navy)] underline">
                        Contact StayCo Support
                      </Link>
                    </p>
                  )}
                  {property?.latitude !== undefined && property.longitude !== undefined ? (
                    <p>
                      <strong>GPS Coordinates:</strong> N {property.latitude}, E{" "}
                      {property.longitude}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="booking-document-date-grid">
                <div>
                  <span>CHECK-IN</span>
                  <strong>{formatShortDay(booking.checkIn)}</strong>
                  <b>{formatLongDate(booking.checkIn).split(",")[0]}</b>
                  <em>from {checkInTime}</em>
                </div>
                <div>
                  <span>CHECK-OUT</span>
                  <strong>{formatShortDay(booking.checkOut)}</strong>
                  <b>{formatLongDate(booking.checkOut).split(",")[0]}</b>
                  <em>until {checkOutTime}</em>
                </div>
                <div>
                  <span>UNITS / NIGHTS</span>
                  <strong>
                    {unitRows.reduce((sum, unit) => sum + unit.quantity, 0)} / {nights}
                  </strong>
                  <em>{nights === 1 ? "night" : "nights"}</em>
                </div>
              </div>
            </section>
            <section className="booking-document-section">
              <h2>PRICE</h2>
              <h3 className="booking-document-price-heading">Price details</h3>
              {quoteRows.map(([label, value]) => (
                <div className="booking-document-price-row" key={label}>
                  <span>{label}</span>
                  <strong>{formatINR(value)}</strong>
                </div>
              ))}
              <div className="booking-document-price-row booking-document-subtotal">
                <span>Total amount</span>
                <strong>{formatINR(totalBeforeDiscount)}</strong>
              </div>
              <div className="booking-document-price-row booking-document-discount">
                <span>Discount</span>
                <strong>−{formatINR(discountAmount)}</strong>
              </div>
              <div className="booking-document-total">
                <span>Final Price</span>
                <strong>{formatINR(booking.totalAmount)}</strong>
              </div>
              <p className="booking-document-emphasis">
                The final price shown is the amount you'll pay for the reservation.
              </p>
            </section>
            <section className="booking-document-section">
              <h2>Payment Info</h2>
              <p>
                Payment status: <strong>{paymentLabel(booking.paymentStatus)}</strong>.
              </p>
              <p>The property receives the reservation details after payment verification.</p>
            </section>
            <section className="booking-document-unit">
              {unitRows.map((unit, index) => (
                <div key={`${unit.unitId}-${index}`}>
                  <h2>{unit.name}</h2>
                  <p>
                    <strong>Guest name:</strong> {booking.guestDetails?.fullName || "Not available"}
                  </p>
                  <p>
                    <strong>Guest Count:</strong> {guestSummary}
                  </p>
                  {unitAmenities.length ? (
                    <p>
                      <strong>Unit amenities:</strong> {unitAmenities.join(" • ")}
                    </p>
                  ) : null}
                </div>
              ))}
            </section>
            <section className="booking-document-section">
              <h2>Additional Info</h2>
              <p>Please review the property rules and cancellation policy before arrival.</p>
              <p className="booking-document-cancellation">{cancellation.description}</p>
              <ul className="booking-document-cancellation-list">
                {cancellation.costs.map((item) => (
                  <li key={item.label}>
                    {item.label}: <strong>{formatINR(item.amount)}</strong>
                  </li>
                ))}
              </ul>
              {booking.status === "confirmed" ? (
                <div className="booking-print-hide mt-3">
                  <button
                    type="button"
                    onClick={() => setCancelModalOpen(true)}
                    className="text-xs font-semibold text-rose-600 hover:text-rose-800 underline cursor-pointer"
                  >
                    Need to cancel this booking? Check refund & cancel online &rarr;
                  </button>
                </div>
              ) : null}
            </section>
            <section className="booking-document-help">
              <h2>Need Help?</h2>
              <p>
                <strong>You can view, change or cancel your booking online.</strong>
              </p>
              <p>
                For questions about the property, contact{" "}
                {propertyEmail ? (
                  <a href={`mailto:${propertyEmail}`}>{propertyEmail}</a>
                ) : (
                  "the property using the phone number above"
                )}
                .
              </p>
              {property?.slug ? (
                isHostPortal && isMultiDomainRoutingEnabled() ? (
                  <a
                    className="booking-print-hide"
                    href={`${getConfiguredAppOrigins().guest}/properties/${property.slug}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View property details
                  </a>
                ) : (
                  <Link className="booking-print-hide" to={`/properties/${property.slug}`}>
                    View property details
                  </Link>
                )
              ) : null}
            </section>
            <footer className="booking-document-footer booking-print-hide print:hidden">
              This confirmation contains the important information about your booking. Keep it
              available when you arrive at the property.
            </footer>
          </article>

          {/* Guest Review Banner & Submission Trigger */}
          {isReviewEligible ? (
            <div className="booking-print-hide mt-5 rounded-2xl border border-amber-200/80 bg-gradient-to-r from-amber-50/70 to-orange-50/50 p-4 sm:p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-700 shadow-2xs">
                    <Star className="h-5 w-5 fill-amber-500 text-amber-500" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {hasReviewed
                        ? "Thank you for reviewing your stay!"
                        : "How was your experience?"}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {hasReviewed
                        ? "Your verified review helps other travelers and improves host hospitality."
                        : `Rate your stay at ${property?.name || property?.title || "this property"} to share your experience.`}
                    </p>
                  </div>
                </div>
                {!hasReviewed ? (
                  <button
                    type="button"
                    onClick={() => setReviewModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#243d64] transition active:scale-98 cursor-pointer"
                  >
                    <Star className="h-3.5 w-3.5 fill-current" />
                    <span>Write a Review</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                    <Check className="h-3.5 w-3.5" />
                    <span>Reviewed</span>
                  </span>
                )}
              </div>
            </div>
          ) : null}
        </>
      )}

      {reviewModalOpen && user ? (
        <Suspense fallback={null}>
          <ReviewSubmissionModal
            bookingId={bookingId}
            propertyId={booking.propertyId}
            propertyName={property?.name || property?.title || "StayCo Stay"}
            userId={user.uid}
            userName={booking.guestDetails?.fullName || user.displayName || "Valued Guest"}
            onClose={() => setReviewModalOpen(false)}
            onSuccess={() => setHasReviewed(true)}
          />
        </Suspense>
      ) : null}

      {chatOpen && user ? (
        <Suspense fallback={null}>
          <BookingChatDrawer
            bookingId={bookingId}
            bookingReference={booking.bookingReference}
            propertyId={booking.propertyId}
            propertyName={property?.name || property?.title || "StayCo Stay"}
            currentUserId={user.uid}
            currentUserName={
              isHostPortal
                ? user.displayName || "Host"
                : booking.guestDetails?.fullName || user.displayName || "Guest"
            }
            currentUserRole={isHostPortal ? "owner" : "guest"}
            recipientId={isHostPortal ? booking.guestId || "guest" : booking.ownerId || "host"}
            recipientName={
              isHostPortal ? booking.guestDetails?.fullName || "Guest" : property?.name || "Host"
            }
            propertyDetails={{
              checkInTime:
                property?.checkIn || booking.cancellationPolicySnapshot?.checkInTime || "12:00 PM",
              checkOutTime:
                property?.checkOut ||
                booking.cancellationPolicySnapshot?.checkOutTime ||
                "10:00 AM",
              location: property?.location || property?.city || "",
              address: property?.address || property?.location || "",
              amenities: property?.amenities || [],
              stayCheckIn: booking.checkIn,
              stayCheckOut: booking.checkOut,
            }}
            onClose={() => setChatOpen(false)}
          />
        </Suspense>
      ) : null}

      {cancelModalOpen && (
        <Suspense fallback={null}>
          <BookingCancellationModal
            bookingId={bookingId}
            bookingReference={booking.bookingReference}
            propertyName={property?.name || property?.title || "StayCo Stay"}
            checkIn={booking.checkIn}
            totalAmount={booking.totalAmount}
            cancellationPolicyDescription={cancellation.description}
            refundableAmount={getEstimatedRefundAmount(booking, booking.totalAmount)}
            onClose={() => setCancelModalOpen(false)}
            onCancelled={() => {
              setBooking((prev) => (prev ? { ...prev, status: "cancelled" } : null));
            }}
          />
        </Suspense>
      )}

      {!isNativePlatform() && booking.inventoryVersion === 2 ? (
        <div className="booking-print-hide mt-5">
          <UnitBookingActions bookingId={bookingId} status={booking.status} />
        </div>
      ) : null}
    </section>
  );

  /*
  return (
    <section className="booking-confirmation mx-auto max-w-5xl px-4 py-4 sm:py-8">
      <Link
        to="/account/bookings"
        className="booking-print-hide focus-ring inline-flex text-sm font-semibold text-[var(--color-navy)] hover:underline"
      >
        &larr; All bookings
      </Link>
      <div className="booking-confirmation-card mt-4 overflow-hidden rounded-3xl border border-[var(--color-border)] bg-white shadow-[0_12px_36px_rgba(27,48,81,0.07)]">
        <div className="booking-confirmation-hero bg-[var(--color-navy)] px-5 py-5 text-white sm:px-7 sm:py-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
                {status.label}
              </p>
              <h1 className="mt-2 font-display text-3xl sm:text-4xl">{propertyName}</h1>
              {location ? <p className="mt-2 text-sm text-white/70">{location}</p> : null}
            </div>
            <div
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${status.className}`}
            >
              {status.label}
            </div>
          </div>
          <p className="mt-3 text-right text-xs font-semibold uppercase tracking-[0.16em] text-white/80">
            Booking confirmation
          </p>
          <p className="mt-4 text-sm text-white/70">
            Booking reference:{" "}
            <span className="font-semibold text-white">
              {booking.bookingReference || booking.id}
            </span>
          </p>
        </div>

        <div className="grid border-b border-[var(--color-border)] lg:grid-cols-[1.15fr_0.85fr]">
          <div className="border-b border-[var(--color-border)] px-4 py-5 sm:px-6 lg:border-b-0 lg:border-r">
            <h2 className="text-xl font-semibold text-[var(--color-navy)]">Reservation details</h2>
            <dl className="mt-4 grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
            <ReservationRow
              label="Check-in"
              value={`${formatLongDate(booking.checkIn)} (from ${checkInTime})`}
            />
            <ReservationRow
              label="Check-out"
              value={`${formatLongDate(booking.checkOut)} (until ${checkOutTime})`}
            />
            <ReservationRow label="Your reservation" value={`${nights} night${nights === 1 ? "" : "s"}, ${unitSummary}`} />
            <ReservationRow label="You booked for" value={guestSummary} />
            <ReservationRow label="Location" value={location || "Location available after reservation"} />
            <ReservationRow label="Phone" value={propertyPhone || "Not available"} />
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--color-muted-text)]">Contact</dt>
              <dd className="mt-1 text-[var(--color-navy)]">
                {propertyEmail ? <a className="font-semibold underline" href={`mailto:${propertyEmail}`}>Email property</a> : "Contact details not available"}
              </dd>
            </div>
            {booking.estimatedArrivalTime && (
              <ReservationRow label="Estimated arrival" value={booking.estimatedArrivalTime} />
            )}
            {booking.specialRequests && (
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--color-amber)]">
                  Special requests
                </dt>
                <dd className="mt-1 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-700 italic border border-slate-200/60">
                  "{booking.specialRequests}"
                </dd>
              </div>
            )}
            </dl>
          </div>
          {booking.status === "confirmed" ? (
            <div className="mx-4 mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:mx-6 sm:mt-6">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-800">
                Check-in PIN
              </p>
              <p className="mt-2 text-sm text-amber-900">
                Give this PIN to your host on {formatDate(booking.checkIn)} to complete check-in.
              </p>
              {booking.checkedIn ? (
                <p className="mt-3 font-semibold text-emerald-800">Check-in completed</p>
              ) : checkInCode ? (
                <p className="mt-3 font-mono text-2xl font-bold tracking-[0.2em] text-[var(--color-navy)]">
                  Check-in PIN : {checkInCode}
                </p>
              ) : (
                <p className="mt-3 text-sm text-amber-800">
                  Your PIN is being prepared. Refresh this page shortly.
                </p>
              )}
            </div>
          ) : null}
          <aside className="m-4 rounded-2xl bg-[var(--color-surface)] p-4 sm:m-6">
            <h2 className="text-lg font-semibold text-[var(--color-navy)]">Price details</h2>
            {quoteRows.length ? (
              <dl className="mt-4 space-y-3 text-sm text-[var(--color-muted-text)]">
                {quoteRows.map(([label, value]) => (
                  <div className="flex items-center justify-between gap-4" key={label}>
                    <dt>{label}</dt>
                    <dd className="font-medium text-[var(--color-navy)]">{formatINR(value)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-4 text-sm leading-6 text-[var(--color-muted-text)]">
                Your final total is shown below.
              </p>
            )}
            <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border)] pt-4">
              <span className="font-semibold text-[var(--color-navy)]">Total</span>
              <span className="font-display text-2xl text-[var(--color-navy)]">
                {formatINR(booking.totalAmount)}
              </span>
            </div>
            {isInvoiceAvailable ? (
              <div className="booking-print-hide mt-4 space-y-2">
                <Link
                  to={`/booking-invoice?bookingId=${booking.id}`}
                  className="focus-ring flex w-full items-center justify-center gap-2 rounded-xl border border-[#1b2e4b] bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#1b2e4b] hover:bg-slate-50 transition"
                >
                  <Receipt className="size-4" />
                  <span>View Official Tax Invoice</span>
                </Link>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="focus-ring flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-navy)] px-4 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[#29466f] transition"
                >
                  <Download className="size-4" />
                  <span>Download confirmation summary</span>
                </button>
              </div>
            ) : (
              <p className="mt-6 rounded-xl border border-[var(--color-border)] bg-white p-4 text-xs leading-5 text-[var(--color-muted-text)]">
                Your booking status updates here automatically after an owner decision or verified
                payment.
              </p>
            )}
          </aside>
        </div>

        <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <div className="pt-0">
              <h2 className="text-lg font-semibold text-[var(--color-navy)]">Guest contact</h2>
              <dl className="mt-4 grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
                <ReservationRow label="Guest name" value={booking.guestDetails?.fullName || "Not available"} />
                <ReservationRow label="Email" value={booking.guestDetails?.email || user.email || "Not available"} />
                <ReservationRow label="Mobile" value={booking.guestDetails?.phone || "Not available"} />
                <ReservationRow label="Payment" value={paymentLabel(booking.paymentStatus)} />
              </dl>
            </div>

            <div className="mt-5 border-t border-[var(--color-border)] pt-4">
              <h2 className="text-lg font-semibold text-[var(--color-navy)]">Unit details</h2>
              <div className="mt-3 overflow-x-auto rounded-xl border border-[var(--color-border)]">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="bg-[var(--color-surface)] text-[var(--color-muted-text)]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Unit</th>
                      <th className="px-3 py-2 font-semibold">Unit ID</th>
                      <th className="px-3 py-2 font-semibold">Unit type</th>
                      <th className="px-3 py-2 text-right font-semibold">Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {unitRows.map((unit, index) => (
                      <tr key={`${unit.unitId}-${index}`}>
                        <td className="px-3 py-2 font-medium text-[var(--color-navy)]">{unit.name}</td>
                        <td className="px-3 py-2 text-[var(--color-muted-text)]">{unit.unitId}</td>
                        <td className="px-3 py-2 text-[var(--color-muted-text)]">{unit.unitTypeId}</td>
                        <td className="px-3 py-2 text-right text-[var(--color-navy)]">{unit.quantity}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-5 border-t border-[var(--color-border)] pt-4">
              <h2 className="text-lg font-semibold text-[var(--color-navy)]">Cancellation policy</h2>
              <p className="mt-2 text-sm leading-6 text-[var(--color-muted-text)]">{cancellation.description}</p>
              <h3 className="mt-4 text-sm font-semibold text-[var(--color-navy)]">Cancellation cost</h3>
              <ul className="mt-2 space-y-1 text-sm text-[var(--color-muted-text)]">
                {cancellation.costs.map((item) => <li key={item.label} className="flex justify-between gap-4"><span>• {item.label}</span><strong className="text-[var(--color-navy)]">{formatINR(item.amount)}</strong></li>)}
              </ul>
              <p className="mt-3 text-xs text-[var(--color-muted-text)]">Cancellation deadlines are in the property's local time.</p>
            </div>

            {property?.slug ? (
              <Link
                to={`/properties/${property.slug}`}
                className="booking-print-hide focus-ring mt-5 inline-flex rounded-xl border border-[var(--color-border-strong)] px-4 py-2.5 text-sm font-semibold text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
              >
                View property
              </Link>
            ) : null}
          </div>

        </div>
        <div className="grid gap-4 border-t border-[var(--color-border)] px-4 py-5 sm:grid-cols-2 sm:px-6">
          <section>
            <h2 className="text-base font-semibold text-[var(--color-navy)]">Payment info</h2>
            <p className="mt-1 text-sm text-[var(--color-muted-text)]">
              Payment status: <strong className="text-[var(--color-navy)]">{paymentLabel(booking.paymentStatus)}</strong>
            </p>
            <p className="mt-1 text-sm text-[var(--color-muted-text)]">The total shown is the amount for this reservation.</p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-[var(--color-navy)]">Additional info</h2>
            <p className="mt-1 text-sm text-[var(--color-muted-text)]">Booking type: {booking.bookingMode === "instant" ? "Instant booking" : "Request to book"}.</p>
            <p className="mt-1 text-sm text-[var(--color-muted-text)]">Please review the property rules and cancellation policy before arrival.</p>
          </section>
        </div>
        <div className="border-t border-[var(--color-border)] px-4 py-5 text-sm text-[var(--color-muted-text)] sm:px-6">
          <h2 className="font-semibold text-[var(--color-navy)]">Need help?</h2>
          <p className="mt-1">For questions about this reservation, contact the property using the email or phone shown above.</p>
        </div>
      </div>
      {booking.inventoryVersion === 2 && (
        <div className="booking-print-hide mt-5">
          <UnitBookingActions bookingId={bookingId} status={booking.status} />
        </div>
      )}
    </section>
  );
  */
}

function ReservationRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--color-amber)]">
        {label}
      </dt>
      <dd className="mt-1 break-words text-[var(--color-navy)]">{value}</dd>
    </div>
  );
}

function nightsBetween(checkIn: string, checkOut: string) {
  const start = new Date(`${checkIn}T00:00:00Z`).getTime();
  const end = new Date(`${checkOut}T00:00:00Z`).getTime();
  return Math.max(1, Math.round((end - start) / 86_400_000));
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(
        date,
      );
}

function formatLongDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }).format(date);
}

function formatShortDay(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(date);
}

function extractTime(value?: string) {
  if (!value) return undefined;
  const match = value.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (!match) return undefined;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? "00");
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function formatTime(value: string) {
  const [hourValue, minute] = value.split(":").map(Number);
  if (!Number.isFinite(hourValue) || !Number.isFinite(minute)) return value;
  const suffix = hourValue >= 12 ? "PM" : "AM";
  const hour = hourValue % 12 || 12;
  return `${hour}:${String(minute).padStart(2, "0")} ${suffix}`;
}

function formatGuestSummary(booking: BookingView) {
  const raw = typeof booking.guestCount === "object" ? booking.guestCount : undefined;
  const adults =
    raw?.adults ??
    booking.adults ??
    (typeof booking.guestCount === "number" ? booking.guestCount : 0);
  const children = raw?.children ?? booking.children ?? 0;
  const infants = raw?.infants ?? booking.infants ?? 0;
  const childAges = raw?.childAges ?? booking.childAges ?? [];
  const parts = [`${adults} adult${adults === 1 ? "" : "s"}`];
  if (children) {
    const ages = childAges.length ? ` (${childAges.join(" and ")} years old)` : "";
    parts.push(`${children} child${children === 1 ? "" : "ren"}${ages}`);
  }
  if (infants) parts.push(`${infants} infant${infants === 1 ? "" : "s"}`);
  return parts.join(", ");
}

function getCancellationDetails(booking: BookingView, total: number) {
  const tiers = [...(booking.cancellationPolicySnapshot?.tiers ?? [])].sort(
    (left, right) => right.hoursBeforeCheckIn - left.hoursBeforeCheckIn,
  );
  const freeTier = tiers.find((tier) => tier.refundPercent === 100);
  const arrival = new Date(
    `${booking.checkIn}T${booking.cancellationPolicySnapshot?.checkInTime || "14:00"}:00+05:30`,
  );
  const freeUntil = freeTier
    ? new Date(arrival.getTime() - freeTier.hoursBeforeCheckIn * 60 * 60 * 1000)
    : null;
  const description = freeUntil
    ? `You can cancel for free until ${formatDeadline(freeUntil)}. After that, the applicable cancellation charge will be deducted from the refund. If you don't show up, the no-show fee will be the same as the cancellation fee.`
    : "Cancellation terms are determined by the property's policy. If you don't show up, the no-show fee will be the same as the cancellation fee.";
  const costs = freeUntil
    ? [
        { label: `until ${formatDeadline(freeUntil)}`, amount: 0 },
        ...tiers
          .filter((tier) => tier.refundPercent < 100)
          .map((tier) => ({
            label: `from ${formatDeadline(new Date(arrival.getTime() - tier.hoursBeforeCheckIn * 60 * 60 * 1000))}`,
            amount: Math.round((total * (100 - tier.refundPercent)) / 100),
          })),
      ]
    : [{ label: "according to the property's cancellation policy", amount: total }];
  return { description, costs };
}

function getEstimatedRefundAmount(booking: BookingView, total: number): number {
  const tiers = [...(booking.cancellationPolicySnapshot?.tiers ?? [])].sort(
    (left, right) => right.hoursBeforeCheckIn - left.hoursBeforeCheckIn,
  );
  if (!tiers.length) return total;
  const arrival = new Date(
    `${booking.checkIn}T${booking.cancellationPolicySnapshot?.checkInTime || "14:00"}:00+05:30`,
  ).getTime();
  const now = Date.now();
  const hoursRemaining = (arrival - now) / (1000 * 60 * 60);

  for (const tier of tiers) {
    if (hoursRemaining >= tier.hoursBeforeCheckIn) {
      return Math.round((total * tier.refundPercent) / 100);
    }
  }
  return 0;
}

function formatDeadline(value: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
}

function paymentLabel(status?: string) {
  return (
    (
      {
        pending: "Payment pending",
        processing: "Payment processing",
        paid: "Paid",
        failed: "Payment failed",
        refund_pending: "Refund pending",
        refunded: "Refunded",
      } as Record<string, string>
    )[status ?? ""] ?? "Not available"
  );
}

function bookingStatus(status: string) {
  const labels: Record<string, { label: string; className: string }> = {
    requested: { label: "Request sent", className: "border-amber-300 bg-amber-50 text-amber-900" },
    owner_accepted: {
      label: "Accepted - payment needed",
      className: "border-amber-300 bg-amber-50 text-amber-900",
    },
    payment_pending: {
      label: "Payment pending",
      className: "border-amber-300 bg-amber-50 text-amber-900",
    },
    payment_processing: {
      label: "Payment processing",
      className: "border-blue-300 bg-blue-50 text-blue-900",
    },
    confirmed: {
      label: "Confirmed",
      className: "border-emerald-300 bg-emerald-50 text-emerald-900",
    },
    refund_pending: {
      label: "Refund pending",
      className: "border-amber-300 bg-amber-50 text-amber-900",
    },
    refunded: {
      label: "Refunded",
      className: "border-slate-300 bg-slate-50 text-slate-700",
    },
    payment_failed: {
      label: "Payment failed",
      className: "border-red-300 bg-red-50 text-red-900",
    },
    cancelled: {
      label: "Cancelled",
      className: "border-red-300 bg-red-50 text-red-900",
    },
    owner_rejected: {
      label: "Request declined",
      className: "border-red-300 bg-red-50 text-red-900",
    },
    expired: { label: "Booking expired", className: "border-slate-300 bg-slate-50 text-slate-700" },
  };
  return (
    labels[status] ?? {
      label: status.replace(/_/g, " "),
      className: "border-white/25 bg-white/10 text-white",
    }
  );
}
