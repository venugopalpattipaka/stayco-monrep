import { firestore } from "@/lib/firebase";
import { formatINR } from "@/utils/format";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  DollarSign,
  ExternalLink,
  Mail,
  Phone,
  Shield,
  ShieldAlert,
  User,
} from "lucide-react";
import { toast } from "sonner";

type GuestProfile = {
  id: string;
  displayName: string;
  email: string;
  mobileNumber: string;
  status: string;
  role: string;
  guestRecordId?: string;
  createdAt?: { toDate?: () => Date } | string;
};

type GuestBookingSummary = {
  id: string;
  bookingReference?: string;
  propertyId?: string | null;
  propertyName: string;
  totalAmount: number;
  status: string;
  paymentStatus?: string;
  checkIn: string;
  checkOut: string;
};

export function AdminGuestDetailPage() {
  const { id } = useParams();
  const [profile, setProfile] = useState<GuestProfile | null>(null);
  const [bookings, setBookings] = useState<GuestBookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!firestore || !id) return;
    let active = true;

    async function loadGuestData() {
      try {
        setLoading(true);
        setError("");

        // 1. Fetch user profile
        const userSnap = await getDoc(doc(firestore!, "users", id!));
        if (!userSnap.exists()) {
          if (active) setError("Guest account not found.");
          return;
        }

        const uData = userSnap.data();
        if (active) {
          setProfile({
            id: userSnap.id,
            displayName: String(uData.displayName ?? uData.fullName ?? uData.name ?? "Unnamed Guest"),
            email: String(uData.email ?? "No email"),
            mobileNumber: String(
              uData.mobileNumber ?? uData.phone ?? uData.phoneNumber ?? "Not provided",
            ),
            status: String(uData.status ?? "active"),
            role: String(uData.role ?? "guest"),
            guestRecordId: uData.guestRecordId,
            createdAt: uData.createdAt as GuestProfile["createdAt"],
          });
        }

        // 2. Fetch bookings made by this guest
        const bookSnap = await getDocs(
          query(collection(firestore!, "bookings"), where("guestId", "==", id)),
        );
        const missingPropIds = Array.from(
          new Set(
            bookSnap.docs
              .map((d) => d.data())
              .filter((b) => !b.propertyName && typeof b.propertyId === "string")
              .map((b) => String(b.propertyId)),
          ),
        );
        const propNames = new Map<string, string>();
        if (missingPropIds.length) {
          const propSnaps = await Promise.all(
            missingPropIds.map((pid) =>
              getDoc(doc(firestore!, "properties", pid)).catch(() => null),
            ),
          );
          for (const pSnap of propSnaps) {
            if (pSnap?.exists()) {
              const pData = pSnap.data();
              propNames.set(pSnap.id, String(pData.name || pData.title || "StayCo Property"));
            }
          }
        }
        const bks: GuestBookingSummary[] = [];
        bookSnap.forEach((d) => {
          const data = d.data();
          const pid = typeof data.propertyId === "string" ? data.propertyId : null;
          bks.push({
            id: d.id,
            bookingReference: data.bookingReference ?? data.reference,
            propertyId: pid,
            propertyName: String(
              data.propertyName || (pid ? propNames.get(pid) : undefined) || "StayCo Property",
            ),
            totalAmount: Number(data.totalAmount || 0),
            status: String(data.status || "pending"),
            paymentStatus: typeof data.paymentStatus === "string" ? data.paymentStatus : undefined,
            checkIn: String(data.checkIn || ""),
            checkOut: String(data.checkOut || ""),
          });
        });
        bks.sort((a, b) => b.checkIn.localeCompare(a.checkIn));
        if (active) setBookings(bks);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load guest information.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadGuestData();
    return () => {
      active = false;
    };
  }, [id]);

  const toggleAccountStatus = async () => {
    if (!firestore || !profile || !id) return;
    const newStatus = profile.status === "active" ? "suspended" : "active";
    try {
      setUpdating(true);
      await updateDoc(doc(firestore, "users", id), {
        status: newStatus,
        updatedAt: new Date(),
      });
      setProfile((prev) => (prev ? { ...prev, status: newStatus } : null));
      toast.success(`Guest account status changed to ${newStatus}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update guest status.");
    } finally {
      setUpdating(false);
    }
  };

  const totalSpent = bookings
    .filter(
      (b) =>
        ["confirmed", "checked_in", "completed"].includes(b.status) ||
        b.paymentStatus === "paid",
    )
    .reduce((sum, b) => sum + b.totalAmount, 0);

  const completedStays = bookings.filter((b) =>
    ["completed", "checked_out"].includes(b.status),
  ).length;
  const initial = (profile?.displayName || profile?.email || "G").charAt(0).toUpperCase();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Navigation Header */}
      <div className="flex items-center justify-between">
        <Link
          to="/admin/guests"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1b2e4b] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to guests</span>
        </Link>
        {profile && (
          <button
            type="button"
            onClick={toggleAccountStatus}
            disabled={updating}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition shadow-2xs ${
              profile.status === "active"
                ? "border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
                : "border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
            }`}
          >
            {profile.status === "active" ? (
              <>
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>Suspend Guest Access</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Restore Active Access</span>
              </>
            )}
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {loading && (
        <p className="p-8 text-center text-xs text-slate-500">Loading guest profile & history...</p>
      )}

      {!loading && profile && (
        <div className="space-y-6">
          {/* Guest Summary Card */}
          <div className="flex flex-col gap-5 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#1b2e4b] to-blue-700 text-2xl font-bold text-white shadow-sm">
              {initial}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 truncate">{profile.displayName}</h1>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                    profile.status === "active"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-rose-50 text-rose-700 border-rose-200"
                  }`}
                >
                  {profile.status.toUpperCase()}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  Guest ID: {profile.guestRecordId || profile.id.slice(0, 8)}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  {profile.email}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  {profile.mobileNumber}
                </span>
              </div>
            </div>
          </div>

          {/* Metric Highlights */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <Calendar className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Reservations</p>
                  <p className="text-xl font-bold text-slate-900">{bookings.length}</p>
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Completed Stays</p>
                  <p className="text-xl font-bold text-slate-900">{completedStays}</p>
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <DollarSign className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Amount Spent</p>
                  <p className="text-xl font-bold text-slate-900">{formatINR(totalSpent)}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Reservation History Table */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="text-base font-bold text-slate-900 mb-4">Reservation History ({bookings.length})</h2>
            {bookings.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No reservations made by this guest yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="p-3">Booking Ref</th>
                      <th className="p-3">Property</th>
                      <th className="p-3">Dates</th>
                      <th className="p-3">Amount</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/50">
                        <td className="p-3 font-mono font-bold text-[#1b2e4b]">
                          <Link to={`/admin/bookings/${b.id}`} className="hover:underline">
                            {b.bookingReference || b.id.slice(0, 8)}
                          </Link>
                        </td>
                        <td className="p-3 font-medium text-slate-800">
                          {b.propertyId ? (
                            <Link
                              to={`/admin/properties/${b.propertyId}`}
                              className="text-[#1b2e4b] hover:underline"
                            >
                              {b.propertyName}
                            </Link>
                          ) : (
                            b.propertyName
                          )}
                        </td>
                        <td className="p-3 text-slate-600">{b.checkIn} → {b.checkOut}</td>
                        <td className="p-3 font-semibold text-slate-900">
                          <p>{formatINR(b.totalAmount)}</p>
                          {b.paymentStatus && (
                            <p className="text-[10px] font-medium uppercase text-slate-400">
                              {b.paymentStatus}
                            </p>
                          )}
                        </td>
                        <td className="p-3">
                          <span
                            className={`rounded-full px-2 py-0.5 font-bold uppercase text-[10px] ${
                              b.status === "confirmed" || b.status === "completed"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <Link
                            to={`/admin/bookings/${b.id}`}
                            className="inline-flex items-center gap-1 font-semibold text-[#1b2e4b] hover:underline"
                          >
                            <span>Inspect</span>
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

