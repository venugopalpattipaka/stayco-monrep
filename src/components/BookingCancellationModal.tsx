import { useState } from "react";
import { Modal } from "./Modal";
import { formatINR } from "@/utils/format";
import { cancelGuestBooking } from "@/services/individualBookingService";
import { AlertTriangle, CheckCircle2, DollarSign, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

interface BookingCancellationModalProps {
  bookingId: string;
  bookingReference?: string;
  propertyName: string;
  checkIn: string;
  totalAmount: number;
  cancellationPolicyDescription: string;
  refundableAmount: number;
  onClose: () => void;
  onCancelled: () => void;
}

export function BookingCancellationModal({
  bookingId,
  bookingReference,
  propertyName,
  checkIn,
  totalAmount,
  cancellationPolicyDescription,
  refundableAmount,
  onClose,
  onCancelled,
}: BookingCancellationModalProps) {
  const [reason, setReason] = useState("Change of travel plans");
  const [confirmed, setConfirmed] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFullRefund = refundableAmount >= totalAmount;
  const isPartialRefund = refundableAmount > 0 && refundableAmount < totalAmount;
  const isNoRefund = refundableAmount <= 0;

  const handleConfirmCancel = async () => {
    if (!confirmed) return;

    try {
      setCancelling(true);
      setError(null);
      await cancelGuestBooking(bookingId);
      toast.success("Your reservation has been cancelled. Refund processing has been initiated.");
      onCancelled();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to cancel reservation. Please try again or contact support.";
      setError(msg);
      toast.error(msg);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <Modal title="Cancel your reservation" onClose={onClose}>
      <div className="space-y-5 text-slate-800 pt-1">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {/* Warning Callout */}
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
            </span>
            <div className="text-xs">
              <p className="font-bold text-amber-950">
                Are you sure you want to cancel your stay at {propertyName}?
              </p>
              <p className="mt-1 text-slate-600 leading-relaxed">
                Booking reference: <span className="font-mono font-bold text-slate-800">{bookingReference || bookingId}</span> · Check-in: <span className="font-semibold">{checkIn}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Transparent Refund Calculation Breakdown (Booking.com style) */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="text-slate-600">Total amount paid:</span>
            <span className="font-bold text-slate-900">{formatINR(totalAmount)}</span>
          </div>
          <div className="flex items-center justify-between text-xs sm:text-sm border-t border-slate-200/60 pt-2.5">
            <span className="text-slate-600">Cancellation policy applied:</span>
            <span className="font-semibold text-slate-800 text-right max-w-xs text-xs truncate">
              {cancellationPolicyDescription}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm sm:text-base border-t-2 border-slate-200 pt-3">
            <span className="font-bold text-slate-900">Estimated refund to you:</span>
            <span
              className={`font-bold font-mono text-base sm:text-lg ${
                isFullRefund
                  ? "text-emerald-700"
                  : isPartialRefund
                    ? "text-amber-700"
                    : "text-rose-700"
              }`}
            >
              {formatINR(refundableAmount)}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 pt-1 leading-relaxed">
            {isNoRefund
              ? "According to the property's policy, this booking is past the free cancellation window."
              : "Refunds are automatically issued back to your original payment method via Razorpay within 5–7 banking days."}
          </p>
        </div>

        {/* Reason for Cancellation */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
            Reason for cancellation
          </label>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs sm:text-sm text-slate-800 outline-none focus:border-[#1b2e4b]"
          >
            <option value="Change of travel plans">Change of travel dates or plans</option>
            <option value="Personal emergency">Personal or medical emergency</option>
            <option value="Found alternative accommodation">Found alternative accommodation</option>
            <option value="Trip postponed or cancelled">Trip postponed or cancelled</option>
            <option value="Other">Other reason</option>
          </select>
        </div>

        {/* Confirmation Checkbox */}
        <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 hover:bg-slate-50 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-0.5 size-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
          />
          <span className="text-xs text-slate-700 leading-relaxed font-medium">
            I understand that cancelling is irreversible, and my booked rooms will be released immediately back to the public catalogue.
          </span>
        </label>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={cancelling}
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Keep Reservation
          </button>
          <button
            type="button"
            onClick={handleConfirmCancel}
            disabled={!confirmed || cancelling}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-rose-700 disabled:opacity-40 cursor-pointer"
          >
            {cancelling ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Processing Cancellation...</span>
              </>
            ) : (
              <>
                <ShieldAlert className="h-4 w-4" />
                <span>Confirm & Cancel Booking</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}

