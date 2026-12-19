import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import { isStaffRole, roleLabel } from "@/lib/roles";
import type { UserRole } from "@/types/firestore";
import { doc, getDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Mail,
  Phone,
  Shield,
  User,
} from "lucide-react";

type StaffProfile = {
  displayName: string;
  email: string;
  role: UserRole;
  status: string;
  mobileNumber: string;
  whatsappNumber: string;
  dateOfBirth: string;
  interests: string[];
};

export function AdminStaffProfilePage() {
  const { id: paramId } = useParams();
  const { user } = useAuth();
  const id = paramId ?? user?.uid;
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!firestore || !id) return;
    void getDoc(doc(firestore, "users", id))
      .then((snapshot) => {
        if (!snapshot.exists()) {
          setError("Staff member not found.");
          return;
        }
        const data = snapshot.data();
        const role = String(data.role ?? "guest") as UserRole;
        if (!isStaffRole(role)) {
          setError("This account is not a staff member.");
          return;
        }
        setProfile({
          displayName: String(data.displayName ?? "Unnamed staff member"),
          email: String(data.email ?? "No email"),
          role,
          status: String(data.status ?? "active"),
          mobileNumber: String(data.mobileNumber ?? "Not provided"),
          whatsappNumber: String(data.alternateMobileNumber ?? "Not provided"),
          dateOfBirth: String(data.dateOfBirth ?? "Not provided"),
          interests: Array.isArray(data.interests)
            ? data.interests.filter((item): item is string => typeof item === "string")
            : [],
        });
      })
      .catch(() => setError("Staff profile could not be loaded."));
  }, [id]);

  const initial = (profile?.displayName || profile?.email || "S").charAt(0).toUpperCase();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        to={paramId ? "/admin/staff" : "/admin"}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1b2e4b] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>{paramId ? "Back to staff" : "Back to dashboard"}</span>
      </Link>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {!error && !profile && (
        <p className="p-8 text-center text-xs text-slate-500">Loading staff profile...</p>
      )}

      {profile && (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="flex flex-col gap-4 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#1b2e4b] to-blue-700 text-2xl font-bold text-white shadow-sm">
              {initial}
            </div>
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">{profile.displayName}</h1>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200">
                  {profile.status}
                </span>
              </div>
              <p className="mt-0.5 font-mono text-xs text-slate-500">{profile.email}</p>
              <p className="mt-1 text-xs font-semibold text-[#1b2e4b]">
                {roleLabel(profile.role)}
              </p>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid gap-3 sm:grid-cols-2">
            <ProfileField label="Email" value={profile.email} icon={Mail} />
            <ProfileField label="Role" value={roleLabel(profile.role)} icon={Shield} />
            <ProfileField label="Account status" value={profile.status} icon={CheckCircle2} />
            <ProfileField label="Mobile number" value={profile.mobileNumber} icon={Phone} />
            <ProfileField label="WhatsApp number" value={profile.whatsappNumber} icon={Phone} />
            <ProfileField label="Date of birth" value={profile.dateOfBirth} icon={Calendar} />
            <div className="sm:col-span-2">
              <ProfileField
                label="Interests"
                value={profile.interests.length ? profile.interests.join(", ") : "Not provided"}
                icon={User}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ProfileField({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  const shouldCapitalize = label === "Role" || label === "Account Status";
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
      <div className="flex items-center gap-1.5 text-slate-400">
        {Icon && <Icon className="h-3.5 w-3.5" />}
        <span className="text-[10px] font-bold uppercase tracking-wider">{label}</span>
      </div>
      <p
        className={`mt-1.5 break-words text-xs font-bold text-slate-900 ${
          shouldCapitalize ? "capitalize" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}

export default AdminStaffProfilePage;
