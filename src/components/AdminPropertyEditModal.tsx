import { Modal } from "@/components/Modal";
import { adminOperation } from "@/services/operationsService";
import { useState } from "react";
import { AlertCircle } from "lucide-react";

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
      title="Edit Property"
      description="Update the published property details. Changes are recorded for the platform team."
      onClose={onClose}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setSaving(true);
          setError("");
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
        <label className="block text-xs font-bold text-slate-700">
          Property name
          <input
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-bold text-slate-700">
            City
            <input
              required
              value={city}
              onChange={(event) => setCity(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
          </label>
          <label className="block text-xs font-bold text-slate-700">
            State
            <input
              required
              value={state}
              onChange={(event) => setState(event.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
          </label>
        </div>

        <label className="block text-xs font-bold text-slate-700">
          Base price per night (INR)
          <input
            required
            min="1"
            type="number"
            value={basePrice}
            onChange={(event) => setBasePrice(event.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          />
        </label>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            Cancel
          </button>
          <button
            disabled={saving}
            type="submit"
            className="rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default AdminPropertyEditModal;
