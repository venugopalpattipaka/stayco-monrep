import React from "react";

type InvoiceLine = {
  description: string;
  quantity: number;
  rate: number;
};

const booking = {
  invoiceNumber: "STAYCO-INV-2026-0107",
  bookingId: "STO-84A92K",
  issueDate: "07 Oct 2026",
  checkIn: "18 Oct 2026",
  checkOut: "21 Oct 2026",
  nights: 3,
  guest: "Aarav Mehta",
  email: "aarav.mehta@example.com",
  property: "The Fern Residency, Goa",
  address: "Candolim, North Goa, Goa 403515",
};

const lines: InvoiceLine[] = [
  { description: "Deluxe room — 3 nights", quantity: 3, rate: 5200 },
  { description: "Breakfast package", quantity: 3, rate: 650 },
];

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);

export default function GuestBookingInvoice() {
  const subtotal = lines.reduce((total, line) => total + line.quantity * line.rate, 0);
  const cgst = subtotal * 0.09;
  const sgst = subtotal * 0.09;
  const total = subtotal + cgst + sgst;

  return (
    <main className="min-h-screen bg-[#f7f8fa] px-4 py-8 text-[#182230] sm:px-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#7b8798]">Guest booking</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">Booking invoice</h1>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-xl bg-[#e56d45] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#cf5b35]"
          >
            Print / save PDF
          </button>
        </div>

        <section className="overflow-hidden rounded-3xl bg-white shadow-[0_12px_45px_rgba(27,39,56,0.08)] print:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-8 border-b border-[#e8ebef] px-6 py-8 sm:px-10">
            <div>
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#183b56] text-xl font-bold text-white">S</span>
                <div>
                  <p className="text-xl font-bold text-[#183b56]">StayCo</p>
                  <p className="text-xs text-[#7b8798]">Travel that feels like home</p>
                </div>
              </div>
              <p className="mt-7 max-w-xs text-sm leading-6 text-[#6e7b8c]">
                StayCo Technologies Private Limited<br />
                18 Residency Road, Bengaluru, Karnataka 560025<br />
                GSTIN: 29AABCS1234F1ZQ
              </p>
            </div>
            <div className="min-w-[210px] text-left sm:text-right">
              <p className="text-2xl font-semibold text-[#183b56]">TAX INVOICE</p>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between gap-8 sm:justify-end"><dt className="text-[#7b8798]">Invoice no.</dt><dd className="font-semibold">{booking.invoiceNumber}</dd></div>
                <div className="flex justify-between gap-8 sm:justify-end"><dt className="text-[#7b8798]">Issue date</dt><dd className="font-semibold">{booking.issueDate}</dd></div>
                <div className="flex justify-between gap-8 sm:justify-end"><dt className="text-[#7b8798]">Booking ID</dt><dd className="font-semibold">{booking.bookingId}</dd></div>
              </dl>
            </div>
          </div>

          <div className="grid gap-6 border-b border-[#e8ebef] px-6 py-7 sm:grid-cols-2 sm:px-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8a95a3]">Billed to</p>
              <p className="mt-3 font-semibold">{booking.guest}</p>
              <p className="mt-1 text-sm text-[#6e7b8c]">{booking.email}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8a95a3]">Stay details</p>
              <p className="mt-3 font-semibold">{booking.property}</p>
              <p className="mt-1 text-sm text-[#6e7b8c]">{booking.address}</p>
              <p className="mt-1 text-sm text-[#6e7b8c]">{booking.checkIn} — {booking.checkOut} · {booking.nights} nights</p>
            </div>
          </div>

          <div className="overflow-x-auto px-6 py-7 sm:px-10">
            <table className="w-full min-w-[560px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#dfe4ea] text-xs uppercase tracking-[0.12em] text-[#8a95a3]">
                  <th className="pb-4 font-semibold">Description</th>
                  <th className="pb-4 text-center font-semibold">Qty</th>
                  <th className="pb-4 text-right font-semibold">Rate</th>
                  <th className="pb-4 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr key={line.description} className="border-b border-[#eef0f3]">
                    <td className="py-5 font-medium">{line.description}</td>
                    <td className="py-5 text-center text-[#6e7b8c]">{line.quantity}</td>
                    <td className="py-5 text-right text-[#6e7b8c]">{money(line.rate)}</td>
                    <td className="py-5 text-right font-medium">{money(line.quantity * line.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-7 flex justify-end">
              <dl className="w-full max-w-sm space-y-3 text-sm">
                <div className="flex justify-between text-[#6e7b8c]"><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
                <div className="flex justify-between text-[#6e7b8c]"><dt>CGST <span className="text-xs">(9%)</span></dt><dd>{money(cgst)}</dd></div>
                <div className="flex justify-between text-[#6e7b8c]"><dt>SGST <span className="text-xs">(9%)</span></dt><dd>{money(sgst)}</dd></div>
                <div className="flex justify-between border-t border-[#dfe4ea] pt-4 text-lg font-bold text-[#183b56]"><dt>Total paid</dt><dd>{money(total)}</dd></div>
              </dl>
            </div>
          </div>

          <div className="grid gap-6 border-t border-[#e8ebef] bg-[#fbfcfd] px-6 py-7 text-sm sm:grid-cols-2 sm:px-10">
            <div>
              <p className="font-semibold">Payment status</p>
              <p className="mt-2 inline-flex rounded-full bg-[#e7f6ef] px-3 py-1 text-xs font-semibold text-[#20754c]">Paid in full</p>
              <p className="mt-3 text-[#6e7b8c]">Payment method: UPI · 07 Oct 2026</p>
            </div>
            <div className="sm:text-right">
              <p className="font-semibold">GST summary</p>
              <p className="mt-2 text-[#6e7b8c]">Taxable value: {money(subtotal)}</p>
              <p className="mt-1 text-[#6e7b8c]">Total GST: {money(cgst + sgst)}</p>
              <p className="mt-3 text-xs text-[#8a95a3]">This is a computer-generated invoice and does not require a signature.</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
