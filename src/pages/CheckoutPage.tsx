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
import { useEffect, useState } from "react";
import { Modal } from "@/components/Modal";
import { publicPropertyRepository } from "@/services/propertyService";
import { validateCoupon } from "@/services/couponService";
import type { Property } from "@/types/property";
import { formatINR } from "@/utils/format";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";

export function CheckoutPage({ propertyIdOverride }: { propertyIdOverride?: string } = {}) {
  const { propertyId: routePropertyId = "" } = useParams();
  const propertyId = propertyIdOverride ?? routePropertyId;
  const [params] = useSearchParams();
  const { user, isConfigured } = useAuth();
  const navigate = useNavigate();
  const checkoutDraftKey = `stayco-checkout-draft:${propertyId}:${params.toString()}`;
  const [guest, setGuest] = useState<GuestDetails>(() => {
    const fallback = {
      fullName: user?.displayName ?? "",
      email: user?.email ?? "",
      phone: "",
    };
    try {
      const saved = JSON.parse(sessionStorage.getItem(checkoutDraftKey) ?? "null");
      return saved?.guest && typeof saved.guest === "object"
        ? {
            fullName: typeof saved.guest.fullName === "string" ? saved.guest.fullName : fallback.fullName,
            email: typeof saved.guest.email === "string" ? saved.guest.email : fallback.email,
            phone: typeof saved.guest.phone === "string" ? saved.guest.phone : fallback.phone,
          }
        : fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    if (!user) return;
    let active = true;
    void getProfileDetails()
      .then((profile) => {
        if (!active) return;
        setGuest((current) => ({
          fullName: current.fullName || profile.displayName || user.displayName || "",
          email: current.email || user.email || "",
          phone:
            current.phone || profile.mobileNumber || profile.alternateMobileNumber || user.phoneNumber || "",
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
  }, [user]);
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
        const msg = reason instanceof Error ? reason.message : "Coupon is not valid.";
        setCouponMessage(msg);
        toast.error(msg);
      })
      .finally(() => setCouponBusy(false));
  }
  useEffect(() => {
    sessionStorage.setItem(checkoutDraftKey, JSON.stringify({ guest, accepted, couponCode }));
  }, [checkoutDraftKey, guest, accepted, couponCode]);
  const [error, setError] = useState<string | null>(null);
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
  const [property, setProperty] = useState<Property | null>(null);
  const [rulesError, setRulesError] = useState("");
  const [rulesRevision, setRulesRevision] = useState(0);
  useEffect(() => {
    let active = true;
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
  }, [propertyId, rulesRevision]);
  const [requestKey] = useState(() => {
    const key = `stayco-unit-checkout:${propertyId}:${params.toString()}`;
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const created = crypto.randomUUID();
    sessionStorage.setItem(key, created);
    return created;
  });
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
    const parsed = JSON.parse(params.get("unitSelections") ?? "[]");
    if (Array.isArray(parsed))
      selectedUnits = parsed
        .filter(
          (unit): unit is {
            name: string;
            quantity: number;
            unitId?: string;
            unitTypeId?: string;
            pricePerNight?: number;
            maxGuests?: number;
          } =>
            typeof unit?.name === "string" && Number(unit?.quantity) > 0,
        )
        .map((unit) => ({
          name: unit.name,
          quantity: Number(unit.quantity),
          ...(typeof unit.unitId === "string" ? { unitId: unit.unitId } : {}),
          ...(typeof unit.unitTypeId === "string" ? { unitTypeId: unit.unitTypeId } : {}),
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
    selectedUnits.reduce((total, unit) => total + unit.quantity, 0) || (params.get("unitId") ? 1 : 1);
  const unitRateAmount = selectedUnits.length && selectedUnits.every((unit) => unit.pricePerNight != null)
    ? selectedUnits.reduce((total, unit) => total + (unit.pricePerNight ?? 0) * unit.quantity, 0)
    : (Number.isFinite(Number(params.get("unitPrice"))) && Number(params.get("unitPrice")) > 0
      ? Number(params.get("unitPrice"))
      : Number(property?.pricePerNight ?? 0)) * selectedUnitCount;
  const unitsAmount = unitRateAmount * nights;
  const cleaningCharges = Math.max(0, Number(property?.cleaningFee ?? 0));
  const gstPercent = Math.max(0, Number(property?.taxPercent ?? 0));
  const gstAmount = Math.round(((unitsAmount + cleaningCharges) * gstPercent) / 100);
  const totalAmount = unitsAmount + cleaningCharges + gstAmount;
  const discountAmount = couponPercent
    ? Math.floor((totalAmount * couponPercent) / 100)
    : 0;
  const finalPrice = totalAmount - discountAmount;
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!accepted) {
      setError("Please acknowledge the terms and cancellation policy.");
      return;
    }
    setRulesAccepted(false);
    setRulesOpen(true);
    if (bookingMode === "instant")
      void loadRazorpay().catch(() => {
        /* A visible retry is handled before booking creation. */
      });
  }
  async function confirmReservation() {
    if (!property || !rulesAccepted || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (bookingMode === "instant") {
        setProgress("Loading secure payment window...");
        await loadRazorpay();
      }
      const details = {
        propertyId,
        checkIn,
        checkOut,
        guests,
        guestDetails: guest,
        ...(couponPercent && couponCode.trim()
          ? { couponCode: couponCode.trim().toUpperCase() }
          : {}),
      };
      const unitId = params.get("unitId");
      let multiUnitSelections = selectedUnits.flatMap((unit) =>
        Array.from({ length: unit.quantity }, () =>
          unit.unitId && unit.unitTypeId
            ? { unitId: unit.unitId, unitTypeId: unit.unitTypeId }
            : null,
        ),
      ).filter((unit): unit is { unitId: string; unitTypeId: string } => unit !== null);
      if (selectedUnits.length && multiUnitSelections.length !== selectedUnits.reduce((total, unit) => total + unit.quantity, 0)) {
        const available = await individualCommand<{
          units: { unitId: string; unitTypeId: string; unitName: string; available: boolean }[];
        }>("list", { propertyId, checkIn, checkOut, guests });
        const used = new Set<string>();
        multiUnitSelections = [];
        for (const selectedUnit of selectedUnits) {
          const matches = available.units.filter(
            (unit) => unit.available && unit.unitName === selectedUnit.name && !used.has(unit.unitId),
          );
          if (matches.length < selectedUnit.quantity)
            throw new Error(`The selected ${selectedUnit.name} is no longer available.`);
          matches.slice(0, selectedUnit.quantity).forEach((unit) => {
            used.add(unit.unitId);
            multiUnitSelections.push({ unitId: unit.unitId, unitTypeId: unit.unitTypeId });
          });
        }
      }
      setProgress("Preparing your booking...");
      const started = multiUnitSelections.length > 1
        ? await startMultiIndividualBooking(
            {
              ...details,
              unitSelections: multiUnitSelections,
              idempotencyKey: requestKey,
            },
            setProgress,
          )
        : selectedUnits.length
        ? await startMultiIndividualBooking(
            {
              ...details,
              unitSelections: multiUnitSelections,
              idempotencyKey: requestKey,
            },
            setProgress,
          )
        : unitId
        ? await startIndividualBooking(
            {
              ...details,
              unitId,
              unitTypeId: params.get("unitTypeId") ?? "",
              idempotencyKey: requestKey,
            },
            setProgress,
          )
        : await startBooking(details);
      if (started.mode === "request") {
        navigate(`/booking/${started.bookingId}`);
        return;
      }
      if (!started.orderId || !started.amount || !started.currency || !started.keyId)
        throw new Error("Payment order could not be prepared.");
      setProgress("Complete payment in the secure payment window...");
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
      );
      // Payment flow completed. Navigate to the booking view.
      navigate(`/booking/${started.bookingId}`, {
        replace: true,
        state: { paymentStatus: checkoutResult.status },
      });
    } catch (reason) {
      const errMessage = reason instanceof Error ? reason.message : "We could not start this booking.";
      const isDismissed =
        errMessage.toLowerCase().includes("cancelled") ||
        errMessage.toLowerCase().includes("not completed") ||
        errMessage.toLowerCase().includes("dismiss");
      if (isDismissed) {
        setError("Payment was cancelled. You can retry when ready.");
        setRulesOpen(false);
        return;
      }
      setError(errMessage);
      if (params.get("unitId")) return;
      const checkoutPath = `/checkout/${propertyId}?${params.toString()}`;
      navigate(
        `/booking/failed?propertyId=${encodeURIComponent(propertyId)}&checkout=${encodeURIComponent(checkoutPath)}`,
        {
          replace: true,
          state: {
            error: errMessage,
          },
        },
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mx-auto grid max-w-5xl gap-5 px-4 py-6 lg:grid-cols-[1fr_320px]">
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
              {property.houseRules.length ? (
                <ul className="list-disc space-y-3 pl-5 text-sm">
                  {property.houseRules.map((rule, index) => (
                    <li key={index}>{rule}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm">The host has not added any additional house rules.</p>
              )}
              <label className="mt-6 flex gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={rulesAccepted}
                  disabled={busy}
                  onChange={(event) => setRulesAccepted(event.target.checked)}
                />
                I have reviewed the house rules for this property and agree to follow them.
              </label>
            </>
          ) : (
            <p role="status">{rulesError || "Loading property house rules..."}</p>
          )}
          {rulesError && (
            <button
              type="button"
              className="mt-4 underline"
              onClick={() => setRulesRevision((value) => value + 1)}
            >
              Retry
            </button>
          )}
          {error && (
            <p role="alert" className="mt-4 text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => setRulesOpen(false)}
              className="min-h-[44px] rounded-xl sm:rounded-full border border-slate-300 px-4 py-2.5 sm:px-5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition active:scale-98"
            >
              Back to details
            </button>
            <button
              type="button"
              disabled={!property || !rulesAccepted || busy}
              onClick={() => void confirmReservation()}
              title={!rulesAccepted ? "Please accept the house rules to proceed" : undefined}
              className="min-h-[44px] rounded-xl sm:rounded-full bg-[var(--color-navy)] px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-50 transition active:scale-98"
            >
              {busy
                ? "Preparing your booking..."
                : bookingMode === "request"
                  ? "Agree & send request"
                  : "Agree & continue to payment"}
            </button>
          </div>
          {!rulesAccepted && !busy && (
            <p className="mt-2 text-[11px] sm:text-xs text-amber-700 text-center sm:text-right">
              Please check the agreement box above to continue.
            </p>
          )}
        </Modal>
      )}
      <form
        onSubmit={submit}
        className="rounded-[28px] border border-[var(--color-border)] bg-white p-4 sm:p-5"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
          Secure checkout
        </p>
        <h1 className="mt-2 font-display text-2xl sm:text-3xl lg:text-4xl text-[var(--color-navy)] leading-tight">
          Tell us who is staying
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--color-muted-text)]">
          {bookingMode === "request"
            ? "Your host will review this request before a secure payment window opens."
            : "Your final total and availability are confirmed by StayCo before payment."}
        </p>
        <div className="mt-7 grid gap-4">
          <Field
            label="Full name"
            value={guest.fullName}
            onChange={(value) => setGuest({ ...guest, fullName: value })}
          />
          <Field
            label="Email"
            type="email"
            value={guest.email}
            onChange={(value) => setGuest({ ...guest, email: value })}
          />
          <Field
            label="Phone"
            type="tel"
            value={guest.phone}
            onChange={(value) => setGuest({ ...guest, phone: value })}
          />
        </div>
        <label className="mt-6 flex gap-3 text-sm text-[var(--color-muted-text)]">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
            className="mt-1 size-4"
          />
          I accept StayCo's terms and the property cancellation policy.
        </label>
        {error ? (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        ) : null}
        <button
          disabled={busy}
          className="focus-ring mt-7 w-full rounded-full bg-[var(--color-navy)] px-5 py-3 font-semibold text-white disabled:opacity-60"
        >
          {busy
            ? "Preparing your booking..."
            : bookingMode === "request"
              ? "Send booking request"
              : "Continue to secure payment"}
        </button>
      </form>
      <aside className="h-fit rounded-[28px] bg-[var(--color-surface)] p-4">
        <h2 className="font-display text-2xl text-[var(--color-navy)]">Your stay</h2>
        <p className="mt-2 text-sm font-semibold text-[var(--color-navy)]">{propertyTitle}</p>
        {selectedUnits.length ? (
          <div className="mt-2 space-y-1 text-sm">
            <p className="font-semibold">Selected units</p>
            {selectedUnits.map((unit) => (
              <p key={unit.name}>
                {unit.name} × {unit.quantity}
              </p>
            ))}
          </div>
        ) : null}
        {params.get("unitId") && (
          <p className="mt-2 text-sm">
            Selected unit: {params.get("unitName") ?? "Individual unit"}
          </p>
        )}
        <dl className="mt-5 space-y-3 text-sm text-[var(--color-muted-text)]">
          <div className="flex justify-between">
            <dt>Check-in</dt>
            <dd>{checkIn}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Check-out</dt>
            <dd>{checkOut}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Guests</dt>
            <dd>
              {adults} adult{adults === 1 ? "" : "s"}
              {children ? `, ${children} child${children === 1 ? "" : "ren"}` : ""}
              {infants ? `, ${infants} infant${infants === 1 ? "" : "s"}` : ""}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt>Booking type</dt>
            <dd>{bookingMode === "request" ? "Host approval" : "Instant booking"}</dd>
          </div>
        </dl>
        <div className="mt-4 rounded-2xl border border-[var(--color-border)] bg-white p-3">
          <label className="text-xs font-semibold text-[var(--color-navy)]">
            Coupon code
            <div className="mt-2 flex gap-2">
              <input
                value={couponCode}
                onChange={(event) => {
                  setCouponCode(event.target.value.toUpperCase());
                  setCouponPercent(null);
                  setCouponMessage("");
                }}
                placeholder="Enter code"
                aria-label="Coupon code"
                className="focus-ring min-w-0 flex-1 rounded-lg border border-[var(--color-border-strong)] px-2.5 py-2 text-sm font-normal"
              />
              <button
                type="button"
                disabled={couponBusy || !couponCode.trim()}
                onClick={applyCoupon}
                title={!couponCode.trim() ? "Enter a coupon code to apply" : undefined}
                className="min-h-[38px] rounded-lg bg-[var(--color-navy)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 transition active:scale-95"
              >
                {couponBusy ? "Checking..." : "Apply"}
              </button>
            </div>
          </label>
          {couponMessage ? (
            <p className={`mt-2 text-xs ${couponPercent ? "text-emerald-700" : "text-red-700"}`}>
              {couponMessage}
            </p>
          ) : null}
        </div>
        <div
          id="checkout-price-details"
          data-price-breakdown="checkout"
          className="mt-6 rounded-2xl border border-[var(--color-border)] bg-white p-4"
        >
          <h3 className="text-base font-semibold text-[var(--color-navy)]">Price details</h3>
          <dl className="mt-3 space-y-2 text-sm text-[var(--color-muted-text)]">
            <div className="flex justify-between gap-4">
              <dt>
                Units × {nights} night{nights === 1 ? "" : "s"}
              </dt>
              <dd className="text-right text-[var(--color-navy)]">{formatINR(unitsAmount)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt>GST ({gstPercent}%)</dt>
              <dd className="text-right text-[var(--color-navy)]">{formatINR(gstAmount)}</dd>
            </div>
            {cleaningCharges > 0 ? (
              <div className="flex justify-between gap-4">
                <dt>Cleaning charges</dt>
                <dd className="text-right text-[var(--color-navy)]">{formatINR(cleaningCharges)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-4 border-t border-[var(--color-border)] pt-2 font-semibold text-[var(--color-navy)]">
              <dt>Total amount</dt>
              <dd className="text-right">{formatINR(totalAmount)}</dd>
            </div>
            {couponPercent ? (
              <div className="flex justify-between gap-4 text-emerald-700">
                <dt>Discount ({couponPercent}%)</dt>
                <dd className="text-right">−{formatINR(discountAmount)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-4 text-base font-semibold text-[var(--color-navy)]">
              <dt>Final price</dt>
              <dd className="text-right">{formatINR(finalPrice)}</dd>
            </div>
          </dl>
        </div>
        <p className="mt-6 text-xs leading-5 text-[var(--color-muted-text)]">
          Razorpay test checkout appears only after a server-created order. StayCo never receives
          card or UPI details.
        </p>
      </aside>
    </section>
  );
}

function checkoutNights(checkIn: string, checkOut: string) {
  const start = Date.parse(`${checkIn}T00:00:00Z`);
  const end = Date.parse(`${checkOut}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 1;
  return Math.max(1, Math.round((end - start) / 86_400_000));
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <label className="text-sm font-semibold text-[var(--color-navy)]">
      {label}
      <input
        required
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="focus-ring mt-2 block w-full rounded-xl border border-[var(--color-border-strong)] px-3 py-3 font-normal"
      />
    </label>
  );
}
