import { firestore } from "@/lib/firebase";
import { isStaffRole, roleLabel } from "@/lib/roles";
import type { UserRole } from "@/types/firestore";
import { doc, getDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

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
  const { id } = useParams();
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

  return (
    <section className="mx-auto max-w-5xl px-4 py-6 lg:px-8">
      <Link
        to="/admin/staff"
        className="focus-ring text-sm font-semibold text-[var(--color-navy)] underline-offset-4 hover:underline"
      >
        Back to staff
      </Link>
      {error ? (
        <p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {!error && !profile ? (
        <p className="mt-6 text-sm text-slate-600">Loading staff profile...</p>
      ) : null}
      {profile ? (
        <>
          <p className="mt-8 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--color-amber)]">
            Staff profile
          </p>
          <h1 className="mt-3 font-display text-4xl text-[var(--color-navy)]">
            {profile.displayName}
          </h1>
          <div className="mt-8 grid gap-5 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
            <ProfileField label="Email" value={profile.email} />
            <ProfileField label="Role" value={roleLabel(profile.role)} />
            <ProfileField label="Account status" value={profile.status} />
            <ProfileField label="Mobile number" value={profile.mobileNumber} />
            <ProfileField label="WhatsApp number" value={profile.whatsappNumber} />
            <ProfileField label="Date of birth" value={profile.dateOfBirth} />
            <ProfileField
              label="Interests"
              value={profile.interests.length ? profile.interests.join(", ") : "Not provided"}
            />
          </div>
        </>
      ) : null}
    </section>
  );
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className="mt-2 capitalize text-sm font-medium text-[var(--color-navy)]">{value}</p>
    </div>
  );
}
