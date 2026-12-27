import { formatINR } from "@/utils/format";
import {
  AlertCircle,
  Building2,
  Calendar,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Headphones,
  Info,
  Mail,
  MapPin,
  Phone,
  Receipt,
  ShieldCheck,
  Sparkles,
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
  propertyType?: string;
  propertySlug?: string;
  propertyImage?: string;
  location?: string;
  fullAddress?: string;
  amenities?: string[];
  latitude?: number;
  longitude?: number;
  propertyPhone?: string;
  propertyEmail?: string;
  checkInDateLabel: string;
  checkOutDateLabel: string;
  checkInTime: string;
  checkOutTime: string;
  nights: number;
  guestSummary: string;
  guestFullName?: string;
  guestPhone?: string;
  guestEmail?: string;
  guestBillingAddress?: string;
  createdAtLabel?: string | null;
  confirmedAtLabel?: string | null;
  cancelledAtLabel?: string | null;
  couponCode?: string;
  unitRows: Array<{ name: string; unitId: string; quantity: number }>;
  quoteRows: Array<[string, number]>;
  baseChargeRows?: Array<[string, number]>;
  gstQuoteRow?: [string, number] | null;
  totalBeforeDiscount: number;
  discountAmount: number;
  totalAmount: number;
  amountPaid?: number;
  amountPending?: number;
  amountRefunded?: number;
  paymentProvider?: string;
  paymentMethod?: string;
  paymentDateLabel?: string | null;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  refundStatusLabel?: string;
  refundRefId?: string;
  cancellationFee?: number;
  cancellationReason?: string;
  requiresRefundReconciliation?: boolean;
  hasCancellationSnapshot?: boolean;
  effectiveCancelRefund?: number;
  checkInInstructions?: string;
  checkOutInstructions?: string;
  houseRules?: string[];
  events?: Array<{ id: string; label: string; timestamp: string }>;
  supportEmail?: string;
  supportPhone?: string;
  cancellationDescription: string;
  cancellationCosts: Array<{ label: string; amount: number }>;
  cancellationPolicyBadge?: string;
  cancellationTone?: "free" | "partial" | "non_refundable";
  cancellationHeadline?: string;
  cancellationSummary?: string;
  cancellationRules?: Array<{
    title: string;
    detail: string;
    dot: "green" | "amber" | "red" | "slate";
  }>;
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
  propertyType,
  propertySlug,
  propertyImage,
  location,
  fullAddress,
  amenities,
  latitude,
  longitude,
  propertyPhone,
  propertyEmail,
  checkInDateLabel,
  checkOutDateLabel,
  checkInTime,
  checkOutTime,
  nights,
  guestSummary,
  guestFullName,
  guestPhone,
  guestEmail,
  guestBillingAddress,
  createdAtLabel,
  confirmedAtLabel,
  cancelledAtLabel,
  couponCode,
  unitRows,
  quoteRows,
  baseChargeRows,
  gstQuoteRow,
  totalBeforeDiscount,
  discountAmount,
  totalAmount,
  amountPaid,
  amountPending,
  amountRefunded,
  paymentProvider,
  paymentMethod,
  paymentDateLabel,
  razorpayOrderId,
  razorpayPaymentId,
  refundStatusLabel,
  refundRefId,
  cancellationFee,
  cancellationReason,
  requiresRefundReconciliation,
  hasCancellationSnapshot = true,
  effectiveCancelRefund,
  checkInInstructions,
  checkOutInstructions,
  houseRules,
  events,
  supportEmail,
  supportPhone,
  cancellationDescription,
  cancellationCosts,
  cancellationPolicyBadge,
  cancellationTone,
  cancellationHeadline,
  cancellationSummary,
  cancellationRules,
  isInvoiceAvailable,
  hasReviewed: _hasReviewed,
  canReview: _canReview,
  checkedIn,
  estimatedArrivalTime,
  specialRequests,
  bookingMode,
  canPayNow = false,
  payingNow = false,
  onPayNow,
  onOpenChat: _onOpenChat,
  onShare,
  onOpenCancel,
  onOpenReview: _onOpenReview,
}: MobileBookingPassProps) {
  const [activeTab, setActiveTab] = useState<PassTab>("trip");
  const displayChargeRows = baseChargeRows ?? quoteRows;
  const bookingRef = bookingReference || bookingId;
  const isCancelledOrRefunded =
    ["cancelled", "cancelled_by_guest", "refund_pending", "refunded"].includes(status) ||
    Boolean(refundRefId);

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
            {typeof latitude === "number" &&
            Number.isFinite(latitude) &&
            typeof longitude === "number" &&
            Number.isFinite(longitude) ? (
              <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-200">
                <span className="font-semibold text-white">GPS:</span>
                <span>
                  {latitude}, {longitude}
                </span>
                <span>·</span>
                <a
                  href={`https://www.google.com/maps?q=${latitude},${longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-amber-300 underline"
                >
                  View on map
                </a>
              </p>
            ) : null}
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

        {/* Quick Actions Bar (no Message Host, single Share action) */}
        <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#15253d] px-3 py-2.5">
          <div className="text-[11px] text-slate-300 truncate">
            {confirmedAtLabel
              ? `Confirmed: ${confirmedAtLabel}`
              : createdAtLabel
                ? `Booked: ${createdAtLabel}`
                : "Timezone: Asia/Kolkata (IST)"}
          </div>
          <button
            type="button"
            onClick={onShare}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#1b2e4b] active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Share Reservation</span>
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

            {propertyType ? (
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 capitalize">
                  <Building2 className="h-3 w-3 text-amber-600" aria-hidden="true" />
                  <span>{propertyType}</span>
                </span>
              </div>
            ) : null}
            {fullAddress || location ? (
              <p className="text-xs text-slate-600">{fullAddress || location}</p>
            ) : null}
            {guestFullName ? (
              <p className="border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                Primary guest: <strong className="text-slate-900">{guestFullName}</strong>
              </p>
            ) : null}
            {guestPhone ? (
              <p className="text-xs text-slate-600">
                Guest mobile: <strong className="text-slate-900">{guestPhone}</strong>
              </p>
            ) : null}
            {guestEmail ? (
              <p className="text-xs text-slate-600 break-all">
                Guest email: <strong className="text-slate-900">{guestEmail}</strong>
              </p>
            ) : null}
            {guestBillingAddress ? (
              <p className="text-xs text-slate-600">
                Billing address: <strong className="text-slate-900">{guestBillingAddress}</strong>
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
            {couponCode ? (
              <p className="text-xs text-slate-600">
                Promo code: <strong className="font-mono text-emerald-700">{couponCode}</strong>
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
            {amenities && amenities.length > 0 ? (
              <div className="border-t border-slate-100 pt-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Property amenities
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {amenities.slice(0, 10).map((item) => (
                    <span
                      key={item}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              Property Contact
            </h3>
            <p className="flex items-center gap-2.5 text-xs font-semibold text-[#1b2e4b]">
              <Phone className="h-4 w-4 shrink-0 text-[var(--color-amber)]" aria-hidden="true" />
              <span>
                <strong className="font-semibold text-slate-800">Property mobile:</strong>{" "}
                <span>{propertyPhone || "Request via StayCo Support"}</span>
              </span>
            </p>
            {propertyEmail ? (
              <a
                href={`mailto:${propertyEmail}`}
                className="flex items-center gap-2.5 text-xs font-semibold text-[#1b2e4b]"
              >
                <Mail className="h-4 w-4 shrink-0 text-[var(--color-amber)]" aria-hidden="true" />
                <span className="truncate">{propertyEmail}</span>
              </a>
            ) : null}
            {typeof latitude === "number" &&
            Number.isFinite(latitude) &&
            typeof longitude === "number" &&
            Number.isFinite(longitude) ? (
              <a
                href={`https://www.google.com/maps?q=${latitude},${longitude}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2.5 text-xs font-semibold text-[#1b2e4b] hover:underline"
              >
                <MapPin className="h-4 w-4 shrink-0 text-[var(--color-amber)]" aria-hidden="true" />
                <span>
                  <strong>GPS Coordinates:</strong> N {latitude}, E {longitude}
                </span>
              </a>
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
        </div>
      ) : null}

      {/* TAB 2: PRICE & INVOICE */}
      {activeTab === "price" ? (
        <div className="space-y-3">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-extrabold text-slate-900">Price &amp; Payment Summary</h3>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                {paymentStatusLabel}
              </span>
            </div>

            <dl className="space-y-2 text-xs text-slate-600">
              {displayChargeRows.map(([label, val]) => (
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
              {gstQuoteRow ? (
                <div key={gstQuoteRow[0]} className="flex justify-between gap-2">
                  <dt>{gstQuoteRow[0]}</dt>
                  <dd className="font-semibold text-slate-900">{formatINR(gstQuoteRow[1])}</dd>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-slate-200 pt-2.5 text-sm font-extrabold text-[var(--color-navy)]">
                <dt>Total Amount</dt>
                <dd>{formatINR(totalAmount)}</dd>
              </div>
            </dl>

            {(typeof amountPaid === "number" || typeof amountPending === "number") && (
              <div className="space-y-1 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                {typeof amountPaid === "number" ? (
                  <div className="flex justify-between">
                    <span className="text-slate-600">Amount paid</span>
                    <span className="font-semibold text-emerald-700">{formatINR(amountPaid)}</span>
                  </div>
                ) : null}
                {typeof amountPending === "number" ? (
                  <div className="flex justify-between">
                    <span className="text-slate-600">Amount pending</span>
                    <span className="font-semibold text-slate-900">{formatINR(amountPending)}</span>
                  </div>
                ) : null}
                {typeof amountRefunded === "number" && amountRefunded > 0 ? (
                  <div className="flex justify-between">
                    <span className="text-slate-600">Amount refunded</span>
                    <span className="font-semibold text-slate-900">
                      {formatINR(amountRefunded)}
                    </span>
                  </div>
                ) : null}
              </div>
            )}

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

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
              <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Backend Payment Verification</span>
            </h3>
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Provider &amp; method</dt>
                <dd className="font-semibold text-slate-900 capitalize">
                  {paymentProvider || "Razorpay"}
                  {paymentMethod ? ` · ${paymentMethod}` : ""}
                </dd>
              </div>
              {paymentDateLabel ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Payment date</dt>
                  <dd className="font-medium text-slate-800">{paymentDateLabel}</dd>
                </div>
              ) : null}
              {razorpayPaymentId ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Payment ID</dt>
                  <dd className="font-mono font-medium text-slate-800">{razorpayPaymentId}</dd>
                </div>
              ) : null}
              {razorpayOrderId ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Order ID</dt>
                  <dd className="font-mono font-medium text-slate-800">{razorpayOrderId}</dd>
                </div>
              ) : null}
            </dl>
            {paymentStatusLabel === "Payment pending" ||
            paymentStatusLabel === "Payment processing" ? (
              <p className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Status reflects StayCo backend payment verification records.</span>
              </p>
            ) : null}
          </section>
        </div>
      ) : null}

      {/* TAB 3: RULES & HELP */}
      {activeTab === "help" ? (
        <div className="space-y-3">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className={`h-4 w-4 ${
                    cancellationTone === "partial"
                      ? "text-amber-600"
                      : cancellationTone === "non_refundable"
                        ? "text-rose-600"
                        : "text-emerald-600"
                  }`}
                />
                <h3 className="text-sm font-extrabold text-slate-900">Cancellation Policy</h3>
              </div>
              {cancellationPolicyBadge ? (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                    cancellationTone === "free"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : cancellationTone === "partial"
                        ? "border-amber-200 bg-amber-50 text-amber-900"
                        : "border-slate-200 bg-slate-100 text-slate-800"
                  }`}
                >
                  {cancellationPolicyBadge}
                </span>
              ) : null}
            </div>
            {!hasCancellationSnapshot ? (
              <p className="flex items-start gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span>
                  Booking-time policy snapshot unavailable for this legacy reservation; showing
                  standard reference rules.
                </span>
              </p>
            ) : null}
            {cancellationHeadline ? (
              <div
                className={`rounded-xl border px-3 py-2 text-xs ${
                  cancellationTone === "free"
                    ? "border-emerald-200/80 bg-emerald-50/70 text-emerald-950"
                    : cancellationTone === "partial"
                      ? "border-amber-200/80 bg-amber-50/70 text-amber-950"
                      : "border-rose-200/80 bg-rose-50/60 text-rose-950"
                }`}
              >
                <p className="font-semibold">{cancellationHeadline}</p>
                {cancellationSummary ? (
                  <p className="mt-0.5 leading-relaxed opacity-90">{cancellationSummary}</p>
                ) : null}
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-slate-600">{cancellationDescription}</p>
            )}
            {status === "confirmed" && typeof effectiveCancelRefund === "number" ? (
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs">
                <div>
                  <span className="text-[11px] text-slate-500">Refund if cancelled now</span>
                  <p className="font-bold text-emerald-700">{formatINR(effectiveCancelRefund)}</p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500">Cancellation fee</span>
                  <p className="font-bold text-slate-900">
                    {formatINR(Math.max(0, totalAmount - effectiveCancelRefund))}
                  </p>
                </div>
              </div>
            ) : null}
            {isCancelledOrRefunded ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                <p className="font-bold text-slate-900">Cancellation &amp; Refund Status</p>
                <p className="text-slate-600">
                  Refund status:{" "}
                  <strong className="text-slate-900">
                    {requiresRefundReconciliation
                      ? "Requires reconciliation"
                      : refundStatusLabel || paymentStatusLabel}
                  </strong>
                </p>
                {cancelledAtLabel ? (
                  <p className="text-slate-600">
                    Cancelled at: <strong className="text-slate-900">{cancelledAtLabel}</strong>
                  </p>
                ) : null}
                {typeof cancellationFee === "number" ? (
                  <p className="text-slate-600">
                    Cancellation fee:{" "}
                    <strong className="text-slate-900">{formatINR(cancellationFee)}</strong>
                  </p>
                ) : null}
                {refundRefId ? (
                  <p className="text-slate-600">
                    Refund reference:{" "}
                    <strong className="font-mono text-slate-900">{refundRefId}</strong>
                  </p>
                ) : null}
                {cancellationReason ? (
                  <p className="text-slate-600">Reason: {cancellationReason}</p>
                ) : null}
              </div>
            ) : null}
            {cancellationRules && cancellationRules.length > 0 ? (
              <ul className="space-y-2 text-xs text-slate-600">
                {cancellationRules.map((rule) => (
                  <li key={rule.title} className="flex items-start gap-2">
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                        rule.dot === "green"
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
            ) : (
              <ul className="space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-700">
                {cancellationCosts.map((item) => (
                  <li key={item.label} className="flex justify-between">
                    <span>{item.label}</span>
                    <strong>{formatINR(item.amount)}</strong>
                  </li>
                ))}
              </ul>
            )}
            {status === "confirmed" ? (
              <button
                type="button"
                onClick={onOpenCancel}
                className="mt-2 w-full rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-bold text-rose-700"
              >
                Cancel Booking
              </button>
            ) : null}
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-2 text-xs text-slate-600">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              <span>Arrival &amp; House Rules</span>
            </h3>
            <p className="leading-relaxed">
              {checkInInstructions ||
                `Check-in starts at ${checkInTime} (Asia/Kolkata). Present reference ${bookingRef} with photo ID.`}
            </p>
            <p className="leading-relaxed">
              {checkOutInstructions || `Check-out is until ${checkOutTime} (Asia/Kolkata).`}
            </p>
            {houseRules && houseRules.length > 0 ? (
              <ul className="list-disc pl-4 space-y-1 text-slate-600 pt-1">
                {houseRules.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            ) : null}
          </section>

          {events && events.length > 0 ? (
            <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Activity Timeline
              </h3>
              <ol className="space-y-2 border-l border-slate-200 pl-3 text-xs">
                {events.map((ev) => (
                  <li key={ev.id}>
                    <p className="font-semibold text-slate-900">{ev.label}</p>
                    <p className="text-[11px] text-slate-500">{ev.timestamp}</p>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-1.5 text-xs text-slate-600">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
              <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
              <span>StayCo Support</span>
            </h3>
            {supportEmail ? (
              <p>
                <a
                  href={`mailto:${supportEmail}`}
                  className="font-semibold text-[#1b2e4b] underline"
                >
                  {supportEmail}
                </a>
              </p>
            ) : null}
            {supportPhone ? <p className="font-semibold text-slate-800">{supportPhone}</p> : null}
            <Link to="/contact" className="inline-block font-bold text-[#1b2e4b] underline pt-0.5">
              Open Help &amp; Support Center
            </Link>
          </section>
        </div>
      ) : null}
    </div>
  );
}

export default MobileBookingPass;
