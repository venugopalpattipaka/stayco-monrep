import { ErrorState } from "@/components/ErrorState";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  loadRazorpay,
  openRazorpayCheckout,
  startBooking,
  type GuestDetails,
} from "@/services/bookingService";
import { getProfileDetails } from "@/services/authService";
import {
  startIndividualBooking,
  startMultiIndividualBooking,
  individualCommand,
} from "@/services/individualBookingService";
import { httpsCallable } from "firebase/functions";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import { firebaseFunctions, firestore } from "@/lib/firebase";
import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/Modal";
import { invalidatePropertySearchCache } from "@/hooks/usePropertySearch";
import { publicPropertyRepository } from "@/services/propertyService";
import { validateCoupon } from "@/services/couponService";
import { calculateQuote } from "@/services/pricing";
import type { Property } from "@/types/property";
import { formatINR } from "@/utils/format";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  getSessionMirror,
  isNativePlatform,
  removeSessionMirror,
  setSessionMirror,
} from "@/platform";
import { GuestAddOnsSelector } from "@/components/GuestAddOnsSelector";
import {
  calculateSelectedAddOns,
  type SelectedAddOnInput,
} from "../../functions/src/domain/addOns";
import { calculateSlabGstForUnits } from "../../functions/src/domain/gst";
import {
  PhoneOtpVerifier,
  isPhoneVerified,
  normalizeIndianMobile,
} from "@/components/PhoneOtpVerifier";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  ShieldCheck,
  Tag,
  User as UserIcon,
  Users,
} from "lucide-react";

export function CheckoutPage({
  propertyIdOverride,
  initialProperty,
}: {
  propertyIdOverride?: string;
  initialProperty?: Property | null;
} = {}) {
  const { propertyId: routePropertyId = "" } = useParams();
  const propertyId = propertyIdOverride ?? routePropertyId;
  const [params] = useSearchParams();
  const { user, isConfigured, profileData, verifiedPhones } = useAuth();
  const navigate = useNavigate();
  const checkoutDraftKey = `stayco-checkout-draft:${propertyId}:${params.toString()}`;
  const [guest, setGuest] = useState<GuestDetails>(() => {
    const fallback = {
      fullName:
        (profileData?.displayName && profileData.displayName !== "Guest"
          ? profileData.displayName
          : user?.displayName) ?? "",
      email: user?.email ?? "",
      phone: profileData?.mobileNumber || profileData?.alternateMobileNumber || user?.phoneNumber || "",
    };
    try {
      const saved = JSON.parse(sessionStorage.getItem(checkoutDraftKey) ?? "null");
      return saved?.guest && typeof saved.guest === "object"
        ? {
          fullName:
            typeof saved.guest.fullName === "string" && saved.guest.fullName
              ? saved.guest.fullName
              : fallback.fullName,
          email:
            typeof saved.guest.email === "string" && saved.guest.email
              ? saved.guest.email
              : fallback.email,
          phone:
            typeof saved.guest.phone === "string" && saved.guest.phone
              ? saved.guest.phone
              : fallback.phone,
        }
        : fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    if (!user) return;
    if (profileData) {
      setGuest((current) => ({
        fullName:
          current.fullName ||
          (profileData.displayName && profileData.displayName !== "Guest"
            ? profileData.displayName
            : user.displayName) ||
          "",
        email: current.email || user.email || "",
        phone:
          current.phone ||
          profileData.mobileNumber ||
          profileData.alternateMobileNumber ||
          user.phoneNumber ||
          "",
      }));
      return;
    }
    let active = true;
    void getProfileDetails()
      .then((profile) => {
        if (!active) return;
        setGuest((current) => ({
          fullName: current.fullName || profile.displayName || user.displayName || "",
          email: current.email || user.email || "",
          phone:
            current.phone ||
            profile.mobileNumber ||
            profile.alternateMobileNumber ||
            user.phoneNumber ||
            "",
        }));
      })
      .catch(() => {
        if (!active) return;
        setGuest((current) => ({
          ...current,
          email: current.email || user.email || "",
          phone: current.phone || user.phoneNumber || "",
        }));
      });
    return () => {
      active = false;
    };
  }, [profileData, user]);
  const [arrivalTime, setArrivalTime] = useState("");
  const [specialRequests, setSpecialRequests] = useState("");
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const isPreferencesActive = preferencesOpen || Boolean(arrivalTime || specialRequests);
  const [accepted, setAccepted] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(checkoutDraftKey) ?? "null")?.accepted === true;
    } catch {
      return false;
    }
  });
  const [couponCode, setCouponCode] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(checkoutDraftKey) ?? "null")?.couponCode ?? "";
    } catch {
      return "";
    }
  });
  const [couponMessage, setCouponMessage] = useState("");
  const [couponPercent, setCouponPercent] = useState<number | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  function applyCoupon() {
    setCouponBusy(true);
    setCouponMessage("");
    void validateCoupon(couponCode, propertyId)
      .then((result) => {
        setCouponPercent(result.discountPercent);
        setCouponMessage(`${result.discountPercent}% discount will be applied.`);
        toast.success(`${result.discountPercent}% discount applied!`);
      })
      .catch((reason) => {
        setCouponPercent(null);
        const rawMsg = reason instanceof Error ? reason.message : "Coupon is not valid.";
        const msg = rawMsg.replace(/\s*\[\d{3}\]\s*$/, "").trim() || "Coupon is not valid.";
        setCouponMessage(msg);
        toast.error(msg);
      })
      .finally(() => setCouponBusy(false));
  }
  useEffect(() => {
    sessionStorage.setItem(checkoutDraftKey, JSON.stringify({ guest, accepted, couponCode }));
  }, [checkoutDraftKey, guest, accepted, couponCode]);
  const [error, setError] = useState<string | null>(null);
  const [availabilityConflict, setAvailabilityConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!busy) return;
    const timer = setTimeout(() => setSlow(true), 10000);
    return () => clearTimeout(timer);
  }, [busy, progress]);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [selectedAddOns, setSelectedAddOns] = useState<SelectedAddOnInput[]>(() => {
    try {
      const raw = params.get("addOns");
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter(
          (item): item is SelectedAddOnInput =>
            typeof item?.addOnId === "string" && Number(item?.quantity) > 0,
        )
        : [];
    } catch {
      return [];
    }
  });
  const [property, setProperty] = useState<Property | null>(() => {
    if (
      initialProperty &&
      (initialProperty.id === propertyId || initialProperty.slug === propertyId)
    ) {
      return initialProperty;
    }
    return null;
  });
  const [rulesError, setRulesError] = useState("");
  const [rulesRevision, setRulesRevision] = useState(0);
  const preloadedUnitsRef = useRef<Array<{
    id: string;
    name: string;
    unitTypeId: string;
    status: string;
    maxGuests: number;
  }> | null>(null);
  const preloadedUnitsPromiseRef = useRef<Promise<
    Array<{
      id: string;
      name: string;
      unitTypeId: string;
      status: string;
      maxGuests: number;
    }>
  > | null>(null);
  const isRequestBookingMode = params.get("bookingMode") === "request";
  useEffect(() => {
    if (!isRequestBookingMode) {
      void loadRazorpay().catch(() => { });
    }
  }, [isRequestBookingMode]);
  useEffect(() => {
    preloadedUnitsRef.current = null;
    preloadedUnitsPromiseRef.current = null;
    const isValidParamId = (id: unknown): id is string =>
      typeof id === "string" &&
      id !== "undefined" &&
      id !== "null" &&
      id.trim().length > 0 &&
      !id.includes(" ");
    if (!property || isValidParamId(params.get("unitId"))) return;
    // Skip preloading unit list when URL selections already contain valid unitIds for all units.
    try {
      const rawSelections = params.get("unitSelections") || params.get("selectedUnits") || "";
      if (rawSelections) {
        const parsed = JSON.parse(rawSelections);
        if (
          Array.isArray(parsed) &&
          parsed.length > 0 &&
          parsed.every(
            (u) =>
              typeof u?.name === "string" &&
              Number(u?.quantity) > 0 &&
              isValidParamId(u?.unitId) &&
              u.unitId !== u.name,
          )
        ) {
          return;
        }
      }
    } catch {
      // fall through to preload
    }
    const isIndividual = Boolean(
      property.individualUnitBookingEnabled === true ||
      property.inventoryVersion === 2 ||
      (property.units && property.units.length > 0),
    );
    if (!isIndividual) return;
    let active = true;
    const canonicalId = property.id || propertyId;
    const paramCheckIn = params.get("checkIn") ?? "";
    const paramCheckOut = params.get("checkOut") ?? "";
    const paramGuests = Math.max(1, Number(params.get("guests") ?? 2) || 2);
    if (!paramCheckIn || !paramCheckOut) return;
    const preloadPromise = (async () => {
      // Query the warm individualBooking("list") endpoint (minInstances: 1, 30s cached).
      // Guests cannot read `propertyUnits` directly under Firestore rules, so skipping
      // the doomed Firestore query avoids an unnecessary permission-denied round-trip.
      if (firebaseFunctions) {
        try {
          const available = await individualCommand<{
            units: {
              unitId?: string;
              unitTypeId?: string;
              unitName?: string;
              available?: boolean;
              maxGuests?: number;
            }[];
          }>("list", {
            propertyId: canonicalId,
            checkIn: paramCheckIn,
            checkOut: paramCheckOut,
            guests: paramGuests,
          });
          const units = (available.units ?? [])
            .filter((u) => Boolean(u.unitId))
            .map((u) => {
              const uid = String(u.unitId);
              return {
                id: uid,
                name: String(u.unitName ?? ""),
                unitTypeId: String(u.unitTypeId ?? uid),
                status: u.available === false ? "unavailable" : "available",
                maxGuests: Number(u.maxGuests ?? 2),
              };
            });
          if (active && units.length > 0) preloadedUnitsRef.current = units;
          return units;
        } catch {
          // handled at submit fallback if needed
        }
      }
      return [];
    })();
    preloadedUnitsPromiseRef.current = preloadPromise;
    return () => {
      active = false;
    };
  }, [property, propertyId, params]);
  useEffect(() => {
    let active = true;
    if (
      initialProperty &&
      (initialProperty.id === propertyId || initialProperty.slug === propertyId)
    ) {
      setProperty(initialProperty);
      setRulesError("");
      return;
    }
    setProperty(null);
    setRulesError("");
    setRulesAccepted(false);
    publicPropertyRepository
      .getBySlug(propertyId)
      .then((value) => {
        if (!active) return;
        if (value) setProperty(value);
        else setRulesError("This property is no longer available.");
      })
      .catch(() => {
        if (active) setRulesError("Could not load the property house rules. Please retry.");
      });
    return () => {
      active = false;
    };
  }, [propertyId, rulesRevision, initialProperty]);
  const [requestKey, setRequestKey] = useState(() => {
    const key = `stayco-unit-checkout:${propertyId}:${params.toString()}`;
    try {
      const existing = getSessionMirror(key);
      if (existing) {
        if (existing.startsWith("{")) {
          const parsed = JSON.parse(existing);
          if (parsed?.key && parsed?.createdAt && Date.now() - parsed.createdAt < 12 * 60 * 1000) {
            return String(parsed.key);
          }
        }
      }
    } catch {
      // fallback
    }
    const created = crypto.randomUUID();
    try {
      setSessionMirror(key, JSON.stringify({ key: created, createdAt: Date.now() }));
    } catch {
      // ignore
    }
    return created;
  });

  // On native mobile, recover if the app returns from an external UPI intent or OS pause
  // after the Razorpay webhook already settled the booking in Firestore.
  useEffect(() => {
    if (!isNativePlatform() || !firestore) return;
    let active = true;
    let listenerHandle: { remove: () => Promise<void> } | null = null;
    const checkPendingPayment = async () => {
      try {
        const raw = getSessionMirror("stayco-pending-payment");
        if (!raw) return;
        const pending = JSON.parse(raw) as { bookingId?: string; createdAt?: number };
        if (
          !pending?.bookingId ||
          !pending.createdAt ||
          Date.now() - pending.createdAt > 20 * 60 * 1000
        ) {
          removeSessionMirror("stayco-pending-payment");
          return;
        }
        const snap = await getDoc(doc(firestore!, "bookings", pending.bookingId));
        if (!active || !snap.exists()) return;
        const st = String(snap.data()?.status ?? "");
        if (["confirmed", "refund_pending", "checked_in"].includes(st)) {
          removeSessionMirror("stayco-pending-payment");
          navigate(`/booking/${pending.bookingId}`, {
            replace: true,
            state: { paymentStatus: st },
          });
        }
      } catch {
        // ignore transient resume read failures
      }
    };
    void import("@capacitor/app")
      .then(({ App }) =>
        App.addListener("appStateChange", ({ isActive }) => {
          if (isActive && active) void checkPendingPayment();
        }),
      )
      .then((handle) => {
        if (active) listenerHandle = handle;
        else void handle.remove();
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (listenerHandle) void listenerHandle.remove();
    };
  }, [navigate]);

  function rotateRequestKey(): string {
    const key = `stayco-unit-checkout:${propertyId}:${params.toString()}`;
    const fresh = crypto.randomUUID();
    try {
      setSessionMirror(key, JSON.stringify({ key: fresh, createdAt: Date.now() }));
    } catch {
      // ignore
    }
    setRequestKey(fresh);
    return fresh;
  }
  const checkIn = params.get("checkIn") ?? "";
  const checkOut = params.get("checkOut") ?? "";
  const guests = Number(params.get("guests") ?? 1);
  const adults = Math.max(1, Number(params.get("adults") ?? guests));
  const children = Math.max(0, Number(params.get("children") ?? 0));
  const infants = Math.max(0, Number(params.get("infants") ?? 0));
  const propertyTitle = params.get("propertyTitle") ?? "Your selected stay";
  const bookingMode = params.get("bookingMode") === "request" ? "request" : "instant";
  let selectedUnits: {
    name: string;
    quantity: number;
    unitId?: string;
    unitTypeId?: string;
    pricePerNight?: number;
    maxGuests?: number;
  }[] = [];
  try {
    const rawSelections = params.get("unitSelections") || params.get("selectedUnits") || "[]";
    const parsed = JSON.parse(rawSelections);
    if (Array.isArray(parsed))
      selectedUnits = parsed
        .filter(
          (
            unit,
          ): unit is {
            name: string;
            quantity: number;
            unitId?: string;
            unitTypeId?: string;
            pricePerNight?: number;
            maxGuests?: number;
          } => typeof unit?.name === "string" && Number(unit?.quantity) > 0,
        )
        .map((unit) => ({
          name: unit.name,
          quantity: Number(unit.quantity),
          ...(typeof unit.unitId === "string" &&
            unit.unitId &&
            unit.unitId !== "undefined" &&
            unit.unitId !== "null" &&
            unit.unitId !== unit.name
            ? { unitId: unit.unitId }
            : {}),
          ...(typeof unit.unitTypeId === "string" &&
            unit.unitTypeId &&
            unit.unitTypeId !== "undefined" &&
            unit.unitTypeId !== "null"
            ? { unitTypeId: unit.unitTypeId }
            : {}),
          ...(Number.isFinite(Number(unit.pricePerNight))
            ? { pricePerNight: Number(unit.pricePerNight) }
            : {}),
          ...(Number.isFinite(Number(unit.maxGuests)) ? { maxGuests: Number(unit.maxGuests) } : {}),
        }));
  } catch {
    selectedUnits = [];
  }
  if (!isConfigured)
    return (
      <section className="mx-auto max-w-xl px-4 py-8">
        <ErrorState
          title="Bookings are not configured"
          description="Add the Firebase and Razorpay configuration before testing checkout."
        />
      </section>
    );
  if (!user)
    return (
      <section className="mx-auto max-w-xl px-4 py-8">
        <ErrorState
          title="Sign in to continue"
          description="Secure booking requires an authenticated StayCo account."
        />
        <Link
          to={`/login?redirect=${encodeURIComponent(`/checkout/${propertyId}?${params}`)}`}
          className="focus-ring mt-5 inline-flex rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white"
        >
          Sign in
        </Link>
      </section>
    );
  if (!checkIn || !checkOut)
    return (
      <section className="mx-auto max-w-xl px-4 py-8">
        <ErrorState
          title="Choose your stay dates"
          description="Return to the property page and add check-in and check-out dates."
        />
      </section>
    );
  const nights = checkoutNights(checkIn, checkOut);
  const selectedUnitCount =
    selectedUnits.reduce((total, unit) => total + unit.quantity, 0) ||
    (params.get("unitId") ? 1 : 1);
  const hasExplicitUnitRate = Boolean(
    (selectedUnits.length && selectedUnits.every((unit) => unit.pricePerNight != null)) ||
    (Number.isFinite(Number(params.get("unitPrice"))) && Number(params.get("unitPrice")) > 0),
  );
  let singleStayQuote: ReturnType<typeof calculateQuote> | null = null;
  if (!hasExplicitUnitRate && property && Number(property.pricePerNight ?? 0) > 0) {
    try {
      singleStayQuote = calculateQuote({
        checkIn,
        checkOut,
        guests,
        includedGuests: property.includedGuests ?? property.guests ?? guests,
        baseNightlyRate: Number(property.pricePerNight ?? 0),
        weekendNightlyRate: property.weekendNightlyRate,
        cleaningFee: Number(property.cleaningFee ?? 0),
        extraGuestFee: Number(property.extraGuestFee ?? 0),
        serviceFeePercent: 0,
        taxPercent: 0,
      });
    } catch {
      singleStayQuote = null;
    }
  }
  const unitRateAmount =
    selectedUnits.length && selectedUnits.every((unit) => unit.pricePerNight != null)
      ? selectedUnits.reduce((total, unit) => total + (unit.pricePerNight ?? 0) * unit.quantity, 0)
      : (Number.isFinite(Number(params.get("unitPrice"))) && Number(params.get("unitPrice")) > 0
        ? Number(params.get("unitPrice"))
        : Number(property?.pricePerNight ?? 0)) * selectedUnitCount;
  const unitsAmount = singleStayQuote ? singleStayQuote.accommodation : unitRateAmount * nights;
  const extraGuestAmount = singleStayQuote ? singleStayQuote.extraGuestFee : 0;
  const cleaningCharges = Math.max(0, Number(property?.cleaningFee ?? 0));
  const addOnsQuote = calculateSelectedAddOns(property?.addOns, selectedAddOns, {
    nights,
    guests,
  });
  const addOnsAmount = addOnsQuote.addOnsTotal;
  const expandedUnitLines =
    selectedUnits.length && selectedUnits.every((unit) => unit.pricePerNight != null)
      ? selectedUnits.flatMap((unit) =>
        Array.from({ length: Math.max(1, unit.quantity) }, () => ({
          nightlyTariffPerUnit: Number(unit.pricePerNight ?? 0),
          taxableAmount: Number(unit.pricePerNight ?? 0) * nights,
        })),
      )
      : [];
  const gstSummary =
    expandedUnitLines.length === 1
      ? calculateSlabGstForUnits([
        {
          nightlyTariffPerUnit:
            nights > 0
              ? (unitsAmount + extraGuestAmount) / nights
              : expandedUnitLines[0].nightlyTariffPerUnit,
          taxableAmount: unitsAmount + extraGuestAmount + addOnsAmount,
        },
      ])
      : expandedUnitLines.length > 1
        ? calculateSlabGstForUnits(expandedUnitLines, extraGuestAmount + addOnsAmount)
        : calculateSlabGstForUnits([
          {
            nightlyTariffPerUnit:
              (unitsAmount + extraGuestAmount) /
              Math.max(1, nights * Math.max(1, selectedUnitCount)),
            taxableAmount: unitsAmount + extraGuestAmount + addOnsAmount,
          },
        ]);
  const gstAmount = gstSummary.taxes;
  const totalAmount = unitsAmount + extraGuestAmount + cleaningCharges + addOnsAmount + gstAmount;
  const discountAmount = couponPercent ? Math.floor((totalAmount * couponPercent) / 100) : 0;
  const finalPrice = totalAmount - discountAmount;
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!accepted) {
      setError("Please acknowledge the terms and cancellation policy.");
      return;
    }
    if (!normalizeIndianMobile(guest.phone)) {
      setError("Enter a valid 10-digit Indian mobile number starting with 6-9.");
      return;
    }
    if (!isPhoneVerified(guest.phone, user?.phoneNumber, verifiedPhones)) {
      setError("Please verify your mobile number with OTP before continuing to payment.");
      return;
    }

    // When property is already loaded and has NO custom house rules,
    // bypass the redundant modal and proceed directly to reservation
    if (property && (!property.houseRules || property.houseRules.length === 0)) {
      setRulesAccepted(true);
      void confirmReservation(true);
      return;
    }

    // Otherwise (custom house rules present or property still loading),
    // open the modal and require explicit agreement
    setRulesAccepted(false);
    setRulesOpen(true);
    if (bookingMode === "instant")
      void loadRazorpay().catch(() => {
        /* A visible retry is handled before booking creation. */
      });
  }
  async function confirmReservation(skipRulesCheck = false) {
    const hasCustomRules = Boolean(property?.houseRules && property.houseRules.length > 0);
    const isRulesSatisfied = skipRulesCheck || !hasCustomRules || rulesAccepted;
    if (!property || !isRulesSatisfied || busy) return;
    setBusy(true);
    setError(null);
    setAvailabilityConflict(false);
    const clickStartedAt = performance.now();
    try {
      const sdkStartedAt = performance.now();
      let razorpaySdkMs = 0;
      const razorpayPromise =
        bookingMode === "instant"
          ? loadRazorpay()
              .catch(() => {})
              .finally(() => {
                razorpaySdkMs = Math.round(performance.now() - sdkStartedAt);
              })
          : Promise.resolve();
      const effectivePropertyId = property?.id || propertyId;
      const isIndividualProperty = Boolean(
        property?.individualUnitBookingEnabled === true ||
        property?.inventoryVersion === 2 ||
        (property?.units && property.units.length > 0),
      );
      const details = {
        propertyId: effectivePropertyId,
        checkIn,
        checkOut,
        guests,
        guestDetails: guest,
        specialRequests: specialRequests.trim() || undefined,
        estimatedArrivalTime: arrivalTime || undefined,
        ...(selectedAddOns.length ? { selectedAddOns } : {}),
        ...(couponPercent && couponCode.trim()
          ? { couponCode: couponCode.trim().toUpperCase() }
          : {}),
      };
      const isValidId = (id: string | null | undefined): id is string =>
        Boolean(
          id &&
          typeof id === "string" &&
          id !== "undefined" &&
          id !== "null" &&
          id.trim().length > 0 &&
          !id.includes(" "),
        );

      const rawUnitId = params.get("unitId");
      let unitId = isValidId(rawUnitId) ? rawUnitId : null;
      const rawUnitTypeId = params.get("unitTypeId");
      let unitTypeId = isValidId(rawUnitTypeId) ? rawUnitTypeId : unitId;

      let multiUnitSelections = selectedUnits
        .flatMap((unit) =>
          Array.from({ length: unit.quantity }, () =>
            isValidId(unit.unitId) && unit.unitId !== unit.name
              ? {
                unitId: unit.unitId,
                unitTypeId: isValidId(unit.unitTypeId) ? unit.unitTypeId : unit.unitId,
              }
              : null,
          ),
        )
        .filter((unit): unit is { unitId: string; unitTypeId: string } => unit !== null);

      if (!unitId && multiUnitSelections.length > 0) {
        unitId = multiUnitSelections[0].unitId;
        unitTypeId = multiUnitSelections[0].unitTypeId;
      }

      const canonicalPropertyId = property?.id || propertyId;
      const targetTotal = selectedUnits.reduce((total, unit) => total + unit.quantity, 0);

      if (
        isIndividualProperty &&
        ((selectedUnits.length > 0 && multiUnitSelections.length !== targetTotal) ||
          (!unitId && multiUnitSelections.length === 0) ||
          !isValidId(unitId) ||
          multiUnitSelections.some((s) => !isValidId(s.unitId)))
      ) {
        // 1. Reuse already-preloaded units from warm individualBooking("list") call
        if (preloadedUnitsRef.current?.length || preloadedUnitsPromiseRef.current) {
          try {
            let liveUnits = preloadedUnitsRef.current ?? [];
            if (!liveUnits.length && preloadedUnitsPromiseRef.current) {
              liveUnits = await preloadedUnitsPromiseRef.current.catch(() => []);
            }
            if (liveUnits.length > 0) {
              const availableUnits = liveUnits.filter((u) => u.status === "available");
              const pool = availableUnits.length > 0 ? availableUnits : liveUnits;
              if (pool.length > 0) {
                if (selectedUnits.length > 0) {
                  multiUnitSelections = [];
                  for (const selectedUnit of selectedUnits) {
                    const match =
                      pool.find(
                        (u) =>
                          u.name.toLowerCase() === selectedUnit.name.toLowerCase() ||
                          u.id === selectedUnit.unitId,
                      ) || pool[0];
                    for (let i = 0; i < selectedUnit.quantity; i++) {
                      multiUnitSelections.push({ unitId: match.id, unitTypeId: match.unitTypeId });
                    }
                  }
                }
                const first =
                  (selectedUnits.length > 0 &&
                    pool.find(
                      (u) =>
                        u.name.toLowerCase() === selectedUnits[0].name.toLowerCase() ||
                        u.id === selectedUnits[0].unitId,
                    )) ||
                  pool[0];
                unitId = first.id;
                unitTypeId = first.unitTypeId;
              }
            }
          } catch {
            // continue to fallback
          }
        }

        // 2. Fallback via warm individualCommand("list") before touching cold unitDetails
        if ((!unitId || multiUnitSelections.length !== targetTotal) && firebaseFunctions) {
          const available = await individualCommand<{
            units: {
              unitId?: string;
              unitTypeId?: string;
              unitName: string;
              available: boolean;
              maxGuests?: number;
            }[];
          }>("list", { propertyId: canonicalPropertyId, checkIn, checkOut, guests }).catch(() => ({
            units: [],
          }));
          const used = new Set<string>();
          if (selectedUnits.length > 0) {
            multiUnitSelections = [];
            for (const selectedUnit of selectedUnits) {
              const matches = available.units.filter(
                (unit) =>
                  unit.available &&
                  unit.unitName.toLowerCase() === selectedUnit.name.toLowerCase() &&
                  Boolean(unit.unitId) &&
                  !used.has(unit.unitId!),
              );
              matches.slice(0, selectedUnit.quantity).forEach((unit) => {
                const uid = unit.unitId!;
                const utid = isValidId(unit.unitTypeId) ? unit.unitTypeId : uid;
                used.add(uid);
                multiUnitSelections.push({ unitId: uid, unitTypeId: utid });
              });
            }
          }
          if (!unitId && multiUnitSelections.length === 0) {
            const match =
              available.units.find(
                (u) => u.available && Boolean(u.unitId) && (!u.maxGuests || u.maxGuests >= guests),
              ) || available.units.find((u) => u.available && Boolean(u.unitId));
            if (match?.unitId) {
              unitId = match.unitId;
              unitTypeId = isValidId(match.unitTypeId) ? match.unitTypeId : match.unitId;
            }
          }
        }

        // 3. Fallback to property.units array if documents are not created yet
        if ((!unitId || multiUnitSelections.length !== targetTotal) && property?.units?.length) {
          const submitted = property.units;
          if (selectedUnits.length > 0) {
            multiUnitSelections = [];
            for (const selectedUnit of selectedUnits) {
              const matched =
                submitted.find((u) => u.name.toLowerCase() === selectedUnit.name.toLowerCase()) ||
                submitted[0];
              const safeName = (matched?.name || selectedUnit.name)
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "_")
                .slice(0, 24);
              const fallbackId = `setup_${safeName}`;
              for (let i = 0; i < selectedUnit.quantity; i++) {
                multiUnitSelections.push({ unitId: fallbackId, unitTypeId: fallbackId });
              }
            }
          }
          if (!unitId && multiUnitSelections.length > 0) {
            unitId = multiUnitSelections[0].unitId;
            unitTypeId = multiUnitSelections[0].unitTypeId;
          }
        }
      }

      if (multiUnitSelections.length > 0 && !isValidId(unitId)) {
        unitId = multiUnitSelections[0].unitId;
        unitTypeId = multiUnitSelections[0].unitTypeId;
      }

      if (isIndividualProperty && !unitId && multiUnitSelections.length === 0) {
        throw new Error(
          "Please return to the property page and select an available unit for your stay.",
        );
      }

      const bookingPayload = {
        ...details,
        propertyId: canonicalPropertyId,
      };

      setProgress(bookingMode === "request" ? "Sending request..." : "Preparing payment...");

      let activeKey = requestKey;
      const attemptStart = async (keyToUse: string) => {
        if (multiUnitSelections.length > 1) {
          return startMultiIndividualBooking(
            {
              ...bookingPayload,
              unitSelections: multiUnitSelections,
              idempotencyKey: keyToUse,
            },
            setProgress,
          );
        }
        if (multiUnitSelections.length === 1 || unitId) {
          try {
            return await startIndividualBooking(
              {
                ...bookingPayload,
                unitId: multiUnitSelections[0]?.unitId || unitId!,
                unitTypeId: multiUnitSelections[0]?.unitTypeId || unitTypeId || unitId!,
                idempotencyKey: keyToUse,
              },
              setProgress,
            );
          } catch (individualErr) {
            const msg =
              individualErr instanceof Error ? individualErr.message : String(individualErr);
            if (
              msg.includes("Multi-unit booking is not enabled") ||
              msg.includes("Not an individual-unit booking")
            ) {
              return startBooking({ ...bookingPayload, idempotencyKey: keyToUse });
            }
            throw individualErr;
          }
        }
        try {
          return await startBooking({ ...bookingPayload, idempotencyKey: keyToUse });
        } catch (bookingErr) {
          const msg = bookingErr instanceof Error ? bookingErr.message : String(bookingErr);
          if (msg.includes("Select an individual unit before booking")) {
            const fallbackUnitId = unitId || property?.units?.[0]?.name || "setup_default_unit";
            return startIndividualBooking(
              {
                ...bookingPayload,
                unitId: fallbackUnitId,
                unitTypeId: fallbackUnitId,
                idempotencyKey: keyToUse,
              },
              setProgress,
            );
          }
          throw bookingErr;
        }
      };

      const unitResolveMs = Math.round(performance.now() - clickStartedAt);
      const backendStartedAt = performance.now();
      let backendCreateMs = 0;
      let started;
      try {
        const [_, bookingResult] = await Promise.all([
          razorpayPromise,
          attemptStart(activeKey).finally(() => {
            backendCreateMs = Math.round(performance.now() - backendStartedAt);
          }),
        ]);
        started = bookingResult;
      } catch (startErr) {
        const msg = startErr instanceof Error ? startErr.message : String(startErr);
        if (
          msg.toLowerCase().includes("payment window") ||
          msg.toLowerCase().includes("expired") ||
          msg.toLowerCase().includes("reconciliation")
        ) {
          setProgress("Preparing payment...");
          activeKey = rotateRequestKey();
          const retryStartedAt = performance.now();
          started = await attemptStart(activeKey);
          backendCreateMs = Math.round(performance.now() - retryStartedAt);
        } else {
          throw startErr;
        }
      }

      if (started.mode === "request") {
        setRulesOpen(false);
        navigate(`/booking/${started.bookingId}`);
        return;
      }
      if (!started.orderId || !started.amount || !started.currency || !started.keyId)
        throw new Error("Payment order could not be prepared.");

      // Close house rules modal BEFORE launching Razorpay checkout window
      setRulesOpen(false);

      const bookingTargetUrl = `/booking/${started.bookingId}`;
      setSessionMirror(
        "stayco-pending-payment",
        JSON.stringify({ bookingId: started.bookingId, propertyId, createdAt: Date.now() }),
      );
      console.info("[checkout.performance]", {
        totalClickToCheckoutMs: Math.round(performance.now() - clickStartedAt),
        unitResolveMs,
        backendCreateMs,
        razorpaySdkMs,
        multiUnit: multiUnitSelections.length > 1,
      });
      const checkoutResult = await openRazorpayCheckout(
        {
          bookingId: started.bookingId,
          orderId: started.orderId,
          amount: started.amount,
          currency: started.currency,
          keyId: started.keyId,
        },
        guest,
        setProgress,
        () => {
          // Immediately on payment success in Razorpay:
          // Ensure modal is closed, session is cleared, and navigate directly to confirmation!
          setRulesOpen(false);
          removeSessionMirror("stayco-pending-payment");
          removeSessionMirror(`stayco-unit-checkout:${propertyId}:${params.toString()}`);
          navigate(bookingTargetUrl, {
            replace: true,
            state: { paymentStatus: "payment_processing" },
          });
        },
      );
      removeSessionMirror("stayco-pending-payment");
      removeSessionMirror(`stayco-unit-checkout:${propertyId}:${params.toString()}`);
      // Payment flow completed. Navigate to the booking view.
      navigate(bookingTargetUrl, {
        replace: true,
        state: { paymentStatus: checkoutResult.status },
      });
    } catch (reason) {
      removeSessionMirror("stayco-pending-payment");
      const rawMessage =
        reason instanceof Error ? reason.message : "We could not start this booking.";
      const errCode =
        reason && typeof reason === "object" && "code" in reason
          ? String((reason as { code: unknown }).code)
          : "";
      const isDismissed =
        rawMessage.toLowerCase().includes("cancelled") ||
        rawMessage.toLowerCase().includes("not completed") ||
        rawMessage.toLowerCase().includes("dismiss");
      if (isDismissed) {
        rotateRequestKey();
        setError("Payment was cancelled. You can retry when ready.");
        setRulesOpen(false);
        return;
      }

      const isInventoryConflict =
        errCode === "functions/aborted" ||
        errCode === "aborted" ||
        /inventory is no longer available|were just booked|unit is unavailable|no longer available|\b409\b/i.test(
          rawMessage,
        );
      if (isInventoryConflict) {
        invalidatePropertySearchCache();
        rotateRequestKey();
        setRulesOpen(false);
        setAvailabilityConflict(true);
        const friendlyConflict =
          "Availability has changed — this stay or unit is no longer available for your selected dates. You have not been charged. Please choose different dates or search available stays.";
        setError(friendlyConflict);
        toast.error(friendlyConflict);
        return;
      }

      const cleanErrorMessage = rawMessage.replace(/\s*\[\d{3}\]\s*$/, "").trim();
      setError(cleanErrorMessage);
      if (params.get("unitId")) return;
      const checkoutPath = `/checkout/${propertyId}?${params.toString()}`;
      navigate(
        `/booking/failed?propertyId=${encodeURIComponent(propertyId)}&checkout=${encodeURIComponent(checkoutPath)}`,
        {
          replace: true,
          state: {
            error: cleanErrorMessage,
          },
        },
      );
    } finally {
      setBusy(false);
    }
  }
  function removeCoupon() {
    setCouponCode("");
    setCouponPercent(null);
    setCouponMessage("");
    toast.info("Coupon removed.");
  }
  return (
    <div
      className={`min-h-screen bg-[var(--color-surface,#f8fafc)]/50 ${isNativePlatform() ? "pb-28 pt-2" : "pb-16 pt-4 sm:pt-6"
        }`}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Top Header: Back Link (web) + Security Badge */}
        {isNativePlatform() ? (
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/80 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-xs">
              <ShieldCheck className="size-4 text-emerald-600" aria-hidden="true" />
              <span>256-bit SSL Secure Checkout</span>
            </div>
          </div>
        ) : (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-4">
            <Link
              to={`/properties/${property?.slug || propertyId}?checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}&guests=${guests}`}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-navy)] hover:text-amber-700 transition"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              <span>Back to property</span>
            </Link>
            <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/80 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 shadow-xs">
              <ShieldCheck className="size-4 text-emerald-600" aria-hidden="true" />
              <span>256-bit SSL Secure Checkout</span>
            </div>
          </div>
        )}

        {rulesOpen && (
          <Modal
            title="House rules"
            description={property?.title ?? propertyTitle}
            onClose={() => {
              if (!busy) setRulesOpen(false);
            }}
          >
            {busy && (
              <div role="status" className="mb-4 rounded-xl bg-[var(--color-surface)] p-3 text-sm">
                <p>{progress}</p>
                {slow && (
                  <p className="mt-2">
                    This step is taking longer than usual. Please keep this page open; do not submit
                    another booking.
                  </p>
                )}
              </div>
            )}
            {property ? (
              <>
                {property.houseRules && property.houseRules.length > 0 ? (
                  <>
                    <ul className="list-disc space-y-3 pl-5 text-sm text-slate-700">
                      {property.houseRules.map((rule, index) => (
                        <li key={index}>{rule}</li>
                      ))}
                    </ul>
                    <label className="mt-6 flex items-start gap-3 text-sm text-slate-800 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rulesAccepted}
                        disabled={busy}
                        onChange={(event) => setRulesAccepted(event.target.checked)}
                        className="mt-0.5 size-4 rounded border-slate-300 text-[var(--color-navy)] focus:ring-[var(--color-navy)] cursor-pointer"
                      />
                      <span>
                        I have reviewed the house rules for this property and agree to follow them.
                      </span>
                    </label>
                  </>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm text-slate-600">
                    <p className="font-semibold text-slate-800 mb-1">Standard Stay Guidelines</p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      The host has not added any additional house rules. Standard StayCo community
                      rules and property terms apply to your stay.
                    </p>
                  </div>
                )}
              </>
            ) : (
              <p role="status" className="text-sm text-slate-600">
                {rulesError || "Loading property house rules..."}
              </p>
            )}
            {rulesError && (
              <button
                type="button"
                className="mt-4 underline text-sm text-slate-600 hover:text-slate-900 cursor-pointer"
                onClick={() => setRulesRevision((value) => value + 1)}
              >
                Retry
              </button>
            )}
            {error && (
              <div role="alert" className="mt-4 rounded-xl bg-red-50 border border-red-200 p-3">
                <p className="text-sm text-red-700 font-medium">{error}</p>
                {error.toLowerCase().includes("select an available unit") && (
                  <Link
                    to={`/properties/${property?.slug || propertyId}?checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}&guests=${guests}#availability`}
                    className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-red-800 underline hover:text-red-900"
                  >
                    Return to property and choose a unit
                  </Link>
                )}
              </div>
            )}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => setRulesOpen(false)}
                className="min-h-[44px] rounded-xl sm:rounded-full border border-slate-300 px-4 py-2.5 sm:px-5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition active:scale-98 cursor-pointer"
              >
                Back to details
              </button>
              <button
                type="button"
                disabled={
                  !property || (Boolean(property.houseRules?.length) && !rulesAccepted) || busy
                }
                onClick={() => void confirmReservation(true)}
                title={
                  property?.houseRules?.length && !rulesAccepted
                    ? "Please accept the house rules to proceed"
                    : undefined
                }
                className="min-h-[44px] rounded-xl sm:rounded-full bg-[var(--color-navy)] px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50 transition active:scale-98 cursor-pointer"
              >
                {busy
                  ? "Preparing your booking..."
                  : !property || property.houseRules?.length
                    ? bookingMode === "request"
                      ? "Agree & send request"
                      : "Agree & continue to payment"
                    : bookingMode === "request"
                      ? "Send booking request"
                      : "Continue to payment"}
              </button>
            </div>
            {Boolean(property?.houseRules?.length) && !rulesAccepted && !busy && (
              <p className="mt-2 text-[11px] sm:text-xs text-amber-700 text-center sm:text-right">
                Please check the agreement box above to continue.
              </p>
            )}
          </Modal>
        )}

        {/* Real-World Checkout Form: Left column = Guest & Stay details; Right column (sticky) = Summary, Promo & Payment Button */}
        <form
          id="checkout-form"
          onSubmit={submit}
          className={`grid items-start ${isNativePlatform()
              ? "gap-3.5"
              : "gap-8 lg:grid-cols-[1fr_380px] xl:grid-cols-[1fr_420px]"
            }`}
        >
          {/* Left Column: Form Details & Policies (Compact Low-Scroll Layout) */}
          <div className="space-y-4">
            {/* Card 1: Your stay details - Compact Summary */}
            <div className="rounded-2xl border border-[var(--color-border)] bg-white p-4 sm:p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <Calendar className="size-4 text-[var(--color-navy)]" aria-hidden="true" />
                  <h2 className="font-display text-base sm:text-lg font-bold text-[var(--color-navy)]">
                    Stay summary
                  </h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {nights} night{nights === 1 ? "" : "s"}
                  </span>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                    {adults} guest{adults === 1 ? "" : "s"}
                  </span>
                </div>
              </div>

              {/* Compact 2-column Stay Dates */}
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 border border-slate-200/60 p-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Check-in
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm font-bold text-[var(--color-navy)]">
                    {formatDisplayDate(checkIn)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 flex items-center gap-1">
                    <Clock className="size-3 text-slate-400" aria-hidden="true" />
                    {property?.checkIn ? `From ${property.checkIn}` : "From 12:00 PM"}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200/60 p-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Check-out
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm font-bold text-[var(--color-navy)]">
                    {formatDisplayDate(checkOut)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 flex items-center gap-1">
                    <Clock className="size-3 text-slate-400" aria-hidden="true" />
                    {property?.checkOut ? `Until ${property.checkOut}` : "Until 10:00 AM"}
                  </p>
                </div>
              </div>

              {/* Selected Units chips if present */}
              {selectedUnits.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                  {selectedUnits.map((unit) => (
                    <span
                      key={unit.name}
                      className="inline-flex items-center gap-1 rounded-md bg-blue-50 border border-blue-200/60 px-2 py-0.5 text-xs font-semibold text-blue-800"
                    >
                      <Building2 className="size-3 text-blue-600" aria-hidden="true" />
                      {unit.name} × {unit.quantity}
                    </span>
                  ))}
                </div>
              )}
              {!selectedUnits.length && params.get("unitId") && (
                <div className="mt-2.5 flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 border border-blue-200/60 px-2 py-0.5 text-xs font-semibold text-blue-800">
                    <Building2 className="size-3 text-blue-600" aria-hidden="true" />
                    {params.get("unitName") ?? "Individual unit"}
                  </span>
                </div>
              )}
            </div>

            {/* Card 2: Guest Information Form - Compact Grid */}
            <div className="rounded-2xl border border-[var(--color-border)] bg-white p-4 sm:p-5 shadow-xs">
              <div className="border-b border-slate-100 pb-2 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-[var(--color-navy)]">
                    Guest details
                  </h2>
                  <p className="text-[11px] text-[var(--color-muted-text)]">
                    Confirmation voucher will be sent to this email & phone
                  </p>
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Field
                    label="Full name"
                    value={guest.fullName}
                    placeholder="e.g. Rahul Sharma"
                    icon={UserIcon}
                    autoComplete="name"
                    onChange={(value) => setGuest({ ...guest, fullName: value })}
                  />
                </div>
                <div>
                  <Field
                    label="Email"
                    type="email"
                    value={guest.email}
                    placeholder="name@example.com"
                    icon={Mail}
                    autoComplete="email"
                    onChange={(value) => setGuest({ ...guest, email: value })}
                  />
                </div>
                <div>
                  <Field
                    label="Phone"
                    type="tel"
                    value={guest.phone}
                    placeholder="10-digit mobile number"
                    icon={Phone}
                    autoComplete="tel"
                    onChange={(value) => setGuest({ ...guest, phone: value })}
                  />
                  <PhoneOtpVerifier
                    phone={guest.phone}
                    authPhone={user?.phoneNumber}
                    verifiedPhones={verifiedPhones}
                    onVerified={() => {
                      if (
                        error?.toLowerCase().includes("mobile") ||
                        error?.toLowerCase().includes("otp")
                      ) {
                        setError(null);
                      }
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Card 2.5: Optional Stay Add-ons (Real-Time Booking Apps UX) */}
            <GuestAddOnsSelector
              addOns={property?.addOns}
              selected={selectedAddOns}
              nights={nights}
              guests={guests}
              onChange={(next) => {
                setSelectedAddOns(next);
                rotateRequestKey();
              }}
            />

            {/* Card 3: Special Requests & Arrival Preferences - Collapsible Accordion (Saves 220px!) */}
            <div className="rounded-2xl border border-[var(--color-border)] bg-white p-4 sm:p-5 shadow-xs">
              <button
                type="button"
                onClick={() => setPreferencesOpen((prev) => !prev)}
                className="flex w-full items-center justify-between text-left cursor-pointer group"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-blue-50 text-[#1b2e4b]">
                    <MessageSquare className="size-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--color-navy)] group-hover:text-blue-700 transition">
                      Special requests & arrival time
                    </h3>
                    <p className="text-[11px] text-[var(--color-muted-text)]">
                      {arrivalTime
                        ? `Arrival: ${arrivalTime}`
                        : "Optional preferences for your host"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-xs font-semibold text-blue-600">
                  <span>{isPreferencesActive ? "Hide" : "+ Add"}</span>
                  {isPreferencesActive ? (
                    <ChevronUp className="size-4" />
                  ) : (
                    <ChevronDown className="size-4" />
                  )}
                </div>
              </button>

              {isPreferencesActive && (
                <div className="mt-3.5 pt-3 border-t border-slate-100 space-y-3">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                      Estimated arrival time
                    </label>
                    <select
                      value={arrivalTime}
                      onChange={(e) => setArrivalTime(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs sm:text-sm font-medium text-slate-800 outline-none focus:border-[#1b2e4b] focus:ring-1 focus:ring-[#1b2e4b] cursor-pointer"
                    >
                      <option value="">I don't know my arrival time yet</option>
                      <option value="11:00 AM - 01:00 PM">
                        11:00 AM – 01:00 PM (Early arrival)
                      </option>
                      <option value="01:00 PM - 03:00 PM">
                        01:00 PM – 03:00 PM (Standard check-in)
                      </option>
                      <option value="03:00 PM - 05:00 PM">03:00 PM – 05:00 PM</option>
                      <option value="05:00 PM - 07:00 PM">05:00 PM – 07:00 PM</option>
                      <option value="07:00 PM - 09:00 PM">07:00 PM – 09:00 PM</option>
                      <option value="After 09:00 PM">After 09:00 PM (Late night arrival)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                      Special requests (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={specialRequests}
                      onChange={(e) => setSpecialRequests(e.target.value)}
                      placeholder="e.g. Quiet room, ground floor preference for seniors, dietary preference..."
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#1b2e4b] focus:ring-1 focus:ring-[#1b2e4b]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Order Summary, Coupon & Price Breakdown with Primary Button Directly Below! */}
          <aside className="lg:sticky lg:top-8 space-y-4">
            <div className="rounded-2xl border border-[var(--color-border)] bg-white p-5 shadow-sm">
              {/* Price Summary Header - Clean MakeMyTrip/Booking.com Style */}
              <div className="border-b border-slate-100 pb-3.5 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-[var(--color-navy)]">
                    Price Summary
                  </h3>
                  <p className="text-xs text-slate-500 font-medium mt-0.5 truncate max-w-[240px]">
                    {property?.title ?? propertyTitle}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 shrink-0">
                  {nights}N · {adults} guest{adults === 1 ? "" : "s"}
                </span>
              </div>

              {/* Coupon Code Section */}
              <div className="py-4 border-b border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Tag className="size-3.5 text-amber-600" aria-hidden="true" />
                    Coupon code
                  </span>
                  {couponPercent && (
                    <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      {couponPercent}% OFF
                    </span>
                  )}
                </div>

                {couponPercent ? (
                  <div className="flex items-center justify-between rounded-xl bg-emerald-50/80 border border-emerald-200/80 px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-bold text-emerald-900 tracking-wide uppercase">
                          {couponCode}
                        </p>
                        <p className="text-[11px] text-emerald-700 font-medium">
                          {couponPercent}% discount applied
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={removeCoupon}
                      className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 underline px-1 py-0.5 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="flex gap-2">
                      <input
                        value={couponCode}
                        onChange={(event) => {
                          setCouponCode(event.target.value.toUpperCase());
                          setCouponPercent(null);
                          setCouponMessage("");
                        }}
                        placeholder="Enter coupon code"
                        aria-label="Coupon code"
                        className="focus-ring min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50/50 px-3 py-2 text-xs sm:text-sm font-medium uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:bg-white"
                      />
                      <button
                        type="button"
                        disabled={couponBusy || !couponCode.trim()}
                        onClick={applyCoupon}
                        title={!couponCode.trim() ? "Enter a coupon code to apply" : undefined}
                        className="min-h-[38px] rounded-xl bg-[var(--color-navy)] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#203759] active:scale-95 disabled:opacity-50 transition cursor-pointer"
                      >
                        {couponBusy ? "Checking..." : "Apply"}
                      </button>
                    </div>
                    {couponMessage && (
                      <p className="mt-2 text-xs font-medium text-red-600">{couponMessage}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Itemized Price Details */}
              <div id="checkout-price-details" data-price-breakdown="checkout" className="py-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-3">
                  Price details
                </h4>
                <dl className="space-y-2.5 text-xs sm:text-sm text-slate-600">
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-600">
                      Units × {nights} night{nights === 1 ? "" : "s"}
                    </dt>
                    <dd className="font-semibold text-slate-900">{formatINR(unitsAmount)}</dd>
                  </div>

                  {extraGuestAmount > 0 && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-600">Extra guest charges</dt>
                      <dd className="font-semibold text-slate-900">
                        {formatINR(extraGuestAmount)}
                      </dd>
                    </div>
                  )}

                  {cleaningCharges > 0 && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-600">Cleaning charges</dt>
                      <dd className="font-semibold text-slate-900">{formatINR(cleaningCharges)}</dd>
                    </div>
                  )}

                  {addOnsAmount > 0 && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-slate-600">
                        Add-ons &amp; extras ({addOnsQuote.lines.length})
                      </dt>
                      <dd className="font-semibold text-emerald-700">+{formatINR(addOnsAmount)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-600">GST ({gstSummary.slabLabel})</dt>
                    <dd className="font-semibold text-slate-900">{formatINR(gstAmount)}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-t border-slate-100 pt-2 font-medium text-slate-700">
                    <dt>Total amount</dt>
                    <dd className="font-semibold text-slate-900">{formatINR(totalAmount)}</dd>
                  </div>

                  {couponPercent && (
                    <div className="flex justify-between gap-4 text-emerald-700 font-medium">
                      <dt className="flex items-center gap-1">
                        <span>Discount ({couponPercent}%)</span>
                      </dt>
                      <dd className="font-bold">−{formatINR(discountAmount)}</dd>
                    </div>
                  )}

                  {/* Total Payable / Final Price */}
                  <div className="flex justify-between items-baseline border-t-2 border-slate-100 pt-3">
                    <div>
                      <dt className="text-sm font-bold text-slate-900">Final price</dt>
                      <dd className="text-[11px] text-slate-400">Includes all taxes & fees</dd>
                    </div>
                    <dd className="text-2xl font-black text-[var(--color-navy)] tracking-tight">
                      {formatINR(finalPrice)}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Any Booking or Payment Error Alert */}
              {error && !error.includes("terms") && (
                <div
                  role="alert"
                  className="mt-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs sm:text-sm text-red-700"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle
                      className="size-4 text-red-500 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="flex-1">
                      <p className="font-semibold text-red-800">{error}</p>
                      {availabilityConflict ? (
                        <div className="mt-2 flex flex-wrap items-center gap-3">
                          <Link
                            to={`/properties/${property?.slug || propertyId}?guests=${guests}#availability`}
                            className="inline-flex rounded-lg bg-[#1b2e4b] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#243d64]"
                          >
                            Change dates
                          </Link>
                          <Link
                            to={`/search?guests=${guests}`}
                            className="inline-flex rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-900 hover:bg-red-100/50"
                          >
                            Search available stays
                          </Link>
                        </div>
                      ) : error.toLowerCase().includes("select an available unit") ? (
                        <Link
                          to={`/properties/${property?.slug || propertyId}?checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}&guests=${guests}#availability`}
                          className="mt-1.5 inline-block text-xs font-semibold text-red-900 underline hover:text-black"
                        >
                          Return to property and choose an available unit
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </div>
              )}

              {/* Cancellation Policy & Agreement - Positioned Directly Above Primary Payment Button */}
              <div className="mt-4 pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">Cancellation policy:</span>
                  <span
                    className={`font-semibold px-2.5 py-0.5 rounded-full border text-[11px] ${(property?.cancellationPolicy || "").toLowerCase().includes("strict")
                        ? "text-amber-800 bg-amber-50 border-amber-200"
                        : "text-emerald-700 bg-emerald-50 border-emerald-200"
                      }`}
                  >
                    {property?.cancellationPolicy || "Flexible"}
                  </span>
                </div>

                <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 hover:bg-slate-100/70 transition cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={accepted}
                    onChange={(event) => {
                      setAccepted(event.target.checked);
                      if (error && error.includes("terms")) setError(null);
                    }}
                    className="mt-0.5 size-4 rounded border-slate-300 text-[var(--color-navy)] focus:ring-[var(--color-navy)] cursor-pointer shrink-0"
                  />
                  <span className="text-xs text-slate-700 leading-snug font-medium">
                    I accept StayCo's terms and the property cancellation policy.
                  </span>
                </label>

                {error && error.includes("terms") && (
                  <p
                    role="alert"
                    className="mt-2 text-xs font-semibold text-red-600 flex items-center gap-1.5"
                  >
                    <AlertCircle className="size-3.5 text-red-500 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                  </p>
                )}
              </div>

              {/* PRIMARY CALL TO ACTION BUTTON - Placed DIRECTLY AFTER Cancellation Policy (Web/Desktop; Native uses sticky bottom bar) */}
              {!isNativePlatform() ? (
                <div className="mt-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="focus-ring w-full min-h-[48px] rounded-xl bg-[var(--color-navy)] px-5 py-3.5 text-sm sm:text-base font-bold text-white shadow-md hover:bg-[#203759] active:scale-[0.99] disabled:opacity-60 transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Lock className="size-4 shrink-0" aria-hidden="true" />
                    <span>
                      {busy
                        ? progress || "Preparing payment..."
                        : bookingMode === "request"
                          ? "Send booking request"
                          : "Continue to secure payment"}
                    </span>
                  </button>
                </div>
              ) : null}

              {/* Trust Guarantees */}
              <div className="mt-4 pt-3 border-t border-slate-100 text-center space-y-1.5">
                <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5 font-medium">
                  <ShieldCheck className="size-3.5 text-emerald-600" aria-hidden="true" />
                  <span>100% Secure Checkout powered by Razorpay</span>
                </p>
                <p className="text-[10px] text-slate-400 leading-normal">
                  StayCo never receives or stores your card or UPI credentials.
                </p>
              </div>
            </div>
          </aside>
        </form>

        {/* Native Mobile Sticky Checkout Action Bar */}
        {isNativePlatform() ? (
          <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] shadow-[0_-8px_24px_rgba(15,23,42,0.1)] backdrop-blur-md">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-500">
                Total ({nights} {nights === 1 ? "night" : "nights"})
              </p>
              <p className="text-lg font-extrabold leading-tight text-[var(--color-navy)]">
                {formatINR(finalPrice)}
              </p>
            </div>
            <button
              type="submit"
              form="checkout-form"
              disabled={busy}
              className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--color-navy)] px-5 text-sm font-bold text-white shadow-md transition active:scale-95 disabled:opacity-60"
            >
              <Lock className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {busy
                  ? progress || "Preparing payment..."
                  : bookingMode === "request"
                    ? "Send Request"
                    : "Agree & Pay"}
              </span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function checkoutNights(checkIn: string, checkOut: string) {
  const start = Date.parse(`${checkIn}T00:00:00Z`);
  const end = Date.parse(`${checkOut}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 1;
  return Math.max(1, Math.round((end - start) / 86_400_000));
}

function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return "";
  try {
    const d = new Date(`${dateStr}T00:00:00Z`);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return dateStr;
  }
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  icon: Icon,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  icon?: React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
  autoComplete?: string;
}) {
  const inputId = `checkout-field-${label.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <label
      htmlFor={inputId}
      className="block text-xs font-bold uppercase tracking-wider text-slate-700"
    >
      {label}
      <div className="relative mt-1.5">
        {Icon && (
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
            <Icon className="size-4" aria-hidden="true" />
          </div>
        )}
        <input
          id={inputId}
          required
          type={type}
          value={value}
          placeholder={placeholder}
          autoComplete={autoComplete}
          onChange={(event) => onChange(event.target.value)}
          className={`focus-ring block w-full rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-normal text-slate-900 transition placeholder:text-slate-400 focus:border-[var(--color-navy)] focus:ring-2 focus:ring-[var(--color-navy)]/20 ${Icon ? "pl-10 pr-3.5" : "px-3.5"
            }`}
        />
      </div>
    </label>
  );
}
