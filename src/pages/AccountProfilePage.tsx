import { FormField } from "@/components/FormField";
import { PhoneOtpVerifier, isPhoneVerified, markPhoneVerified } from "@/components/PhoneOtpVerifier";
import { OwnerShell } from "@/layouts/OwnerShell";
import { MobileAppShell } from "@/mobile/MobileAppShell";
import { isNativePlatform } from "@/platform";
import { useAuth } from "@/features/auth/AuthProvider";
import { useHostWorkspace } from "@/features/auth/useHostWorkspace";
import { adminNavigation } from "@/lib/adminNavigation";
import { hasStaffPermission, isStaffRole } from "@/lib/roles";
import {
  getProfileDetails,
  readableAuthError,
  refreshEmailVerificationStatus,
  requestEmailChangeVerification,
  saveProfile,
  sendVerification,
} from "@/services/authService";
import { profileSchema } from "@/services/validation";
import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate, useSearchParams } from "react-router-dom";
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
  const { user, profileComplete, profileData, verifiedPhones, refreshProfileCompletion, roles } =
    useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const onboarding = params.get("onboarding") === "1";
  const returnTo = params.get("redirect")?.startsWith("/") ? params.get("redirect")! : "/search";
  const initialDisplayName = profileData?.displayName ?? user?.displayName ?? "";
  const [name, setName] = useState(initialDisplayName === "Guest" ? "" : initialDisplayName);
  const [guestRecordId, setGuestRecordId] = useState(profileData?.guestRecordId ?? "");
  const [hostRecordId, setHostRecordId] = useState(
    profileData?.hostRecordId ?? profileData?.ownerRecordId ?? "",
  );
  const [staffRecordId, setStaffRecordId] = useState(profileData?.staffRecordId ?? "");
  const [dateOfBirth, setDateOfBirth] = useState(profileData?.dateOfBirth ?? "");
  const [mobileNumber, setMobileNumber] = useState(
    profileData?.mobileNumber || user?.phoneNumber || "",
  );
  const [alternateMobileNumber, setAlternateMobileNumber] = useState(
    profileData?.alternateMobileNumber ?? "",
  );
  const [preferredContactMethod, setPreferredContactMethod] = useState<
    "email" | "mobile" | "alternative_mobile"
  >(profileData?.preferredContactMethod ?? "email");
  const [interests, setInterests] = useState<string[]>(profileData?.interests ?? []);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [emailVerifiedState, setEmailVerifiedState] = useState(
    Boolean(user?.email && user?.emailVerified),
  );
  const [displayedEmail, setDisplayedEmail] = useState(user?.email ?? "");
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState("");
  const [verificationError, setVerificationError] = useState("");
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [editingEmail, setEditingEmail] = useState(false);
  const [nextEmailInput, setNextEmailInput] = useState("");
  const hydratedProfileRef = useRef(false);

  useEffect(() => {
    setDisplayedEmail(user?.email ?? "");
    setEmailVerifiedState(Boolean(user?.email && user?.emailVerified));
  }, [user?.email, user?.emailVerified]);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldownSec]);

  useEffect(() => {
    if (!profileData || hydratedProfileRef.current) return;
    hydratedProfileRef.current = true;
    setGuestRecordId(profileData.guestRecordId ?? "");
    setHostRecordId(profileData.hostRecordId ?? profileData.ownerRecordId ?? "");
    setStaffRecordId(profileData.staffRecordId ?? "");
    const displayName = profileData.displayName ?? user?.displayName ?? "";
    if (displayName && displayName !== "Guest") setName((prev) => prev || displayName);
    if (profileData.dateOfBirth) setDateOfBirth((prev) => prev || profileData.dateOfBirth!);
    if (profileData.mobileNumber || user?.phoneNumber) {
      setMobileNumber((prev) => prev || profileData.mobileNumber || user?.phoneNumber || "");
    }
    if (profileData.alternateMobileNumber) {
      setAlternateMobileNumber((prev) => prev || profileData.alternateMobileNumber!);
    }
    if (profileData.preferredContactMethod) {
      setPreferredContactMethod(profileData.preferredContactMethod);
    }
    if (profileData.interests?.length) {
      setInterests((prev) => (prev.length ? prev : profileData.interests!));
    }
  }, [profileData, user?.displayName, user?.phoneNumber]);

  useEffect(() => {
    if (!user) return;
    const isHostRole = roles.includes("owner");
    if (profileData && (!isHostRole || hostRecordId)) return;
    void getProfileDetails()
      .then((profile) => {
        setGuestRecordId(profile.guestRecordId ?? "");
        setHostRecordId(profile.hostRecordId ?? profile.ownerRecordId ?? "");
        setStaffRecordId(profile.staffRecordId ?? "");
        if (!profileData) {
          const displayName = profile.displayName ?? user.displayName ?? "";
          setName(displayName === "Guest" ? "" : displayName);
          setDateOfBirth(profile.dateOfBirth ?? "");
          setMobileNumber(profile.mobileNumber ?? user.phoneNumber ?? "");
          setAlternateMobileNumber(profile.alternateMobileNumber ?? "");
          setPreferredContactMethod(profile.preferredContactMethod ?? "email");
          setInterests(profile.interests ?? []);
        }
      })
      .catch(() => undefined);
  }, [profileData, user, roles, hostRecordId]);
  if (!user) return null;
  return (
    <AccountShell title="Profile">
      {onboarding && !profileComplete ? (
        <div
          role="status"
          className="mb-5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs sm:text-sm text-amber-950"
        >
          Complete your name and required mobile number below to proceed with bookings, check-in
          codes, and stay updates.
        </div>
      ) : null}
      {(() => {
        const isStaff = roles.some(isStaffRole);
        const isHost = roles.includes("owner");
        const badges: Array<{ label: string; value: string }> = [];
        if (isStaff && staffRecordId) {
          badges.push({ label: "Staff ID", value: staffRecordId });
        }
        if (isHost && hostRecordId) {
          badges.push({ label: "Host ID", value: hostRecordId });
        }
        if (!isStaff && !isHost && guestRecordId) {
          badges.push({ label: "Guest ID", value: guestRecordId });
        } else if (isHost && !hostRecordId && guestRecordId) {
          badges.push({ label: "Guest ID", value: guestRecordId });
        }
        if (!badges.length) return null;
        return (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {badges.map((badge) => (
              <p
                key={badge.label}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-[var(--color-navy)]"
              >
                <span>{badge.label}:</span>
                <span className="font-mono">{badge.value}</span>
              </p>
            ))}
          </div>
        );
      })()}
      {!profileComplete ? <ProfileWelcome userId={user.uid} /> : null}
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
          if (!isPhoneVerified(result.data.mobileNumber, user?.phoneNumber, verifiedPhones)) {
            const msg = "Please verify your mobile number with OTP before saving.";
            setError(msg);
            toast.error(msg);
            return;
          }
          void saveProfile(result.data)
            .then(async () => {
              markPhoneVerified(result.data.mobileNumber, { skipFirestoreSync: true });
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
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="profile-email"
                    value={displayedEmail}
                    disabled
                    placeholder="No email linked"
                    className="min-w-0 flex-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-sm text-[var(--color-muted-text)]"
                  />
                  {displayedEmail ? (
                    <span
                      data-testid="email-verification-badge"
                      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                        emailVerifiedState
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {emailVerifiedState ? "Verified" : "Not verified"}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {displayedEmail && !emailVerifiedState ? (
                    <>
                      <button
                        type="button"
                        disabled={verificationBusy || resendCooldownSec > 0}
                        onClick={async () => {
                          setVerificationBusy(true);
                          setVerificationError("");
                          setVerificationNotice("");
                          try {
                            await sendVerification();
                            setResendCooldownSec(60);
                            const msg =
                              "Verification email sent. Open the link in your inbox, then click Refresh status.";
                            setVerificationNotice(msg);
                            toast.success("Verification email sent!");
                          } catch (reason) {
                            const msg = readableAuthError(reason);
                            setVerificationError(msg);
                            toast.error(msg);
                          } finally {
                            setVerificationBusy(false);
                          }
                        }}
                        className="rounded-lg bg-[#1b2e4b] px-3 py-1.5 font-semibold text-white transition hover:bg-[#243d64] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {resendCooldownSec > 0
                          ? `Resend in ${resendCooldownSec}s`
                          : verificationNotice
                            ? "Resend verification email"
                            : "Verify email"}
                      </button>
                      <button
                        type="button"
                        disabled={verificationBusy}
                        onClick={async () => {
                          setVerificationBusy(true);
                          setVerificationError("");
                          try {
                            const synced = await refreshEmailVerificationStatus();
                            setDisplayedEmail(synced.email);
                            setEmailVerifiedState(synced.emailVerified);
                            await refreshProfileCompletion();
                            if (synced.emailVerified) {
                              setVerificationNotice("Your email address is now verified.");
                              toast.success("Email verified!");
                            } else {
                              setVerificationNotice(
                                "Email is not verified yet. Open the verification link in your inbox and try again.",
                              );
                            }
                          } catch (reason) {
                            const msg = readableAuthError(reason);
                            setVerificationError(msg);
                            toast.error(msg);
                          } finally {
                            setVerificationBusy(false);
                          }
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        Refresh status
                      </button>
                    </>
                  ) : null}

                  <button
                    type="button"
                    disabled={verificationBusy}
                    onClick={() => {
                      setEditingEmail((open) => !open);
                      setNextEmailInput("");
                      setVerificationError("");
                    }}
                    className="font-semibold text-[#1b2e4b] underline underline-offset-2 hover:text-[#243d64]"
                  >
                    {editingEmail ? "Cancel email change" : displayedEmail ? "Change email" : "Add & verify email"}
                  </button>
                </div>

                {editingEmail ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
                    <label htmlFor="profile-new-email" className="block text-xs font-semibold text-slate-700">
                      New email address
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <input
                        id="profile-new-email"
                        type="email"
                        value={nextEmailInput}
                        onChange={(event) => setNextEmailInput(event.target.value)}
                        placeholder="you@example.com"
                        className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#1b2e4b]"
                      />
                      <button
                        type="button"
                        disabled={verificationBusy || !nextEmailInput.trim() || resendCooldownSec > 0}
                        onClick={async () => {
                          setVerificationBusy(true);
                          setVerificationError("");
                          setVerificationNotice("");
                          try {
                            await requestEmailChangeVerification(nextEmailInput);
                            setResendCooldownSec(60);
                            setEditingEmail(false);
                            setEmailVerifiedState(false);
                            setVerificationNotice(
                              `Verification link sent to ${nextEmailInput.trim()}. Your email will update once you confirm the link.`,
                            );
                            toast.success("Verification link sent to your new email!");
                          } catch (reason) {
                            const msg = readableAuthError(reason);
                            setVerificationError(msg);
                            toast.error(msg);
                          } finally {
                            setVerificationBusy(false);
                          }
                        }}
                        className="rounded-lg bg-[#1b2e4b] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        Send verification link
                      </button>
                    </div>
                  </div>
                ) : null}

                {verificationNotice ? (
                  <p role="status" className="text-xs font-medium text-emerald-700">
                    {verificationNotice}
                  </p>
                ) : null}
                {verificationError ? (
                  <p role="alert" className="text-xs font-medium text-rose-700">
                    {verificationError}
                  </p>
                ) : null}
              </div>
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
              <PhoneOtpVerifier
                phone={mobileNumber}
                authPhone={user?.phoneNumber}
                verifiedPhones={verifiedPhones}
                onVerified={() => setError("")}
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
    </AccountShell>
  );
}

function ProfileWelcome({ userId }: { userId: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const storageKey = `stayco:profile-welcome:${userId}`;
  useEffect(() => {
    try {
      // Clear any legacy localStorage dismissal from older builds so logout/login resets properly.
      localStorage.removeItem(storageKey);
      if (sessionStorage.getItem(storageKey)) return;
    } catch {
      /* The prompt still works when browser storage is unavailable. */
    }
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [storageKey]);
  const dismiss = () => {
    try {
      sessionStorage.setItem(storageKey, "seen");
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
        Complete your profile with your name and verified mobile number before you continue.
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
