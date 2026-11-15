import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "@/lib/firebase";
import { adminOperation } from "@/services/operationsService";
import { Modal } from "./Modal";

export default function UnitBookingControl({
  propertyId,
  enabled,
  admin = false,
  unitId,
  compact = false,
  inventoryReady = true,
}: {
  propertyId: string;
  enabled: boolean;
  admin?: boolean;
  unitId?: string;
  compact?: boolean;
  inventoryReady?: boolean;
}) {
  const [current, setCurrent] = useState(enabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  async function toggle() {
    setBusy(true);
    setError("");
    try {
      if (admin)
        await adminOperation({
          action: "unit_booking_toggle",
          targetId: propertyId,
          enabled: !current,
          ...(unitId ? { unitId } : {}),
        });
      else {
        if (!firebaseFunctions) throw new Error("Firebase is not configured.");
        await httpsCallable(
          firebaseFunctions,
          "ownerUnitBookingControl",
        )({ propertyId, enabled: !current, ...(unitId ? { unitId } : {}) });
      }
      setCurrent(!current);
      setConfirming(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update booking availability.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={compact ? "" : "mt-4 rounded-xl border border-[var(--color-border)] p-4"}>
      {confirming && (
        <Modal
          title={current ? "Take a little booking break" : "Welcome new bookings"}
          description={
            current
              ? "Pause new reservations while you prepare your space."
              : "Ready for guests? Resume reservations after the availability checks pass."
          }
          onClose={() => {
            if (!busy) setConfirming(false);
          }}
        >
          <div className="rounded-2xl border border-[var(--color-border)] bg-gradient-to-br from-[var(--color-surface)] to-white p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-navy)] text-white"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  {current ? (
                    <>
                      <path d="M8 5v14M16 5v14" />
                    </>
                  ) : (
                    <path d="m9 5 10 7-10 7z" />
                  )}
                </svg>
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[var(--color-muted-text)]">
                  {unitId ? "This unit only" : "All units in this property"}
                </p>
                <p className="mt-1 font-semibold text-[var(--color-navy)]">
                  {current ? "New bookings will be paused" : "New bookings will be enabled"}
                </p>
              </div>
            </div>
            <p className="mt-5 rounded-xl bg-white p-4 text-sm leading-6 text-[var(--color-muted-text)]">
              <strong className="block text-[var(--color-navy)]">
                Existing reservations stay safe
              </strong>
              No confirmed bookings are cancelled or refunded by this action.{" "}
              {current
                ? "You can resume bookings when maintenance is complete."
                : "Property approval and inventory requirements still apply."}
            </p>
          </div>
          {error && (
            <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming(false)}
              className="focus-ring rounded-full border border-[var(--color-border)] px-6 py-3 text-sm font-semibold disabled:opacity-50"
            >
              Keep as is
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void toggle()}
              className="focus-ring rounded-full bg-[var(--color-navy)] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Saving..." : current ? "Pause new bookings" : "Resume bookings"}
            </button>
          </div>
        </Modal>
      )}
      {!compact && (
        <>
          <p className="text-sm font-semibold">Unit booking: {current ? "Enabled" : "Disabled"}</p>
          <p className="mt-2 text-xs text-[var(--color-muted-text)]">
            Pause new reservations during maintenance. Existing bookings are not cancelled. Initial
            inventory activation requires admin approval.
          </p>
        </>
      )}
      {inventoryReady || admin ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setError("");
            setConfirming(true);
          }}
          className={`focus-ring inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition shadow-2xs cursor-pointer disabled:opacity-50 ${
            compact
              ? current
                ? "bg-slate-100 border border-slate-300 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-200 hover:text-slate-900"
                : "bg-emerald-600 px-3 py-1.5 text-xs text-white hover:bg-emerald-700"
              : "mt-3 rounded-full bg-[var(--color-navy)] px-4 py-2 text-sm text-white"
          }`}
        >
          {busy ? "Saving..." : current ? "Disable unit booking" : "Enable unit booking"}
        </button>
      ) : (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
          Waiting for admin inventory activation
        </p>
      )}
      {!confirming && error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
