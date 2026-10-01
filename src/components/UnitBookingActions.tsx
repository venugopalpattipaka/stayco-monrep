import { useState } from "react";
import { individualCommand } from "@/services/individualBookingService";
import { formatINR } from "@/utils/format";

export default function UnitBookingActions({
  bookingId,
  status,
}: {
  bookingId: string;
  status: string;
}) {
  const [preview, setPreview] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  if (!["confirmed", "payment_pending", "payment_processing"].includes(status)) return null;
  async function cancel(confirm: boolean) {
    setBusy(true);
    setMessage("");
    try {
      const result = await individualCommand<{ status: string; refundAmount: number }>(
        confirm ? "cancel" : "cancelPreview",
        { bookingId },
      );
      if (confirm) {
        setPreview(null);
        setMessage(
          "Cancellation recorded. Any eligible refund will be processed to the original payment method.",
        );
      } else setPreview(result.refundAmount);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to cancel this booking.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-5 rounded-2xl border border-[var(--color-border)] p-4 text-[var(--color-navy)]">
      {preview !== null && (
        <p className="mb-3 text-sm">
          Estimated refund: {formatINR(preview / 100)}. Cancellation is final; the server
          recalculates eligibility at confirmation.
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        className="focus-ring rounded-full border border-current px-4 py-2 text-sm font-semibold disabled:opacity-50"
        onClick={() => cancel(preview !== null)}
      >
        {busy
          ? "Please wait..."
          : preview === null
            ? "Review cancellation"
            : "Confirm cancellation"}
      </button>
      {preview !== null && (
        <button
          type="button"
          disabled={busy}
          onClick={() => setPreview(null)}
          className="ml-4 text-sm underline"
        >
          Keep booking
        </button>
      )}
      {message && (
        <p role="status" className="mt-3 text-sm">
          {message}
        </p>
      )}
    </div>
  );
}
