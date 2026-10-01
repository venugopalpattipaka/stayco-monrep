import { Modal } from "@/components/Modal";
import { adminOperation } from "@/services/operationsService";
import { useState } from "react";

export function AdminPropertyEditModal({
  property,
  onClose,
  onSaved,
}: {
  property: { id: string; data: Record<string, unknown> };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(String(property.data.name ?? property.data.title ?? ""));
  const [city, setCity] = useState(String(property.data.city ?? ""));
  const [state, setState] = useState(String(property.data.state ?? ""));
  const [basePrice, setBasePrice] = useState(String(property.data.basePrice ?? ""));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <Modal
      title="Edit property"
      description="Update the published property details. Changes are recorded for the platform team."
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setSaving(true);
          void adminOperation({
            action: "property_update",
            targetId: property.id,
            title: title.trim(),
            city: city.trim(),
            state: state.trim(),
            basePrice: Number(basePrice),
          })
            .then(() => {
              onSaved();
              onClose();
            })
            .catch((reason: unknown) =>
              setError(reason instanceof Error ? reason.message : "Could not update property."),
            )
            .finally(() => setSaving(false));
        }}
      >
        <label className="block text-sm font-semibold text-[var(--color-navy)]">
          Property name
          <input
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] px-4 py-3 text-[var(--color-charcoal)] outline-none"
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold text-[var(--color-navy)]">
            City
            <input
              required
              value={city}
              onChange={(event) => setCity(event.target.value)}
              className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] px-4 py-3 text-[var(--color-charcoal)] outline-none"
            />
          </label>
          <label className="block text-sm font-semibold text-[var(--color-navy)]">
            State
            <input
              required
              value={state}
              onChange={(event) => setState(event.target.value)}
              className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] px-4 py-3 text-[var(--color-charcoal)] outline-none"
            />
          </label>
        </div>
        <label className="block text-sm font-semibold text-[var(--color-navy)]">
          Base price per night (INR)
          <input
            required
            min="1"
            type="number"
            value={basePrice}
            onChange={(event) => setBasePrice(event.target.value)}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] px-4 py-3 text-[var(--color-charcoal)] outline-none"
          />
        </label>
        {error ? (
          <p
            role="alert"
            className="rounded-xl bg-[var(--color-error-bg)] p-3 text-sm text-[var(--color-error)]"
          >
            {error}
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="focus-ring rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
          >
            Cancel
          </button>
          <button
            disabled={saving}
            type="submit"
            className="focus-ring rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
