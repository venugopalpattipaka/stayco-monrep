import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { useAuth } from "@/features/auth/AuthProvider";
import { hasStaffPermission, isStaffRole, type StaffPermission } from "@/lib/roles";
import { lazy, Suspense, type ReactNode } from "react";

const AdminLayout = lazy(() =>
  import("@/layouts/AdminLayout").then((module) => ({ default: module.AdminLayout })),
);

export function AdminRoute({
  children,
  permission,
}: {
  children: ReactNode;
  permission?: StaffPermission;
}) {
  const { roles, permissions } = useAuth();
  const allowed = permission
    ? hasStaffPermission(roles, permission, permissions)
    : roles.some(isStaffRole);
  return (
    <ProtectedRoute>
      {allowed ? (
        <Suspense fallback={<div className="min-h-screen bg-slate-50" aria-label="Loading admin workspace" />}>
          <AdminLayout>{children}</AdminLayout>
        </Suspense>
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
        </section>
      )}
    </ProtectedRoute>
  );
}
