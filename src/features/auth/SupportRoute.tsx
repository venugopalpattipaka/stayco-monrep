import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { useAuth } from "@/features/auth/AuthProvider";
import { APP_LABELS } from "@/lib/domainConfig";
import { hasStaffPermission, type StaffPermission } from "@/lib/roles";
import { SupportLayout } from "@/layouts/SupportLayout";
import { navigateToApplication } from "@/services/sessionService";
import { useNavigate } from "react-router-dom";
import type { ReactNode } from "react";

export function SupportRoute({
  children,
  permission = "support.manage",
}: {
  children: ReactNode;
  permission?: StaffPermission;
}) {
  const { roles, permissions, authorizedApps } = useAuth();
  const navigate = useNavigate();
  const allowed =
    (authorizedApps ?? []).includes("support") &&
    hasStaffPermission(roles, permission, permissions);

  return (
    <ProtectedRoute requiredApp="support">
      {allowed ? (
        <SupportLayout>{children}</SupportLayout>
      ) : (
        <section className="mx-auto max-w-2xl px-4 py-16 text-center">
          <h1 className="font-display text-4xl text-[var(--color-navy)]">
            Support access required
          </h1>
          <p className="mt-4 text-sm text-[var(--color-muted-text)]">
            Your server-issued role does not authorize access to the StayCo Support Desk.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {(authorizedApps ?? ["guest"]).map((app) => (
              <button
                key={app}
                type="button"
                onClick={() =>
                  void navigateToApplication(
                    app,
                    app === "admin" ? "/admin" : app === "host" ? "/host/dashboard" : "/",
                    (to) => navigate(to),
                  )
                }
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#1b2e4b] shadow-xs transition hover:bg-slate-50"
              >
                Open {APP_LABELS[app].name}
              </button>
            ))}
          </div>
        </section>
      )}
    </ProtectedRoute>
  );
}

export default SupportRoute;
