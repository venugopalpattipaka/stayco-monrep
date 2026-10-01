import { useState } from "react";
import { adminOperation } from "@/services/operationsService";

export default function UnitInventorySetup({ propertyId }: { propertyId: string }) {
  const [policy, setPolicy] = useState<"flexible" | "moderate" | "strict" | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  async function setup() {
    if (
      !policy ||
      !window.confirm(
        "Create inventory for all submitted units and enable staging reservations using the selected cancellation policy?",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await adminOperation({
        action: "unit_inventory_setup",
        targetId: propertyId,
        cancellationPolicy: policy,
      });
      setDone(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Inventory setup failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <h3 className="font-semibold">Set up and activate units</h3>
      <p className="mt-2 text-sm">
        Creates one individual inventory record per submitted unit, using its nightly price and
        maximum guests. No extra-guest surcharge or weekend premium; the property's cleaning fee,
        service fee percentage and taxes apply. Staging only.
      </p>
      <label className="mt-3 block text-sm font-semibold">
        Cancellation policy
        <select
          aria-label="Setup cancellation policy"
          value={policy}
          disabled={busy || done}
          onChange={(event) => {
            const value = event.target.value;
            if (value === "" || value === "flexible" || value === "moderate" || value === "strict")
              setPolicy(value);
          }}
          className="focus-ring mt-2 block w-full rounded-lg border p-2"
        >
          <option value="">Choose a policy</option>
          <option value="flexible">Flexible</option>
          <option value="moderate">Moderate</option>
          <option value="strict">Strict</option>
        </select>
      </label>
      {policy && (
        <p className="mt-2 text-xs">
          {policy === "flexible"
            ? "100% refund at least 48 hours before check-in; 50% below 48 hours."
            : policy === "moderate"
              ? "100% refund at least 7 days before check-in; 50% from 3 days; otherwise 0%."
              : "100% refund at least 14 days before check-in; 50% from 7 days; otherwise 0%."}{" "}
          Refunds follow the existing booking service.
        </p>
      )}
      <button
        type="button"
        onClick={() => void setup()}
        disabled={!policy || busy || done}
        className="focus-ring mt-4 rounded-full bg-[var(--color-navy)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {done ? "Units activated" : busy ? "Setting up..." : "Set up and activate units"}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {done && (
        <p role="status" className="mt-3 text-sm">
          Inventory created. Refresh property details to see the updated property booking status.
        </p>
      )}
    </div>
  );
}
