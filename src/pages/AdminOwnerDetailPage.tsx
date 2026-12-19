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
  Building,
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

type OwnerProfile = {
  id: string;
  displayName: string;
  email: string;
  mobileNumber: string;
  alternateMobileNumber: string;
  status: string;
  role: string;
  hostRecordId?: string;
  createdAt?: { toDate?: () => Date } | string;
};

type OwnerPropertySummary = {
  id: string;
  title: string;
  city: string;
  state: string;
  status: string;
  approvalStatus: string;
  basePrice?: number;
  unitsCount?: number;
  slug?: string;
};

type OwnerBookingSummary = {
  id: string;
  bookingReference?: string;
  propertyName: string;
  totalAmount: number;
  status: string;
  checkIn: string;
  checkOut: string;
};

export function AdminOwnerDetailPage() {
  const { id } = useParams();
  const [profile, setProfile] = useState<OwnerProfile | null>(null);
  const [properties, setProperties] = useState<OwnerPropertySummary[]>([]);
  const [bookings, setBookings] = useState<OwnerBookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!firestore || !id) return;
    let active = true;

    async function loadOwnerData() {
      try {
        setLoading(true);
        setError("");

        // 1. Fetch user profile
        const userSnap = await getDoc(doc(firestore!, "users", id!));
        if (!userSnap.exists()) {
          if (active) setError("Host account not found.");
          return;
        }

        const uData = userSnap.data();
        if (active) {
          setProfile({
            id: userSnap.id,
            displayName: String(uData.displayName ?? "Unnamed Host"),
            email: String(uData.email ?? "No email"),
            mobileNumber: String(uData.mobileNumber ?? "Not provided"),
            alternateMobileNumber: String(uData.alternateMobileNumber ?? "Not provided"),
            status: String(uData.status ?? "active"),
            role: String(uData.role ?? "owner"),
            hostRecordId: uData.hostRecordId || uData.guestRecordId,
            createdAt: uData.createdAt as OwnerProfile["createdAt"],
          });
        }

        // 2. Fetch properties owned by this host
        const propSnap = await getDocs(
          query(collection(firestore!, "properties"), where("ownerId", "==", id)),
        );
        const props: OwnerPropertySummary[] = [];
        propSnap.forEach((d) => {
          const data = d.data();
          props.push({
            id: d.id,
            title: String(data.name || data.title || "Untitled Property"),
            city: String(data.city || data.location || ""),
            state: String(data.state || ""),
            status: String(data.status || "draft"),
            approvalStatus: String(data.approvalStatus || "pending"),
            basePrice: Number(data.basePrice || 0),
            unitsCount: Array.isArray(data.units) ? data.units.length : 1,
            slug: data.slug,
          });
        });
        if (active) setProperties(props);

        // 3. Fetch bookings for this host's properties
        const propNameById = new Map(props.map((p) => [p.id, p.title]));
        const bookSnap = await getDocs(
          query(collection(firestore!, "bookings"), where("ownerId", "==", id)),
        );
        const bks: OwnerBookingSummary[] = [];
        bookSnap.forEach((d) => {
          const data = d.data();
          const pid = typeof data.propertyId === "string" ? data.propertyId : "";
          bks.push({
            id: d.id,
            bookingReference: data.bookingReference,
            propertyName: String(
              data.propertyName || (pid ? propNameById.get(pid) : undefined) || "StayCo Property",
            ),
            totalAmount: Number(data.totalAmount || 0),
            status: String(data.status || "pending"),
            checkIn: String(data.checkIn || ""),
            checkOut: String(data.checkOut || ""),
          });
        });
        if (active) setBookings(bks);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load host information.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadOwnerData();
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
      toast.success(`Host account status changed to ${newStatus}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update host status.");
    } finally {
      setUpdating(false);
    }
  };

  const totalEarnings = bookings
    .filter((b) => b.status === "confirmed" || b.status === "completed")
    .reduce((sum, b) => sum + b.totalAmount, 0);

  const initial = (profile?.displayName || profile?.email || "H").charAt(0).toUpperCase();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Navigation Header */}
      <div className="flex items-center justify-between">
        <Link
          to="/admin/hosts"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1b2e4b] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to hosts</span>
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
                <span>Suspend Host Access</span>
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
        <p className="p-8 text-center text-xs text-slate-500">Loading host profile & portfolio...</p>
      )}

      {!loading && profile && (
        <div className="space-y-6">
          {/* Host Summary Card */}
          <div className="flex flex-col gap-5 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#1b2e4b] to-indigo-800 text-2xl font-bold text-white shadow-sm">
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
                  Host ID: {profile.hostRecordId || profile.id.slice(0, 8)}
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
                {profile.alternateMobileNumber !== "Not provided" && (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <Phone className="h-3.5 w-3.5" />
                    WhatsApp: {profile.alternateMobileNumber}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Metric Highlights */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <Building className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Properties Listed</p>
                  <p className="text-xl font-bold text-slate-900">{properties.length}</p>
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Calendar className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Bookings</p>
                  <p className="text-xl font-bold text-slate-900">{bookings.length}</p>
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <DollarSign className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Gross Booking Value</p>
                  <p className="text-xl font-bold text-slate-900">{formatINR(totalEarnings)}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Listed Properties Table */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="text-base font-bold text-slate-900 mb-4">Properties Portfolio ({properties.length})</h2>
            {properties.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No properties listed by this host yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-700 font-bold uppercase tracking-wider">
                    <tr>
                      <th className="p-3">Property</th>
                      <th className="p-3">Location</th>
                      <th className="p-3">Units</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {properties.map((prop) => (
                      <tr key={prop.id} className="hover:bg-slate-50/50">
                        <td className="p-3 font-semibold text-slate-900">{prop.title}</td>
                        <td className="p-3 text-slate-600">{[prop.city, prop.state].filter(Boolean).join(", ") || "—"}</td>
                        <td className="p-3 text-slate-600">{prop.unitsCount} unit{prop.unitsCount! > 1 ? "s" : ""}</td>
                        <td className="p-3">
                          <span
                            className={`rounded-full px-2 py-0.5 font-bold uppercase text-[10px] ${
                              prop.status === "published"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-amber-50 text-amber-700 border border-amber-200"
                            }`}
                          >
                            {prop.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <Link
                            to={`/admin/properties/${prop.id}`}
                            className="inline-flex items-center gap-1 font-semibold text-[#1b2e4b] hover:underline"
                          >
                            <span>Review</span>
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

          {/* Recent Host Bookings */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="text-base font-bold text-slate-900 mb-4">Bookings Activity ({bookings.length})</h2>
            {bookings.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No bookings received yet for this host's stays.</p>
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
                      <th className="p-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.slice(0, 10).map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/50">
                        <td className="p-3 font-mono font-bold text-[#1b2e4b]">{b.bookingReference || b.id.slice(0, 8)}</td>
                        <td className="p-3 font-medium text-slate-800">{b.propertyName}</td>
                        <td className="p-3 text-slate-600">{b.checkIn} → {b.checkOut}</td>
                        <td className="p-3 font-semibold text-slate-900">{formatINR(b.totalAmount)}</td>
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

