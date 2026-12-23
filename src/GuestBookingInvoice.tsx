import React, { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { firestore } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import { useAuth } from "@/features/auth/AuthProvider";
import { business } from "@/data/business";
import { getPublicSiteOrigin, printOrShareSummary } from "@/platform";
import { getCurrentAppKey } from "@/lib/domainConfig";
import { isStaffRole } from "@/lib/roles";
import { fetchAuthoritativeBookingInvoice } from "@/services/individualBookingService";
import { calculateSlabGstForUnits, resolveGstSlabPercent } from "../functions/src/domain/gst";
import { canonicalAddOnTitle } from "../functions/src/domain/addOns";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  HelpCircle,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
  XCircle,
} from "lucide-react";

export type InvoiceLine = {
  description: string;
  quantity: number;
  rate: number;
  amount: number;
};

type TimestampLike =
  | { toDate?: () => Date; seconds?: number }
  | string
  | number
  | Date
  | null
  | undefined;

export type LiveQuoteItem = {
  accommodation?: number;
  base?: number;
  cleaningFee?: number;
  cleaning?: number;
  serviceFee?: number;
  service?: number;
  extraGuestFee?: number;
  extraGuests?: number;
  taxPercent?: number;
  taxes?: number;
  discount?: number;
};

export type CancellationTierSnapshot = {
  hoursBeforeCheckIn: number;
  refundPercent: number;
};

export type CancellationPolicySnapshotData = {
  name?: string;
  version?: string;
  tiers?: CancellationTierSnapshot[];
  checkInTime?: string;
  checkOutTime?: string;
  timezone?: string;
};

export type LiveBookingData = {
  id: string;
  bookingReference?: string;
  guestId?: string;
  ownerId?: string;
  status: string;
  paymentStatus?: string;
  checkIn: string;
  checkOut: string;
  checkOutTime?: string;
  createdAt?: TimestampLike;
  confirmedAt?: TimestampLike;
  cancelledAt?: TimestampLike;
  invoiceNumber?: string | null;
  invoiceIssuedAt?: TimestampLike;
  currency?: string;
  bookingMode?: string;
  couponCode?: string;
  refundAmount?: number;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  guestCount?:
    | number
    | { adults?: number; children?: number; infants?: number; childAges?: number[] };
  adults?: number;
  children?: number;
  infants?: number;
  childAges?: number[];
  guestBreakdown?: { adults?: number; children?: number; infants?: number };
  totalAmount: number;
  propertyId: string;
  propertyName?: string;
  unitSelections?: Array<{
    unitId?: string;
    unitTypeId?: string;
    unitName?: string;
    quantity?: number;
    pricePerNight?: number;
  }>;
  unitName?: string;
  quantity?: number;
  guestDetails?: {
    fullName?: string;
    email?: string;
    phone?: string;
    billingAddress?: string;
  };
  quote?: LiveQuoteItem | LiveQuoteItem[];
  selectedAddOns?: Array<{
    id?: string;
    title: string;
    unitPrice?: number;
    quantity: number;
    amount: number;
  }>;
  cancellationPolicySnapshot?: CancellationPolicySnapshotData;
};

export type LivePropertyData = {
  id?: string;
  propertyRecordId?: string;
  title?: string;
  name?: string;
  address?: string;
  addressDetails?: {
    addressLine1?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
  };
  city?: string;
  state?: string;
  postcode?: string;
  postalCode?: string;
  country?: string;
  location?: string;
  checkIn?: string;
  checkOut?: string;
};

export type LivePaymentData = {
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  paymentId?: string;
  refundId?: string;
  amount?: number;
  amountRupees?: number;
  currency?: string;
  method?: string;
  provider?: string;
  status?: string;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
};

export type LiveRefundData = {
  status?: string;
  amountPaise?: number;
  amount?: number;
  refundId?: string;
  providerStatus?: string;
  requiresReconciliation?: boolean;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
};

const money = (value: number, currency = "INR") =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency || "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(value));

function parseTimestamp(value: TimestampLike): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "object") {
    if ("toDate" in value && typeof value.toDate === "function") {
      const d = value.toDate();
      return Number.isNaN(d.getTime()) ? null : d;
    }
    if ("seconds" in value && typeof value.seconds === "number") {
      const d = new Date(value.seconds * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDateOnly(value: TimestampLike, fallback = "—"): string {
  const date = parseTimestamp(value);
  if (!date) return typeof value === "string" && value.trim() ? value : fallback;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatDateTimeIst(value: TimestampLike, fallback = "—"): string {
  const date = parseTimestamp(value);
  if (!date) return fallback;
  return `${new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date)} IST`;
}

function formatClock(value?: string): string | null {
  if (!value) return null;
  const match = value.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
  if (!match) return value.trim() || null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? "00");
  const meridiem = match[3]?.toLowerCase();
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${String(minute).padStart(2, "0")} ${suffix}`;
}

function calculateNights(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 1;
  const start = Date.parse(`${checkIn}T00:00:00Z`);
  const end = Date.parse(`${checkOut}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 1;
  return Math.max(1, Math.round((end - start) / 86_400_000));
}

function formatGuestBreakdown(booking: LiveBookingData): {
  totalLabel: string;
  detailLabel: string;
} {
  const obj =
    typeof booking.guestCount === "object" && booking.guestCount ? booking.guestCount : null;
  const bd = booking.guestBreakdown;
  const adults = obj?.adults ?? bd?.adults ?? booking.adults;
  const children = obj?.children ?? bd?.children ?? booking.children ?? 0;
  const infants = obj?.infants ?? bd?.infants ?? booking.infants ?? 0;
  const childAges = obj?.childAges ?? booking.childAges ?? [];

  if (typeof adults === "number" && adults >= 0) {
    const parts = [`${adults} adult${adults === 1 ? "" : "s"}`];
    if (children > 0) {
      const ageLabel = childAges.length ? ` (ages ${childAges.join(", ")})` : "";
      parts.push(`${children} child${children === 1 ? "" : "ren"}${ageLabel}`);
    }
    if (infants > 0) {
      parts.push(`${infants} infant${infants === 1 ? "" : "s"}`);
    }
    const totalCount = adults + children + infants;
    return {
      totalLabel: `${totalCount} guest${totalCount === 1 ? "" : "s"}`,
      detailLabel: parts.join(", "),
    };
  }

  const scalar = typeof booking.guestCount === "number" ? booking.guestCount : 0;
  if (scalar > 0) {
    return {
      totalLabel: `${scalar} guest${scalar === 1 ? "" : "s"}`,
      detailLabel: `${scalar} guest${scalar === 1 ? "" : "s"}`,
    };
  }
  return { totalLabel: "Unavailable", detailLabel: "Guest count not recorded" };
}

function aggregateQuoteItems(quote: LiveBookingData["quote"]): {
  normalized: LiveQuoteItem | null;
  explicitTaxPercents: number[];
} {
  if (!quote) {
    return { normalized: null, explicitTaxPercents: [] };
  }
  const items = Array.isArray(quote) ? quote : [quote];
  if (items.length === 0) {
    return { normalized: null, explicitTaxPercents: [] };
  }
  const sumOptional = (pick: (item: LiveQuoteItem) => number | undefined) => {
    let found = false;
    let total = 0;
    for (const item of items) {
      const value = pick(item);
      if (value !== undefined && value !== null && Number.isFinite(Number(value))) {
        found = true;
        total += Number(value);
      }
    }
    return found ? total : undefined;
  };
  const explicitTaxPercents = Array.from(
    new Set(
      items
        .map((item) => item.taxPercent)
        .filter(
          (value): value is number =>
            typeof value === "number" && Number.isFinite(value) && value > 0,
        ),
    ),
  ).sort((left, right) => left - right);

  return {
    normalized: {
      accommodation: sumOptional((item) => item.accommodation),
      base: sumOptional((item) => item.base),
      cleaningFee: sumOptional((item) => item.cleaningFee),
      cleaning: sumOptional((item) => item.cleaning),
      serviceFee: sumOptional((item) => item.serviceFee),
      service: sumOptional((item) => item.service),
      extraGuestFee: sumOptional((item) => item.extraGuestFee),
      extraGuests: sumOptional((item) => item.extraGuests),
      taxes: sumOptional((item) => item.taxes),
      discount: sumOptional((item) => item.discount),
      taxPercent: explicitTaxPercents.length === 1 ? explicitTaxPercents[0] : undefined,
    },
    explicitTaxPercents,
  };
}

export function computeLiveInvoiceBreakdown(
  liveBooking: LiveBookingData,
  nights: number,
  fallbackPropertyName = "StayCo Stay",
) {
  const { normalized: q, explicitTaxPercents } = aggregateQuoteItems(liveBooking.quote);
  const totalAmount = Number(liveBooking.totalAmount ?? 0);
  const cleaningFee = Number(q?.cleaningFee ?? q?.cleaning ?? 0) || 0;
  const extraGuestFee = Number(q?.extraGuestFee ?? q?.extraGuests ?? 0) || 0;
  const serviceFee = Number(q?.serviceFee ?? q?.service ?? 0) || 0;
  const discount = Math.max(0, Number(q?.discount ?? 0) || 0);
  const hasExplicitTax = q?.taxes !== undefined && q?.taxes !== null;
  const explicitTaxes = hasExplicitTax ? Math.max(0, Number(q?.taxes) || 0) : null;
  const addOnsTotal = (liveBooking.selectedAddOns ?? []).reduce(
    (sum, addon) => sum + (Number(addon.amount) || 0),
    0,
  );
  const explicitBase = q?.accommodation ?? q?.base;
  const inferredBase =
    explicitBase !== undefined && explicitBase !== null
      ? Math.max(0, Number(explicitBase) || 0)
      : Math.max(
          0,
          Math.round(
            (explicitTaxes !== null
              ? totalAmount + discount - explicitTaxes
              : totalAmount + discount) -
              cleaningFee -
              extraGuestFee -
              serviceFee -
              addOnsTotal,
          ),
        );

  let invoiceLines: InvoiceLine[] = [];
  if (liveBooking.unitSelections && liveBooking.unitSelections.length > 0) {
    const hasAllPrices = liveBooking.unitSelections.every(
      (sel) => typeof sel.pricePerNight === "number" && sel.pricePerNight > 0,
    );
    if (hasAllPrices) {
      invoiceLines = liveBooking.unitSelections.map((sel) => {
        const qty = sel.quantity || 1;
        const nightly = Number(sel.pricePerNight);
        const lineTotal = nightly * qty * nights;
        return {
          description: `${sel.unitName || "Accommodation"} — ${nights} night${nights > 1 ? "s" : ""}`,
          quantity: qty,
          rate: nightly * nights,
          amount: lineTotal,
        };
      });
    } else {
      const totalUnits = liveBooking.unitSelections.reduce(
        (sum, sel) => sum + Math.max(1, sel.quantity || 1),
        0,
      );
      let allocated = 0;
      invoiceLines = liveBooking.unitSelections.map((sel, index) => {
        const qty = Math.max(1, sel.quantity || 1);
        const isLast = index === liveBooking.unitSelections!.length - 1;
        const lineTotal = isLast
          ? Math.max(0, inferredBase - allocated)
          : Math.round((inferredBase * qty) / Math.max(1, totalUnits));
        allocated += lineTotal;
        return {
          description: `${sel.unitName || "Accommodation"} — ${nights} night${nights > 1 ? "s" : ""}`,
          quantity: qty,
          rate: Math.round(lineTotal / qty),
          amount: lineTotal,
        };
      });
    }
  } else {
    invoiceLines.push({
      description: `${liveBooking.unitName || fallbackPropertyName} — ${nights} night${nights > 1 ? "s" : ""}`,
      quantity: Math.max(1, liveBooking.quantity || 1),
      rate: inferredBase,
      amount: inferredBase,
    });
  }

  if (cleaningFee > 0) {
    invoiceLines.push({
      description: "Cleaning & Care Fee",
      quantity: 1,
      rate: cleaningFee,
      amount: cleaningFee,
    });
  }

  if (extraGuestFee > 0) {
    invoiceLines.push({
      description: "Extra Guest Fee",
      quantity: 1,
      rate: extraGuestFee,
      amount: extraGuestFee,
    });
  }

  if (liveBooking.selectedAddOns && liveBooking.selectedAddOns.length > 0) {
    for (const addon of liveBooking.selectedAddOns) {
      if ((Number(addon.amount) || 0) <= 0) continue;
      invoiceLines.push({
        description: `Add-on: ${canonicalAddOnTitle(addon.title, addon.id)}`,
        quantity: addon.quantity || 1,
        rate: addon.unitPrice ?? Math.round(addon.amount / Math.max(1, addon.quantity || 1)),
        amount: addon.amount,
      });
    }
  }

  const subtotalBeforeServiceFee = invoiceLines.reduce((sum, l) => sum + l.amount, 0);
  const shouldAddSeparateServiceFee =
    serviceFee > 0 &&
    subtotalBeforeServiceFee + (explicitTaxes ?? 0) - discount + serviceFee <= totalAmount + 2 &&
    Math.abs(
      totalAmount - (subtotalBeforeServiceFee + (explicitTaxes ?? 0) - discount) - serviceFee,
    ) <= 2;

  if (shouldAddSeparateServiceFee) {
    invoiceLines.push({
      description: "Platform Service Fee",
      quantity: 1,
      rate: serviceFee,
      amount: serviceFee,
    });
  }

  const subtotal = invoiceLines.reduce((sum, l) => sum + l.amount, 0);
  const taxes =
    explicitTaxes !== null ? explicitTaxes : Math.max(0, totalAmount + discount - subtotal);

  const taxableAmount = Math.max(0, inferredBase + extraGuestFee + addOnsTotal);
  let gstPercent = 0;
  let cgstPercent = 0;
  let sgstPercent = 0;
  let gstSlabLabel = "0%";

  if (taxes > 0) {
    if (explicitTaxPercents.length > 1) {
      gstPercent =
        taxableAmount > 0
          ? Number(((taxes / taxableAmount) * 100).toFixed(2))
          : explicitTaxPercents[explicitTaxPercents.length - 1];
      cgstPercent = Number((gstPercent / 2).toFixed(2));
      sgstPercent = Number((gstPercent / 2).toFixed(2));
      gstSlabLabel = explicitTaxPercents.map((rate) => `${rate}%`).join(" / ");
    } else if (explicitTaxPercents.length === 1) {
      gstPercent = explicitTaxPercents[0];
      cgstPercent = Number((gstPercent / 2).toFixed(2));
      sgstPercent = Number((gstPercent / 2).toFixed(2));
      gstSlabLabel = `${gstPercent}%`;
    } else {
      const matchedHistoricalSlab =
        taxableAmount > 0
          ? [5, 8, 12, 18].find(
              (candidate) => Math.abs(Math.round((taxableAmount * candidate) / 100) - taxes) <= 2,
            )
          : undefined;
      if (matchedHistoricalSlab !== undefined) {
        gstPercent = matchedHistoricalSlab;
        cgstPercent = Number((gstPercent / 2).toFixed(2));
        sgstPercent = Number((gstPercent / 2).toFixed(2));
        gstSlabLabel = `${gstPercent}%`;
      } else if (
        liveBooking.unitSelections &&
        liveBooking.unitSelections.length > 0 &&
        liveBooking.unitSelections.every(
          (sel) => typeof sel.pricePerNight === "number" && sel.pricePerNight > 0,
        )
      ) {
        const unitGst = calculateSlabGstForUnits(
          liveBooking.unitSelections.flatMap((sel) =>
            Array.from({ length: Math.max(1, sel.quantity || 1) }, () => ({
              nightlyTariffPerUnit: Number(sel.pricePerNight),
              taxableAmount: Number(sel.pricePerNight) * Math.max(1, nights),
            })),
          ),
          extraGuestFee + addOnsTotal,
        );
        gstPercent = unitGst.taxPercent;
        cgstPercent = unitGst.cgstPercent;
        sgstPercent = unitGst.sgstPercent;
        gstSlabLabel = unitGst.slabLabel;
      } else {
        const unitCount = Math.max(
          1,
          (liveBooking.unitSelections ?? []).reduce(
            (sum, sel) => sum + Math.max(1, sel.quantity || 1),
            0,
          ),
        );
        const slab = resolveGstSlabPercent(inferredBase / Math.max(1, nights * unitCount));
        gstPercent = slab;
        cgstPercent = slab / 2;
        sgstPercent = slab / 2;
        gstSlabLabel = `${slab}%`;
      }
    }
  }

  return {
    invoiceLines,
    subtotal,
    taxableAmount,
    cleaningFee,
    taxes,
    discount,
    totalAmount,
    gstPercent,
    cgstPercent,
    sgstPercent,
    gstSlabLabel,
    hasCompleteSnapshot: Boolean(q && explicitTaxes !== null),
  };
}

function getInvoiceAndPaymentMeta(
  booking: LiveBookingData,
  payment: LivePaymentData | null,
  refund: LiveRefundData | null,
) {
  const bStatus = booking.status;
  const pStatus = payment?.status || booking.paymentStatus || "pending";

  const isCaptured =
    ["paid", "partially_refunded", "refunded"].includes(pStatus) ||
    ["confirmed", "completed", "refund_pending", "refunded"].includes(bStatus);

  let invoiceBadge: { label: string; tone: "emerald" | "amber" | "rose" | "slate" };
  let invoiceTitle = "TAX INVOICE";
  if (bStatus === "refunded" || pStatus === "refunded" || pStatus === "partially_refunded") {
    invoiceBadge = { label: "Credit Adjusted — Refunded", tone: "slate" };
  } else if (bStatus === "refund_pending") {
    invoiceBadge = { label: "Paid — Refund Pending", tone: "amber" };
  } else if (isCaptured) {
    invoiceBadge = { label: "Tax Invoice Issued", tone: "emerald" };
  } else if (bStatus === "payment_failed" || pStatus === "failed") {
    invoiceTitle = "PROFORMA SUMMARY";
    invoiceBadge = { label: "Unpaid — Payment Failed", tone: "rose" };
  } else if (bStatus === "expired") {
    invoiceTitle = "PROFORMA SUMMARY";
    invoiceBadge = { label: "Expired — Unpaid Hold", tone: "slate" };
  } else if (
    bStatus === "cancelled" ||
    bStatus === "cancelled_by_guest" ||
    bStatus === "cancelled_by_owner"
  ) {
    invoiceTitle = "CANCELLED SUMMARY";
    invoiceBadge = { label: "Cancelled (Unpaid)", tone: "slate" };
  } else {
    invoiceTitle = "PROFORMA INVOICE";
    invoiceBadge = { label: "Pending Payment Verification", tone: "amber" };
  }

  const bookingBadgeMap: Record<
    string,
    { label: string; tone: "emerald" | "amber" | "rose" | "slate" }
  > = {
    confirmed: { label: "Confirmed", tone: "emerald" },
    completed: { label: "Completed", tone: "emerald" },
    payment_pending: { label: "Payment Pending", tone: "amber" },
    payment_processing: { label: "Payment Processing", tone: "amber" },
    requested: { label: "Request Sent", tone: "amber" },
    owner_accepted: { label: "Accepted — Payment Due", tone: "amber" },
    payment_failed: { label: "Payment Failed", tone: "rose" },
    cancelled: { label: "Cancelled", tone: "rose" },
    cancelled_by_guest: { label: "Cancelled by Guest", tone: "rose" },
    cancelled_by_owner: { label: "Cancelled by Host", tone: "rose" },
    refund_pending: { label: "Refund Pending", tone: "amber" },
    refunded: { label: "Refunded", tone: "slate" },
    expired: { label: "Hold Expired", tone: "slate" },
  };
  const bookingBadge = bookingBadgeMap[bStatus] ?? {
    label: bStatus.replace(/_/g, " "),
    tone: "slate" as const,
  };

  let paymentBadge: { label: string; tone: "emerald" | "amber" | "rose" | "slate" };
  if (pStatus === "paid") {
    paymentBadge = { label: "Paid & Verified", tone: "emerald" };
  } else if (pStatus === "partially_refunded") {
    paymentBadge = { label: "Partially Refunded", tone: "slate" };
  } else if (pStatus === "refunded") {
    paymentBadge = { label: "Refunded", tone: "slate" };
  } else if (pStatus === "processing") {
    paymentBadge = { label: "Verification Processing", tone: "amber" };
  } else if (pStatus === "failed") {
    paymentBadge = { label: "Payment Failed", tone: "rose" };
  } else if (pStatus === "refund_pending") {
    paymentBadge = { label: "Refund Pending", tone: "amber" };
  } else {
    paymentBadge = { label: "Pending Payment", tone: "amber" };
  }

  const paidRupees = isCaptured
    ? Number(
        payment?.amountRupees ??
          (typeof payment?.amount === "number" ? Math.round(payment.amount / 100) : undefined) ??
          booking.totalAmount ??
          0,
      )
    : 0;
  const pendingRupees =
    !isCaptured && !["cancelled", "expired"].includes(bStatus) ? booking.totalAmount : 0;

  const refundedPaise =
    typeof refund?.amountPaise === "number"
      ? refund.amountPaise
      : typeof refund?.amount === "number"
        ? refund.amount
        : typeof booking.refundAmount === "number"
          ? booking.refundAmount
          : 0;
  const refundedRupees =
    refundedPaise > 0
      ? Math.round(refundedPaise / 100)
      : bStatus === "refunded" || pStatus === "refunded"
        ? paidRupees
        : 0;

  return {
    isCaptured,
    invoiceTitle,
    invoiceBadge,
    bookingBadge,
    paymentBadge,
    paidRupees,
    pendingRupees,
    refundedRupees,
  };
}

function pillClasses(tone: "emerald" | "amber" | "rose" | "slate"): string {
  switch (tone) {
    case "emerald":
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case "amber":
      return "border-amber-200 bg-amber-50 text-amber-900";
    case "rose":
      return "border-rose-200 bg-rose-50 text-rose-800";
    case "slate":
    default:
      return "border-slate-200 bg-slate-100 text-slate-800";
  }
}

export default function GuestBookingInvoice() {
  const [params] = useSearchParams();
  const pageLocation = useLocation();
  const bookingId = params.get("bookingId")?.trim() || params.get("id")?.trim() || "";
  const { user, isLoading: authLoading, roles } = useAuth();

  const [loading, setLoading] = useState(Boolean(bookingId));
  const [errorType, setErrorType] = useState<
    "not_found" | "unauthorized" | "network" | "missing_id" | null
  >(bookingId ? null : "missing_id");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [liveBooking, setLiveBooking] = useState<LiveBookingData | null>(null);
  const [liveProperty, setLiveProperty] = useState<LivePropertyData | null>(null);
  const [livePayment, setLivePayment] = useState<LivePaymentData | null>(null);
  const [liveRefund, setLiveRefund] = useState<LiveRefundData | null>(null);

  const isHostPortal = getCurrentAppKey() === "host";
  const bookingsFallbackRoute = isHostPortal ? "/host/bookings" : "/account/bookings";

  const loadInvoice = useCallback(async () => {
    if (!bookingId) {
      setErrorType("missing_id");
      setErrorMessage("A valid booking reference is required to view its invoice.");
      setLoading(false);
      return;
    }
    if (authLoading) return;
    if (!user?.uid) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorType(null);
    setErrorMessage(null);

    let resolvedViaBackend = false;

    try {
      const payload = await fetchAuthoritativeBookingInvoice(bookingId);
      if (payload?.booking) {
        setLiveBooking(payload.booking as unknown as LiveBookingData);
        setLiveProperty((payload.property as LivePropertyData | null) ?? null);
        setLivePayment((payload.payment as LivePaymentData | null) ?? null);
        setLiveRefund((payload.refund as LiveRefundData | null) ?? null);
        resolvedViaBackend = true;
      }
    } catch (backendErr: unknown) {
      const code =
        typeof backendErr === "object" && backendErr !== null && "code" in backendErr
          ? String((backendErr as { code?: unknown }).code)
          : "";
      if (code.includes("permission-denied") || code.includes("unauthenticated")) {
        setErrorType("unauthorized");
        setErrorMessage("You are not authorized to view the invoice for this booking.");
        setLoading(false);
        return;
      }
      if (code.includes("not-found")) {
        setErrorType("not_found");
        setErrorMessage(`Booking "${bookingId}" could not be found.`);
        setLoading(false);
        return;
      }
      // Fallback safely to authorized direct Firestore reads when callable is unconfigured / offline-test.
    }

    if (!resolvedViaBackend) {
      if (!firestore) {
        setErrorType("network");
        setErrorMessage("Booking service is unavailable. Please retry shortly.");
        setLoading(false);
        return;
      }
      try {
        const bookingSnap = await getDoc(doc(firestore, "bookings", bookingId));
        if (!bookingSnap.exists()) {
          setErrorType("not_found");
          setErrorMessage(`Booking "${bookingId}" could not be found.`);
          setLoading(false);
          return;
        }
        const bData = { id: bookingSnap.id, ...bookingSnap.data() } as LiveBookingData;
        const staffAllowed = roles?.some((r) => isStaffRole(r));
        if (
          !staffAllowed &&
          bData.guestId &&
          bData.guestId !== user.uid &&
          bData.ownerId !== user.uid
        ) {
          setErrorType("unauthorized");
          setErrorMessage("You are not authorized to access another guest's booking invoice.");
          setLoading(false);
          return;
        }
        setLiveBooking(bData);

        const [propSnap, paymentSnap] = await Promise.all([
          bData.propertyId
            ? getDoc(doc(firestore, "properties", bData.propertyId)).catch(() => null)
            : Promise.resolve(null),
          getDoc(doc(firestore, "payments", bookingId)).catch(() => null),
        ]);
        setLiveProperty(propSnap?.exists() ? (propSnap.data() as LivePropertyData) : null);
        setLivePayment(paymentSnap?.exists() ? (paymentSnap.data() as LivePaymentData) : null);
        setLiveRefund(null);
      } catch (err: unknown) {
        const code =
          typeof err === "object" && err !== null && "code" in err
            ? String((err as { code?: unknown }).code)
            : "";
        if (code.includes("permission-denied")) {
          setErrorType("unauthorized");
          setErrorMessage("You are not authorized to view this booking invoice.");
        } else {
          setErrorType("network");
          setErrorMessage(
            err instanceof Error ? err.message : "Could not load booking invoice. Please retry.",
          );
        }
        setLoading(false);
        return;
      }
    }

    setLoading(false);
  }, [authLoading, bookingId, roles, user?.uid]);

  useEffect(() => {
    void loadInvoice();
  }, [loadInvoice, retryToken]);

  if (authLoading || loading) {
    return (
      <main className="min-h-screen bg-[#f7f8fa] px-4 py-12 text-[#182230] sm:px-8">
        <div
          className="mx-auto max-w-4xl rounded-3xl border border-slate-200/80 bg-white p-8 shadow-sm sm:p-12"
          aria-busy="true"
          aria-label="Loading booking invoice"
        >
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Loader2 className="h-9 w-9 animate-spin text-[#1b2e4b]" aria-hidden="true" />
            <p className="mt-4 text-sm font-semibold text-slate-700">
              Loading authoritative booking invoice...
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Retrieving verified payment, tax, and cancellation policy snapshots.
            </p>
          </div>
          <div className="mt-6 space-y-3 border-t border-slate-100 pt-6">
            <div className="h-5 w-1/3 animate-pulse rounded bg-slate-200/70" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
            <div className="h-24 w-full animate-pulse rounded-2xl bg-slate-100" />
          </div>
        </div>
      </main>
    );
  }

  if (!user) {
    const returnTo = `${pageLocation.pathname}${pageLocation.search}${pageLocation.hash}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(returnTo)}`} replace />;
  }

  if (errorType || !liveBooking) {
    return (
      <main className="min-h-screen bg-[#f7f8fa] px-4 py-16 text-[#182230] sm:px-8">
        <div className="mx-auto max-w-lg rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
          {errorType === "unauthorized" ? (
            <Lock className="mx-auto h-11 w-11 text-rose-500" aria-hidden="true" />
          ) : (
            <AlertCircle className="mx-auto h-11 w-11 text-rose-500" aria-hidden="true" />
          )}
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            {errorType === "unauthorized"
              ? "Access Restricted"
              : errorType === "not_found"
                ? "Booking Not Found"
                : errorType === "missing_id"
                  ? "Booking Reference Missing"
                  : "Invoice Unavailable"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {errorMessage || "Unable to load invoice details for this reservation."}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {errorType === "network" ? (
              <button
                type="button"
                onClick={() => setRetryToken((prev) => prev + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-semibold text-white shadow hover:bg-[#243d64] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            ) : null}
            <Link
              to={bookingsFallbackRoute}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Bookings</span>
            </Link>
            <Link
              to="/contact"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Contact Support</span>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const currency = liveBooking.currency || "INR";
  const nights = calculateNights(liveBooking.checkIn, liveBooking.checkOut);
  const bookingRef = liveBooking.bookingReference || liveBooking.id;
  const statusMeta = getInvoiceAndPaymentMeta(liveBooking, livePayment, liveRefund);

  const invoiceNumber = liveBooking.invoiceNumber
    ? liveBooking.invoiceNumber
    : statusMeta.isCaptured
      ? `PROVISIONAL-${String(bookingRef)
          .replace(/[^A-Za-z0-9]/g, "")
          .slice(-8)
          .toUpperCase()}`
      : "Not issued (Pending payment)";

  const issueDate = statusMeta.isCaptured
    ? formatDateOnly(
        liveBooking.invoiceIssuedAt || liveBooking.confirmedAt || liveBooking.createdAt,
      )
    : "Pending capture";
  const bookingCreatedDate = liveBooking.createdAt ? formatDateOnly(liveBooking.createdAt) : null;
  const paymentDate = statusMeta.isCaptured
    ? formatDateTimeIst(livePayment?.updatedAt || liveBooking.confirmedAt || livePayment?.createdAt)
    : null;

  const guestName = liveBooking.guestDetails?.fullName || user.displayName || "Authorized Guest";
  const guestEmail = liveBooking.guestDetails?.email || user.email || "";
  const guestPhone = liveBooking.guestDetails?.phone || "";
  const guestBillingAddress = liveBooking.guestDetails?.billingAddress || "";
  const guestBreakdown = formatGuestBreakdown(liveBooking);

  const propertyName =
    liveBooking.propertyName || liveProperty?.title || liveProperty?.name || "Property Stay";
  const propertyReference = liveProperty?.propertyRecordId || liveBooking.propertyId;

  const bookedUnitsSummary = liveBooking.unitSelections?.length
    ? liveBooking.unitSelections
        .map(
          (sel, idx) =>
            `${(sel.quantity ?? 1) > 1 ? `${sel.quantity} × ` : ""}${sel.unitName || `Unit ${idx + 1}`}`,
        )
        .join(", ")
    : liveBooking.unitName || "";

  const addressSegments = [
    liveProperty?.addressDetails?.addressLine1 || liveProperty?.address,
    liveProperty?.addressDetails?.city || liveProperty?.city,
    liveProperty?.addressDetails?.state || liveProperty?.state,
    liveProperty?.addressDetails?.postalCode || liveProperty?.postcode || liveProperty?.postalCode,
    liveProperty?.addressDetails?.country || liveProperty?.country,
  ].filter(Boolean);
  const propertyAddress =
    addressSegments.length > 0
      ? addressSegments.join(", ")
      : liveProperty?.location || "Address unavailable";

  const checkInClock = formatClock(
    liveBooking.cancellationPolicySnapshot?.checkInTime || liveProperty?.checkIn,
  );
  const checkOutClock = formatClock(
    liveBooking.checkOutTime ||
      liveBooking.cancellationPolicySnapshot?.checkOutTime ||
      liveProperty?.checkOut,
  );

  const breakdown = computeLiveInvoiceBreakdown(liveBooking, nights, propertyName);
  const cgst = breakdown.taxes / 2;
  const sgst = breakdown.taxes / 2;

  const razorpayOrderId = livePayment?.razorpayOrderId || liveBooking.razorpayOrderId || "";
  const razorpayPaymentId =
    livePayment?.razorpayPaymentId || livePayment?.paymentId || liveBooking.razorpayPaymentId || "";
  const paymentMethod = livePayment?.method
    ? livePayment.method.toUpperCase()
    : razorpayPaymentId || statusMeta.isCaptured
      ? "Razorpay Online"
      : "Not completed";
  const refundTransactionId = liveRefund?.refundId || livePayment?.refundId || "";
  const isCancelledOrRefunded = [
    "cancelled",
    "cancelled_by_guest",
    "cancelled_by_owner",
    "refund_pending",
    "refunded",
  ].includes(liveBooking.status);

  const shareOrPrint = (mode: "print" | "download") => {
    void printOrShareSummary({
      title: `StayCo ${statusMeta.invoiceTitle} - ${invoiceNumber}`,
      text: `${statusMeta.invoiceTitle} ${invoiceNumber} for ${propertyName} · Total ${money(breakdown.totalAmount, currency)}`,
      url: `${getPublicSiteOrigin()}/booking-invoice?bookingId=${encodeURIComponent(liveBooking.id)}`,
    }).catch(() =>
      toast.error(
        mode === "print"
          ? "Could not open print dialog."
          : "Could not export or share invoice PDF.",
      ),
    );
  };

  return (
    <main className="invoice-print-shell min-h-screen bg-[#f7f8fa] px-3 py-6 text-[#182230] sm:px-8 sm:py-8">
      <div className="mx-auto max-w-4xl">
        {/* Top Action Bar (Hidden in Print / PDF) */}
        <div className="booking-print-hide mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <Link
              to={`/booking/${encodeURIComponent(liveBooking.id)}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 active:scale-95"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              <span>Return to Booking Details</span>
            </Link>
            <Link
              to={bookingsFallbackRoute}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              <span>All Bookings</span>
            </Link>
            <Link
              to="/contact"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Contact Support</span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => shareOrPrint("print")}
              className="flex-1 sm:flex-initial inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 active:scale-95 cursor-pointer"
            >
              <Printer className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>Print Invoice</span>
            </button>
            <button
              type="button"
              onClick={() => shareOrPrint("download")}
              className="flex-1 sm:flex-initial inline-flex min-h-[38px] items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64] active:scale-95 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download PDF</span>
            </button>
          </div>
        </div>

        {/* Authoritative Invoice Card */}
        <article className="invoice-print-sheet overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_12px_45px_rgba(27,39,56,0.08)]">
          {/* Status Strip */}
          <div className="invoice-avoid-break flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-3 sm:px-8">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${pillClasses(
                  statusMeta.invoiceBadge.tone,
                )}`}
              >
                Invoice: {statusMeta.invoiceBadge.label}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${pillClasses(
                  statusMeta.bookingBadge.tone,
                )}`}
              >
                Booking: {statusMeta.bookingBadge.label}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${pillClasses(
                  statusMeta.paymentBadge.tone,
                )}`}
              >
                Payment: {statusMeta.paymentBadge.label}
              </span>
            </div>
            <span className="font-mono text-[11px] font-semibold text-slate-500">
              Currency: {currency}
            </span>
          </div>

          {/* Header: Official Company Configuration & Invoice Metadata */}
          <div
            data-testid="invoice-header"
            className="invoice-avoid-break border-b border-[#e8ebef] p-4 sm:p-8 lg:p-10"
          >
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
              {/* Company Brand & Legal Configuration */}
              <div className="space-y-3 max-w-lg">
                <div className="flex items-center gap-3">
                  <img
                    src="/brand/StayCo-no-tagline.svg"
                    alt="StayCo"
                    className="h-9 sm:h-11 w-auto max-w-[170px] object-contain shrink-0"
                  />
                  <div className="border-l border-slate-200 pl-3">
                    <p className="text-[11px] text-[#7b8798] font-medium leading-tight">
                      Boutique Stays &amp; Holiday Villas
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:border-none sm:bg-transparent sm:p-0 text-xs text-slate-600 space-y-1">
                  {business.legalEntity &&
                  business.legalEntity.trim().toLowerCase() !==
                    business.name.trim().toLowerCase() ? (
                    <h1 className="text-sm font-bold text-slate-900">{business.legalEntity}</h1>
                  ) : null}
                  {business.address ? <p className="leading-relaxed">{business.address}</p> : null}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                    {business.supportEmail ? <span>Support: {business.supportEmail}</span> : null}
                    {business.supportPhone ? <span>Phone: {business.supportPhone}</span> : null}
                    {business.siteUrl ? (
                      <span>{business.siteUrl.replace(/^https?:\/\//, "")}</span>
                    ) : null}
                  </div>
                  <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px]">
                    {business.gstin ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700">
                        <strong className="text-slate-900">GSTIN:</strong> {business.gstin}
                      </span>
                    ) : null}
                    {business.cin ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700">
                        <strong className="text-slate-900">CIN:</strong> {business.cin}
                      </span>
                    ) : null}
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700">
                      <strong className="text-slate-900">SAC Code:</strong> 996311 (Accommodation)
                    </span>
                  </div>
                </div>
              </div>

              {/* Invoice Identification Metadata */}
              <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4 sm:border-none sm:bg-transparent sm:p-0 sm:text-right shrink-0">
                <p className="text-xl sm:text-2xl font-black tracking-tight text-[#1b2e4b]">
                  {statusMeta.invoiceTitle}
                </p>
                <dl className="mt-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <dt className="text-slate-500 font-medium">Invoice No.</dt>
                    <dd className="font-mono font-bold text-slate-900 break-all">
                      {invoiceNumber}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <dt className="text-slate-500 font-medium">Issue Date</dt>
                    <dd className="font-semibold text-slate-800">{issueDate}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <dt className="text-slate-500 font-medium">Booking Ref</dt>
                    <dd className="font-mono font-bold text-slate-900 break-all">{bookingRef}</dd>
                  </div>
                  {bookingCreatedDate ? (
                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      <dt className="text-slate-500 font-medium">Booked On</dt>
                      <dd className="font-medium text-slate-700">{bookingCreatedDate}</dd>
                    </div>
                  ) : null}
                  {paymentDate ? (
                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      <dt className="text-slate-500 font-medium">Paid On</dt>
                      <dd className="font-medium text-slate-700">{paymentDate}</dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            </div>
          </div>

          {/* Guest & Property Stay Snapshot */}
          <section className="invoice-avoid-break grid gap-6 border-b border-[#e8ebef] px-4 py-5 sm:grid-cols-2 sm:px-10 sm:py-7">
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8a95a3]">
                Billed To (Guest)
              </p>
              <p className="text-sm sm:text-base font-bold text-slate-900">{guestName}</p>
              {guestEmail ? <p className="text-xs text-[#6e7b8c] break-all">{guestEmail}</p> : null}
              {guestPhone ? <p className="text-xs text-[#6e7b8c]">Mobile: {guestPhone}</p> : null}
              {guestBillingAddress ? (
                <p className="text-xs text-[#6e7b8c]">{guestBillingAddress}</p>
              ) : null}
              <p className="pt-1 text-xs font-medium text-slate-700">
                Occupancy: {guestBreakdown.detailLabel}
              </p>
            </div>

            <div className="space-y-1.5 sm:text-right">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8a95a3]">
                Stay &amp; Property Details
              </p>
              <p className="text-sm sm:text-base font-bold text-slate-900">{propertyName}</p>
              {bookedUnitsSummary ? (
                <p className="text-xs font-semibold text-[#1b2e4b]">Unit: {bookedUnitsSummary}</p>
              ) : null}
              <p className="text-xs text-[#6e7b8c] sm:ml-auto sm:max-w-sm">{propertyAddress}</p>
              <p className="text-[11px] font-mono text-slate-500">
                Property Ref: {propertyReference}
              </p>
              <div className="pt-1 text-xs text-slate-700 space-y-0.5">
                <p>
                  <span className="font-semibold">Check-in:</span>{" "}
                  {formatDateOnly(liveBooking.checkIn)}
                  {checkInClock ? ` (${checkInClock})` : ""}
                </p>
                <p>
                  <span className="font-semibold">Check-out:</span>{" "}
                  {formatDateOnly(liveBooking.checkOut)}
                  {checkOutClock ? ` (${checkOutClock})` : ""}
                </p>
                <p className="font-semibold text-slate-900">
                  Duration: {nights} night{nights === 1 ? "" : "s"} · {guestBreakdown.totalLabel}
                </p>
              </div>
            </div>
          </section>

          {/* Authoritative Pricing & GST Breakdown */}
          <section className="px-4 py-5 sm:px-10 sm:py-7">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-[#8a95a3]">
              Charges &amp; Tax Breakdown
            </h2>

            {/* Mobile Card Rows (Zero Horizontal Overflow at 360px) */}
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 sm:hidden print:hidden">
              {breakdown.invoiceLines.map((line, idx) => (
                <div key={`${line.description}-${idx}`} className="p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold text-slate-900">{line.description}</p>
                    <p className="font-bold text-slate-900 shrink-0 tabular-nums">
                      {money(line.amount, currency)}
                    </p>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Qty {line.quantity} × {money(line.rate, currency)}
                  </p>
                </div>
              ))}
            </div>

            {/* Desktop & Print Table */}
            <div className="hidden sm:block print:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#dfe4ea] text-xs uppercase tracking-[0.12em] text-[#8a95a3]">
                    <th className="pb-3 font-bold">Description</th>
                    <th className="pb-3 text-center font-bold">Qty</th>
                    <th className="pb-3 text-right font-bold">Rate</th>
                    <th className="pb-3 text-right font-bold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {breakdown.invoiceLines.map((line, idx) => (
                    <tr key={`${line.description}-${idx}`} className="text-slate-800">
                      <td className="py-3 font-medium">{line.description}</td>
                      <td className="py-3 text-center text-[#6e7b8c] font-medium">
                        {line.quantity}
                      </td>
                      <td className="py-3 text-right text-[#6e7b8c] tabular-nums">
                        {money(line.rate, currency)}
                      </td>
                      <td className="py-3 text-right font-semibold text-slate-900 tabular-nums">
                        {money(line.amount, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals Summary */}
            <div className="invoice-avoid-break mt-5 flex justify-end">
              <dl className="w-full max-w-sm space-y-2 text-xs sm:text-sm">
                <div className="flex justify-between text-[#6e7b8c]">
                  <dt>Charges Subtotal</dt>
                  <dd className="font-medium text-slate-800 tabular-nums">
                    {money(breakdown.subtotal, currency)}
                  </dd>
                </div>
                {breakdown.cleaningFee > 0 && breakdown.taxes > 0 ? (
                  <div className="flex justify-between text-[#6e7b8c]">
                    <dt>Taxable Accommodation &amp; Extras</dt>
                    <dd className="font-medium text-slate-800 tabular-nums">
                      {money(breakdown.taxableAmount, currency)}
                    </dd>
                  </div>
                ) : null}
                {breakdown.taxes > 0 ? (
                  <>
                    <div className="flex justify-between text-[#6e7b8c]">
                      <dt>
                        CGST{breakdown.cgstPercent > 0 ? ` (${breakdown.cgstPercent}%)` : ""}{" "}
                        <span className="text-[11px]">(Central Tax)</span>
                      </dt>
                      <dd className="font-medium text-slate-800 tabular-nums">
                        {money(cgst, currency)}
                      </dd>
                    </div>
                    <div className="flex justify-between text-[#6e7b8c]">
                      <dt>
                        SGST{breakdown.sgstPercent > 0 ? ` (${breakdown.sgstPercent}%)` : ""}{" "}
                        <span className="text-[11px]">(State Tax)</span>
                      </dt>
                      <dd className="font-medium text-slate-800 tabular-nums">
                        {money(sgst, currency)}
                      </dd>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between text-[#6e7b8c]">
                    <dt>GST (0%)</dt>
                    <dd className="font-medium text-slate-800 tabular-nums">
                      {money(0, currency)}
                    </dd>
                  </div>
                )}
                {breakdown.discount > 0 ? (
                  <div className="flex justify-between text-emerald-700">
                    <dt>
                      {liveBooking.couponCode
                        ? `Coupon Discount (${liveBooking.couponCode})`
                        : "Discount Applied"}
                    </dt>
                    <dd className="font-semibold tabular-nums">
                      −{money(breakdown.discount, currency)}
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between border-t-2 border-[#1b2e4b] pt-3 text-base sm:text-lg font-bold text-[#1b2e4b]">
                  <dt>Total Booking Amount</dt>
                  <dd className="tabular-nums">{money(breakdown.totalAmount, currency)}</dd>
                </div>
              </dl>
            </div>
          </section>

          {isCancelledOrRefunded || liveRefund ? (
            <section className="invoice-avoid-break border-t border-[#e8ebef] px-4 py-5 sm:px-10 sm:py-6">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <p className="font-bold text-slate-900">Cancellation &amp; Refund Ledger</p>
                <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-500">Cancellation Status</dt>
                    <dd className="font-semibold text-slate-900">
                      {statusMeta.bookingBadge.label}
                    </dd>
                  </div>
                  {liveBooking.cancelledAt ? (
                    <div>
                      <dt className="text-slate-500">Cancelled On</dt>
                      <dd className="font-medium text-slate-800">
                        {formatDateTimeIst(liveBooking.cancelledAt)}
                      </dd>
                    </div>
                  ) : null}
                  <div>
                    <dt className="text-slate-500">Refund Amount</dt>
                    <dd className="font-bold text-slate-900">
                      {money(statusMeta.refundedRupees, currency)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Cancellation Fee Retained</dt>
                    <dd className="font-medium text-slate-800">
                      {money(
                        statusMeta.isCaptured
                          ? Math.max(0, statusMeta.paidRupees - statusMeta.refundedRupees)
                          : 0,
                        currency,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Refund Processing Status</dt>
                    <dd className="font-semibold text-slate-900">
                      {liveRefund?.requiresReconciliation
                        ? "Under Reconciliation"
                        : liveRefund?.status === "processed" || liveBooking.status === "refunded"
                          ? "Processed to Original Payment Method"
                          : liveRefund?.status === "submitted"
                            ? "Submitted to Payment Gateway"
                            : statusMeta.refundedRupees > 0 ||
                                liveBooking.status === "refund_pending"
                              ? "Refund Pending"
                              : "No Refund Applicable"}
                    </dd>
                  </div>
                  {refundTransactionId ? (
                    <div>
                      <dt className="text-slate-500">Refund Reference ID</dt>
                      <dd className="font-mono font-semibold text-slate-900 break-all">
                        {refundTransactionId}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </div>
            </section>
          ) : null}

          {/* Payment Ledger & Compliance Footer */}
          <div
            data-testid="invoice-payment-footer"
            className="invoice-avoid-break grid gap-6 border-t border-[#e8ebef] bg-[#fbfcfd] px-4 py-5 text-xs sm:grid-cols-2 sm:px-10 sm:py-7"
          >
            <div className="space-y-1.5">
              <p className="font-bold text-slate-800">Payment Details (Authoritative)</p>
              <div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${pillClasses(
                    statusMeta.paymentBadge.tone,
                  )}`}
                >
                  {statusMeta.paymentBadge.tone === "emerald" ? (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  ) : statusMeta.paymentBadge.tone === "rose" ? (
                    <XCircle className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Clock className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{statusMeta.paymentBadge.label}</span>
                </span>
              </div>
              <p className="text-[#6e7b8c]">
                Provider:{" "}
                <span className="font-medium text-slate-800">
                  {livePayment?.provider || "Razorpay"}
                </span>{" "}
                · Method: <span className="font-medium text-slate-800">{paymentMethod}</span>
              </p>
              {razorpayPaymentId ? (
                <p className="font-mono text-[11px] text-slate-600 break-all">
                  Payment ID: {razorpayPaymentId}
                </p>
              ) : null}
              {razorpayOrderId ? (
                <p className="font-mono text-[11px] text-slate-600 break-all">
                  Order ID: {razorpayOrderId}
                </p>
              ) : null}
              <p className="text-[#6e7b8c]">
                Amount Paid:{" "}
                <strong className="text-slate-900">{money(statusMeta.paidRupees, currency)}</strong>
                {statusMeta.pendingRupees > 0 ? (
                  <>
                    {" "}
                    · Pending:{" "}
                    <strong className="text-amber-800">
                      {money(statusMeta.pendingRupees, currency)}
                    </strong>
                  </>
                ) : null}
                {statusMeta.refundedRupees > 0 ? (
                  <>
                    {" "}
                    · Refunded:{" "}
                    <strong className="text-slate-900">
                      {money(statusMeta.refundedRupees, currency)}
                    </strong>
                  </>
                ) : null}
              </p>
            </div>

            <div className="space-y-1.5 sm:text-right">
              <p className="font-bold text-slate-800">GST &amp; Document Compliance</p>
              <p className="text-[#6e7b8c]">
                Charges Subtotal:{" "}
                <span className="font-medium text-slate-800">
                  {money(breakdown.subtotal, currency)}
                </span>{" "}
                · Total GST ({breakdown.gstSlabLabel}):{" "}
                <span className="font-medium text-slate-800">
                  {money(breakdown.taxes, currency)}
                </span>
              </p>
              {!breakdown.hasCompleteSnapshot ? (
                <p className="text-[11px] text-amber-800">
                  Historical reservation record: derived from stored booking total without modern
                  itemized tax snapshot.
                </p>
              ) : null}
              <p className="text-[11px] text-[#8a95a3]">
                Digitally generated {statusMeta.invoiceTitle.toLowerCase()} for booking {bookingRef}
                {business.legalEntity ? ` by ${business.legalEntity}` : ""}. Access codes and
                gateway secrets are intentionally omitted.
              </p>
            </div>
          </div>
        </article>
      </div>
    </main>
  );
}
