import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { firestore } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import { useAuth } from "@/features/auth/AuthProvider";
import { getPublicSiteOrigin, printOrShareSummary } from "@/platform";
import { getCurrentAppKey } from "@/lib/domainConfig";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Loader2,
  Printer,
  Receipt,
  AlertCircle,
} from "lucide-react";

type InvoiceLine = {
  description: string;
  quantity: number;
  rate: number;
  amount: number;
};

type LiveBookingData = {
  id: string;
  bookingReference?: string;
  status: string;
  paymentStatus?: string;
  checkIn: string;
  checkOut: string;
  guestCount?: number | { adults?: number; children?: number };
  adults?: number;
  children?: number;
  totalAmount: number;
  propertyId: string;
  createdAt?: { toDate?: () => Date } | string;
  unitSelections?: Array<{
    unitId?: string;
    unitTypeId?: string;
    unitName?: string;
    quantity?: number;
    pricePerNight?: number;
  }>;
  unitName?: string;
  guestDetails?: {
    fullName?: string;
    email?: string;
    phone?: string;
  };
  quote?: {
    accommodation?: number;
    base?: number;
    cleaningFee?: number;
    cleaning?: number;
    serviceFee?: number;
    service?: number;
    extraGuestFee?: number;
    extraGuests?: number;
    taxes?: number;
    discount?: number;
  };
  selectedAddOns?: Array<{
    id?: string;
    title: string;
    unitPrice?: number;
    quantity: number;
    amount: number;
  }>;
};

type LivePropertyData = {
  title?: string;
  name?: string;
  address?: string;
  city?: string;
  state?: string;
  location?: string;
};

type LivePaymentData = {
  razorpayPaymentId?: string;
  paymentId?: string;
  amount?: number;
  method?: string;
  status?: string;
  createdAt?: { toDate?: () => Date } | string;
};

const sampleBooking = {
  invoiceNumber: "STAYCO-INV-2026-0107",
  bookingId: "STO-84A92K",
  issueDate: "07 Oct 2026",
  checkIn: "18 Oct 2026",
  checkOut: "21 Oct 2026",
  nights: 3,
  guest: "Aarav Mehta",
  email: "aarav.mehta@example.com",
  phone: "+91 98765 43210",
  property: "The Fern Residency, Goa",
  address: "Candolim, North Goa, Goa 403515",
  paymentMethod: "UPI (Razorpay)",
  paymentRef: "pay_sample123456",
  paymentStatus: "Paid in full",
  subtotal: 16361,
  cgst: 1472.5,
  sgst: 1472.5,
  total: 19306,
  lines: [
    { description: "Deluxe Cottage — 3 nights", quantity: 1, rate: 15600, amount: 15600 },
    { description: "Cleaning & Hospitality Fee", quantity: 1, rate: 761, amount: 761 },
  ],
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(value));

function calculateNights(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 1;
  const start = new Date(checkIn).getTime();
  const end = new Date(checkOut).getTime();
  const diffDays = Math.round((end - start) / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays);
}

function formatDate(dateValue?: string | number | Date | { toDate?: () => Date } | null): string {
  if (!dateValue) return new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  if (typeof dateValue === "object") {
    if ("toDate" in dateValue && typeof dateValue.toDate === "function") {
      return dateValue.toDate().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    }
    if (dateValue instanceof Date) {
      return dateValue.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    }
  }
  const parsed = new Date(String(dateValue));
  return isNaN(parsed.getTime())
    ? String(dateValue)
    : parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function computeLiveInvoiceBreakdown(
  liveBooking: LiveBookingData,
  nights: number,
  fallbackPropertyName = "StayCo Stay",
) {
  const q = liveBooking.quote;
  const totalAmount = liveBooking.totalAmount;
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
      quantity: 1,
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
      invoiceLines.push({
        description: `Add-on: ${addon.title}`,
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
  const taxes = explicitTaxes !== null ? explicitTaxes : Math.max(0, totalAmount + discount - subtotal);
  return { invoiceLines, subtotal, taxes, discount, totalAmount };
}

export default function GuestBookingInvoice() {
  const [params] = useSearchParams();
  const bookingId = params.get("bookingId") || params.get("id");
  const { user } = useAuth();

  const [loading, setLoading] = useState(Boolean(bookingId));
  const [error, setError] = useState<string | null>(null);
  const [liveBooking, setLiveBooking] = useState<LiveBookingData | null>(null);
  const [liveProperty, setLiveProperty] = useState<LivePropertyData | null>(null);
  const [livePayment, setLivePayment] = useState<LivePaymentData | null>(null);

  useEffect(() => {
    if (!bookingId || !firestore) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    async function fetchInvoiceData() {
      try {
        const bookingSnap = await getDoc(doc(firestore!, "bookings", bookingId!));
        if (!bookingSnap.exists()) {
          if (active) setError(`Booking reference "${bookingId}" was not found.`);
          return;
        }

        const bData = { id: bookingSnap.id, ...bookingSnap.data() } as LiveBookingData;
        if (active) setLiveBooking(bData);

        const [propSnap, paymentSnap] = await Promise.all([
          bData.propertyId
            ? getDoc(doc(firestore!, "properties", bData.propertyId)).catch(() => null)
            : Promise.resolve(null),
          getDoc(doc(firestore!, "payments", bookingId!)).catch(() => null),
        ]);
        if (propSnap?.exists() && active) {
          setLiveProperty(propSnap.data() as LivePropertyData);
        }
        if (paymentSnap?.exists() && active) {
          setLivePayment(paymentSnap.data() as LivePaymentData);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load booking invoice.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void fetchInvoiceData();
    return () => {
      active = false;
    };
  }, [bookingId]);

  if (loading) {
    return (
      <main className="min-h-screen bg-[#f7f8fa] px-4 py-16 text-[#182230] sm:px-8">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-center rounded-3xl bg-white p-12 shadow-sm">
          <Loader2 className="h-10 w-10 animate-spin text-[#1b2e4b]" />
          <p className="mt-4 text-sm font-semibold text-slate-600">Generating tax invoice...</p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-[#f7f8fa] px-4 py-16 text-[#182230] sm:px-8">
        <div className="mx-auto max-w-lg rounded-3xl bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto h-12 w-12 text-rose-500" />
          <h2 className="mt-4 text-xl font-bold text-slate-900">Invoice Unavailable</h2>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to={getCurrentAppKey() === "host" ? "/host/bookings" : "/account/bookings"}
              className="rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-semibold text-white shadow hover:bg-[#243d64]"
            >
              Back to Bookings
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // Determine computed fields from live or sample
  const isLive = Boolean(liveBooking);
  const nights = isLive
    ? calculateNights(liveBooking!.checkIn, liveBooking!.checkOut)
    : sampleBooking.nights;

  const invoiceNumber = isLive
    ? `STAYCO-INV-${(liveBooking!.bookingReference || liveBooking!.id.slice(0, 8)).toUpperCase()}`
    : sampleBooking.invoiceNumber;

  const bookingRef = isLive
    ? liveBooking!.bookingReference || liveBooking!.id
    : sampleBooking.bookingId;

  const issueDate = isLive
    ? formatDate(liveBooking!.createdAt || liveBooking!.checkIn)
    : sampleBooking.issueDate;

  const checkInDate = isLive ? formatDate(liveBooking!.checkIn) : sampleBooking.checkIn;
  const checkOutDate = isLive ? formatDate(liveBooking!.checkOut) : sampleBooking.checkOut;

  const guestName = isLive
    ? liveBooking!.guestDetails?.fullName || user?.displayName || "Valued Guest"
    : sampleBooking.guest;

  const guestEmail = isLive
    ? liveBooking!.guestDetails?.email || user?.email || ""
    : sampleBooking.email;

  const propertyName = isLive
    ? liveProperty?.title || liveProperty?.name || "StayCo Partner Stay"
    : sampleBooking.property;

  const propertyAddress = isLive
    ? [liveProperty?.address, liveProperty?.city, liveProperty?.state].filter(Boolean).join(", ") ||
      liveProperty?.location ||
      "India"
    : sampleBooking.address;

  // Compute item lines
  let invoiceLines: InvoiceLine[] = [];
  let subtotal = 0;
  let taxes = 0;
  let discount = 0;
  let totalAmount = isLive ? liveBooking!.totalAmount : sampleBooking.total;

  if (isLive && liveBooking) {
    const breakdown = computeLiveInvoiceBreakdown(liveBooking, nights, propertyName);
    invoiceLines = breakdown.invoiceLines;
    subtotal = breakdown.subtotal;
    taxes = breakdown.taxes;
    discount = breakdown.discount;
    totalAmount = breakdown.totalAmount;
  } else {
    invoiceLines = sampleBooking.lines;
    subtotal = sampleBooking.subtotal;
    taxes = sampleBooking.cgst + sampleBooking.sgst;
    totalAmount = sampleBooking.total;
  }

  const cgst = taxes / 2;
  const sgst = taxes / 2;

  const paymentRef = isLive
    ? livePayment?.razorpayPaymentId || livePayment?.paymentId || "Online Authorized"
    : sampleBooking.paymentRef;

  const paymentMethod = isLive
    ? livePayment?.method ? livePayment.method.toUpperCase() : "Razorpay Online"
    : sampleBooking.paymentMethod;

  const paymentStatus = isLive
    ? liveBooking?.paymentStatus === "paid" || liveBooking?.status === "confirmed"
      ? "Paid in full"
      : liveBooking?.paymentStatus?.toUpperCase() || "Pending"
    : sampleBooking.paymentStatus;

  return (
    <main className="min-h-screen bg-[#f7f8fa] px-4 py-8 text-[#182230] sm:px-8 print:bg-white print:p-0">
      <div className="mx-auto max-w-4xl">
        {/* Navigation & Action Header (Hidden in Print) */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <div className="flex items-center gap-3">
            {bookingId ? (
              <Link
                to={`/booking/${bookingId}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition active:scale-95 shrink-0"
              >
                <ArrowLeft className="h-4 w-4 text-slate-600" />
                <span>Back to Booking</span>
              </Link>
            ) : (
              <Link
                to={getCurrentAppKey() === "host" ? "/host/bookings" : "/account/bookings"}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition active:scale-95 shrink-0"
              >
                <ArrowLeft className="h-4 w-4 text-slate-600" />
                <span>All Bookings</span>
              </Link>
            )}
            <div className="border-l border-slate-200 pl-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Official Document
              </p>
              <h1 className="text-base sm:text-xl font-bold tracking-tight text-slate-900 leading-tight">
                Tax Invoice
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void printOrShareSummary({
                  title: `StayCo Tax Invoice - ${invoiceNumber}`,
                  text: `Tax Invoice ${invoiceNumber} for ${propertyName} · Total ${money(totalAmount)}`,
                  url: `${getPublicSiteOrigin()}/booking-invoice${bookingId ? `?bookingId=${bookingId}` : ""}`,
                }).catch(() => toast.error("Could not print or share invoice."))
              }
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 active:scale-95 cursor-pointer"
            >
              <Printer className="h-4 w-4 text-slate-500" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void printOrShareSummary({
                  title: `StayCo Tax Invoice - ${invoiceNumber}`,
                  text: `Tax Invoice ${invoiceNumber} for ${propertyName} · Total ${money(totalAmount)}`,
                  url: `${getPublicSiteOrigin()}/booking-invoice${bookingId ? `?bookingId=${bookingId}` : ""}`,
                }).catch(() => toast.error("Could not export or share invoice."))
              }
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#243d64] active:scale-95 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Download PDF</span>
            </button>
          </div>
        </div>

        {/* Invoice Card */}
        <section className="overflow-hidden rounded-3xl bg-white shadow-[0_12px_45px_rgba(27,39,56,0.08)] print:rounded-none print:shadow-none border border-slate-200/80 print:border-none">
          {/* Header & Company Details */}
          <div className="border-b border-[#e8ebef] p-5 sm:p-8 lg:p-10">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
              {/* Left Column: Brand Logo & Corporate Credentials */}
              <div className="space-y-4 max-w-lg">
                <div className="flex items-center gap-3">
                  <img
                    src="/brand/StayCo-no-tagline.svg"
                    alt="StayCo"
                    className="h-9 sm:h-11 w-auto max-w-[170px] sm:max-w-[210px] object-contain shrink-0"
                  />
                  <div className="border-l border-slate-200 pl-3">
                    <p className="text-xs font-bold text-[#1b2e4b] tracking-tight">StayCo</p>
                    <p className="text-[11px] text-[#7b8798] font-medium leading-tight">
                      Boutique Stays & Holiday Villas
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 sm:border-none sm:bg-transparent sm:p-0">
                  <h2 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                    StayCo Technologies Private Limited
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    18 Residency Road, Ashok Nagar<br className="hidden sm:inline" />
                    {" "}Bengaluru, Karnataka 560025, India
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] sm:text-xs">
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 shadow-2xs">
                      <span className="font-bold text-slate-900">GSTIN:</span> 29AABCS1234F1ZQ
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 shadow-2xs">
                      <span className="font-bold text-slate-900">SAC Code:</span> 996311 (Accommodation)
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Column: Invoice Details Badge & Metadata */}
              <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4 sm:border-none sm:bg-transparent sm:p-0 sm:text-right shrink-0">
                <div className="flex items-center justify-between sm:justify-end gap-2">
                  <span className="rounded-md bg-[#1b2e4b] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-2xs sm:hidden">
                    Official Document
                  </span>
                  <p className="text-xl sm:text-2xl font-black tracking-tight text-[#1b2e4b]">
                    TAX INVOICE
                  </p>
                </div>
                <dl className="mt-3 space-y-1.5 sm:space-y-2 text-xs sm:text-sm">
                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <dt className="text-slate-500 font-medium">Invoice No.</dt>
                    <dd className="font-mono font-bold text-slate-900 text-xs sm:text-sm">{invoiceNumber}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <dt className="text-slate-500 font-medium">Issue Date</dt>
                    <dd className="font-semibold text-slate-800 text-xs sm:text-sm">{issueDate}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <dt className="text-slate-500 font-medium">Booking ID</dt>
                    <dd className="font-mono font-bold text-slate-900 text-xs sm:text-sm truncate max-w-[170px] sm:max-w-none">{bookingRef}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>

          {/* Billed To & Stay Details */}
          <div className="grid gap-6 border-b border-[#e8ebef] px-4 py-5 sm:px-10 sm:py-7 sm:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#8a95a3]">Billed to</p>
              <p className="mt-2 text-sm sm:text-base font-bold text-slate-900">{guestName}</p>
              {guestEmail ? <p className="mt-0.5 text-xs text-[#6e7b8c]">{guestEmail}</p> : null}
              <p className="mt-2 text-xs text-emerald-700 font-semibold inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Verified Guest Reservation</span>
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#8a95a3]">Stay details</p>
              <p className="mt-2 text-sm sm:text-base font-bold text-slate-900">{propertyName}</p>
              <p className="mt-0.5 text-xs text-[#6e7b8c] max-w-sm sm:ml-auto">{propertyAddress}</p>
              <p className="mt-1.5 text-xs font-semibold text-slate-700">
                {checkInDate} — {checkOutDate} · {nights} night{nights > 1 ? "s" : ""}
              </p>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="overflow-x-auto px-4 py-5 sm:px-10 sm:py-7">
            <table className="w-full min-w-[520px] sm:min-w-[560px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#dfe4ea] text-xs uppercase tracking-[0.12em] text-[#8a95a3]">
                  <th className="pb-3.5 font-bold">Description</th>
                  <th className="pb-3.5 text-center font-bold">Qty</th>
                  <th className="pb-3.5 text-right font-bold">Rate</th>
                  <th className="pb-3.5 text-right font-bold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoiceLines.map((line, idx) => (
                  <tr key={`${line.description}-${idx}`} className="text-slate-800">
                    <td className="py-3.5 font-medium">{line.description}</td>
                    <td className="py-3.5 text-center text-[#6e7b8c] font-medium">{line.quantity}</td>
                    <td className="py-3.5 text-right text-[#6e7b8c]">{money(line.rate)}</td>
                    <td className="py-3.5 text-right font-semibold text-slate-900">{money(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Price Breakdown */}
            <div className="mt-6 flex justify-end">
              <dl className="w-full max-w-sm space-y-2.5 text-sm">
                <div className="flex justify-between text-[#6e7b8c]">
                  <dt>Taxable Subtotal</dt>
                  <dd className="font-medium text-slate-800">{money(subtotal)}</dd>
                </div>
                <div className="flex justify-between text-[#6e7b8c]">
                  <dt>CGST <span className="text-xs">(Central Tax)</span></dt>
                  <dd className="font-medium text-slate-800">{money(cgst)}</dd>
                </div>
                <div className="flex justify-between text-[#6e7b8c]">
                  <dt>SGST <span className="text-xs">(State Tax)</span></dt>
                  <dd className="font-medium text-slate-800">{money(sgst)}</dd>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <dt>Promotional Discount</dt>
                    <dd className="font-medium">−{money(discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between border-t-2 border-[#1b2e4b] pt-3 text-lg font-bold text-[#1b2e4b]">
                  <dt>Total Amount</dt>
                  <dd>{money(totalAmount)}</dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Payment & Tax Summary Footer */}
          <div className="grid gap-6 border-t border-[#e8ebef] bg-[#fbfcfd] px-4 py-5 text-xs sm:text-sm sm:grid-cols-2 sm:px-10 sm:py-7">
            <div>
              <p className="font-bold text-slate-800">Payment status</p>
              <div className="mt-2 flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  {paymentStatus}
                </span>
              </div>
              <p className="mt-2.5 text-xs text-[#6e7b8c]">
                Method: <span className="font-medium text-slate-700">{paymentMethod}</span>
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                Payment Ref: {paymentRef}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="font-bold text-slate-800">GST Compliance Summary</p>
              <p className="mt-2 text-xs text-[#6e7b8c]">
                Net Taxable Value: <span className="font-medium text-slate-700">{money(subtotal)}</span>
              </p>
              <p className="mt-0.5 text-xs text-[#6e7b8c]">
                Total GST Collected: <span className="font-medium text-slate-700">{money(taxes)}</span>
              </p>
              <p className="mt-3 text-[11px] text-[#8a95a3]">
                This is a digitally generated tax invoice issued by StayCo under Section 31 of the CGST Act, 2017.
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
