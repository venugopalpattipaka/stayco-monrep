import { Modal } from "@/components/Modal";
import { staffRoles, roleLabel } from "@/lib/roles";
import { readableAuthError } from "@/services/authService";
import { adminOperation } from "@/services/operationsService";
import type { CustomStaffRole, StaffRole } from "@/types/firestore";
import { collection, getDocs } from "firebase/firestore";
import { firestore } from "@/lib/firebase";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";

export function AdminStaffCreateModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const { roles } = useAuth();
  const canGrantSuperAdmin = roles.includes("super_admin");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole | CustomStaffRole>("operations_admin");
  const [customRoles, setCustomRoles] = useState<CustomStaffRole[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!firestore) return;
    void getDocs(collection(firestore, "roleDefinitions"))
      .then((snapshot) =>
        setCustomRoles(
          snapshot.docs
            .map((item) => item.id)
            .filter((id): id is CustomStaffRole => /^custom_[a-z0-9_]{3,40}$/.test(id)),
        ),
      )
      .catch(() => undefined);
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await adminOperation({
        action: "staff_manual_assign",
        email: email.trim(),
        role,
        note: note.trim(),
      });
      onCreated();
      onClose();
    } catch (reason) {
      setError(readableAuthError(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Add staff member"
      description="Create a staff account from an email address and assign its server-enforced role. The staff member can set a password using Forgot Password before signing in."
      onClose={onClose}
    >
      <form className="space-y-5" onSubmit={(event) => void submit(event)}>
        <label className="block text-sm font-semibold text-[var(--color-navy)]">
          Staff email address
          <span className="mt-1 block text-xs font-normal leading-5 text-[var(--color-muted-text)]">
            A new StayCo staff account will be created if this email is not already registered.
          </span>
          <input
            required
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="staff@example.com"
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-white px-4 py-3 text-sm outline-none"
          />
        </label>
        <label className="block text-sm font-semibold text-[var(--color-navy)]">
          Staff role
          <span className="mt-1 block text-xs font-normal leading-5 text-[var(--color-muted-text)]">
            Permissions are inherited from the role configuration in Access control.
          </span>
          <select
            value={role}
            onChange={(event) => setRole(event.target.value as StaffRole | CustomStaffRole)}
            className="focus-ring mt-2 w-full rounded-xl border border-[var(--color-border)] bg-white px-4 py-3 text-sm outline-none"
          >
            {staffRoles
              .filter((item) => item !== "super_admin" || canGrantSuperAdmin)
              .map((item) => (
                <option key={item} value={item}>
                  {roleLabel(item)}
                </option>
              ))}
            {customRoles.map((item) => (
              <option key={item} value={item}>
                {roleLabel(item)}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold text-[var(--color-navy)]">
          Internal note{" "}
          <span className="font-normal text-[var(--color-muted-text)]">(optional)</span>
          <textarea
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Why is this access being assigned?"
            className="focus-ring mt-2 w-full resize-none rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm outline-none"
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
            disabled={busy}
            className="focus-ring rounded-full border border-[var(--color-border-strong)] px-5 py-3 text-sm font-semibold text-[var(--color-navy)]"
          >
            Cancel
          </button>
          <button
            disabled={busy}
            className="focus-ring rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white disabled:opacity-60"
          >
            {busy ? "Creating staff account..." : "Create staff account"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
