import { ErrorState } from "@/components/ErrorState";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { SmartImage } from "@/components/SmartImage";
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
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Headphones,
  Info,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Printer,
  Receipt,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { publicPropertyRepository } from "@/services/propertyService";
import { getPublicSiteOrigin, isNativePlatform, printOrShareSummary } from "@/platform";
import {
  loadRazorpay,
  openRazorpayCheckout,
  resumeBookingPayment,
} from "@/services/bookingService";
import {
  individualCommand,
  type AuthoritativeBookingDetailsResponse,
} from "@/services/individualBookingService";
import { toast } from "sonner";
import { canonicalAddOnTitle } from "../../functions/src/domain/addOns";

const BookingCancellationModal = lazy(() =>
  import("@/components/BookingCancellationModal").then((m) => ({
    default: m.BookingCancellationModal,
  })),
);
const MobileBookingPass = lazy(() => import("@/mobile/MobileBookingPass"));

type TimestampLike =
  | string
  | Date
  | { toDate?: () => Date; toMillis?: () => number; seconds?: number }
  | null;

type BookingQuote = {
  nights?: number;
  accommodation?: number;
  cleaningFee?: number;
  extraGuestFee?: number;
  serviceFee?: number;
  taxPercent?: number;
  taxes?: number;
  discount?: number;
};

type CancellationPolicySnapshot = {
  name?: string;
  description?: string;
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
  checkOutTime?: string;
  createdAt?: TimestampLike;
  confirmedAt?: TimestampLike;
  cancelledAt?: TimestampLike;
  cancelledBy?: string;
  cancellationReason?: string;
  checkedIn?: boolean;
  checkedInAt?: TimestampLike;
  checkedOut?: boolean;
  checkedOutAt?: TimestampLike;
  completedAt?: TimestampLike;
  guestCount:
  | number
  | { adults?: number; children?: number; infants?: number; childAges?: number[] };
  adults?: number;
  children?: number;
  infants?: number;
  childAges?: number[];
  guestBreakdown?: { adults?: number; children?: number; infants?: number };
  totalAmount: number;
  currency: string;
  bookingMode: string;
  bookingSource?: string;
  propertyId: string;
  propertyName?: string;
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
  guestDetails?: {
    fullName?: string;
    email?: string;
    phone?: string;
    billingAddress?: string;
  };
  specialRequests?: string;
  estimatedArrivalTime?: string;
  transportDetails?: {
    mode?: string;
    notes?: string;
    arrivalNotes?: string;
  };
  selectedAddOns?: Array<{ id: string; title: string; quantity: number; amount: number }>;
  addOnsTotal?: number;
  couponCode?: string;
  quote?:
  | (BookingQuote & {
    addOnsTotal?: number;
    selectedAddOns?: Array<{ id: string; title: string; quantity: number; amount: number }>;
  })
  | Array<
    BookingQuote & {
      addOnsTotal?: number;
      selectedAddOns?: Array<{ id: string; title: string; quantity: number; amount: number }>;
    }
  >;
  cancellationPolicySnapshot?: CancellationPolicySnapshot;
  cancellationFee?: number;
  refundAmount?: number;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  invoiceNumber?: string;
  invoiceIssuedAt?: TimestampLike;
  holdExpiresAt?: TimestampLike;
  propertyPhone?: string;
  hostPhone?: string;
  ownerPhone?: string;
  propertyEmail?: string;
  hostEmail?: string;
};

type BookingProperty = {
  title?: string;
  name?: string;
  propertyType?: string;
  type?: string;
  category?: string;
  city?: string;
  state?: string;
  postcode?: string;
  postalCode?: string;
  country?: string;
  location?: string;
  address?: string;
  addressDetails?: {
    line1?: string;
    line2?: string;
    street?: string;
    city?: string;
    state?: string;
    postcode?: string;
    country?: string;
  };
  publicLocation?: string;
  checkIn?: string;
  checkOut?: string;
  checkInInstructions?: string;
  checkOutInstructions?: string;
  houseRules?: string[] | string;
  contactPhone?: string;
  phone?: string;
  hostPhone?: string;
  mobile?: string;
  mobileNumber?: string;
  ownerPhone?: string;
  phoneNumber?: string;
  whatsappNumber?: string;
  whatsapp?: string;
  telephone?: string;
  contactEmail?: string;
  email?: string;
  hostEmail?: string;
  contact?: { phone?: string; email?: string };
  owner?: { phone?: string; mobileNumber?: string; email?: string };
  host?: { phone?: string; mobile?: string; mobileNumber?: string; email?: string };
  images?: string[];
  amenities?: string[];
  guests?: number;
  latitude?: number;
  longitude?: number;
  googleMapsLink?: string;
  slug?: string;
  cancellationPolicy?: string;
};

type PaymentRecord = {
  status?: string;
  method?: string;
  provider?: string;
  amount?: number;
  amountRupees?: number;
  currency?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  refundId?: string;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
};

type RefundRecord = {
  status?: string;
  amountPaise?: number;
  refundId?: string;
  providerStatus?: string;
  requiresReconciliation?: boolean;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
};

type TimelineEvent = {
  id: string;
  type: string;
  label: string;
  timestamp: string;
  actorRole?: string;
};

const PROPERTY_TIMEZONE = "Asia/Kolkata";

export function BookingDetailsPage() {
  const { bookingId = "" } = useParams();
  const pageLocation = useLocation();
  const { user, isLoading: authLoading } = useAuth();
  const isHostPortal = getCurrentAppKey() === "host";
  const bookingsListPath = isHostPortal ? "/host/bookings" : "/account/bookings";

  const [booking, setBooking] = useState<BookingView | null | undefined>(undefined);
  const [clientProperty, setClientProperty] = useState<BookingProperty | null>(null);
  const [authoritativeProperty, setAuthoritativeProperty] = useState<BookingProperty | null>(null);
  const mergedProperty: BookingProperty | null =
    clientProperty || authoritativeProperty
      ? {
        ...(clientProperty ?? {}),
        ...(authoritativeProperty ?? {}),
        host: {
          ...(clientProperty?.host ?? {}),
          ...(authoritativeProperty?.host ?? {}),
        },
      }
      : null;
  const property: BookingProperty | null = mergedProperty
    ? {
      ...mergedProperty,
      images: normalizePropertyImages(authoritativeProperty?.images, clientProperty?.images),
      latitude: toFiniteNumber(mergedProperty.latitude),
      longitude: toFiniteNumber(mergedProperty.longitude),
    }
    : null;
  const [paymentRecord, setPaymentRecord] = useState<PaymentRecord | null>(null);
  const [refundRecord, setRefundRecord] = useState<RefundRecord | null>(null);
  const [backendEvents, setBackendEvents] = useState<TimelineEvent[]>([]);
  const [backendContact, setBackendContact] = useState<{
    propertyPhone?: string;
    propertyEmail?: string;
  } | null>(null);
  const [serverCancelPreview, setServerCancelPreview] = useState<{
    status: string;
    refundAmountRupees: number;
  } | null>(null);
  const [checkInCode, setCheckInCode] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [payingNow, setPayingNow] = useState(false);

  // Subscribe to Firestore booking document for real-time updates (offline / cache-first ready)
  useEffect(() => {
    if (!firestore || !bookingId || authLoading || !user?.uid) return;
    setBooking(undefined);
    setLoadError(null);

    getDocFromCache(doc(firestore, "bookings", bookingId))
      .then((snapshot) => {
        if (snapshot.exists()) {
          setBooking({ id: snapshot.id, ...snapshot.data() } as BookingView);
        }
      })
      .catch(() => {
        // Cache miss expected on cold loads.
      });

    return onSnapshot(
      doc(firestore, "bookings", bookingId),
      (snapshot) => {
        setLoadError(null);
        setBooking(
          snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as BookingView) : null,
        );
      },
      (err) => {
        // Do not overwrite booking if authoritative backend call succeeds below.
        setLoadError(err?.message || "Unable to sync reservation details.");
        setBooking((prev) => (prev === undefined ? null : prev));
      },
    );
  }, [bookingId, authLoading, user?.uid, reloadNonce]);

  // Hydrate property directly as progressive enhancement while backend details load
  useEffect(() => {
    if (!booking?.propertyId) return;
    let cancelled = false;
    const loadProperty = async () => {
      const [publicRes, rawSnapRes] = await Promise.allSettled([
        publicPropertyRepository.getBySlug(booking.propertyId),
        firestore
          ? getDoc(doc(firestore, "properties", booking.propertyId))
          : Promise.resolve(null),
      ]);
      if (cancelled) return;
      const publicProp =
        publicRes.status === "fulfilled" && publicRes.value
          ? (publicRes.value as unknown as BookingProperty)
          : null;
      const rawSnap = rawSnapRes.status === "fulfilled" ? rawSnapRes.value : null;
      const rawProp = rawSnap && rawSnap.exists() ? (rawSnap.data() as BookingProperty) : null;
      if (!publicProp && !rawProp) return;

      const parsedLat = Number(rawProp?.latitude);
      const parsedLng = Number(rawProp?.longitude);
      setClientProperty((prev) => ({
        ...(prev ?? {}),
        ...(rawProp ?? {}),
        ...(publicProp ?? {}),
        title: publicProp?.title || rawProp?.title || rawProp?.name || prev?.title,
        name: rawProp?.name || publicProp?.name || publicProp?.title || prev?.name,
        images: publicProp?.images?.length ? publicProp.images : rawProp?.images || prev?.images,
        latitude:
          typeof publicProp?.latitude === "number" && Number.isFinite(publicProp.latitude)
            ? publicProp.latitude
            : Number.isFinite(parsedLat) &&
              rawProp?.latitude !== null &&
              rawProp?.latitude !== undefined
              ? parsedLat
              : prev?.latitude,
        longitude:
          typeof publicProp?.longitude === "number" && Number.isFinite(publicProp.longitude)
            ? publicProp.longitude
            : Number.isFinite(parsedLng) &&
              rawProp?.longitude !== null &&
              rawProp?.longitude !== undefined
              ? parsedLng
              : prev?.longitude,
        contactPhone: rawProp?.contactPhone || publicProp?.contactPhone || prev?.contactPhone,
        phone: rawProp?.phone || publicProp?.phone || prev?.phone,
        hostPhone: rawProp?.hostPhone || publicProp?.hostPhone || prev?.hostPhone,
        mobile: rawProp?.mobile || publicProp?.mobile || prev?.mobile,
        mobileNumber: rawProp?.mobileNumber || publicProp?.mobileNumber || prev?.mobileNumber,
        ownerPhone: rawProp?.ownerPhone || publicProp?.ownerPhone || prev?.ownerPhone,
        phoneNumber: rawProp?.phoneNumber || publicProp?.phoneNumber || prev?.phoneNumber,
        whatsappNumber:
          rawProp?.whatsappNumber || publicProp?.whatsappNumber || prev?.whatsappNumber,
        contactEmail: rawProp?.contactEmail || publicProp?.contactEmail || prev?.contactEmail,
        email: rawProp?.email || publicProp?.email || prev?.email,
        hostEmail: rawProp?.hostEmail || publicProp?.hostEmail || prev?.hostEmail,
        host: {
          ...(prev?.host ?? {}),
          ...(rawProp?.host ?? {}),
          ...(publicProp?.host ?? {}),
          phone: rawProp?.host?.phone || publicProp?.host?.phone || prev?.host?.phone,
          email: rawProp?.host?.email || publicProp?.host?.email || prev?.host?.email,
        },
      }));
    };
    void loadProperty();
    return () => {
      cancelled = true;
    };
  }, [booking?.propertyId]);

  // Securely fetch check-in PIN solely for authorized guest when booking is confirmed
  useEffect(() => {
    if (!firestore || !bookingId || booking?.status !== "confirmed") {
      setCheckInCode(null);
      return;
    }
    if (booking?.guestId && user?.uid && booking.guestId !== user.uid) return;
    getDocFromCache(doc(firestore, "bookingCheckInCodes", bookingId))
      .then((snapshot) => {
        if (snapshot.exists()) {
          setCheckInCode(String(snapshot.data().code ?? ""));
        }
      })
      .catch(() => { });

    void getDoc(doc(firestore, "bookingCheckInCodes", bookingId))
      .then((snapshot) => {
        setCheckInCode(snapshot.exists() ? String(snapshot.data().code ?? "") : null);
      })
      .catch(() => setCheckInCode(null));
  }, [bookingId, booking?.status, booking?.guestId, user?.uid]);

  // Load authoritative booking details (payment, refund, contact, timeline) from backend
  useEffect(() => {
    if (!bookingId || authLoading || !user?.uid) return;
    let cancelled = false;

    const loadAuthoritative = async () => {
      try {
        const res = await individualCommand<
          AuthoritativeBookingDetailsResponse & {
            propertyPhone?: string;
            propertyEmail?: string;
          }
        >("getBookingDetails", { bookingId });

        if (cancelled || !res) return;

        // Compatibility with test mocks or fallback responses returning { propertyPhone, propertyEmail }
        if ("booking" in res && res.booking) {
          const authBooking = res.booking as BookingView;
          setBooking((prev) => ({
            ...(prev ?? {}),
            ...authBooking,
            // Preserve Firestore Timestamp holdExpiresAt if live listener already hydrated it
            holdExpiresAt: prev?.holdExpiresAt ?? authBooking.holdExpiresAt,
          }));
          if (res.property) {
            setAuthoritativeProperty(res.property as BookingProperty);
          }
          if (res.contact) setBackendContact(res.contact);
          if (res.payment) setPaymentRecord(res.payment as PaymentRecord);
          if (res.refund) setRefundRecord(res.refund as RefundRecord);
          if (Array.isArray(res.events)) setBackendEvents(res.events);
          setLoadError(null);
          return;
        }

        if (res.propertyPhone || res.propertyEmail) {
          setBackendContact({
            propertyPhone: res.propertyPhone,
            propertyEmail: res.propertyEmail,
          });
        }
      } catch {
        // Fallback for environments where getBookingDetails is not deployed yet.
        // Always use route bookingId directly so fallback works even before snapshot resolves.
        if (!bookingId) return;
        try {
          const contact = await individualCommand<{
            propertyPhone?: string;
            propertyEmail?: string;
          }>("bookingContact", { bookingId });
          if (!cancelled && contact) setBackendContact(contact);
        } catch {
          // Silently handled when offline or unconfigured.
        }
      }
    };

    void loadAuthoritative();
    return () => {
      cancelled = true;
    };
  }, [bookingId, authLoading, user?.uid, reloadNonce]);

  // Fetch authoritative server cancellation refund quote when booking is eligible
  useEffect(() => {
    if (!booking?.id || !user?.uid || booking.status !== "confirmed") {
      setServerCancelPreview(null);
      return;
    }
    let cancelled = false;
    void individualCommand<{ status?: string; refundAmount?: number }>("cancelPreview", {
      bookingId: booking.id,
    })
      .then((res) => {
        if (cancelled || !res || typeof res.refundAmount !== "number") return;
        setServerCancelPreview({
          status: typeof res.status === "string" ? res.status : "confirmed",
          refundAmountRupees: Math.round(res.refundAmount / 100),
        });
      })
      .catch(() => {
        // Estimate via snapshot tiers remains active when server preview unavailable.
      });
    return () => {
      cancelled = true;
    };
  }, [booking?.id, booking?.status, user?.uid]);

  if (authLoading) {
    return (
      <section className="mx-auto max-w-5xl px-4 py-6">
        <LoadingSkeleton className="h-100" />
      </section>
    );
  }

  if (!user) {
    const returnTo = `${pageLocation.pathname}${pageLocation.search}${pageLocation.hash}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(returnTo)}`} replace />;
  }

  if (booking === undefined) {
    return (
      <section className="mx-auto max-w-5xl px-4 py-6">
        <LoadingSkeleton className="h-100" />
      </section>
    );
  }

  if (!booking) {
    return (
      <section className="mx-auto max-w-xl px-4 py-8">
        <ErrorState
          title={loadError ? "Unable to load booking" : "Booking not found"}
          description={
            loadError
              ? "Please verify your connection and try again, or return to your bookings list."
              : "This booking may not exist or you may not have permission to view it."
          }
        />
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          {loadError ? (
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#243d64] cursor-pointer"
            >
              Retry
            </button>
          ) : null}
          <Link
            to={bookingsListPath}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Back to bookings
          </Link>
        </div>
      </section>
    );
  }

  const bookingRef = booking.bookingReference || booking.id;
  const status = bookingStatus(booking.status);
  const rawPaymentStatus = paymentRecord?.status ?? booking.paymentStatus ?? "pending";
  const effectivePaymentStatus =
    rawPaymentStatus !== "paid" &&
      rawPaymentStatus !== "failed" &&
      !["refunded", "refund_pending", "partially_refunded"].includes(rawPaymentStatus) &&
      (booking.status === "confirmed" ||
        booking.status === "completed" ||
        Boolean(booking.razorpayPaymentId) ||
        Boolean(paymentRecord?.razorpayPaymentId))
      ? "paid"
      : rawPaymentStatus;
  const isInvoiceAvailable = Boolean(
    booking &&
    (booking.status === "confirmed" ||
      booking.status === "completed" ||
      effectivePaymentStatus === "paid" ||
      booking.status === "payment_processing" ||
      (pageLocation.state as { paymentStatus?: string } | null)?.paymentStatus ===
      "payment_processing" ||
      (pageLocation.state as { paymentStatus?: string } | null)?.paymentStatus === "confirmed" ||
      (booking.totalAmount > 0 && !["cancelled", "refund_pending"].includes(booking.status))),
  );

  const propertyName =
    property?.title || property?.name || booking.propertyName || "StayCo booking";
  const propertyType = property?.propertyType || property?.type || property?.category;

  const fullAddressParts = [
    property?.addressDetails?.line1 || property?.address,
    property?.addressDetails?.line2,
    property?.addressDetails?.city || property?.city,
    property?.addressDetails?.state || property?.state,
    property?.addressDetails?.postcode || property?.postcode || property?.postalCode,
    property?.addressDetails?.country || property?.country,
  ]
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean);
  const fullAddress = Array.from(new Set(fullAddressParts)).join(", ");
  const location =
    property?.publicLocation ||
    property?.location ||
    [property?.city, property?.state].filter(Boolean).join(", ") ||
    fullAddress;

  const quoteItems = Array.isArray(booking.quote)
    ? booking.quote
    : booking.quote
      ? [booking.quote]
      : [];
  const primaryQuote = quoteItems[0];
  const nights = primaryQuote?.nights ?? nightsBetween(booking.checkIn, booking.checkOut);
  const discountAmount = Math.max(
    0,
    quoteItems.reduce((sum, item) => sum + (Number(item?.discount ?? 0) || 0), 0),
  );
  const totalBeforeDiscount = booking.totalAmount + discountAmount;
  const unitNames = (booking.unitName ?? "Selected unit").split(",").map((name) => name.trim());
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
  const accommodationAmount = quoteItems.length
    ? quoteItems.reduce((sum, item) => sum + (Number(item?.accommodation ?? 0) || 0), 0)
    : booking.totalAmount;
  const gstAmount = quoteItems.reduce((sum, item) => sum + (Number(item?.taxes ?? 0) || 0), 0);
  const cleaningAmount = quoteItems.reduce(
    (sum, item) => sum + (Number(item?.cleaningFee ?? 0) || 0),
    0,
  );
  const extraGuestAmount = quoteItems.reduce(
    (sum, item) => sum + (Number(item?.extraGuestFee ?? 0) || 0),
    0,
  );
  const serviceFeeAmount = quoteItems.reduce(
    (sum, item) => sum + (Number(item?.serviceFee ?? 0) || 0),
    0,
  );
  const gstSlabs = Array.from(
    new Set(
      quoteItems
        .map((item) => item?.taxPercent)
        .filter(
          (rate): rate is number => typeof rate === "number" && Number.isFinite(rate) && rate > 0,
        ),
    ),
  ).sort((left, right) => left - right);
  const gstRowLabel = gstSlabs.length
    ? `GST (${gstSlabs.map((rate) => `${rate}%`).join(" / ")})`
    : "GST";
  const bookedAddOns =
    booking.selectedAddOns ??
    (Array.isArray(booking.quote) ? undefined : booking.quote?.selectedAddOns) ??
    [];
  const baseChargeRows = [
    [
      `${booking.unitName ?? "Selected unit"} × ${unitCount} × ${nights} ${nights === 1 ? "night" : "nights"}`,
      accommodationAmount,
    ],
    ...(extraGuestAmount > 0 ? [["Extra guest charges", extraGuestAmount]] : []),
    ...(cleaningAmount > 0 ? [["Cleaning charges", cleaningAmount]] : []),
    ...(serviceFeeAmount > 0 ? [["Service fee", serviceFeeAmount]] : []),
    ...bookedAddOns
      .filter((addon) => Number(addon.amount ?? 0) > 0)
      .map((addon): [string, number] => [
        `${canonicalAddOnTitle(addon.title, addon.id)}${addon.quantity > 1 ? ` × ${addon.quantity}` : ""}`,
        addon.amount,
      ]),
  ] as Array<[string, number]>;
  const gstQuoteRow: [string, number] | null =
    gstAmount > 0 || gstSlabs.length > 0 ? [gstRowLabel, gstAmount] : null;
  const quoteRows: Array<[string, number]> = gstQuoteRow
    ? [...baseChargeRows, gstQuoteRow]
    : baseChargeRows;

  // Payment reconciliation figures (authoritative payment & refund records)
  const paymentCaptured = ["paid", "partially_refunded", "refund_pending", "refunded"].includes(
    effectivePaymentStatus,
  );
  const amountPaid = paymentCaptured
    ? (paymentRecord?.amountRupees ??
      (typeof paymentRecord?.amount === "number"
        ? Math.round(paymentRecord.amount / 100)
        : booking.totalAmount))
    : 0;
  const amountRefunded =
    typeof refundRecord?.amountPaise === "number"
      ? Math.round(refundRecord.amountPaise / 100)
      : typeof booking.refundAmount === "number"
        ? booking.refundAmount
        : 0;
  const isTerminalUnpaid = [
    "cancelled",
    "cancelled_by_guest",
    "expired",
    "owner_rejected",
    "refunded",
  ].includes(booking.status);
  const amountPending =
    paymentCaptured || isTerminalUnpaid ? 0 : Math.max(0, booking.totalAmount - amountPaid);

  const guestSummary = formatGuestSummary(booking);
  const rawGuestObj = typeof booking.guestCount === "object" ? booking.guestCount : undefined;
  const totalGuestsCount =
    (rawGuestObj?.adults ??
      booking.guestBreakdown?.adults ??
      booking.adults ??
      (typeof booking.guestCount === "number" ? booking.guestCount : 0)) +
    (rawGuestObj?.children ?? booking.guestBreakdown?.children ?? booking.children ?? 0) +
    (rawGuestObj?.infants ?? booking.guestBreakdown?.infants ?? booking.infants ?? 0);
  const unitSummary = unitRows
    .map((unit) => `${unit.quantity > 1 ? `${unit.quantity} × ` : ""}${unit.name}`)
    .join(", ");
  const checkInClock =
    extractTime(booking.cancellationPolicySnapshot?.checkInTime || property?.checkIn) || "14:00";
  const checkOutClock =
    extractTime(
      booking.cancellationPolicySnapshot?.checkOutTime ||
      booking.checkOutTime ||
      property?.checkOut,
    ) || "11:00";
  const checkInTime = formatTime(checkInClock);
  const checkOutTime = formatTime(checkOutClock);

  const cancellation = getCancellationDetails(
    booking,
    booking.totalAmount,
    property?.cancellationPolicy,
    property?.checkIn,
  );
  const estimatedSnapshotRefund = getEstimatedRefundAmount(
    booking,
    booking.totalAmount,
    property?.cancellationPolicy,
    property?.checkIn,
  );
  const effectiveCancelRefund = serverCancelPreview?.refundAmountRupees ?? estimatedSnapshotRefund;
  const effectiveCancelFee = Math.max(0, booking.totalAmount - effectiveCancelRefund);

  const propertyPhone =
    property?.contactPhone ||
    property?.phone ||
    property?.hostPhone ||
    property?.host?.phone ||
    property?.host?.mobile ||
    property?.host?.mobileNumber ||
    property?.mobile ||
    property?.mobileNumber ||
    property?.ownerPhone ||
    property?.owner?.phone ||
    property?.owner?.mobileNumber ||
    property?.contact?.phone ||
    property?.phoneNumber ||
    property?.whatsappNumber ||
    property?.whatsapp ||
    property?.telephone ||
    booking.propertyPhone ||
    booking.hostPhone ||
    booking.ownerPhone ||
    backendContact?.propertyPhone ||
    business.supportPhone;
  const propertyEmail =
    property?.contactEmail ||
    property?.email ||
    property?.hostEmail ||
    property?.host?.email ||
    property?.owner?.email ||
    property?.contact?.email ||
    booking.propertyEmail ||
    booking.hostEmail ||
    backendContact?.propertyEmail ||
    business.supportEmail;

  const hasCoords =
    typeof property?.latitude === "number" &&
    Number.isFinite(property.latitude) &&
    typeof property?.longitude === "number" &&
    Number.isFinite(property.longitude);
  const directionsUrl = hasCoords
    ? `https://www.google.com/maps?q=${property!.latitude},${property!.longitude}`
    : property?.googleMapsLink || undefined;

  function triggerPrintWithTitle(docTitle: string) {
    if (isNativePlatform()) {
      void printOrShareSummary({
        title: docTitle,
        text: `${propertyName} (${booking?.checkIn} to ${booking?.checkOut}) · Total ${formatINR(booking?.totalAmount ?? 0)}`,
        url: `${getPublicSiteOrigin()}/booking/${booking?.id ?? ""}`,
      }).catch(() => toast.error("Could not print or share booking summary."));
      return;
    }

    const previousTitle = document.title;
    document.title = docTitle;
    void printOrShareSummary({
      title: docTitle,
      text: `${propertyName} (${booking?.checkIn} to ${booking?.checkOut}) · Total ${formatINR(booking?.totalAmount ?? 0)}`,
      url: `${getPublicSiteOrigin()}/booking/${booking?.id ?? ""}`,
    })
      .catch(() => toast.error("Could not open print preview for reservation document."))
      .finally(() => {
        window.setTimeout(() => {
          document.title = previousTitle;
        }, 500);
      });
  }

  function handlePrint() {
    triggerPrintWithTitle(`StayCo-Reservation-${bookingRef}`);
  }

  function handleDownload() {
    if (!isNativePlatform()) {
      toast.info(
        "In the print dialog, choose 'Save as PDF' to download your complete reservation document.",
      );
    }
    triggerPrintWithTitle(`StayCo-Reservation-${bookingRef}`);
  }

  const holdExpiryMillis = toMillis(booking.holdExpiresAt);
  const holdExpired = Boolean(holdExpiryMillis !== null && holdExpiryMillis <= Date.now());
  const navPaymentState = (pageLocation.state as { paymentStatus?: string } | null)?.paymentStatus;
  const isPayable = Boolean(
    user &&
    booking &&
    booking.guestId === user.uid &&
    !booking.razorpayPaymentId &&
    !paymentRecord?.razorpayPaymentId &&
    effectivePaymentStatus !== "paid" &&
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
        setReloadNonce((n) => n + 1);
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

  const confirmationSubtitle =
    booking.status === "confirmed"
      ? "Your reservation is confirmed and locked for your selected dates."
      : booking.status === "completed"
        ? "Thank you for staying with StayCo. Here is your completed stay record."
        : booking.status === "payment_pending" || booking.status === "owner_accepted"
          ? "Complete payment before the hold window expires to lock in your stay."
          : booking.status === "payment_processing"
            ? "Verifying your payment with Razorpay — confirmation updates automatically."
            : booking.status === "payment_failed"
              ? "Payment attempt did not succeed. Review payment status below."
              : booking.status === "expired"
                ? "The payment hold window elapsed before confirmation."
                : ["cancelled", "cancelled_by_guest"].includes(booking.status)
                  ? "This reservation has been cancelled."
                  : booking.status === "refund_pending"
                    ? "Reservation cancelled — refund is being processed to your original payment method."
                    : booking.status === "refunded"
                      ? "Reservation cancelled and refund processed."
                      : "Review your reservation details below.";

  const createdLabel = formatDateTimeIST(booking.createdAt);
  const confirmedLabel = formatDateTimeIST(booking.confirmedAt);
  const cancelledLabel = formatDateTimeIST(booking.cancelledAt);
  const paymentTimestampLabel = formatDateTimeIST(
    paymentRecord?.updatedAt ?? paymentRecord?.createdAt ?? booking.confirmedAt,
  );
  const printedTimestampLabel = formatDateTimeIST(new Date());

  // Compute check-in / check-out status badges without guessing unavailable states
  const checkInStatusLabel = booking.checkedIn
    ? "Checked in"
    : booking.status === "completed" || booking.checkedOut
      ? "Completed"
      : booking.status === "confirmed"
        ? "Scheduled"
        : booking.status === "cancelled" ||
          booking.status === "refunded" ||
          booking.status === "expired"
          ? "Inactive"
          : "Pending confirmation";
  const checkOutStatusLabel =
    booking.checkedOut || booking.status === "completed"
      ? "Checked out"
      : booking.checkedIn
        ? "Active stay"
        : booking.status === "confirmed"
          ? "Scheduled"
          : "—";

  // Build verified chronological lifecycle timeline from real backend timestamps only
  const timelineEvents = buildTimelineEvents({
    booking,
    payment: paymentRecord,
    refund: refundRecord,
    backendEvents,
  });

  const houseRulesList = Array.isArray(property?.houseRules)
    ? property.houseRules.filter((r) => typeof r === "string" && r.trim())
    : typeof property?.houseRules === "string" && property.houseRules.trim()
      ? property.houseRules
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
      : [];

  const isCancelledOrRefunded =
    ["cancelled", "cancelled_by_guest", "refund_pending", "refunded"].includes(booking.status) ||
    Boolean(refundRecord);
  const razorpayPaymentId = paymentRecord?.razorpayPaymentId ?? booking.razorpayPaymentId;
  const razorpayOrderId = paymentRecord?.razorpayOrderId ?? booking.razorpayOrderId;
  const refundRefId = refundRecord?.refundId ?? paymentRecord?.refundId;

  return (
    <section
      className={
        isNativePlatform()
          ? "pb-6"
          : "booking-confirmation mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8"
      }
    >
      {isNativePlatform() ? (
        <Suspense fallback={<LoadingSkeleton />}>
          <MobileBookingPass
            bookingId={booking.id}
            bookingReference={booking.bookingReference}
            status={booking.status}
            paymentStatusLabel={paymentLabel(effectivePaymentStatus)}
            checkInCode={checkInCode ?? undefined}
            propertyName={propertyName}
            propertyType={propertyType}
            propertySlug={property?.slug}
            propertyImage={property?.images?.[0]}
            location={location}
            fullAddress={fullAddress}
            amenities={property?.amenities}
            latitude={property?.latitude}
            longitude={property?.longitude}
            propertyPhone={propertyPhone}
            propertyEmail={propertyEmail}
            checkInDateLabel={formatLongDate(booking.checkIn)}
            checkOutDateLabel={formatLongDate(booking.checkOut)}
            checkInTime={checkInTime}
            checkOutTime={checkOutTime}
            nights={nights}
            guestSummary={guestSummary}
            guestFullName={booking.guestDetails?.fullName}
            guestPhone={booking.guestDetails?.phone}
            guestEmail={booking.guestDetails?.email}
            guestBillingAddress={booking.guestDetails?.billingAddress}
            createdAtLabel={createdLabel}
            confirmedAtLabel={confirmedLabel}
            cancelledAtLabel={cancelledLabel}
            couponCode={booking.couponCode}
            unitRows={unitRows}
            quoteRows={quoteRows}
            baseChargeRows={baseChargeRows}
            gstQuoteRow={gstQuoteRow}
            totalBeforeDiscount={totalBeforeDiscount}
            discountAmount={discountAmount}
            totalAmount={booking.totalAmount}
            amountPaid={amountPaid}
            amountPending={amountPending}
            amountRefunded={amountRefunded}
            paymentProvider={paymentRecord?.provider || "Razorpay"}
            paymentMethod={paymentRecord?.method}
            paymentDateLabel={paymentTimestampLabel}
            razorpayOrderId={razorpayOrderId}
            razorpayPaymentId={razorpayPaymentId}
            refundStatusLabel={formatRefundStatusLabel(refundRecord, booking.status)}
            refundRefId={refundRefId}
            cancellationFee={booking.cancellationFee}
            cancellationReason={booking.cancellationReason}
            requiresRefundReconciliation={refundRecord?.requiresReconciliation}
            hasCancellationSnapshot={Boolean(booking.cancellationPolicySnapshot)}
            effectiveCancelRefund={effectiveCancelRefund}
            checkInInstructions={property?.checkInInstructions}
            checkOutInstructions={property?.checkOutInstructions}
            houseRules={houseRulesList}
            events={timelineEvents.map((ev) => ({
              id: ev.id,
              label: ev.label,
              timestamp: formatDateTimeIST(ev.timestamp) || ev.timestamp,
            }))}
            supportEmail={business.supportEmail}
            supportPhone={business.supportPhone}
            cancellationDescription={cancellation.description}
            cancellationCosts={cancellation.costs}
            cancellationPolicyBadge={cancellation.policyBadge}
            cancellationTone={cancellation.tone}
            cancellationHeadline={cancellation.headline}
            cancellationSummary={cancellation.summary}
            cancellationRules={cancellation.rules}
            isInvoiceAvailable={isInvoiceAvailable}
            hasReviewed={false}
            canReview={false}
            checkedIn={booking.checkedIn}
            estimatedArrivalTime={booking.estimatedArrivalTime}
            specialRequests={booking.specialRequests}
            bookingMode={booking.bookingMode}
            canPayNow={isPayable}
            payingNow={payingNow}
            onPayNow={() => void handlePayNow()}
            onOpenChat={() => undefined}
            onShare={handlePrint}
            onOpenCancel={() => setCancelModalOpen(true)}
            onOpenReview={() => undefined}
          />
        </Suspense>
      ) : (
        <>
          {/* Top Action Bar */}
          <div className="booking-print-hide mb-4 flex flex-wrap items-center justify-between gap-3">
            <Link
              to={bookingsListPath}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1b2e4b] hover:text-[#243d64] hover:underline"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span>All bookings</span>
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              {isInvoiceAvailable ? (
                <Link
                  to={`/booking-invoice?bookingId=${booking.id}`}
                  className="focus-ring inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
                >
                  <Receipt className="size-4 text-slate-500" aria-hidden="true" />
                  <span>Tax Invoice</span>
                </Link>
              ) : null}
              <button
                type="button"
                onClick={handlePrint}
                className="focus-ring inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition cursor-pointer"
              >
                <Printer className="size-4 text-slate-500" aria-hidden="true" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="focus-ring inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-[#243d64] transition cursor-pointer"
              >
                <Download className="size-4" aria-hidden="true" />
                <span>Download Reservation PDF</span>
              </button>
              {booking.status === "confirmed" ? (
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(true)}
                  className="focus-ring inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-rose-700 shadow-2xs hover:bg-rose-100 transition cursor-pointer"
                >
                  <span>Cancel Booking</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Main Confirmation Container (uses <div> instead of <header>/<footer> so @media print never hides reservation content) */}
          <article className="booking-confirmation-card overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-sm">
            {/* Print-Only StayCo Reservation Brand Header */}
            <div className="hidden print:flex items-center justify-between border-b border-slate-300 bg-white px-6 py-4">
              <div className="flex items-center gap-3">
                <svg
                  className="h-8 w-8 shrink-0 text-[#1b2e4b]"
                  viewBox="0 0 36 36"
                  fill="none"
                  aria-hidden="true"
                >
                  <rect width="36" height="36" rx="9" fill="#1b2e4b" />
                  <path d="M10 19.5L18 11.5L26 19.5V26H20.5V20.5H15.5V26H10V19.5Z" fill="white" />
                </svg>
                <div>
                  <p className="text-base font-extrabold tracking-tight text-[#1b2e4b]">StayCo</p>
                  <p className="text-[11px] text-slate-600">{business.siteUrl}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#1b2e4b]">
                  Reservation Confirmation
                </p>
                <p className="mt-0.5 font-mono text-xs font-bold text-slate-900">
                  Ref: {bookingRef}
                </p>
                {printedTimestampLabel ? (
                  <p className="text-[10px] text-slate-500">Generated {printedTimestampLabel}</p>
                ) : null}
              </div>
            </div>

            {/* Hero Reservation Banner */}
            <div className="booking-confirmation-hero bg-[#1b2e4b] px-5 py-6 text-white sm:px-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-bold ${status.className}`}
                    >
                      {booking.status === "confirmed" || booking.status === "completed" ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : null}
                      <span>{status.label}</span>
                    </span>
                    <span className="text-xs font-medium text-slate-200">
                      Ref: <strong className="font-mono font-bold text-white">{bookingRef}</strong>
                    </span>
                    <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-slate-100">
                      {booking.bookingMode === "request"
                        ? "Host-approved booking"
                        : "Instant booking"}
                    </span>
                  </div>
                  <h1
                    aria-label="Booking Confirmation"
                    className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl"
                  >
                    {booking.status === "confirmed"
                      ? "Booking Confirmed"
                      : booking.status === "completed"
                        ? "Stay Completed"
                        : booking.status === "refund_pending"
                          ? "Refund Pending"
                          : booking.status === "refunded"
                            ? "Booking Refunded"
                            : booking.status === "payment_processing"
                              ? "Verifying Payment"
                              : booking.status === "payment_failed"
                                ? "Payment Failed"
                                : booking.status === "expired"
                                  ? "Hold Expired"
                                  : ["cancelled", "cancelled_by_guest"].includes(booking.status)
                                    ? "Booking Cancelled"
                                    : "Booking Details"}
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-slate-400/95">
                    {confirmationSubtitle}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                    <span>
                      <strong className="font-semibold text-white">{propertyName}</strong> ·{" "}
                      {unitSummary}
                    </span>
                    {confirmedLabel ? <span>Confirmed: {confirmedLabel}</span> : null}
                    {!confirmedLabel && createdLabel ? <span>Booked: {createdLabel}</span> : null}
                  </div>
                </div>

                {/* Secret Check-in PIN — strictly hidden from Print and shareable PDF */}
                {booking.status === "confirmed" ? (
                  <div className="booking-print-hide rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-left sm:text-right backdrop-blur-xs">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Check-in PIN</span>
                    </span>
                    {booking.checkedIn ? (
                      <p className="mt-1 text-sm font-bold text-emerald-300">Checked in</p>
                    ) : checkInCode ? (
                      <>
                        <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-[0.18em] text-white">
                          {checkInCode}
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          Private credential · hidden in print/PDF
                        </p>
                      </>
                    ) : (
                      <p className="mt-1 text-xs text-slate-200">Preparing check-in PIN</p>
                    )}
                  </div>
                ) : null}
              </div>
            </div>

            {/* Conditional Payment / Refund Action Alerts */}
            {booking.status === "refund_pending" && (
              <div className="border-b border-amber-200 bg-amber-50 px-5 py-4 text-amber-900 sm:px-8">
                <p className="text-sm font-bold">
                  {refundRecord?.requiresReconciliation
                    ? "Refund flagged for reconciliation"
                    : "Refund in progress"}
                </p>
                <p className="mt-0.5 text-xs sm:text-sm text-amber-800">
                  {amountRefunded > 0
                    ? `Eligible refund of ${formatINR(amountRefunded)} has been queued to your original payment method (5–7 business days).`
                    : `Eligible refund processing is underway for this reservation (5–7 business days).`}
                </p>
              </div>
            )}
            {booking.status === "refunded" && (
              <div className="border-b border-slate-200 bg-slate-50 px-5 py-4 text-slate-800 sm:px-8">
                <p className="text-sm font-bold">Booking Refunded</p>
                <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
                  Refund of {formatINR(amountRefunded || booking.totalAmount)} processed to your
                  original payment method{refundRefId ? ` (Ref: ${refundRefId})` : ""}.
                </p>
              </div>
            )}
            {isPayable && (
              <div className="booking-print-hide flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-5 py-4 text-amber-950 sm:px-8">
                <div>
                  <p className="text-sm font-bold">Complete your payment to confirm this stay</p>
                  <p className="mt-0.5 text-xs text-amber-800">
                    Active hold — pay {formatINR(booking.totalAmount)} via Razorpay to lock in your
                    units.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={payingNow}
                  onClick={() => void handlePayNow()}
                  className="rounded-xl bg-[#1b2e4b] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-[#243d64] disabled:opacity-60 cursor-pointer"
                >
                  {payingNow ? "Opening payment..." : `Pay ${formatINR(booking.totalAmount)} now`}
                </button>
              </div>
            )}
            {booking.status === "payment_processing" && !isPayable && (
              <div className="border-b border-blue-200 bg-blue-50 px-5 py-4 text-blue-900 sm:px-8">
                <p className="text-sm font-bold">Verifying your payment...</p>
                <p className="mt-0.5 text-xs sm:text-sm text-blue-800">
                  This confirmation updates automatically once backend payment verification
                  completes.
                </p>
              </div>
            )}
            {booking.status === "payment_failed" && (
              <div className="border-b border-red-200 bg-red-50 px-5 py-4 text-red-900 sm:px-8">
                <p className="text-sm font-bold">Payment Unsuccessful</p>
                <p className="mt-0.5 text-xs sm:text-sm text-red-800">
                  Payment could not be confirmed. Any debited amount will auto-reverse within 3–5
                  working days.
                </p>
              </div>
            )}
            {booking.status === "expired" && (
              <div className="border-b border-slate-200 bg-slate-50 px-5 py-4 text-slate-800 sm:px-8">
                <p className="text-sm font-bold">Reservation Hold Expired</p>
                <p className="mt-0.5 text-xs sm:text-sm text-slate-600">
                  This inventory hold expired before payment verification finished.
                </p>
              </div>
            )}

            {/* Two-column Essential Booking Details */}
            <div className="reservation-print-grid grid gap-6 p-5 sm:p-8 lg:grid-cols-[1.35fr_0.85fr]">
              {/* Left Column: Complete Reservation Content */}
              <div className="space-y-6">
                {/* 1. Property Information */}
                <div className="reservation-avoid-break rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    {property?.images?.[0] ? (
                      <SmartImage
                        src={property.images[0]}
                        alt={propertyName}
                        widthHint={400}
                        priority
                        wrapperClassName="relative block h-28 w-full shrink-0 overflow-hidden rounded-2xl bg-slate-100 sm:h-28 sm:w-36"
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {propertyType ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 capitalize">
                            <Building2 className="h-3 w-3 text-amber-600" aria-hidden="true" />
                            <span>{propertyType}</span>
                          </span>
                        ) : null}
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                          {unitSummary}
                        </span>
                      </div>
                      <h2 className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                        {propertyName}
                      </h2>
                      {fullAddress || location ? (
                        <p className="mt-1 flex items-start gap-1.5 text-xs sm:text-sm text-slate-600">
                          <MapPin
                            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                            aria-hidden="true"
                          />
                          <span>{fullAddress || location}</span>
                        </p>
                      ) : null}
                      {hasCoords ? (
                        <p className="mt-1 flex items-start gap-1.5 text-xs sm:text-sm text-slate-600">
                          <MapPin
                            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                            aria-hidden="true"
                          />
                          <span>
                            <strong className="font-semibold text-slate-800">GPS Coordinates:</strong>{" "}
                            {property!.latitude}, {property!.longitude}
                            {directionsUrl ? (
                              <>
                                {" · "}
                                <a
                                  href={directionsUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="booking-print-hide font-semibold text-[#1b2e4b] underline"
                                >
                                  View on map
                                </a>
                              </>
                            ) : null}
                          </span>
                        </p>
                      ) : null}
                      {property?.slug ? (
                        <div className="booking-print-hide mt-2.5 flex flex-wrap items-center gap-4">
                          {isHostPortal && isMultiDomainRoutingEnabled() ? (
                            <a
                              href={`${getConfiguredAppOrigins().guest}/properties/${property.slug}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] hover:underline"
                            >
                              <span>View property</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          ) : (
                            <Link
                              to={`/properties/${property.slug}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b2e4b] hover:underline"
                            >
                              <span>View property</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          )}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  {property?.amenities?.length ? (
                    <div className="mt-4 border-t border-slate-100 pt-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Included property amenities
                      </p>
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {property.amenities.slice(0, 12).map((amenity) => (
                          <li
                            key={amenity}
                            className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700"
                          >
                            {amenity}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>

                {/* 2. Stay & Check-in/out Details Grid */}
                <div className="reservation-avoid-break grid grid-cols-1 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-slate-50/60 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <Calendar className="h-3 w-3 text-amber-600" aria-hidden="true" />
                        <span>Check-in</span>
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 border border-slate-200">
                        {checkInStatusLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-base font-bold text-slate-900">
                      {formatShortDay(booking.checkIn)}
                    </p>
                    <p className="text-xs text-slate-600">{formatLongDate(booking.checkIn)}</p>
                    <p className="mt-0.5 text-xs font-semibold text-[#1b2e4b]">
                      from {checkInTime} IST
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      Timezone: {PROPERTY_TIMEZONE}
                    </p>
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <Calendar className="h-3 w-3 text-amber-600" aria-hidden="true" />
                        <span>Check-out</span>
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 border border-slate-200">
                        {checkOutStatusLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-base font-bold text-slate-900">
                      {formatShortDay(booking.checkOut)}
                    </p>
                    <p className="text-xs text-slate-600">{formatLongDate(booking.checkOut)}</p>
                    <p className="mt-0.5 text-xs font-semibold text-[#1b2e4b]">
                      until {checkOutTime} IST
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      Timezone: {PROPERTY_TIMEZONE}
                    </p>
                  </div>
                  <div className="p-4">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <Users className="h-3 w-3 text-amber-600" aria-hidden="true" />
                      <span>Stay &amp; Guests</span>
                    </span>
                    <p className="mt-1 text-base font-bold text-slate-900">
                      {nights} {nights === 1 ? "night" : "nights"} · {unitCount}{" "}
                      {unitCount === 1 ? "unit" : "units"}
                    </p>
                    <p className="text-xs text-slate-600">{guestSummary}</p>
                  </div>
                </div>
              </div>

              {/* Right Column: Price Summary, Balances & Quick Actions */}
              <aside className="reservation-avoid-break h-fit rounded-2xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <h2 className="text-base font-bold text-slate-900">Price summary</h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${effectivePaymentStatus === "paid"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                      }`}
                  >
                    {paymentLabel(effectivePaymentStatus)}
                  </span>
                </div>

                <dl className="mt-4 space-y-2.5 text-xs sm:text-sm text-slate-600">
                  {baseChargeRows.map(([label, value]) => (
                    <div className="flex items-center justify-between gap-4" key={label}>
                      <dt>{label}</dt>
                      <dd className="font-semibold text-slate-900 tabular-nums">
                        {formatINR(value)}
                      </dd>
                    </div>
                  ))}
                  {discountAmount > 0 ? (
                    <div className="flex items-center justify-between gap-4 text-emerald-700">
                      <dt>Discount</dt>
                      <dd className="font-semibold tabular-nums">−{formatINR(discountAmount)}</dd>
                    </div>
                  ) : null}
                  {gstQuoteRow ? (
                    <div className="flex items-center justify-between gap-4" key={gstQuoteRow[0]}>
                      <dt>{gstQuoteRow[0]}</dt>
                      <dd className="font-semibold text-slate-900 tabular-nums">
                        {formatINR(gstQuoteRow[1])}
                      </dd>
                    </div>
                  ) : null}
                </dl>

                <div className="mt-4 flex items-baseline justify-between border-t border-slate-200 pt-4">
                  <span className="text-sm font-bold text-slate-900">Total amount</span>
                  <span className="text-2xl font-extrabold tracking-tight text-[#1b2e4b] tabular-nums">
                    {formatINR(booking.totalAmount)}
                  </span>
                </div>

                {/* Payment & Refund Reconciliation Box */}
                <div className="mt-4 space-y-1.5 rounded-xl border border-slate-200/80 bg-white p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Amount paid</span>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      {formatINR(amountPaid)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Amount pending</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatINR(amountPending)}
                    </span>
                  </div>
                  {amountRefunded > 0 ? (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">Amount refunded</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatINR(amountRefunded)}
                      </span>
                    </div>
                  ) : null}
                </div>

                {booking.status === "confirmed" ? (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
                    <p className="font-semibold text-slate-900">
                      {cancellation.tone === "free"
                        ? "Free cancellation active"
                        : cancellation.tone === "partial"
                          ? "Partial refund eligible"
                          : "Non-refundable window"}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Current estimated refund if cancelled now:{" "}
                      <strong className="text-slate-800">{formatINR(effectiveCancelRefund)}</strong>
                    </p>
                  </div>
                ) : null}
              </aside>
            </div>

            {/* Full-Width Side-by-Side Detail Cards */}
            <div className="space-y-6 px-5 pb-5 sm:px-8 sm:pb-8">
                {/* 3 & 4. Guest & Reservation Details + Backend-Verified Payment Details (Side-by-Side) */}
                <div className="grid gap-6 md:grid-cols-2">
                {/* 3. Guest & Reservation Details */}
                <div className="reservation-avoid-break rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    <span>Reservation &amp; guest details</span>
                  </h3>
                  <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2 sm:text-sm">
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Booking reference</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                        {bookingRef}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Accommodation</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">{unitSummary}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Primary guest</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {booking.guestDetails?.fullName || user.displayName || "Guest"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-slate-500">
                        Booking channel &amp; total guests
                      </dt>
                      <dd className="mt-0.5 font-medium text-slate-800">
                        {booking.bookingSource ||
                          (booking.bookingMode === "request"
                            ? "Host approval"
                            : "StayCo Direct")}{" "}
                        · {totalGuestsCount} {totalGuestsCount === 1 ? "guest" : "guests"}
                      </dd>
                    </div>
                    {booking.guestDetails?.phone ? (
                      <div>
                        <dt className="text-xs font-medium text-slate-500">Guest mobile</dt>
                        <dd className="mt-0.5 font-medium text-slate-800">
                          {booking.guestDetails.phone}
                        </dd>
                      </div>
                    ) : null}
                    {booking.guestDetails?.email ? (
                      <div>
                        <dt className="text-xs font-medium text-slate-500">Guest email</dt>
                        <dd className="mt-0.5 break-all font-medium text-slate-800">
                          {booking.guestDetails.email}
                        </dd>
                      </div>
                    ) : null}
                    {booking.guestDetails?.billingAddress ? (
                      <div className="sm:col-span-2">
                        <dt className="text-xs font-medium text-slate-500">Billing address</dt>
                        <dd className="mt-0.5 font-medium text-slate-800">
                          {booking.guestDetails.billingAddress}
                        </dd>
                      </div>
                    ) : null}
                    {createdLabel ? (
                      <div>
                        <dt className="text-xs font-medium text-slate-500">Booked on</dt>
                        <dd className="mt-0.5 font-medium text-slate-800">{createdLabel}</dd>
                      </div>
                    ) : null}
                    {confirmedLabel ? (
                      <div>
                        <dt className="text-xs font-medium text-slate-500">Confirmed on</dt>
                        <dd className="mt-0.5 font-medium text-slate-800">{confirmedLabel}</dd>
                      </div>
                    ) : null}
                    {booking.estimatedArrivalTime ? (
                      <div>
                        <dt className="text-xs font-medium text-slate-500">Estimated arrival</dt>
                        <dd className="mt-0.5 font-medium text-slate-800">
                          {booking.estimatedArrivalTime}
                        </dd>
                      </div>
                    ) : null}
                    {booking.couponCode ? (
                      <div>
                        <dt className="text-xs font-medium text-slate-500">Applied promo code</dt>
                        <dd className="mt-0.5 font-mono font-semibold text-emerald-700">
                          {booking.couponCode}
                        </dd>
                      </div>
                    ) : null}
                    {booking.specialRequests ? (
                      <div className="sm:col-span-2">
                        <dt className="text-xs font-medium text-slate-500">Special requests</dt>
                        <dd className="mt-1 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          {booking.specialRequests}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </div>

                {/* 4. Backend-Verified Payment Details */}
                <div className="reservation-avoid-break rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <CreditCard className="h-4 w-4 text-slate-500" aria-hidden="true" />
                      <span>Payment details</span>
                    </h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${effectivePaymentStatus === "paid"
                        ? "bg-emerald-100 text-emerald-800"
                        : effectivePaymentStatus === "failed"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                        }`}
                    >
                      {paymentLabel(effectivePaymentStatus)}
                    </span>
                  </div>
                  <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2 sm:text-sm">
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Payment status</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {paymentLabel(effectivePaymentStatus)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Provider &amp; method</dt>
                      <dd className="mt-0.5 font-medium text-slate-800 capitalize">
                        {paymentRecord?.provider || "Razorpay"}
                        {paymentRecord?.method ? ` · ${paymentRecord.method}` : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Amount paid</dt>
                      <dd className="mt-0.5 font-semibold text-emerald-700 tabular-nums">
                        {formatINR(amountPaid)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Outstanding balance</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                        {formatINR(amountPending)}
                      </dd>
                    </div>
                    {paymentTimestampLabel ? (
                      <div>
                        <dt className="text-xs font-medium text-slate-500">Payment date</dt>
                        <dd className="mt-0.5 font-medium text-slate-800">
                          {paymentTimestampLabel}
                        </dd>
                      </div>
                    ) : null}
                    {razorpayPaymentId ? (
                      <div>
                        <dt className="text-xs font-medium text-slate-500">
                          Transaction reference
                        </dt>
                        <dd className="mt-0.5 font-mono text-xs font-medium text-slate-800">
                          {razorpayPaymentId}
                        </dd>
                      </div>
                    ) : null}
                    {razorpayOrderId ? (
                      <div>
                        <dt className="text-xs font-medium text-slate-500">Payment order ID</dt>
                        <dd className="mt-0.5 font-mono text-xs font-medium text-slate-800">
                          {razorpayOrderId}
                        </dd>
                      </div>
                    ) : null}
                    {(amountRefunded > 0 || refundRecord) && (
                      <>
                        <div>
                          <dt className="text-xs font-medium text-slate-500">Refund amount</dt>
                          <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                            {formatINR(amountRefunded)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-medium text-slate-500">Refund status</dt>
                          <dd className="mt-0.5 font-medium text-slate-800">
                            {formatRefundStatusLabel(refundRecord, booking.status)}
                          </dd>
                        </div>
                      </>
                    )}
                    {refundRefId && !isCancelledOrRefunded ? (
                      <div>
                        <dt className="text-xs font-medium text-slate-500">Refund reference</dt>
                        <dd className="mt-0.5 font-mono text-xs font-medium text-slate-800">
                          {refundRefId}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                  {effectivePaymentStatus === "pending" ||
                    effectivePaymentStatus === "processing" ? (
                    <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Payment verification is controlled by StayCo&apos;s backend records. This
                        reservation is marked paid only after gateway capture completes.
                      </span>
                    </p>
                  ) : null}
                </div>
                </div>

                {/* 5 & 6. Cancellation Policy & Refund Status + Check-in Instructions (Side-by-Side) */}
                <div className="grid gap-6 md:grid-cols-2">
                {/* 5. Detailed Cancellation Policy & Refund Status */}
                <div className="reservation-avoid-break rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <ShieldCheck
                        className={`h-4 w-4 ${cancellation.tone === "free"
                          ? "text-emerald-600"
                          : cancellation.tone === "partial"
                            ? "text-amber-600"
                            : "text-rose-600"
                          }`}
                        aria-hidden="true"
                      />
                      <span>Cancellation policy</span>
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-medium text-slate-500">
                        Timezone: {PROPERTY_TIMEZONE}
                      </span>
                      {cancellation.policyBadge ? (
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${cancellation.tone === "free"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : cancellation.tone === "partial"
                              ? "border-amber-200 bg-amber-50 text-amber-900"
                              : "border-slate-200 bg-slate-100 text-slate-800"
                            }`}
                        >
                          {cancellation.policyBadge}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {!booking.cancellationPolicySnapshot ? (
                    <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                      <Info
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                      <span>
                        Booking-time policy snapshot is unavailable for this legacy reservation;
                        displaying standard policy schedule for reference.
                      </span>
                    </p>
                  ) : null}

                  <div
                    className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs ${cancellation.tone === "free"
                      ? "border-emerald-200/80 bg-emerald-50/70 text-emerald-950"
                      : cancellation.tone === "partial"
                        ? "border-amber-200/80 bg-amber-50/70 text-amber-950"
                        : "border-rose-200/80 bg-rose-50/60 text-rose-950"
                      }`}
                  >
                    <p className="font-semibold">{cancellation.headline}</p>
                    <p className="mt-0.5 leading-relaxed opacity-90">{cancellation.summary}</p>
                  </div>

                  {booking.status === "confirmed" ? (
                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                      <div>
                        <p className="text-[11px] text-slate-500">Original total</p>
                        <p className="mt-0.5 font-bold text-slate-900 tabular-nums">
                          {formatINR(booking.totalAmount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">Eligible refund now</p>
                        <p className="mt-0.5 font-bold text-emerald-700 tabular-nums">
                          {formatINR(effectiveCancelRefund)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">Cancellation fee</p>
                        <p className="mt-0.5 font-bold text-slate-900 tabular-nums">
                          {formatINR(effectiveCancelFee)}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {isCancelledOrRefunded ? (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                      <p className="font-bold text-slate-900">Cancellation &amp; refund status</p>
                      <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                        <div>
                          <dt className="text-slate-500">Booking status</dt>
                          <dd className="font-semibold text-slate-900">{status.label}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Refund status</dt>
                          <dd className="font-semibold text-slate-900">
                            {formatRefundStatusLabel(refundRecord, booking.status)}
                          </dd>
                        </div>
                        {cancelledLabel ? (
                          <div>
                            <dt className="text-slate-500">Cancelled at</dt>
                            <dd className="font-medium text-slate-800">{cancelledLabel}</dd>
                          </div>
                        ) : null}
                        {typeof booking.cancellationFee === "number" ? (
                          <div>
                            <dt className="text-slate-500">Cancellation fee retained</dt>
                            <dd className="font-semibold text-slate-900 tabular-nums">
                              {formatINR(booking.cancellationFee)}
                            </dd>
                          </div>
                        ) : null}
                        <div>
                          <dt className="text-slate-500">Refund amount</dt>
                          <dd className="font-semibold text-emerald-700 tabular-nums">
                            {formatINR(amountRefunded)}
                          </dd>
                        </div>
                        {refundRefId ? (
                          <div>
                            <dt className="text-slate-500">Refund reference</dt>
                            <dd className="font-mono font-medium text-slate-800">{refundRefId}</dd>
                          </div>
                        ) : null}
                        {booking.cancellationReason ? (
                          <div className="sm:col-span-2">
                            <dt className="text-slate-500">Cancellation reason</dt>
                            <dd className="font-medium text-slate-800">
                              {booking.cancellationReason}
                            </dd>
                          </div>
                        ) : null}
                      </dl>
                    </div>
                  ) : null}

                  <ul className="mt-3 space-y-2 text-xs text-slate-600">
                    {cancellation.rules.map((rule) => (
                      <li key={rule.title} className="flex items-start gap-2">
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${rule.dot === "green"
                            ? "bg-emerald-500"
                            : rule.dot === "amber"
                              ? "bg-amber-500"
                              : rule.dot === "red"
                                ? "bg-rose-500"
                                : "bg-slate-400"
                            }`}
                        />
                        <p className="leading-relaxed">
                          <span className="font-semibold text-slate-900">{rule.title}:</span>{" "}
                          <span>{rule.detail}</span>
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* 6. Check-in / Check-out Instructions & House Rules */}
                <div className="reservation-avoid-break rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    <span>Check-in, check-out &amp; stay instructions</span>
                  </h3>
                  <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                      <p className="font-semibold text-slate-900">Arrival &amp; check-in</p>
                      <p className="mt-1 text-slate-600 leading-relaxed">
                        {property?.checkInInstructions ||
                          `Standard check-in begins at ${checkInTime} (${PROPERTY_TIMEZONE}). Present your booking reference (${bookingRef}) and valid government photo ID at arrival.`}
                      </p>
                      {booking.transportDetails?.arrivalNotes || booking.transportDetails?.notes ? (
                        <p className="mt-1.5 text-slate-700">
                          <strong className="font-semibold">Arrival notes:</strong>{" "}
                          {booking.transportDetails.arrivalNotes || booking.transportDetails.notes}
                        </p>
                      ) : null}
                    </div>
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                      <p className="font-semibold text-slate-900">Departure &amp; check-out</p>
                      <p className="mt-1 text-slate-600 leading-relaxed">
                        {property?.checkOutInstructions ||
                          `Check-out is by ${checkOutTime} (${PROPERTY_TIMEZONE}). Please ensure keys and access cards are returned to the property host or front desk.`}
                      </p>
                    </div>
                  </div>
                  {houseRulesList.length > 0 ? (
                    <div className="mt-3 border-t border-slate-100 pt-3">
                      <p className="text-xs font-semibold text-slate-900">Property house rules</p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-600">
                        {houseRulesList.map((rule) => (
                          <li key={rule}>{rule}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
                </div>

                {/* 7. Chronological Booking Lifecycle Timeline */}
                {timelineEvents.length > 0 ? (
                  <div className="reservation-avoid-break rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <Clock className="h-4 w-4 text-slate-500" aria-hidden="true" />
                      <span>Booking activity timeline</span>
                    </h3>
                    <ol className="mt-3 space-y-2.5 border-l border-slate-200 pl-4 text-xs">
                      {timelineEvents.map((ev) => (
                        <li key={ev.id} className="relative">
                          <span
                            aria-hidden="true"
                            className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#1b2e4b]"
                          />
                          <p className="font-semibold text-slate-900">{ev.label}</p>
                          <p className="text-slate-500">{formatDateTimeIST(ev.timestamp)}</p>
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : null}

                {/* 8. Separated Property Contact & StayCo Support */}
                <div className="reservation-avoid-break grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <h3 className="text-sm font-bold text-slate-900">Property contact</h3>
                    <div className="mt-2.5 space-y-2 text-xs sm:text-sm text-slate-600">
                      <p className="inline-flex items-center gap-2 font-medium text-[#1b2e4b]">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span>
                          <strong className="font-semibold text-slate-800">Property mobile:</strong>{" "}
                          <span>{propertyPhone || "Request via StayCo Support"}</span>
                        </span>
                      </p>
                      {propertyEmail ? (
                        <p>
                          <a
                            href={`mailto:${propertyEmail}`}
                            className="inline-flex items-center gap-2 break-all font-medium text-[#1b2e4b] hover:underline"
                          >
                            <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            <span>{propertyEmail}</span>
                          </a>
                        </p>
                      ) : null}
                      {directionsUrl ? (
                        <p className="pt-0.5 text-xs text-slate-600">
                          <a
                            href={directionsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 font-medium text-[#1b2e4b] hover:underline"
                          >
                            <MapPin
                              className="h-3.5 w-3.5 shrink-0 text-amber-600"
                              aria-hidden="true"
                            />
                            <span>
                              Get directions on Google Maps
                            </span>
                          </a>
                        </p>
                      ) : null}
                      {!propertyPhone && !propertyEmail ? (
                        <Link
                          to="/contact"
                          className="inline-flex font-semibold text-[#1b2e4b] underline"
                        >
                          Contact StayCo Support
                        </Link>
                      ) : null}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <Headphones className="h-4 w-4 text-slate-500" aria-hidden="true" />
                      <span>StayCo customer support</span>
                    </h3>
                    <div className="mt-2.5 space-y-2 text-xs sm:text-sm text-slate-600">
                      {business.supportEmail ? (
                        <p>
                          <a
                            href={`mailto:${business.supportEmail}`}
                            className="inline-flex items-center gap-2 break-all font-medium text-[#1b2e4b] hover:underline"
                          >
                            <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            <span>{business.supportEmail}</span>
                          </a>
                        </p>
                      ) : null}
                      {business.supportPhone ? (
                        <p className="inline-flex items-center gap-2 font-medium text-slate-800">
                          <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          <span>{business.supportPhone}</span>
                        </p>
                      ) : null}
                      <p className="text-xs text-slate-500">
                        Need help with check-in, modifications, or billing?
                      </p>
                      <div className="booking-print-hide flex flex-wrap gap-3 pt-0.5 text-xs">
                        <Link
                          to="/contact"
                          className="font-semibold text-[#1b2e4b] hover:underline"
                        >
                          Help &amp; Support Center
                        </Link>
                        <Link to="/terms" className="font-medium text-slate-600 hover:underline">
                          Booking Terms
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
            </div>

            {/* Print-Only Repeating Reservation Footer */}
            <div className="hidden print:flex items-center justify-between border-t border-slate-300 bg-slate-50 px-6 py-3 text-[10px] text-slate-600">
              <span>
                StayCo Reservation Document · Ref:{" "}
                <strong className="font-mono">{bookingRef}</strong>
              </span>
              <span>
                Support: {business.supportEmail} · Reservation Confirmation (Not a GST Tax Invoice)
              </span>
            </div>
          </article>
        </>
      )}

      {cancelModalOpen && (
        <Suspense fallback={null}>
          <BookingCancellationModal
            bookingId={bookingId}
            bookingReference={booking.bookingReference}
            propertyName={propertyName}
            checkIn={booking.checkIn}
            totalAmount={booking.totalAmount}
            cancellationPolicyDescription={cancellation.description}
            refundableAmount={effectiveCancelRefund}
            onClose={() => setCancelModalOpen(false)}
            onCancelled={() => {
              setBooking((prev) => (prev ? { ...prev, status: "cancelled" } : null));
              setReloadNonce((n) => n + 1);
            }}
          />
        </Suspense>
      )}
    </section>
  );
}

function toMillis(value: TimestampLike | undefined): number | null {
  if (!value) return null;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === "object") {
    if (typeof value.toMillis === "function") return value.toMillis();
    if (typeof value.toDate === "function") return value.toDate().getTime();
    if (typeof value.seconds === "number") return value.seconds * 1000;
  }
  return null;
}

function formatDateTimeIST(value: TimestampLike | undefined): string | null {
  const millis = toMillis(value);
  if (millis === null) return null;
  return `${new Intl.DateTimeFormat("en-IN", {
    timeZone: PROPERTY_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(millis))} IST`;
}

function formatRefundStatusLabel(refund: RefundRecord | null, bookingStatus: string): string {
  if (refund?.requiresReconciliation) return "Requires reconciliation";
  const status = refund?.status;
  if (status === "processed" || status === "refunded" || bookingStatus === "refunded") {
    return "Refund completed";
  }
  if (status === "submitted") return "Submitted to payment gateway";
  if (status === "pending" || bookingStatus === "refund_pending") return "Refund pending";
  if (status === "failed") return "Refund failed — support reviewing";
  if (bookingStatus === "cancelled" || bookingStatus === "cancelled_by_guest") {
    return "No refund applicable / pending verification";
  }
  return status ? status.replace(/_/g, " ") : "Pending";
}

function buildTimelineEvents(input: {
  booking: BookingView;
  payment: PaymentRecord | null;
  refund: RefundRecord | null;
  backendEvents: TimelineEvent[];
}): TimelineEvent[] {
  const entries: TimelineEvent[] = [...input.backendEvents];
  const seenKeys = new Set(entries.map((e) => `${e.type}:${e.timestamp}`));

  const addIfPresent = (
    id: string,
    type: string,
    label: string,
    rawTs: TimestampLike | undefined,
  ) => {
    const ms = toMillis(rawTs);
    if (ms === null) return;
    const iso = new Date(ms).toISOString();
    if (seenKeys.has(`${type}:${iso}`)) return;
    // Also skip if backendEvents already logged the same type
    if (entries.some((e) => e.type === type)) return;
    seenKeys.add(`${type}:${iso}`);
    entries.push({ id, type, label, timestamp: iso });
  };

  addIfPresent(
    "derived-created",
    "booking_created",
    "Booking request created",
    input.booking.createdAt,
  );
  if (input.payment?.status === "paid") {
    addIfPresent(
      "derived-paid",
      "payment_captured",
      "Payment verified & captured",
      input.payment.updatedAt ?? input.booking.confirmedAt,
    );
  } else if (input.payment?.status === "failed") {
    addIfPresent(
      "derived-pay-failed",
      "payment_failed",
      "Payment attempt failed",
      input.payment.updatedAt ?? input.payment.createdAt,
    );
  }
  addIfPresent(
    "derived-confirmed",
    "booking_confirmed",
    "Reservation confirmed",
    input.booking.confirmedAt,
  );
  addIfPresent("derived-checked-in", "checked_in", "Guest checked in", input.booking.checkedInAt);
  addIfPresent(
    "derived-checked-out",
    "checked_out",
    "Guest checked out",
    input.booking.checkedOutAt,
  );
  addIfPresent("derived-completed", "stay_completed", "Stay completed", input.booking.completedAt);
  addIfPresent(
    "derived-cancelled",
    "booking_cancelled",
    "Reservation cancelled",
    input.booking.cancelledAt,
  );
  if (input.refund) {
    addIfPresent(
      "derived-refund",
      input.refund.status === "processed" ? "refund_processed" : "refund_queued",
      formatRefundStatusLabel(input.refund, input.booking.status),
      input.refund.updatedAt ?? input.refund.createdAt,
    );
  }

  return entries.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
}

function nightsBetween(checkIn: string, checkOut: string) {
  const start = new Date(`${checkIn}T00:00:00Z`).getTime();
  const end = new Date(`${checkOut}T00:00:00Z`).getTime();
  return Math.max(1, Math.round((end - start) / 86_400_000));
}

function formatLongDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-IN", {
      weekday: "long",
      month: "short",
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
    booking.guestBreakdown?.adults ??
    booking.adults ??
    (typeof booking.guestCount === "number" ? booking.guestCount : 0);
  const children = raw?.children ?? booking.guestBreakdown?.children ?? booking.children ?? 0;
  const infants = raw?.infants ?? booking.guestBreakdown?.infants ?? booking.infants ?? 0;
  const childAges = raw?.childAges ?? booking.childAges ?? [];
  const parts = [`${adults} adult${adults === 1 ? "" : "s"}`];
  if (children) {
    const ages = childAges.length ? ` (${childAges.join(" and ")} years old)` : "";
    parts.push(`${children} child${children === 1 ? "" : "ren"}${ages}`);
  }
  if (infants) parts.push(`${infants} infant${infants === 1 ? "" : "s"}`);
  return parts.join(", ");
}

function resolveCancellationTiers(
  booking: BookingView,
  fallbackPolicyName?: string,
): {
  policyLabel: string;
  tiers: Array<{ hoursBeforeCheckIn: number; refundPercent: number }>;
} {
  const rawName = (booking.cancellationPolicySnapshot?.name || fallbackPolicyName || "moderate")
    .trim()
    .toLowerCase();
  const policyLabel =
    rawName === "flexible"
      ? "Flexible"
      : rawName === "strict"
        ? "Strict"
        : rawName === "moderate"
          ? "Moderate"
          : rawName.charAt(0).toUpperCase() + rawName.slice(1);
  const snapshotTiers = [...(booking.cancellationPolicySnapshot?.tiers ?? [])].sort(
    (left, right) => right.hoursBeforeCheckIn - left.hoursBeforeCheckIn,
  );
  if (snapshotTiers.length) {
    return { policyLabel, tiers: snapshotTiers };
  }
  if (rawName === "flexible") {
    return {
      policyLabel,
      tiers: [
        { hoursBeforeCheckIn: 48, refundPercent: 100 },
        { hoursBeforeCheckIn: 0, refundPercent: 50 },
      ],
    };
  }
  if (rawName === "strict") {
    return {
      policyLabel,
      tiers: [
        { hoursBeforeCheckIn: 336, refundPercent: 100 },
        { hoursBeforeCheckIn: 168, refundPercent: 50 },
      ],
    };
  }
  return {
    policyLabel,
    tiers: [
      { hoursBeforeCheckIn: 168, refundPercent: 100 },
      { hoursBeforeCheckIn: 72, refundPercent: 50 },
    ],
  };
}

function formatDurationHuman(hours: number): string {
  if (hours <= 0) return "check-in time";
  if (hours >= 24 && hours % 24 === 0) {
    const days = hours / 24;
    return `${days} ${days === 1 ? "day" : "days"}`;
  }
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

function getCancellationDetails(
  booking: BookingView,
  total: number,
  fallbackPolicyName?: string,
  fallbackCheckInTime?: string,
) {
  const { policyLabel, tiers } = resolveCancellationTiers(booking, fallbackPolicyName);
  const freeTier = tiers.find((tier) => tier.refundPercent === 100);
  const checkInClock =
    extractTime(booking.cancellationPolicySnapshot?.checkInTime || fallbackCheckInTime) || "14:00";
  const arrival = new Date(`${booking.checkIn}T${checkInClock}:00+05:30`);
  const hasValidArrival = Number.isFinite(arrival.getTime());
  const now = Date.now();
  const freeUntil =
    freeTier && hasValidArrival
      ? new Date(arrival.getTime() - freeTier.hoursBeforeCheckIn * 60 * 60 * 1000)
      : null;
  const partialTiers = tiers.filter((tier) => tier.refundPercent > 0 && tier.refundPercent < 100);
  const lastTier = tiers[tiers.length - 1];
  const cutoffDate =
    lastTier && hasValidArrival
      ? new Date(arrival.getTime() - lastTier.hoursBeforeCheckIn * 60 * 60 * 1000)
      : null;

  const scheduleParts = [
    freeTier
      ? `Full refund (100%) if cancelled at least ${formatDurationHuman(freeTier.hoursBeforeCheckIn)} before check-in`
      : null,
    ...partialTiers.map((tier) =>
      freeTier && tier.hoursBeforeCheckIn > 0
        ? `${tier.refundPercent}% refund when cancelled ${formatDurationHuman(tier.hoursBeforeCheckIn)} to ${formatDurationHuman(freeTier.hoursBeforeCheckIn)} before check-in`
        : freeTier && tier.hoursBeforeCheckIn === 0
          ? `${tier.refundPercent}% refund when cancelled within ${formatDurationHuman(freeTier.hoursBeforeCheckIn)} before check-in`
          : `${tier.refundPercent}% refund at least ${formatDurationHuman(tier.hoursBeforeCheckIn)} before check-in`,
    ),
    lastTier && lastTier.hoursBeforeCheckIn > 0
      ? `Non-refundable within ${formatDurationHuman(lastTier.hoursBeforeCheckIn)} of check-in or on no-show`
      : "Non-refundable after check-in or on no-show",
  ].filter(Boolean);
  const humanScheduleText = scheduleParts.join("; ") + ".";

  const freeActive = Boolean(freeUntil && freeUntil.getTime() > now);
  const futurePartialTiers = hasValidArrival
    ? partialTiers.filter(
      (tier) => arrival.getTime() - tier.hoursBeforeCheckIn * 60 * 60 * 1000 > now,
    )
    : [];

  type RuleItem = { title: string; detail: string; dot: "green" | "amber" | "red" | "slate" };
  let tone: "free" | "partial" | "non_refundable";
  let headline: string;
  let summary: string;
  let description: string;
  const rules: RuleItem[] = [];

  if (!hasValidArrival) {
    tone = "free";
    headline = `${policyLabel} cancellation policy`;
    summary = "Standard cancellation & refund windows apply based on your check-in date.";
    description = `${policyLabel} cancellation terms apply. Eligible refunds are processed within 5–7 business days.`;
    rules.push({
      title: `${policyLabel} rules`,
      detail: humanScheduleText,
      dot: "slate",
    });
    rules.push({
      title: "Refund processing",
      detail:
        "Eligible refunds are credited back to your original payment method in 5–7 business days.",
      dot: "slate",
    });
  } else if (freeActive && freeUntil) {
    tone = "free";
    headline = `Free cancellation until ${formatDeadline(freeUntil)}`;
    summary = `Cancel on or before this time for a 100% full refund (${formatINR(total)}).`;
    description = `You can cancel for free until ${formatDeadline(freeUntil)}. After that, ${policyLabel.toLowerCase()} policy deductions apply and eligible refunds are processed within 5–7 business days.`;
    rules.push({
      title: "Free cancellation (100% refund)",
      detail: `Until ${formatDeadline(freeUntil)} — full refund of ${formatINR(total)} (₹0 fee).`,
      dot: "green",
    });
    let prevCutoff = freeUntil;
    futurePartialTiers.forEach((tier) => {
      const tierCutoff = new Date(arrival.getTime() - tier.hoursBeforeCheckIn * 60 * 60 * 1000);
      const refundAmount = Math.round((total * tier.refundPercent) / 100);
      const feeAmount = Math.max(0, total - refundAmount);
      rules.push({
        title: `Partial refund (${tier.refundPercent}% refund)`,
        detail: `${formatDeadline(prevCutoff)} to ${formatDeadline(tierCutoff)} — ${formatINR(refundAmount)} refunded (${formatINR(feeAmount)} fee).`,
        dot: "amber",
      });
      prevCutoff = tierCutoff;
    });
    rules.push({
      title: "Non-refundable (No refund)",
      detail: cutoffDate
        ? `After ${formatDeadline(cutoffDate)} or on no-show — ₹0 refund.`
        : "After check-in or on no-show — ₹0 refund.",
      dot: "red",
    });
    rules.push({
      title: "Refund processing",
      detail:
        "Eligible refunds are credited to your original payment method within 5–7 business days.",
      dot: "slate",
    });
  } else if (futurePartialTiers.length > 0) {
    const activeTier = futurePartialTiers[0];
    const activeCutoff = new Date(
      arrival.getTime() - activeTier.hoursBeforeCheckIn * 60 * 60 * 1000,
    );
    const activeRefund = Math.round((total * activeTier.refundPercent) / 100);
    tone = "partial";
    headline = `${activeTier.refundPercent}% refund (${formatINR(activeRefund)}) until ${formatDeadline(activeCutoff)}`;
    summary =
      "Free cancellation has ended. Cancelling before this deadline still qualifies for a partial refund.";
    description = `Free cancellation has ended. Cancelling before ${formatDeadline(activeCutoff)} qualifies for a ${activeTier.refundPercent}% refund (${formatINR(activeRefund)}).`;
    let prevCutoff: Date | null = null;
    futurePartialTiers.forEach((tier, idx) => {
      const tierCutoff = new Date(arrival.getTime() - tier.hoursBeforeCheckIn * 60 * 60 * 1000);
      const refundAmount = Math.round((total * tier.refundPercent) / 100);
      const feeAmount = Math.max(0, total - refundAmount);
      rules.push({
        title: `Partial refund (${tier.refundPercent}% refund)`,
        detail:
          idx === 0 || !prevCutoff
            ? `Until ${formatDeadline(tierCutoff)} — ${formatINR(refundAmount)} refunded (${formatINR(feeAmount)} fee).`
            : `${formatDeadline(prevCutoff)} to ${formatDeadline(tierCutoff)} — ${formatINR(refundAmount)} refunded (${formatINR(feeAmount)} fee).`,
        dot: "amber",
      });
      prevCutoff = tierCutoff;
    });
    rules.push({
      title: "Non-refundable (No refund)",
      detail: cutoffDate
        ? `After ${formatDeadline(cutoffDate)} or on no-show — ₹0 refund.`
        : "After check-in or on no-show — ₹0 refund.",
      dot: "red",
    });
    rules.push({
      title: "Refund processing",
      detail:
        "Eligible refunds are credited to your original payment method within 5–7 business days.",
      dot: "slate",
    });
  } else {
    tone = "non_refundable";
    const cutoffText =
      lastTier && lastTier.hoursBeforeCheckIn > 0
        ? `within ${formatDurationHuman(lastTier.hoursBeforeCheckIn)} of check-in`
        : "past the check-in cutoff";
    headline = "Non-refundable if cancelled now";
    summary = `Check-in (${formatShortDay(booking.checkIn)}, ${formatTime(checkInClock)}) is ${cutoffText} under this ${policyLabel} policy.`;
    description =
      "The free and partial cancellation cutoffs for this reservation have passed. Cancelling now is non-refundable under the property's policy.";
    rules.push({
      title: "If you cancel now",
      detail: "No refund (₹0), as the cancellation cutoff for this stay has passed.",
      dot: "red",
    });
    rules.push({
      title: `${policyLabel} policy rules`,
      detail: humanScheduleText,
      dot: "slate",
    });
    rules.push({
      title: "Refund processing",
      detail:
        "For eligible cancellations, refunds take 5–7 business days to your original payment method.",
      dot: "slate",
    });
  }

  const costs =
    freeActive && freeUntil
      ? [
        { label: `until ${formatDeadline(freeUntil)}`, amount: 0 },
        ...tiers
          .filter((tier) => tier.refundPercent < 100)
          .map((tier) => ({
            label: `from ${formatDeadline(new Date(arrival.getTime() - tier.hoursBeforeCheckIn * 60 * 60 * 1000))}`,
            amount: Math.round((total * (100 - tier.refundPercent)) / 100),
          })),
      ]
      : futurePartialTiers.length > 0
        ? futurePartialTiers.map((tier) => ({
          label: `until ${formatDeadline(new Date(arrival.getTime() - tier.hoursBeforeCheckIn * 60 * 60 * 1000))}`,
          amount: Math.round((total * (100 - tier.refundPercent)) / 100),
        }))
        : [{ label: "current cancellation fee (non-refundable)", amount: total }];

  return { policyBadge: policyLabel, tone, headline, summary, description, rules, costs };
}

function getEstimatedRefundAmount(
  booking: BookingView,
  total: number,
  fallbackPolicyName?: string,
  fallbackCheckInTime?: string,
): number {
  const { tiers } = resolveCancellationTiers(booking, fallbackPolicyName);
  if (!tiers.length) return total;
  const checkInClock =
    extractTime(booking.cancellationPolicySnapshot?.checkInTime || fallbackCheckInTime) || "14:00";
  const arrival = new Date(`${booking.checkIn}T${checkInClock}:00+05:30`).getTime();
  if (!Number.isFinite(arrival)) return total;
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
    timeZone: PROPERTY_TIMEZONE,
    month: "short",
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
        partially_refunded: "Partially refunded",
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
    completed: {
      label: "Completed",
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
    cancelled_by_guest: {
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

function toFiniteNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function normalizePropertyImages(...sources: Array<unknown>): string[] {
  for (const source of sources) {
    if (!Array.isArray(source)) continue;
    const urls = source
      .map((item): string => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const o = item as { url?: unknown; src?: unknown; downloadURL?: unknown };
          const v = o.url ?? o.src ?? o.downloadURL;
          return typeof v === "string" ? v : "";
        }
        return "";
      })
      .filter((u) => u.trim().length > 0);
    if (urls.length) return urls;
  }
  return [];
}