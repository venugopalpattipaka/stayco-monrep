import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { useAuth } from "@/features/auth/AuthProvider";
import { APP_LABELS, type AppKey } from "@/lib/domainConfig";
import { hasStaffPermission, isStaffRole, type StaffPermission } from "@/lib/roles";
import { AdminLayout } from "@/layouts/AdminLayout";
import { navigateToApplication } from "@/services/sessionService";
import { useNavigate } from "react-router-dom";
import type { ReactNode } from "react";

export function AdminRoute({
  children,
  permission,
  requiredApp,
}: {
  children: ReactNode;
  permission?: StaffPermission;
  requiredApp?: AppKey;
}) {
  const { roles, permissions, authorizedApps } = useAuth();
  const navigate = useNavigate();
  const appTarget = requiredApp ?? (permission === "support.manage" ? "support" : "admin");
  const hasAppAccess = !authorizedApps || authorizedApps.includes(appTarget);
  const allowed =
    hasAppAccess &&
    (permission ? hasStaffPermission(roles, permission, permissions) : roles.some(isStaffRole));

  return (
    <ProtectedRoute requiredApp={appTarget}>
      {allowed ? (
        <AdminLayout>{children}</AdminLayout>
      ) : (
        <section className="mx-auto max-w-2xl px-4 py-16 text-center">
          <h1 className="font-display text-4xl text-[var(--color-navy)]">Staff access required</h1>
          <p className="mt-4 text-sm text-[var(--color-muted-text)]">
            Your server-issued role does not include this workspace.
          </p>
          <p className="mt-5 text-xs leading-5 text-[var(--color-muted-text)]">
            A Super Admin must assign staff access from the Roles and permissions workspace. Signing
            in does not grant administrative access.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {(authorizedApps ?? ["guest"]).map((app) => (
              <button
                key={app}
                type="button"
                onClick={() =>
                  void navigateToApplication(
                    app,
                    app === "support" ? "/admin/support" : app === "host" ? "/host/dashboard" : "/",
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
