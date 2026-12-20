import { useEffect, useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/features/auth/AuthProvider";
import {
  getInvitationDetails,
  acceptInvitation,
} from "@/services/propertyStaffService";
import { navigateToApplication } from "@/services/sessionService";
import { toast } from "sonner";
import {
  Building2,
  CheckCircle2,
  ShieldCheck,
  UserCheck,
  AlertCircle,
  ArrowRight,
  Lock,
} from "lucide-react";

export function StaffInvitationAcceptPage() {
  const [params] = useSearchParams();
  const invitationId = params.get("id") ?? "";
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const { user, isLoading } = useAuth();

  const [invitation, setInvitation] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    if (!invitationId || !token) {
      setError("Invalid or missing invitation parameters.");
      setLoading(false);
      return;
    }

    let active = true;
    void (async () => {
      try {
        const details = await getInvitationDetails({ invitationId, token });
        if (active) setInvitation(details);
      } catch (err: any) {
        if (active) setError(err.message || "Failed to load invitation.");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [invitationId, token]);

  const handleAccept = async () => {
    if (!user) {
      toast.error("Please sign in or create an account to accept.");
      return;
    }

    setAccepting(true);
    try {
      await acceptInvitation({ invitationId, token });
      if (typeof window !== "undefined") {
        sessionStorage.setItem("stayco_has_supervisor", "true");
      }
      await user.getIdToken(true).catch(() => null);
      toast.success("Staff assignment accepted! Welcome to Property Operations.");
      await navigateToApplication("host", "/host/dashboard", (to) =>
        navigate(to, { replace: true }),
      );
    } catch (err: any) {
      toast.error(err.message || "Failed to accept staff assignment.");
    } finally {
      setAccepting(false);
    }
  };

  if (loading || isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <Building2 className="mx-auto size-8 animate-pulse text-[#1b2e4b]" />
          <p className="mt-3 text-xs font-semibold text-slate-500">Verifying invitation...</p>
        </div>
      </div>
    );
  }

  if (error || !invitation) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs">
          <AlertCircle className="mx-auto size-12 text-red-500" />
          <h2 className="mt-4 font-display text-lg font-bold text-slate-900">
            Invitation Unavailable
          </h2>
          <p className="mt-2 text-xs text-slate-500 leading-relaxed">
            {error || "This invitation link may have expired or is no longer valid."}
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex rounded-xl bg-[#1b2e4b] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#203759] transition"
          >
            Go to StayCo Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
        <div className="text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#1b2e4b] text-white">
            <ShieldCheck className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-xl font-bold text-slate-900">
            Property Supervisor Invitation
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            You have been invited to manage operations for <strong>{invitation.propertyName || "StayCo Property"}</strong>
          </p>
        </div>

        {/* Invitation Summary Card */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 text-xs">
          <div className="flex justify-between border-b border-slate-200/60 pb-2">
            <span className="text-slate-500">Invited Role:</span>
            <span className="font-bold text-slate-900">Property Supervisor</span>
          </div>
          <div className="flex justify-between border-b border-slate-200/60 pb-2">
            <span className="text-slate-500">Invitee:</span>
            <span className="font-semibold text-slate-800">{invitation.inviteeName}</span>
          </div>
          <div className="flex justify-between border-b border-slate-200/60 pb-2">
            <span className="text-slate-500">Authorized Contact:</span>
            <span className="font-mono text-slate-800">{invitation.maskedPhone}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Permissions:</span>
            <span className="font-semibold text-slate-800">
              {invitation.permissions?.length || 0} operational privileges
            </span>
          </div>
        </div>

        {/* Security / Approval Reminder */}
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
          <p className="font-bold text-amber-950">Important Responsibilities:</p>
          <p>
            As a supervisor, you can record guest arrivals and check-ins. All booking creation, modification, or cancellation requests will require owner approval before taking effect.
          </p>
        </div>

        {/* Auth State & Action */}
        {!user ? (
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-center space-y-3">
            <p className="text-xs font-semibold text-blue-900">
              Please sign in to your StayCo account to accept this invitation.
            </p>
            <Link
              to={`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b2e4b] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#203759] transition"
            >
              <Lock className="size-3.5" />
              <span>Sign In to Accept</span>
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-center">
              <p className="text-xs text-emerald-800 font-medium">
                Signed in as: <strong>{user.displayName || user.email || user.phoneNumber}</strong>
              </p>
            </div>

            <button
              type="button"
              disabled={accepting}
              onClick={handleAccept}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-md hover:bg-emerald-800 active:scale-98 disabled:opacity-60 transition cursor-pointer"
            >
              <CheckCircle2 className="size-4" />
              <span>{accepting ? "Activating Assignment..." : "Accept Staff Assignment"}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default StaffInvitationAcceptPage;
