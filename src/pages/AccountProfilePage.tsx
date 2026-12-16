import { FormField } from "@/components/FormField";
import { OwnerShell } from "@/layouts/OwnerShell";
import { MobileAppShell } from "@/mobile/MobileAppShell";
import { isNativePlatform } from "@/platform";
import { useAuth } from "@/features/auth/AuthProvider";
import { useHostWorkspace } from "@/features/auth/useHostWorkspace";
import { adminNavigation } from "@/lib/adminNavigation";
import { hasStaffPermission, isStaffRole } from "@/lib/roles";
import {
  readableAuthError,
  getProfileDetails,
  saveProfile,
  sendVerification,
  signOutUser,
} from "@/services/authService";
import { profileSchema } from "@/services/validation";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";

const interestOptions = [
  "Nature and outdoors",
  "Food and dining",
  "Wellness",
  "Adventure",
  "Heritage and culture",
  "Family escapes",
  "Photography",
  "Local experiences",
];

export function AccountProfilePage() {
  const { user, profileComplete, refreshProfileCompletion, roles } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const onboarding = params.get("onboarding") === "1";
  const returnTo = params.get("redirect")?.startsWith("/") ? params.get("redirect")! : "/search";
  const [name, setName] = useState(
    user?.displayName && user.displayName !== "Guest" ? user.displayName : "",
  );
  const [guestRecordId, setGuestRecordId] = useState("");
  const [staffRecordId, setStaffRecordId] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [mobileNumber, setMobileNumber] = useState(user?.phoneNumber ?? "");
  const [alternateMobileNumber, setAlternateMobileNumber] = useState("");
  const [preferredContactMethod, setPreferredContactMethod] = useState<
    "email" | "mobile" | "alternative_mobile"
  >("email");
  const [interests, setInterests] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  useEffect(() => {
    if (!user) return;
    void getProfileDetails()
      .then((profile) => {
        setGuestRecordId(profile.guestRecordId ?? "");
        setStaffRecordId(profile.staffRecordId ?? "");
        const displayName = profile.displayName ?? user.displayName ?? "";
        setName(displayName === "Guest" ? "" : displayName);
        setDateOfBirth(profile.dateOfBirth ?? "");
        setMobileNumber(profile.mobileNumber ?? user.phoneNumber ?? "");
        setAlternateMobileNumber(profile.alternateMobileNumber ?? "");
        setPreferredContactMethod(profile.preferredContactMethod ?? "email");
        setInterests(profile.interests ?? []);
      })
      .catch(() => undefined)
      .finally(() => setProfileLoading(false));
  }, [user]);
  if (!user) return null;
  return (
    <AccountShell title="Profile">
      {isStaffRole(roles[0]) && staffRecordId ? (
        <p className="mb-4 text-sm font-semibold">Staff ID: {staffRecordId}</p>
      ) : guestRecordId ? (
        <p className="mb-4 text-sm font-semibold">Guest ID: {guestRecordId}</p>
      ) : null}
      {!profileComplete && !profileLoading ? <ProfileWelcome userId={user.uid} /> : null}
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          const result = profileSchema.safeParse({
            displayName: name,
            dateOfBirth,
            mobileNumber,
            alternateMobileNumber,
            preferredContactMethod,
            interests,
          });
          if (!result.success) {
            const msg = result.error.issues[0]?.message ?? "Check your name.";
            setError(msg);
            toast.error(msg);
            return;
          }
          void saveProfile(result.data)
            .then(async () => {
              setError("");
              await refreshProfileCompletion();
              if (onboarding) {
                toast.success("Profile completed successfully!");
                navigate(returnTo, { replace: true });
                return;
              }
              setStatus("Profile updated.");
              toast.success("Profile updated successfully!");
            })
            .catch((reason) => {
              const msg = readableAuthError(reason);
              setError(msg);
              toast.error(msg);
            });
        }}
      >
        <section>
          <h2 className="text-lg font-semibold text-[var(--color-navy)]">Personal details</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <FormField id="profile-name" label="Your name" required>
              <input
                id="profile-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-white px-4 py-3 text-sm outline-none"
              />
            </FormField>
            <FormField id="profile-date-of-birth" label="Date of birth">
              <input
                id="profile-date-of-birth"
                data-empty={!dateOfBirth}
                type="date"
                value={dateOfBirth}
                onChange={(event) => setDateOfBirth(event.target.value)}
                className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-white px-4 py-3 text-sm outline-none"
              />
            </FormField>
          </div>
        </section>
        <section className="border-t border-[var(--color-border)] pt-6">
          <h2 className="text-lg font-semibold text-[var(--color-navy)]">Contact details</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <FormField id="profile-email" label="Email address">
              <input
                id="profile-email"
                value={user.email ?? ""}
                disabled
                className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm text-[var(--color-muted-text)]"
              />
            </FormField>
            <FormField id="profile-mobile" label="Mobile number (required)">
              <input
                id="profile-mobile"
                type="tel"
                inputMode="tel"
                value={mobileNumber}
                onChange={(event) => setMobileNumber(event.target.value)}
                placeholder="+919876543210"
                required
                className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-white px-4 py-3 text-sm outline-none placeholder:text-[#8995a3] placeholder:font-light"
              />
            </FormField>
            <FormField id="profile-alternate-mobile" label="WhatsApp Number">
              <input
                id="profile-alternate-mobile"
                type="tel"
                inputMode="tel"
                value={alternateMobileNumber}
                onChange={(event) => setAlternateMobileNumber(event.target.value)}
                placeholder="+919876543210"
                className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-white px-4 py-3 text-sm outline-none placeholder:text-[#8995a3] placeholder:font-light"
              />
            </FormField>
            <FormField id="profile-contact-preference" label="Preferred contact method">
              <select
                id="profile-contact-preference"
                value={preferredContactMethod}
                onChange={(event) =>
                  setPreferredContactMethod(
                    event.target.value as "email" | "mobile" | "alternative_mobile",
                  )
                }
                className="focus-ring w-full rounded-xl border border-[var(--color-border)] bg-white px-4 py-3 text-sm outline-none"
              >
                <option value="email">Email</option>
                <option value="mobile">Mobile number</option>
                <option value="alternative_mobile">WhatsApp number</option>
              </select>
            </FormField>
          </div>
        </section>
        <section className="border-t border-[var(--color-border)] pt-6">
          <h2 className="text-lg font-semibold text-[var(--color-navy)]">Interests</h2>
          <p className="mt-1 text-sm text-[var(--color-muted-text)]">
            Choose the kinds of stays and experiences you enjoy.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {interestOptions.map((interest) => {
              const selected = interests.includes(interest);
              return (
                <button
                  key={interest}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setInterests((current) =>
                      selected
                        ? current.filter((item) => item !== interest)
                        : [...current, interest],
                    )
                  }
                  className={`focus-ring rounded-full border px-4 py-2 text-sm font-medium transition ${
                    selected
                      ? "border-[var(--color-navy)] bg-[var(--color-navy)] text-white"
                      : "border-[var(--color-border-strong)] text-[var(--color-navy)] hover:bg-[var(--color-surface)]"
                  }`}
                >
                  {interest}
                </button>
              );
            })}
          </div>
        </section>
        {error ? (
          <p role="alert" className="rounded-xl bg-[var(--color-error-bg)] p-3 text-sm">
            {error}
          </p>
        ) : null}
        {status ? (
          <p role="status" className="rounded-xl bg-[var(--color-surface)] p-3 text-sm">
            {status}
          </p>
        ) : null}
        <button
          type="submit"
          className="focus-ring rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white"
        >
          {onboarding ? "Complete profile" : "Save profile"}
        </button>
      </form>

      {/* Guest to Host Upgrade Banner */}
      {!roles.includes("owner") && (
        <div className="mt-8 rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50/70 to-indigo-50/50 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-800">
              Host Privilege
            </span>
            <h3 className="mt-1 text-sm font-bold text-slate-900 sm:text-base">
              Own a vacation stay or boutique retreat?
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Upgrade your account to Host privileges. Get a 60-day free trial and 0% booking commission.
            </p>
          </div>
          <Link
            to="/host/onboarding"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#14233a] shrink-0"
          >
            <span>Upgrade to Host</span>
            <span aria-hidden="true">&rarr;</span>
          </Link>
        </div>
      )}
      <div className="mt-8 border-t border-[var(--color-border)] pt-6">
        <p className="text-sm text-[var(--color-muted-text)]">
          Email verification: {user.emailVerified ? "verified" : "not yet verified"}
        </p>
        {!user.emailVerified ? (
          <button
            type="button"
            onClick={() =>
              void sendVerification()
                .then(() => setStatus("Verification email sent."))
                .catch((reason) => setError(readableAuthError(reason)))
            }
            className="focus-ring mt-3 text-sm font-semibold text-[var(--color-navy)] underline underline-offset-4"
          >
            Send verification email
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => void signOutUser().then(() => navigate("/login"))}
          className="focus-ring mt-6 block text-sm font-semibold text-[var(--color-navy)] underline underline-offset-4"
        >
          Sign out
        </button>
      </div>
    </AccountShell>
  );
}

function ProfileWelcome({ userId }: { userId: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const storageKey = `stayco:profile-welcome:${userId}`;
  useEffect(() => {
    try {
      if (localStorage.getItem(storageKey)) return;
    } catch {
      /* The prompt still works when browser storage is unavailable. */
    }
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, [storageKey]);
  const dismiss = () => {
    try {
      localStorage.setItem(storageKey, "seen");
    } catch {
      /* Storage is optional. */
    }
    dialogRef.current?.close();
  };
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="profile-welcome-title"
      aria-describedby="profile-welcome-description"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-[28px] border border-[var(--color-border)] bg-white p-5 text-center shadow-[0_24px_80px_rgba(27,46,75,0.18)] backdrop:bg-[rgba(27,46,75,0.24)] backdrop:backdrop-blur-sm"
    >
      <div
        aria-hidden="true"
        className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-[var(--color-amber)]"
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <rect x="7" y="2" width="10" height="20" rx="3" />
          <path d="M10 5h4M11 18h2" />
        </svg>
      </div>
      <h2 id="profile-welcome-title" className="font-display text-2xl text-[var(--color-navy)]">
        Welcome to StayCo
      </h2>
      <p
        id="profile-welcome-description"
        className="mt-2 text-sm leading-6 text-[var(--color-muted-text)]"
      >
        Complete your profile with your name and email address before you continue.
      </p>
      <button
        autoFocus
        type="button"
        onClick={() => {
          dismiss();
          document.getElementById("profile-name")?.focus();
        }}
        className="focus-ring mt-6 w-full rounded-full bg-[var(--color-navy)] px-5 py-3 text-sm font-semibold !text-white"
      >
        Complete profile
      </button>
      <button
        type="button"
        onClick={dismiss}
        className="focus-ring mt-3 rounded-full px-4 py-2 text-sm text-[var(--color-muted-text)]"
      >
        Got it
      </button>
    </dialog>
  );
}

export function AccountShell({ title, children }: { title: string; children: React.ReactNode }) {
  if (isNativePlatform()) {
    return (
      <MobileAppShell title={title}>
        <div className="px-4 py-3.5">{children}</div>
      </MobileAppShell>
    );
  }

  return (
    <OwnerShell title={title}>
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-7">
        {children}
      </div>
    </OwnerShell>
  );
}
