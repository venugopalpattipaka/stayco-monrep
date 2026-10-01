import { ErrorState } from "@/components/ErrorState";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  loadRazorpay,
  openRazorpayCheckout,
  startBooking,
  type GuestDetails,
} from "@/services/bookingService";
import { startIndividualBooking } from "@/services/individualBookingService";
import { useEffect, useState } from "react";
import { Modal } from "@/components/Modal";
import { publicPropertyRepository } from "@/services/propertyService";
import type { Property } from "@/types/property";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

export function CheckoutPage() {
  const { propertyId = "" } = useParams();
  const [params] = useSearchParams();
  const { user, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [guest, setGuest] = useState<GuestDetails>({
    fullName: user?.displayName ?? "",
    email: user?.email ?? "",
    phone: "",
  });
  const [accepted, setAccepted] = useState(false);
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
  let selectedUnits: { name: string; quantity: number }[] = [];
  try {
    const parsed = JSON.parse(params.get("unitSelections") ?? "[]");
    if (Array.isArray(parsed))
      selectedUnits = parsed
        .filter(
          (unit): unit is { name: string; quantity: number } =>
            typeof unit?.name === "string" && Number(unit?.quantity) > 0,
        )
        .map((unit) => ({ name: unit.name, quantity: Number(unit.quantity) }));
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
      };
      const unitId = params.get("unitId");
      setProgress("Preparing your booking...");
      const started = unitId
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
      await openRazorpayCheckout(
        {
          bookingId: started.bookingId,
          orderId: started.orderId,
          amount: started.amount,
          currency: started.currency,
          keyId: started.keyId,
        },
        guest,
      );
      navigate(`/booking/success?bookingId=${started.bookingId}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "We could not start this booking.");
      if (params.get("unitId")) return;
      navigate(`/booking/failed?propertyId=${propertyId}`, {
        replace: true,
        state: {
          error: reason instanceof Error ? reason.message : "Payment failed.",
        },
      });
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
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => setRulesOpen(false)}
              className="rounded-full border px-5 py-3"
            >
              Back to details
            </button>
            <button
              type="button"
              disabled={!property || !rulesAccepted || busy}
              onClick={() => void confirmReservation()}
              className="rounded-full bg-[var(--color-navy)] px-5 py-3 text-white disabled:opacity-50"
            >
              {busy
                ? "Preparing your booking..."
                : bookingMode === "request"
                  ? "Agree & send request"
                  : "Agree & continue to payment"}
            </button>
          </div>
        </Modal>
      )}
      <form
        onSubmit={submit}
        className="rounded-[28px] border border-[var(--color-border)] bg-white p-4 sm:p-5"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
          Secure checkout
        </p>
        <h1 className="mt-3 font-display text-4xl text-[var(--color-navy)]">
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
        <p className="mt-6 text-xs leading-5 text-[var(--color-muted-text)]">
          Razorpay test checkout appears only after a server-created order. StayCo never receives
          card or UPI details.
        </p>
      </aside>
    </section>
  );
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
