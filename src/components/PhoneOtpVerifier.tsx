import { CheckCircle2, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";

export const DEMO_PHONE_OTP = "123456";
const VERIFIED_PHONES_STORAGE_KEY = "stayco_verified_phones";

export function normalizeIndianMobile(value: string | null | undefined): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  const tenDigits = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(tenDigits) ? tenDigits : null;
}

function readStoredVerifiedPhones(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw =
      window.localStorage.getItem(VERIFIED_PHONES_STORAGE_KEY) ??
      window.sessionStorage.getItem(VERIFIED_PHONES_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export function markPhoneVerified(phone: string): void {
  const normalized = normalizeIndianMobile(phone);
  if (!normalized || typeof window === "undefined") return;
  try {
    const existing = readStoredVerifiedPhones();
    if (!existing.includes(normalized)) {
      const next = [...existing.slice(-9), normalized];
      const serialized = JSON.stringify(next);
      window.localStorage.setItem(VERIFIED_PHONES_STORAGE_KEY, serialized);
      window.sessionStorage.setItem(VERIFIED_PHONES_STORAGE_KEY, serialized);
    }
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export function isPhoneVerified(phone: string, authPhone?: string | null): boolean {
  const normalized = normalizeIndianMobile(phone);
  if (!normalized) return false;
  const authNormalized = normalizeIndianMobile(authPhone);
  if (authNormalized && authNormalized === normalized) return true;
  return readStoredVerifiedPhones().includes(normalized);
}

export function PhoneOtpVerifier({
  phone,
  authPhone,
  onVerified,
}: {
  phone: string;
  authPhone?: string | null;
  onVerified?: (normalizedPhone: string) => void;
}) {
  const normalized = normalizeIndianMobile(phone);
  const alreadyVerified = isPhoneVerified(phone, authPhone);
  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [otpError, setOtpError] = useState("");
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [, setVerificationVersion] = useState(0);

  useEffect(() => {
    setOtpSent(false);
    setOtpInput("");
    setOtpError("");
    setCooldownSeconds(0);
  }, [normalized]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setTimeout(() => setCooldownSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSeconds]);

  if (!normalized) {
    return (
      <p className="mt-1.5 text-[11px] text-slate-500">
        Enter a valid 10-digit mobile number to verify with OTP.
      </p>
    );
  }

  if (alreadyVerified) {
    return (
      <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
        <span>Mobile number verified</span>
      </p>
    );
  }

  const handleSendOtp = () => {
    setOtpSent(true);
    setOtpInput("");
    setOtpError("");
    setCooldownSeconds(30);
  };

  const handleVerifyOtp = () => {
    if (otpInput.trim() !== DEMO_PHONE_OTP) {
      setOtpError(`Invalid OTP. Use demo code ${DEMO_PHONE_OTP} to verify.`);
      return;
    }
    markPhoneVerified(normalized);
    setOtpSent(false);
    setOtpInput("");
    setOtpError("");
    setVerificationVersion((v) => v + 1);
    onVerified?.(normalized);
  };

  return (
    <div className="mt-2 rounded-xl border border-amber-200/80 bg-amber-50/60 p-2.5 text-xs">
      {!otpSent ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-amber-900">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
            <span>OTP verification required for +91 {normalized}</span>
          </span>
          <button
            type="button"
            onClick={handleSendOtp}
            className="rounded-lg bg-[#1b2e4b] px-3 py-1.5 text-[11px] font-bold text-white shadow-2xs transition hover:bg-[#243d64] cursor-pointer"
          >
            Send OTP
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-amber-950">
              Demo OTP code: <strong className="font-mono">{DEMO_PHONE_OTP}</strong>
            </span>
            <button
              type="button"
              disabled={cooldownSeconds > 0}
              onClick={handleSendOtp}
              className="text-[11px] font-semibold text-[#1b2e4b] underline disabled:opacity-50 cursor-pointer"
            >
              {cooldownSeconds > 0 ? `Resend in ${cooldownSeconds}s` : "Resend OTP"}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpInput}
              onChange={(event) => {
                setOtpInput(event.target.value.replace(/\D/g, "").slice(0, 6));
                if (otpError) setOtpError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  handleVerifyOtp();
                }
              }}
              aria-label="Mobile verification OTP"
              placeholder="Enter 6-digit OTP"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tracking-widest text-slate-900 outline-none focus:border-[#1b2e4b]"
            />
            <button
              type="button"
              onClick={handleVerifyOtp}
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white shadow-2xs transition hover:bg-emerald-800 cursor-pointer"
            >
              Verify OTP
            </button>
          </div>
          {otpError ? (
            <p role="alert" className="text-[11px] font-semibold text-red-700">
              {otpError}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
