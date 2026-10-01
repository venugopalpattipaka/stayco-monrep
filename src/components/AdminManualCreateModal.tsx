import { Modal } from "@/components/Modal";
import { adminOperation } from "@/services/operationsService";
import { useState } from "react";

type Mode = "property" | "owner";

export function AdminManualCreateModal({
  mode,
  onClose,
  onCreated,
}: {
  mode: Mode;
  onClose: () => void;
  onCreated: () => void;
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
      title={property ? "Add property draft" : "Activate property owner"}
      description={
        property
          ? "Create a draft for an existing Owner account. It will not be visible to guests until it completes review and publishing."
          : "Activate an existing StayCo account as an Owner. The owner will need to sign in again to receive the new access claim."
      }
      onClose={onClose}
    >
      <form className="space-y-5" onSubmit={(event) => void submit(event)}>
        <Field
          label="Owner account email"
          hint="Use email or a mobile number linked to the existing Firebase account."
        >
          <input
            type="email"
            value={ownerEmail}
            onChange={(event) => setOwnerEmail(event.target.value)}
            placeholder="owner@example.com"
            className="focus-ring w-full rounded-xl border border-[var(--color-border)] px-4 py-3 outline-none"
          />
        </Field>
        {!property ? (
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
              className="focus-ring w-full rounded-xl border border-[var(--color-border)] px-4 py-3 outline-none"
            />
          </Field>
        ) : null}
        {property ? (
          <>
            <Field label="Property title">
              <input
                required
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Riverside Mango Grove"
                className="focus-ring w-full rounded-xl border border-[var(--color-border)] px-4 py-3 outline-none"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="City">
                <input
                  required
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  placeholder="Alibaug"
                  className="focus-ring w-full rounded-xl border border-[var(--color-border)] px-4 py-3 outline-none"
                />
              </Field>
              <Field label="State">
                <input
                  required
                  value={state}
                  onChange={(event) => setState(event.target.value)}
                  placeholder="Maharashtra"
                  className="focus-ring w-full rounded-xl border border-[var(--color-border)] px-4 py-3 outline-none"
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
                className="focus-ring w-full rounded-xl border border-[var(--color-border)] px-4 py-3 outline-none"
              />
            </Field>
          </>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="focus-ring rounded-full border px-5 py-3 text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            disabled={busy}
            className="focus-ring rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? "Saving..." : property ? "Create draft" : "Activate owner"}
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
    <label className="block text-sm font-semibold text-[var(--color-navy)]">
      <span>{label}</span>
      {hint ? (
        <span className="mt-1 block text-xs font-normal leading-5 text-[var(--color-muted-text)]">
          {hint}
        </span>
      ) : null}
      <span className="mt-2 block">{children}</span>
    </label>
  );
}
