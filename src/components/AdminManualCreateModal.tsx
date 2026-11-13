import { Modal } from "@/components/Modal";
import { adminOperation } from "@/services/operationsService";
import { useState } from "react";
import { AlertCircle, Building2, UserCheck } from "lucide-react";

type Mode = "property" | "owner";

export function AdminManualCreateModal({
  mode,
  onClose,
  onCreated,
}: {
  mode: Mode;
  onClose: () => void;
  onCreated: () => void;
  [key: string]: unknown;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [title, setTitle] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [price, setPrice] = useState("");
  const property = mode === "property";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (property) {
        await adminOperation({
          action: "property_create",
          email: ownerEmail.trim(),
          title: title.trim(),
          city: city.trim(),
          state: state.trim(),
          basePrice: Number(price),
        });
      } else {
        const email = ownerEmail.trim();
        const phone = ownerPhone.trim();
        if (!email && !phone) {
          setError("Enter an owner email address or mobile number.");
          return;
        }
        await adminOperation({
          action: "owner_manual_create",
          ...(email ? { email } : { phone }),
          note: "Manually activated by Super Admin.",
        });
      }
      onCreated();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "We could not save this record.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={property ? "Add Property Draft" : "Activate Property Owner"}
      description={
        property
          ? "Create a draft for an existing Owner account. It will not be visible to guests until it completes review and publishing."
          : "Activate an existing StayCo account as an Owner. The owner will need to sign in again to receive the new access claim."
      }
      onClose={onClose}
    >
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        <Field
          label="Owner account email"
          hint="Use email or a mobile number linked to the existing Firebase account."
        >
          <input
            type="email"
            value={ownerEmail}
            onChange={(event) => setOwnerEmail(event.target.value)}
            placeholder="owner@example.com"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          />
        </Field>

        {!property && (
          <Field
            label="Owner mobile number"
            hint="Include country code, for example +919876543210."
          >
            <input
              type="tel"
              inputMode="tel"
              value={ownerPhone}
              onChange={(event) => setOwnerPhone(event.target.value)}
              placeholder="+919876543210"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
            />
          </Field>
        )}

        {property && (
          <>
            <Field label="Property title">
              <input
                required
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Riverside Mango Grove"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="City">
                <input
                  required
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  placeholder="Alibaug"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                />
              </Field>
              <Field label="State">
                <input
                  required
                  value={state}
                  onChange={(event) => setState(event.target.value)}
                  placeholder="Maharashtra"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
                />
              </Field>
            </div>

            <Field
              label="Base nightly price"
              hint="Enter an INR amount before taxes and service fees."
            >
              <input
                required
                min="1"
                type="number"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="5000"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
              />
            </Field>
          </>
        )}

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
            disabled={busy}
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            {property ? <Building2 className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
            <span>{busy ? "Saving..." : property ? "Create draft" : "Activate owner"}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-xs font-bold text-slate-700">
      <span>{label}</span>
      {hint ? (
        <span className="mt-0.5 block text-[11px] font-normal text-slate-400">
          {hint}
        </span>
      ) : null}
      <span className="mt-1 block">{children}</span>
    </label>
  );
}

export default AdminManualCreateModal;
