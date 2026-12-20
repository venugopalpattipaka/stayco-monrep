import { useAuth } from "@/features/auth/AuthProvider";
import { useHostWorkspace } from "@/features/auth/useHostWorkspace";
import { getConfiguredAppOrigins, getCurrentAppKey, isPinnedAppBuild } from "@/lib/domainConfig";
import { isStaffRole } from "@/lib/roles";
import { isNativePlatform, openExternalUrl } from "@/platform";
import { navigateToApplication, signOutAcrossApplications } from "@/services/sessionService";
import {
  Building2,
  Calendar,
  CalendarCheck2,
  ChevronRight,
  Coins,
  FileCheck2,
  Heart,
  HelpCircle,
  LayoutDashboard,
  LogIn,
  LogOut,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

type MobileAccountSheetProps = {
  open: boolean;
  onClose: () => void;
};

export function MobileAccountSheet({ open, onClose }: MobileAccountSheetProps) {
  const { user, roles, authorizedApps } = useAuth();
  const hasHostWorkspace = useHostWorkspace();
  const isHost = roles.includes("owner") && !roles.some(isStaffRole);
  const isSupervisor = roles.includes("supervisor") && !isHost && !roles.some(isStaffRole);
  const hasAdminAccess = (authorizedApps ?? []).includes("admin");
  const hasSupportAccess = (authorizedApps ?? []).includes("support");
  const showHostWorkspace = hasHostWorkspace && !hasAdminAccess && !hasSupportAccess;
  const currentApp = getCurrentAppKey();
  const isPinnedNativeApp = isPinnedAppBuild();
  const isIsolatedGuestApp = currentApp === "guest" && isPinnedNativeApp && isNativePlatform();
  const navigate = useNavigate();

  const openPortalApp = (targetApp: "host" | "admin" | "support", fallbackPath: string) => {
    onClose();
    if (isNativePlatform() && isPinnedNativeApp) {
      if (targetApp === currentApp) {
        navigate(fallbackPath);
        return;
      }
      const targetUrl = `${getConfiguredAppOrigins()[targetApp]}${fallbackPath}`;
      void openExternalUrl(targetUrl);
      return;
    }
    void navigateToApplication(targetApp, fallbackPath, navigate);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const go = (to: string) => {
    onClose();
    navigate(to);
  };

  const displayName =
    user?.displayName?.trim() || user?.email?.split("@")[0] || user?.phoneNumber || "StayCo Guest";
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Account and navigation menu"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-[#fffdf9] px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] shadow-2xl">
        <div className="mx-auto mb-3 h-1.5 w-11 rounded-full bg-slate-300" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--color-navy)] text-lg font-bold text-white shadow-xs">
              {user ? initial : <User className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-[var(--color-navy)]">
                {user ? displayName : "Welcome to StayCo"}
              </p>
              <p className="truncate text-xs text-slate-500">
                {user
                  ? user.email || user.phoneNumber || "Signed in"
                  : "Sign in to manage bookings & wishlists"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="focus-ring grid h-9 w-9 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!user ? (
          <button
            type="button"
            onClick={() => go("/login")}
            className="mb-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--color-navy)] py-3.5 text-sm font-bold text-white shadow-sm active:scale-[0.99]"
          >
            <LogIn className="h-4 w-4" />
            <span>Sign in / Create account</span>
          </button>
        ) : (
          <div className="mb-5 grid grid-cols-3 gap-2">
            <MenuQuickTile icon={User} label="Profile" onClick={() => go("/account/profile")} />
            <MenuQuickTile
              icon={CalendarCheck2}
              label="My Trips"
              onClick={() => go("/account/bookings")}
            />
            <MenuQuickTile icon={Heart} label="Wishlist" onClick={() => go("/account/wishlist")} />
          </div>
        )}

        {/* Host / Supervisor / Admin shortcuts */}
        {isHost || showHostWorkspace ? (
          isIsolatedGuestApp ? (
            <div className="mb-4 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs">
              <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--color-amber)]">
                Host & Operations
              </p>
              <SheetRow
                icon={LayoutDashboard}
                label="Open StayCo Host Portal"
                onClick={() => openPortalApp("host", "/host/dashboard")}
              />
            </div>
          ) : (
            <div className="mb-4 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs">
              <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--color-amber)]">
                Host & Operations
              </p>
              <div className="space-y-1">
                <SheetRow
                  icon={LayoutDashboard}
                  label="Host Dashboard"
                  onClick={() => openPortalApp("host", "/host/dashboard")}
                />
                <SheetRow
                  icon={Calendar}
                  label="Calendar & Block Dates"
                  onClick={() => openPortalApp("host", "/host/calendar")}
                />
                <SheetRow
                  icon={Building2}
                  label="My Properties"
                  onClick={() => openPortalApp("host", "/host/properties")}
                />
                {isHost ? (
                  <>
                    <SheetRow
                      icon={Coins}
                      label="Earnings & Payouts"
                      onClick={() => openPortalApp("host", "/host/earnings")}
                    />
                    <SheetRow
                      icon={FileCheck2}
                      label="Approval Requests"
                      onClick={() => openPortalApp("host", "/host/approvals")}
                    />
                  </>
                ) : null}
              </div>
            </div>
          )
        ) : hasAdminAccess || hasSupportAccess ? (
          <div className="mb-4 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs space-y-1">
            <p className="px-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-amber)]">
              Staff Portals
            </p>
            {hasAdminAccess ? (
              <SheetRow
                icon={ShieldCheck}
                label="Admin Console"
                onClick={() => openPortalApp("admin", "/admin")}
              />
            ) : null}
            {hasSupportAccess ? (
              <SheetRow
                icon={HelpCircle}
                label="Support Desk"
                onClick={() =>
                  openPortalApp("support", isPinnedNativeApp ? "/tickets" : "/admin/support")
                }
              />
            ) : null}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => go("/host/onboarding")}
            className="mb-4 flex w-full items-center justify-between rounded-2xl border border-amber-200 bg-amber-50/75 px-4 py-3.5 text-left transition active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--color-navy)] text-[#ffd18a]">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[var(--color-navy)]">
                  List your Farmhouse or Villa
                </p>
                <p className="text-xs text-slate-600">60-Day Free Trial · Manage stays cleanly</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-500" />
          </button>
        )}

        {/* Quick Supervisor Check-in shortcut if user actually has supervisor role */}
        {user && isSupervisor ? (
          <div className="mb-4 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-xs">
            <SheetRow
              icon={ShieldCheck}
              label="Supervisor Operations Portal"
              onClick={() => openPortalApp("host", "/host/dashboard")}
            />
          </div>
        ) : null}

        {/* Support & Info */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-2 shadow-xs">
          <SheetRow icon={HelpCircle} label="Help & FAQs" onClick={() => go("/help")} />
          <SheetRow
            icon={PhoneCall}
            label="Contact StayCo Support"
            onClick={() => go("/contact")}
          />
          <SheetRow
            icon={FileCheck2}
            label="Terms & Conditions"
            onClick={() => go("/terms-and-conditions")}
          />
          <SheetRow
            icon={ShieldCheck}
            label="Privacy Policy"
            onClick={() => go("/privacy-policies")}
          />
          <SheetRow
            icon={CalendarCheck2}
            label="Cancellation Policy"
            onClick={() => go("/cancellation-policy")}
          />
          {user ? (
            <SheetRow
              icon={User}
              label="Account Deletion Request"
              onClick={() => go("/contact?topic=account-deletion")}
            />
          ) : null}
        </div>

        {user ? (
          <button
            type="button"
            onClick={() => {
              onClose();
              void signOutAcrossApplications((to) => navigate(to));
            }}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50/80 py-3 text-sm font-bold text-red-700 active:scale-[0.99]"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

function MenuQuickTile({
  icon: Icon,
  label,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white py-3 text-xs font-semibold text-[var(--color-navy)] shadow-xs active:scale-95"
    >
      <Icon className="h-4 w-4 text-[var(--color-amber)]" />
      <span>{label}</span>
    </button>
  );
}

function SheetRow({
  icon: Icon,
  label,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-[var(--color-navy)] transition hover:bg-slate-50 active:bg-slate-100"
    >
      <span className="flex items-center gap-2.5">
        <Icon className="h-4 w-4 text-slate-500" />
        <span>{label}</span>
      </span>
      <ChevronRight className="h-4 w-4 text-slate-400" />
    </button>
  );
}

export default MobileAccountSheet;
