import { useEffect, useState } from "react";
import { OwnerShell } from "@/layouts/OwnerShell";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  getOwnerApprovalRequests,
  reviewApprovalRequest,
} from "@/services/propertyStaffService";
import type { BookingApprovalRequestDocument } from "@/types/propertyStaff";
import { toast } from "sonner";
import {
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  FileCheck2,
  Calendar,
  User,
  ArrowRight,
  Filter,
  Check,
  X,
} from "lucide-react";
import { formatINR } from "@/utils/format";
import { Link } from "react-router-dom";

export function OwnerApprovalCenterPage() {
  const { roles } = useAuth();
  const isHost = roles.includes("owner");
  const isSupervisor = roles.includes("supervisor") && !isHost;

  const [requests, setRequests] = useState<BookingApprovalRequestDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<"ALL" | "PENDING" | "EXECUTED" | "REJECTED">("PENDING");
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadRequests = async () => {
    setLoading(true);
    try {
      const data = await getOwnerApprovalRequests();
      setRequests(data);
    } catch {
      toast.error("Failed to load approval requests.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRequests();
  }, []);

  const handleDecision = async (requestId: string, decision: "APPROVE" | "REJECT", reason?: string) => {
    setBusyAction(`${requestId}-${decision}`);
    try {
      await reviewApprovalRequest({
        requestId,
        decision,
        reviewReason: reason,
      });
      toast.success(
        decision === "APPROVE"
          ? "Request approved and executed successfully!"
          : "Request rejected.",
      );
      setRejectingId(null);
      setRejectReason("");
      await loadRequests();
    } catch (err: any) {
      toast.error(err.message || "Failed to process request decision.");
    } finally {
      setBusyAction(null);
    }
  };

  const filteredRequests = requests.filter((r) => {
    if (filterStatus === "ALL") return true;
    if (filterStatus === "PENDING") return r.status === "PENDING";
    if (filterStatus === "EXECUTED") return r.status === "EXECUTED";
    if (filterStatus === "REJECTED") return r.status === "REJECTED";
    return true;
  });

  const pendingCount = requests.filter((r) => r.status === "PENDING").length;

  return (
    <OwnerShell
      title="Staff Approval Center"
      subtitle={
        isSupervisor
          ? "Track and manage booking approval requests submitted to property hosts"
          : "Review and approve booking actions initiated by your property supervisors"
      }
      action={
        isSupervisor ? (
          <Link
            to="/host/bookings"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#243d64] transition"
          >
            <FileCheck2 className="size-4" />
            <span>Create Booking Request</span>
          </Link>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {/* Top Summary / Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Filter by status:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(["PENDING", "ALL", "EXECUTED", "REJECTED"] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setFilterStatus(status)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    filterStatus === status
                      ? "bg-[#1b2e4b] text-white shadow-xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {status === "PENDING"
                    ? `Pending (${pendingCount})`
                    : status === "ALL"
                      ? `All (${requests.length})`
                      : status}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadRequests()}
            className="text-xs font-semibold text-blue-600 hover:text-blue-800 underline cursor-pointer"
          >
            Refresh requests
          </button>
        </div>

        {/* Requests List */}
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-400">
            Loading approval requests...
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <FileCheck2 className="mx-auto size-10 text-slate-300" />
            <h3 className="mt-3 text-base font-bold text-slate-800">No requests in this view</h3>
            <p className="mt-1 text-xs text-slate-500">
              {filterStatus === "PENDING"
                ? isSupervisor
                  ? "You have no pending booking approval requests awaiting host review."
                  : "All supervisor booking actions are up to date! Great job."
                : "No approval requests match the selected filter."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredRequests.map((req) => {
              const isPending = req.status === "PENDING";
              const isRejecting = rejectingId === req.id;
              const p = req.proposedChanges || {};

              return (
                <div
                  key={req.id}
                  className={`rounded-2xl border bg-white p-5 shadow-xs transition ${
                    isPending ? "border-amber-300 ring-2 ring-amber-100/50" : "border-slate-200"
                  }`}
                >
                  {/* Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-900">
                        {req.action.replace("_", " ")}
                      </span>
                      <span className="font-mono text-xs text-slate-400">ID: {req.id.slice(0, 8)}</span>
                      {req.bookingReference && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          Ref: {req.bookingReference}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${
                          req.status === "PENDING"
                            ? "bg-amber-100 text-amber-900"
                            : req.status === "EXECUTED"
                              ? "bg-emerald-100 text-emerald-900"
                              : req.status === "REJECTED"
                                ? "bg-red-100 text-red-900"
                                : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                  </div>

                  {/* Body & Proposed Changes */}
                  <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
                    <div className="lg:col-span-2 space-y-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Property & Requested By
                        </p>
                        <p className="text-sm font-bold text-slate-900">
                          {req.propertyName || "Assigned Property"}
                        </p>
                        <p className="text-xs text-slate-600">
                          Submitted by: <strong className="text-slate-800">{req.requestedByName || "Supervisor"}</strong>
                        </p>
                      </div>

                      {/* Reason */}
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                          Reason for Request:
                        </span>
                        <p className="mt-0.5 text-xs text-slate-800 leading-relaxed font-medium">
                          {req.reason || "No explicit reason stated"}
                        </p>
                      </div>

                      {/* Before / After or Proposed details */}
                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                          Proposed Changes & Booking Parameters:
                        </span>
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          {p.checkIn && (
                            <div>
                              <span className="text-slate-500 block">Check-in:</span>
                              <span className="font-semibold text-slate-900">{p.checkIn}</span>
                            </div>
                          )}
                          {p.checkOut && (
                            <div>
                              <span className="text-slate-500 block">Check-out:</span>
                              <span className="font-semibold text-slate-900">{p.checkOut}</span>
                            </div>
                          )}
                          {p.guestDetails && (
                            <div className="col-span-2">
                              <span className="text-slate-500 block">Guest Details:</span>
                              <span className="font-semibold text-slate-900">
                                {p.guestDetails.fullName} ({p.guestDetails.phone || p.guestDetails.email})
                              </span>
                            </div>
                          )}
                          {!isSupervisor && p.totalAmount != null && (
                            <div>
                              <span className="text-slate-500 block">Total Quoted:</span>
                              <span className="font-bold text-emerald-700">{formatINR(Number(p.totalAmount))}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {req.reviewReason && (
                        <p className="text-xs text-red-700 italic">
                          Host Review Note: {req.reviewReason}
                        </p>
                      )}
                    </div>

                    {/* Actions Panel */}
                    <div className="flex flex-col justify-between border-t pt-4 lg:border-t-0 lg:border-l lg:pl-5 lg:pt-0 border-slate-100">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                          {isSupervisor ? "Review Status" : "Owner Decision"}
                        </span>
                        {isSupervisor ? (
                          <div className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 text-xs">
                            {isPending ? (
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5 font-bold text-amber-800">
                                  <Clock className="size-4 text-amber-600" />
                                  <span>Awaiting Host Decision</span>
                                </div>
                                <p className="text-[11px] text-slate-500 leading-relaxed">
                                  This request has been submitted to the property host. Once approved, the booking will be confirmed automatically.
                                </p>
                              </div>
                            ) : req.status === "EXECUTED" ? (
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                                  <CheckCircle2 className="size-4 text-emerald-600" />
                                  <span>Approved & Executed</span>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  The host approved and executed this request.
                                </p>
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5 font-bold text-rose-800">
                                  <XCircle className="size-4 text-rose-600" />
                                  <span>Request Rejected</span>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  The host declined this booking change.
                                </p>
                              </div>
                            )}

                            {req.reviewedByName && (
                              <p className="text-[10px] text-slate-400 pt-2 border-t border-slate-200">
                                Reviewed by: {req.reviewedByName}
                              </p>
                            )}
                          </div>
                        ) : isPending ? (
                          <div className="space-y-3">
                            <p className="text-xs text-slate-600 leading-relaxed">
                              Approving will revalidate live inventory and execute this booking change immediately.
                            </p>

                            {isRejecting ? (
                              <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3">
                                <label className="block text-xs font-bold text-red-950">
                                  Rejection Reason *
                                </label>
                                <textarea
                                  rows={2}
                                  value={rejectReason}
                                  onChange={(e) => setRejectReason(e.target.value)}
                                  placeholder="e.g. Dates unavailable or invalid rate..."
                                  className="w-full rounded-lg border border-red-300 bg-white p-2 text-xs text-slate-900 outline-none"
                                />
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setRejectingId(null)}
                                    className="rounded-lg px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-200"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyAction === `${req.id}-REJECT`}
                                    onClick={() => handleDecision(req.id, "REJECT", rejectReason)}
                                    className="rounded-lg bg-red-600 px-3 py-1 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
                                  >
                                    Confirm Reject
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col gap-2">
                                <button
                                  type="button"
                                  disabled={busyAction === `${req.id}-APPROVE`}
                                  onClick={() => handleDecision(req.id, "APPROVE")}
                                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 active:scale-98 transition cursor-pointer"
                                >
                                  <Check className="size-4" />
                                  <span>
                                    {busyAction === `${req.id}-APPROVE` ? "Executing..." : "Approve & Execute"}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRejectingId(req.id)}
                                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 transition cursor-pointer"
                                >
                                  <X className="size-4" />
                                  <span>Reject Request</span>
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-500 space-y-1">
                            <p>
                              Reviewed by: <strong>{req.reviewedByName || "Owner"}</strong>
                            </p>
                            <p>Status: <strong className="uppercase">{req.status}</strong></p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </OwnerShell>
  );
}

export default OwnerApprovalCenterPage;
