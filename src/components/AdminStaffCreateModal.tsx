import { Modal } from "@/components/Modal";
import { staffRoles, roleLabel } from "@/lib/roles";
import { readableAuthError } from "@/services/authService";
import { adminOperation } from "@/services/operationsService";
import type { CustomStaffRole, StaffRole } from "@/types/firestore";
import { collection, getDocs } from "firebase/firestore";
import { firestore } from "@/lib/firebase";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { AlertCircle, UserPlus } from "lucide-react";

export function AdminStaffCreateModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
  [key: string]: unknown;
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
      title="Add Staff Member"
      description="Create a staff account from an email address and assign its server-enforced role. The staff member can set a password using Forgot Password before signing in."
      onClose={onClose}
    >
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        <label className="block text-xs font-bold text-slate-700">
          Staff email address
          <span className="mt-0.5 block text-[11px] font-normal text-slate-500">
            A new StayCo staff account will be created if this email is not already registered.
          </span>
          <input
            required
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="staff@example.com"
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          />
        </label>

        <label className="block text-xs font-bold text-slate-700">
          Staff role
          <span className="mt-0.5 block text-[11px] font-normal text-slate-500">
            Permissions are inherited from the role configuration in Roles & Permissions.
          </span>
          <select
            value={role}
            onChange={(event) => setRole(event.target.value as StaffRole | CustomStaffRole)}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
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

        <label className="block text-xs font-bold text-slate-700">
          Internal note <span className="font-normal text-slate-400">(optional)</span>
          <textarea
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Why is this access being assigned?"
            className="mt-1.5 w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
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
            disabled={busy}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            Cancel
          </button>
          <button
            disabled={busy}
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#243d64] disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>{busy ? "Creating staff account..." : "Create staff account"}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default AdminStaffCreateModal;
