import { formatINR } from "@/utils/format";
import {
  Calendar,
  Check,
  Clock,
  Download,
  ExternalLink,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Receipt,
  ShieldCheck,
  Star,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

type MobileBookingPassProps = {
  bookingId: string;
  bookingReference?: string;
  status: string;
  paymentStatusLabel: string;
  checkInCode?: string;
  propertyName: string;
  propertySlug?: string;
  propertyImage?: string;
  location?: string;
  propertyPhone?: string;
  propertyEmail?: string;
  checkInDateLabel: string;
  checkOutDateLabel: string;
  checkInTime: string;
  checkOutTime: string;
  nights: number;
  guestSummary: string;
  guestFullName?: string;
  unitRows: Array<{ name: string; unitId: string; quantity: number }>;
  quoteRows: Array<[string, number]>;
  totalBeforeDiscount: number;
  discountAmount: number;
  totalAmount: number;
  cancellationDescription: string;
  cancellationCosts: Array<{ label: string; amount: number }>;
  isInvoiceAvailable: boolean;
  hasReviewed: boolean;
  canReview?: boolean;
  checkedIn?: boolean;
  estimatedArrivalTime?: string;
  specialRequests?: string;
  bookingMode?: string;
  canPayNow?: boolean;
  payingNow?: boolean;
  onPayNow?: () => void;
  onOpenChat: () => void;
  onShare: () => void;
  onOpenCancel: () => void;
  onOpenReview: () => void;
};

type PassTab = "trip" | "price" | "help";

function statusTone(status: string): string {
  if (status === "confirmed" || status === "completed") return "bg-emerald-500 text-white";
  if (status === "cancelled" || status === "payment_failed" || status === "owner_rejected") {
    return "bg-rose-500 text-white";
  }
  return "bg-amber-400 text-slate-900";
}

function statusHeading(status: string): string {
  switch (status) {
    case "confirmed":
      return "Confirmed";
    case "refund_pending":
      return "Refund Pending";
    case "refunded":
      return "Refunded";
    case "payment_processing":
      return "Verifying Payment";
    case "payment_failed":
      return "Payment Failed";
    case "cancelled":
      return "Cancelled";
    case "completed":
      return "Completed";
    default:
      return status.replace(/_/g, " ");
  }
}

export function MobileBookingPass({
  bookingId,
  bookingReference,
  status,
  paymentStatusLabel,
  checkInCode,
  propertyName,
  propertySlug,
  propertyImage,
  location,
  propertyPhone,
  propertyEmail,
  checkInDateLabel,
  checkOutDateLabel,
  checkInTime,
  checkOutTime,
  nights,
  guestSummary,
  guestFullName,
  unitRows,
  quoteRows,
  totalBeforeDiscount,
  discountAmount,
  totalAmount,
  cancellationDescription,
  cancellationCosts,
  isInvoiceAvailable,
  hasReviewed,
  canReview,
  checkedIn,
  estimatedArrivalTime,
  specialRequests,
  bookingMode,
  canPayNow = false,
  payingNow = false,
  onPayNow,
  onOpenChat,
  onShare,
  onOpenCancel,
  onOpenReview,
}: MobileBookingPassProps) {
  const [activeTab, setActiveTab] = useState<PassTab>("trip");

  return (
    <div className="space-y-3 px-4 pt-3 pb-8">
      {/* Top Hero Boarding-Pass Card */}
      <section className="overflow-hidden rounded-[22px] bg-[#1b2e4b] text-white shadow-md">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${statusTone(status)}`}
          >
            {statusHeading(status)}
          </span>
          <span className="text-[11px] font-semibold text-slate-200">
            Ref: <strong className="text-white">{bookingReference || bookingId}</strong>
          </span>
        </div>

        <div className="flex items-center gap-3 px-4 py-3.5">
          {propertyImage ? (
            <img
              src={propertyImage}
              alt={propertyName}
              className="h-16 w-16 shrink-0 rounded-2xl border border-white/15 object-cover"
            />
          ) : (
            <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-white/10 text-xs font-bold">
              StayCo
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-1 text-base font-extrabold text-white">{propertyName}</h2>
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-200">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--color-amber)]" />
              <span className="truncate">{location || "Address shown in confirmation"}</span>
            </p>
            {checkInCode && status === "confirmed" ? (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-400/20 px-2.5 py-1 text-xs font-bold text-amber-300 border border-amber-400/30">
                <span>Check-in Code:</span>
                <span className="tracking-wider text-white">{checkInCode}</span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Check-in / Check-out Split Box */}
        <div className="grid grid-cols-2 divide-x divide-white/15 border-t border-white/15 bg-white/5 px-2 py-2.5">
          <div className="px-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
              Check-in
            </p>
            <p className="mt-0.5 text-xs font-extrabold text-white">{checkInDateLabel}</p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-300">
              <Clock className="h-3 w-3" />
              <span>from {checkInTime}</span>
            </p>
          </div>
          <div className="px-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
              Check-out
            </p>
            <p className="mt-0.5 text-xs font-extrabold text-white">{checkOutDateLabel}</p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-300">
              <Clock className="h-3 w-3" />
              <span>until {checkOutTime}</span>
            </p>
          </div>
        </div>

        {/* Quick Actions Bar */}
        <div className="flex items-center gap-2 border-t border-white/10 bg-[#15253d] px-3 py-2.5">
          <button
            type="button"
            onClick={onOpenChat}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#1b2e4b] active:scale-95"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Message Host</span>
          </button>
          <button
            type="button"
            onClick={onShare}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Share</span>
          </button>
        </div>
      </section>

      {/* Alert / Payment Action Banners */}
      {canPayNow && onPayNow ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-amber-950">Payment required to confirm</p>
              <p className="mt-0.5 text-[11px] text-amber-800">
                Complete {formatINR(totalAmount)} before the hold window expires.
              </p>
            </div>
            <button
              type="button"
              disabled={payingNow}
              onClick={onPayNow}
              className="shrink-0 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-bold text-white shadow-xs active:scale-95 disabled:opacity-60"
            >
              {payingNow ? "Opening..." : `Pay ${formatINR(totalAmount)}`}
            </button>
          </div>
        </div>
      ) : null}

      {status === "payment_processing" ? (
        <div className="rounded-2xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900">
          <p className="font-bold">Verifying your payment with bank...</p>
          <p className="mt-1 leading-relaxed">
            Your payment was received and is awaiting final confirmation. This updates
            automatically.
          </p>
        </div>
      ) : null}

      {status === "payment_failed" ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
          <p className="font-bold">Payment unsuccessful</p>
          <p className="mt-1 leading-relaxed">
            No amount was captured for this booking. You can retry payment or pick another stay.
          </p>
        </div>
      ) : null}

      {status === "refunded" ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
          <p className="font-bold">Booking Refunded</p>
          <p className="mt-1 leading-relaxed">
            Your refund has been processed and will reflect in your original payment method.
          </p>
        </div>
      ) : null}

      {status === "refund_pending" ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
          <p className="font-bold">Hold Expired — Refund Pending</p>
          <p className="mt-1 leading-relaxed">
            Automatic refund of {formatINR(totalAmount)} initiated. Usually reflects in 5–7 business
            days.
          </p>
        </div>
      ) : null}

      {/* Segmented Trip Tabs */}
      <div
        role="tablist"
        aria-label="Booking details sections"
        className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200/80 bg-white p-1 shadow-2xs"
      >
        {[
          { id: "trip" as const, label: "Trip Info" },
          { id: "price" as const, label: "Price & Invoice" },
          { id: "help" as const, label: "Rules & Help" },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-xl py-2 text-xs font-bold transition ${
                active ? "bg-[var(--color-navy)] text-white shadow-xs" : "text-slate-600"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: TRIP INFO */}
      {activeTab === "trip" ? (
        <div className="space-y-3">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Calendar className="h-4 w-4 text-[var(--color-amber)]" />
                {nights} {nights === 1 ? "night" : "nights"} ·{" "}
                {unitRows.reduce((s, u) => s + u.quantity, 0)} unit
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                <Users className="h-3.5 w-3.5" />
                {guestSummary}
              </span>
            </div>

            {unitRows.map((unit, idx) => (
              <div
                key={`${unit.unitId}-${idx}`}
                className="flex items-center justify-between text-xs"
              >
                <span className="font-bold text-slate-900">{unit.name}</span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                  Qty {unit.quantity}
                </span>
              </div>
            ))}

            {guestFullName ? (
              <p className="border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                Guest: <strong className="text-slate-900">{guestFullName}</strong>
              </p>
            ) : null}
            {checkedIn ? (
              <p className="text-xs font-semibold text-emerald-700">
                Check-in completed at property
              </p>
            ) : null}
            {bookingMode ? (
              <p className="text-xs text-slate-600">
                Booking mode: <strong className="capitalize text-slate-900">{bookingMode}</strong>
              </p>
            ) : null}
            {estimatedArrivalTime ? (
              <p className="text-xs text-slate-600">
                Estimated arrival:{" "}
                <strong className="text-slate-900">{estimatedArrivalTime}</strong>
              </p>
            ) : null}
            {specialRequests ? (
              <p className="text-xs text-slate-600">
                Special requests: <span className="italic text-slate-800">{specialRequests}</span>
              </p>
            ) : null}
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Property Contact
            </h3>
            {propertyPhone ? (
              <a
                href={`tel:${propertyPhone}`}
                className="flex items-center gap-2.5 text-xs font-semibold text-[#1b2e4b]"
              >
                <Phone className="h-4 w-4 text-[var(--color-amber)]" />
                <span>{propertyPhone}</span>
              </a>
            ) : null}
            {propertyEmail ? (
              <a
                href={`mailto:${propertyEmail}`}
                className="flex items-center gap-2.5 text-xs font-semibold text-[#1b2e4b]"
              >
                <Mail className="h-4 w-4 text-[var(--color-amber)]" />
                <span className="truncate">{propertyEmail}</span>
              </a>
            ) : !propertyPhone ? (
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#1b2e4b] underline"
              >
                <Mail className="h-4 w-4 text-[var(--color-amber)]" />
                <span>Contact StayCo Support</span>
              </Link>
            ) : null}
            {propertySlug ? (
              <Link
                to={`/properties/${propertySlug}`}
                className="inline-flex items-center gap-1 pt-1 text-xs font-bold text-[#1b2e4b] underline"
              >
                <span>View property listing</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </section>

          {/* Review Prompt Card */}
          {(canReview ?? (status === "confirmed" || status === "completed")) ? (
            <section className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900">
                  {hasReviewed ? "Thank you for your review!" : "How was your stay?"}
                </p>
                <p className="text-[11px] text-slate-600">
                  {hasReviewed ? "Your review is live." : "Share feedback with the host"}
                </p>
              </div>
              {!hasReviewed ? (
                <button
                  type="button"
                  onClick={onOpenReview}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#1b2e4b] px-3 py-2 text-xs font-bold text-white"
                >
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  <span>Rate</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                  <Check className="h-3 w-3" />
                  Reviewed
                </span>
              )}
            </section>
          ) : null}
        </div>
      ) : null}

      {/* TAB 2: PRICE & INVOICE */}
      {activeTab === "price" ? (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h3 className="text-sm font-extrabold text-slate-900">Payment Summary</h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
              {paymentStatusLabel}
            </span>
          </div>

          <dl className="space-y-2 text-xs text-slate-600">
            {quoteRows.map(([label, val]) => (
              <div key={label} className="flex justify-between gap-2">
                <dt>{label}</dt>
                <dd className="font-semibold text-slate-900">{formatINR(val)}</dd>
              </div>
            ))}
            {discountAmount > 0 ? (
              <div className="flex justify-between gap-2 text-emerald-700">
                <dt>Discount ({formatINR(totalBeforeDiscount)} before discount)</dt>
                <dd className="font-bold">−{formatINR(discountAmount)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-slate-200 pt-2.5 text-sm font-extrabold text-[var(--color-navy)]">
              <dt>Final Price</dt>
              <dd>{formatINR(totalAmount)}</dd>
            </div>
          </dl>

          {isInvoiceAvailable ? (
            <Link
              to={`/booking-invoice?bookingId=${bookingId}`}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-bold text-[#1b2e4b]"
            >
              <Receipt className="h-4 w-4 text-[var(--color-amber)]" />
              <span>View GST Tax Invoice</span>
            </Link>
          ) : null}
        </section>
      ) : null}

      {/* TAB 3: RULES & HELP */}
      {activeTab === "help" ? (
        <div className="space-y-3">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-extrabold text-slate-900">Cancellation & Refund</h3>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">{cancellationDescription}</p>
            <ul className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-700">
              {cancellationCosts.map((item) => (
                <li key={item.label} className="flex justify-between">
                  <span>{item.label}</span>
                  <strong>{formatINR(item.amount)}</strong>
                </li>
              ))}
            </ul>
            {status === "confirmed" ? (
              <button
                type="button"
                onClick={onOpenCancel}
                className="mt-2 w-full rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-bold text-rose-700"
              >
                Check Refund &amp; Cancel Booking
              </button>
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  );
}

export default MobileBookingPass;
