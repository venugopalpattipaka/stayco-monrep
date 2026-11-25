import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { OwnerShell } from "@/layouts/OwnerShell";
import { AddStaffModal } from "@/components/AddStaffModal";
import {
  getPropertyStaffList,
  updateStaffStatus,
} from "@/services/propertyStaffService";
import { publicPropertyRepository } from "@/services/propertyService";
import type {
  PropertyStaffDocument,
  StaffInvitationDocument,
} from "@/types/propertyStaff";
import type { Property } from "@/types/property";
import { toast } from "sonner";
import {
  Users,
  UserPlus,
  ShieldAlert,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  PauseCircle,
  PlayCircle,
  Copy,
  ArrowLeft,
  Building2,
} from "lucide-react";

export function PropertyStaffPage() {
  const { id: propertyId = "" } = useParams();
  const [property, setProperty] = useState<Property | null>(null);
  const [activeStaff, setActiveStaff] = useState<PropertyStaffDocument[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<StaffInvitationDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadData = async () => {
    if (!propertyId) return;
    setLoading(true);
    try {
      const [prop, staffData] = await Promise.all([
        publicPropertyRepository.getBySlug(propertyId),
        getPropertyStaffList(propertyId),
      ]);
      setProperty(prop);
      setActiveStaff(staffData.activeStaff);
      setPendingInvitations(staffData.pendingInvitations);
    } catch {
      toast.error("Could not load staff data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [propertyId]);

  const handleStatusChange = async (
    userId: string,
    status: "active" | "suspended" | "revoked",
  ) => {
    const confirmMessage =
      status === "revoked"
        ? "Are you sure you want to permanently revoke this supervisor's access?"
        : status === "suspended"
          ? "Suspend supervisor access temporarily?"
          : "Reactivate supervisor access?";

    if (!window.confirm(confirmMessage)) return;

    setBusyAction(`${userId}-${status}`);
    try {
      await updateStaffStatus({
        propertyId,
        userId,
        status,
      });
      toast.success(`Supervisor status updated to ${status}.`);
      await loadData();
    } catch (err: any) {
      toast.error(err.message || "Failed to update supervisor status.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <OwnerShell
      title="Staff & Access Delegation"
      subtitle={`Manage delegated operations and supervisors for ${property?.title || "your property"}`}
      action={
        <div className="flex items-center gap-2">
          <Link
            to={`/host/properties/${propertyId}/edit`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <ArrowLeft className="size-3.5" />
            <span>Property Editor</span>
          </Link>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#203759] active:scale-95 transition cursor-pointer"
          >
            <UserPlus className="size-4" />
            <span>Add Staff Member</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Info banner explaining RBAC and approval workflow */}
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="size-5 text-blue-700 mt-0.5 shrink-0" />
            <div className="text-xs text-blue-900 leading-relaxed">
              <p className="font-bold text-sm text-blue-950">Property-Scoped Staff Delegation</p>
              <p className="mt-1">
                Property Supervisors can view reservations and record guest check-in/out for this property. To protect your business and pricing, <strong>all booking creation, modification, confirmation, and cancellation actions require your explicit approval</strong> in the <Link to="/host/approvals" className="font-bold underline text-blue-950">Approval Center</Link> before taking effect. Supervisors cannot see your revenue, bank accounts, or financial metrics.
              </p>
            </div>
          </div>
        </div>

        {/* Section 1: Active Staff Assignments */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-[#1b2e4b]" />
              <h3 className="font-display text-base font-bold text-slate-900">
                Assigned Staff ({activeStaff.length})
              </h3>
            </div>
            <span className="text-xs text-slate-500">Authorized personnel</span>
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading staff assignments...</div>
          ) : activeStaff.length === 0 ? (
            <div className="py-10 text-center">
              <Users className="mx-auto size-8 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-700">No staff members assigned yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Invite a supervisor to delegate on-ground check-ins and guest management.
              </p>
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#203759] transition cursor-pointer"
              >
                <UserPlus className="size-3.5" />
                <span>Invite First Supervisor</span>
              </button>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {activeStaff.map((staff) => (
                <div
                  key={staff.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        {staff.staffName || "Staff Member"}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          staff.status === "active"
                            ? "bg-emerald-100 text-emerald-800"
                            : staff.status === "suspended"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-red-100 text-red-800"
                        }`}
                      >
                        {staff.status}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        Property Supervisor
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      {staff.staffPhone && <span>📱 {staff.staffPhone}</span>}
                      {staff.staffEmail && <span>✉️ {staff.staffEmail}</span>}
                      <span>• {staff.permissions?.length || 0} permissions granted</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {staff.status === "active" ? (
                      <button
                        type="button"
                        disabled={busyAction === `${staff.userId}-suspended`}
                        onClick={() => handleStatusChange(staff.userId, "suspended")}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition cursor-pointer"
                      >
                        <PauseCircle className="size-3.5" />
                        <span>Suspend</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAction === `${staff.userId}-active`}
                        onClick={() => handleStatusChange(staff.userId, "active")}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                      >
                        <PlayCircle className="size-3.5" />
                        <span>Reactivate</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyAction === `${staff.userId}-revoked`}
                      onClick={() => handleStatusChange(staff.userId, "revoked")}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 transition cursor-pointer"
                    >
                      <XCircle className="size-3.5" />
                      <span>Revoke</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Section 2: Pending Invitations */}
        {pendingInvitations.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Clock className="size-4 text-amber-600" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  Pending Invitations ({pendingInvitations.length})
                </h3>
              </div>
              <span className="text-xs text-amber-700 font-medium">Awaiting acceptance</span>
            </div>

            <div className="mt-4 divide-y divide-slate-100">
              {pendingInvitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3"
                >
                  <div className="space-y-0.5">
                    <p className="font-bold text-sm text-slate-900">{inv.inviteeName}</p>
                    <p className="text-xs text-slate-500">
                      Invited via {inv.inviteePhone} • Role: {inv.role}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                      Pending acceptance
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {addModalOpen && (
        <AddStaffModal
          propertyId={propertyId}
          propertyName={property?.title || "Property"}
          onClose={() => setAddModalOpen(false)}
          onSuccess={() => void loadData()}
        />
      )}
    </OwnerShell>
  );
}

export default PropertyStaffPage;
