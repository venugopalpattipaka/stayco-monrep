import { useEffect, useState } from "react";
import { OwnerShell } from "@/layouts/OwnerShell";
import {
  getOwnerStaffMembers,
  inviteStaff,
  updateStaffStatus,
  updateStaffPermissions,
} from "@/services/propertyStaffService";
import {
  DEFAULT_SUPERVISOR_PERMISSIONS,
  type PropertyPermission,
  type PropertyStaffDocument,
} from "@/types/propertyStaff";
import { toast } from "sonner";
import { getPublicSiteOrigin } from "@/platform";
import {
  ShieldCheck,
  UserPlus,
  RefreshCw,
  Loader2,
  Copy,
  Check,
  MessageSquare,
  AlertTriangle,
  X,
} from "lucide-react";

const PERMISSION_CONFIG: Array<{ id: PropertyPermission; label: string }> = [
  { id: "bookings.read", label: "View bookings" },
  { id: "bookings.request_create", label: "Request create" },
  { id: "bookings.request_modify", label: "Request modify" },
  { id: "bookings.request_confirm", label: "Request confirm" },
  { id: "bookings.request_cancel", label: "Request cancel" },
  { id: "guests.read", label: "View guests" },
  { id: "guests.manage", label: "Manage guests" },
  { id: "guests.checkin", label: "Check-in" },
  { id: "guests.checkout", label: "Check-out" },
  { id: "payments.read_booking_status", label: "Payment status" },
  { id: "payments.collect_authorized", label: "Collect authorized payments" },
  { id: "refunds.request", label: "Request refunds" },
];

export function HostStaffManagementPage() {
  const [properties, setProperties] = useState<Array<{ id: string; title: string }>>([]);
  const [staffList, setStaffList] = useState<PropertyStaffDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Invitation form state
  const [selectedPropertyId, setSelectedPropertyId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [sendingInvite, setSendingInvite] = useState(false);
  const [lastInviteResult, setLastInviteResult] = useState<{
    inviteUrl: string;
    phone: string;
    propertyName: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Modify access modal state
  const [modifyingStaff, setModifyingStaff] = useState<PropertyStaffDocument | null>(null);
  const [selectedPermissions, setSelectedPermissions] = useState<PropertyPermission[]>([]);
  const [savingPermissions, setSavingPermissions] = useState(false);

  // Busy action state (e.g. "userId-action")
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadData = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await getOwnerStaffMembers();
      setProperties(res.properties || []);
      setStaffList(res.staff || []);
      if (!selectedPropertyId && res.properties && res.properties.length > 0) {
        setSelectedPropertyId(res.properties[0].id);
      }
    } catch {
      toast.error("Failed to load staff list.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleSendInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPropertyId) {
      toast.error("Please select a property.");
      return;
    }
    const cleanPhone = phone.trim().replace(/[\s()-]/g, "");
    if (!cleanPhone || cleanPhone.length < 10) {
      toast.error("Please enter a valid 10-digit WhatsApp mobile number.");
      return;
    }

    const formattedPhone = cleanPhone.startsWith("+")
      ? cleanPhone
      : `+91${cleanPhone.replace(/^0+/, "")}`;

    setSendingInvite(true);
    try {
      const prop = properties.find((p) => p.id === selectedPropertyId);
      const res = await inviteStaff({
        propertyId: selectedPropertyId,
        name: name.trim() || undefined,
        phone: formattedPhone,
        email: email.trim() || undefined,
        permissions: DEFAULT_SUPERVISOR_PERMISSIONS,
      });

      const inviteUrl =
        res.inviteUrl ||
        `${getPublicSiteOrigin()}/invitation/accept?id=${res.invitationId}&token=${res.rawToken}`;

      setLastInviteResult({
        inviteUrl,
        phone: formattedPhone,
        propertyName: prop?.title || "Property",
      });

      toast.success(
        res.emailDelivered
          ? "Invitation sent via WhatsApp and Email!"
          : "Invitation created and delivered!",
      );
      setName("");
      setPhone("");
      setEmail("");
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to send staff invitation.");
    } finally {
      setSendingInvite(false);
    }
  };

  const handleToggleStatus = async (
    staff: PropertyStaffDocument,
    newStatus: "active" | "deactivated",
  ) => {
    const actionLabel = newStatus === "active" ? "activate" : "deactivate";
    if (!window.confirm(`Are you sure you want to ${actionLabel} access for this supervisor?`)) {
      return;
    }

    setBusyAction(`${staff.userId}-${newStatus}`);
    try {
      await updateStaffStatus({
        propertyId: staff.propertyId,
        userId: staff.userId,
        status: newStatus,
      });
      toast.success(`Supervisor access ${newStatus === "active" ? "activated" : "deactivated"}.`);
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to update supervisor status.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteStaff = async (staff: PropertyStaffDocument) => {
    if (
      !window.confirm(
        "Are you sure you want to permanently delete this supervisor assignment? This cannot be undone.",
      )
    ) {
      return;
    }

    setBusyAction(`${staff.userId}-delete`);
    try {
      await updateStaffStatus({
        propertyId: staff.propertyId,
        userId: staff.userId,
        status: "deleted",
      });
      toast.success("Supervisor deleted successfully.");
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to delete supervisor.");
    } finally {
      setBusyAction(null);
    }
  };

  const openModifyModal = (staff: PropertyStaffDocument) => {
    setModifyingStaff(staff);
    setSelectedPermissions(staff.permissions || DEFAULT_SUPERVISOR_PERMISSIONS);
  };

  const togglePermission = (id: PropertyPermission) => {
    setSelectedPermissions((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    );
  };

  const handleSavePermissions = async () => {
    if (!modifyingStaff) return;
    if (selectedPermissions.length === 0) {
      toast.error("Please select at least one permission.");
      return;
    }

    setSavingPermissions(true);
    try {
      await updateStaffPermissions({
        propertyId: modifyingStaff.propertyId,
        userId: modifyingStaff.userId,
        permissions: selectedPermissions,
      });
      toast.success("Supervisor permissions updated successfully!");
      setModifyingStaff(null);
      await loadData(true);
    } catch (err: any) {
      toast.error(err.message || "Failed to update permissions.");
    } finally {
      setSavingPermissions(false);
    }
  };

  const copyInviteLink = () => {
    if (!lastInviteResult) return;
    navigator.clipboard.writeText(lastInviteResult.inviteUrl);
    setCopiedLink(true);
    toast.success("Invitation link copied to clipboard!");
    setTimeout(() => setCopiedLink(false), 3000);
  };

  return (
    <OwnerShell
      title="Staff & Access"
      subtitle="Invite staff, control permissions, and manage property access."
    >
      <div className="space-y-6">
        {/* Top 2 Cards: Add staff member & Host controls */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Card 1: Add staff member */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#1b2e4b]">
                <UserPlus className="size-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Add staff member</h2>
                <p className="text-xs text-slate-500">
                  Invitations are delivered through the configured WhatsApp and email channels.
                </p>
              </div>
            </div>

            <form onSubmit={handleSendInvitation} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Property</label>
                <select
                  value={selectedPropertyId}
                  onChange={(e) => setSelectedPropertyId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-[#1b2e4b] focus:bg-white focus:ring-2 focus:ring-[#1b2e4b]/15"
                  required
                >
                  {properties.length === 0 ? (
                    <option value="">No properties available</option>
                  ) : (
                    properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Staff name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ganesh"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  WhatsApp mobile number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98765 43210"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/15"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="supervisor@example.com"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/15"
                />
              </div>

              <button
                type="submit"
                disabled={sendingInvite || properties.length === 0}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-6 py-2.5 text-xs font-semibold text-white shadow-xs outline-none transition duration-150 hover:bg-[#203759] active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sendingInvite ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Sending invitation...</span>
                  </>
                ) : (
                  <span>Send invitation</span>
                )}
              </button>
            </form>

            {/* Quick Share / Link Result */}
            {lastInviteResult && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-emerald-950">
                      Invitation sent to {lastInviteResult.phone}!
                    </p>
                    <p className="truncate text-[11px] text-emerald-700">
                      Direct link: {lastInviteResult.inviteUrl}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={copyInviteLink}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
                    >
                      {copiedLink ? <Check className="size-3" /> : <Copy className="size-3" />}
                      <span>{copiedLink ? "Copied" : "Copy Link"}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Host controls */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <ShieldCheck className="size-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Host controls</h2>
              </div>
            </div>

            <div className="mt-5 space-y-4 text-xs leading-relaxed text-slate-600">
              <p>Grant or revoke individual operational permissions at any time.</p>
              <p>
                Supervisors never receive owner dashboard, revenue, settlement, subscription, or
                staff administration access.
              </p>
            </div>

            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Supervisor Capabilities:
              </p>
              <ul className="mt-2.5 space-y-2 text-xs text-slate-600">
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 font-bold">✓</span>
                  <span>View booking calendar and check-in / check-out schedules.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-600 font-bold">✓</span>
                  <span>Record guest check-in and check-out on arrival dates.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-600 font-bold">⏳</span>
                  <span>
                    Submit booking creation, modification, or cancellation for Owner Approval.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom Section: Staff members table */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Staff members</h2>
              <p className="text-xs text-slate-500">Activate, deactivate, revoke, or modify access.</p>
            </div>
            <button
              type="button"
              onClick={() => void loadData(true)}
              disabled={refreshing}
              title="Refresh staff list"
              className="flex size-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700 transition"
            >
              <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
            </button>
          </div>

          {loading ? (
            <div className="py-12 text-center">
              <Loader2 className="mx-auto size-6 animate-spin text-[#1b2e4b]" />
              <p className="mt-2 text-xs text-slate-500">Loading staff members...</p>
            </div>
          ) : staffList.length === 0 ? (
            <div className="py-12 text-center">
              <UserPlus className="mx-auto size-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">No staff members yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Use the form above to invite your first supervisor.
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-3">Staff Name</th>
                    <th className="py-3 px-3">Contact</th>
                    <th className="py-3 px-3">Property</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Permissions</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {staffList.map((staff) => {
                    const isStaffActive = staff.status === "active";
                    const isBusy = busyAction?.startsWith(staff.userId);
                    const displayName = staff.staffName || "Staff Member";
                    const initial = (displayName.trim()[0] || "S").toUpperCase();

                    return (
                      <tr key={staff.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3.5 px-3 font-semibold text-slate-900">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 font-bold text-slate-700 text-xs border border-slate-200">
                              {initial}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900">{displayName}</p>
                              <span className="text-[10px] font-medium text-slate-400">Supervisor</span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-slate-600">
                          <div>
                            <p className="font-medium text-slate-800">{staff.staffPhone || "—"}</p>
                            {staff.staffEmail && (
                              <p className="text-[11px] text-slate-500">{staff.staffEmail}</p>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 font-medium text-slate-700">{staff.propertyName || "Assigned Property"}</td>
                        <td className="py-3.5 px-3">
                          {staff.status === "active" ? (
                            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                              active
                            </span>
                          ) : staff.status === "pending" ? (
                            <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200">
                              pending
                            </span>
                          ) : staff.status === "revoked" ? (
                            <span className="inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                              revoked
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                              deactivated
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-slate-600">
                          {staff.permissions?.length ?? 12} enabled
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {/* Modify Access */}
                            <button
                              type="button"
                              onClick={() => openModifyModal(staff)}
                              disabled={isBusy}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition"
                            >
                              Modify access
                            </button>

                            {/* Active / Deactivate */}
                            {isStaffActive ? (
                              <button
                                type="button"
                                onClick={() => void handleToggleStatus(staff, "deactivated")}
                                disabled={isBusy}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                              >
                                Deactivate
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleToggleStatus(staff, "active")}
                                disabled={isBusy}
                                className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
                              >
                                Activate
                              </button>
                            )}

                            {/* Delete */}
                            <button
                              type="button"
                              onClick={() => void handleDeleteStaff(staff)}
                              disabled={isBusy}
                              className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 transition"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modify Access Modal */}
      {modifyingStaff && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2 sm:p-4 backdrop-blur-xs"
          role="presentation"
          onClick={() => {
            if (!savingPermissions) setModifyingStaff(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Modify access"
            className="relative flex max-h-[calc(100dvh-1rem)] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white p-4 shadow-xl sm:max-h-[88dvh] sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex shrink-0 items-center justify-between pb-3 sm:pb-4">
              <h2 className="text-lg font-bold text-slate-900">Modify access</h2>
              <button
                type="button"
                onClick={() => setModifyingStaff(null)}
                aria-label="Close modify access"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* 12 Permission Pill Checkboxes in 2 Columns */}
            <div className="mt-1 grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-2">
              {PERMISSION_CONFIG.map(({ id, label }) => {
                const checked = selectedPermissions.includes(id);
                return (
                  <label
                    key={id}
                    onClick={() => togglePermission(id)}
                    className="flex min-h-[42px] cursor-pointer select-none items-center gap-3 rounded-xl bg-slate-50/90 px-3.5 py-2.5 transition hover:bg-slate-100/90"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => { }} // Handled by container onClick
                      className="size-4 rounded-md border-slate-300 text-[#1b2e4b] focus:ring-2 focus:ring-[#1b2e4b]/20"
                    />
                    <span className="text-xs font-medium text-slate-800">{label}</span>
                  </label>
                );
              })}
            </div>

            {/* Modal Actions */}
            <div className="mt-4 flex shrink-0 items-center justify-end gap-3 border-t border-slate-100 pt-3 sm:mt-6">
              <button
                type="button"
                onClick={() => setModifyingStaff(null)}
                disabled={savingPermissions}
                className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePermissions}
                disabled={savingPermissions}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-[#1b2e4b] px-6 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#203759] transition disabled:opacity-50"
              >
                {savingPermissions ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Save access</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </OwnerShell>
  );
}

export default HostStaffManagementPage;
