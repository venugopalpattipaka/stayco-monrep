import { FormField } from "@/components/FormField";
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
          onClick={() => void signOutUser().then(() => navigate("/"))}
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
  const { roles, permissions } = useAuth();
  const hasHostWorkspace = useHostWorkspace();
  const hasAdminAccess = roles.some(isStaffRole);
  const showHostWorkspace = hasHostWorkspace && !hasAdminAccess;
  const adminLinks = adminNavigation.filter(
    (item) => !item.permission || hasStaffPermission(roles, item.permission, permissions),
  );
  const sidebarLinkClass = ({ isActive }: { isActive: boolean }) =>
    `focus-ring block rounded-xl px-3 py-2 text-sm font-semibold transition ${
      isActive ? "bg-[var(--color-navy)] !text-white" : "text-[var(--color-navy)] hover:bg-white"
    }`;
  return (
    <section className="px-4 py-6 sm:px-6">
      <div className="mx-auto grid w-full max-w-7xl gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8">
        <aside className="hidden lg:block">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-amber)]">
            Your account
          </p>
          <nav className="mt-5 space-y-2">
            {showHostWorkspace ? (
              <>
                {[
                  ["Dashboard", "/host/dashboard"],
                  ["My Properties", "/host/properties"],
                  ["Bookings", "/host/bookings"],
                  ["Calendar", "/host/calendar"],
                  ["Earnings", "/host/earnings"],
                  ["Reports", "/host/reports"],
                  ["Coupons", "/host/coupons"],
                  ["Profile", "/account/profile"],
                  ["Wishlist", "/account/wishlist"],
                ].map(([label, to]) => (
                  <NavLink key={to} to={to} className={sidebarLinkClass}>
                    {label}
                  </NavLink>
                ))}
              </>
            ) : (
              <>
                <NavLink to="/account/profile" className={sidebarLinkClass}>
                  Profile
                </NavLink>
                <NavLink to="/account/wishlist" className={sidebarLinkClass}>
                  Wishlist
                </NavLink>
                <NavLink to="/account/bookings" className={sidebarLinkClass}>
                  Bookings
                </NavLink>
              </>
            )}
            {hasAdminAccess ? (
              <Link
                to="/admin"
                className="focus-ring mt-6 block rounded-xl bg-[var(--color-navy)] px-3 py-2 text-sm font-semibold !text-white hover:bg-[var(--color-navy)]/90"
              >
                Admin access
              </Link>
            ) : null}
            {hasAdminAccess ? (
              <div className="mt-4 border-t border-[var(--color-border)] pt-5">
                <p className="px-3 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-amber)]">
                  Admin control
                </p>
                <div className="mt-2 space-y-1">
                  {adminLinks.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      className="focus-ring block rounded-xl px-3 py-2 text-sm font-semibold text-[var(--color-navy)] hover:bg-white"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </nav>
        </aside>
        <div className="min-w-0 rounded-[24px] border border-[var(--color-border)] bg-white p-4 shadow-[0_18px_55px_rgba(27,46,75,0.08)] sm:p-6">
          <h1 className="font-display text-4xl text-[var(--color-navy)]">{title}</h1>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </section>
  );
}
