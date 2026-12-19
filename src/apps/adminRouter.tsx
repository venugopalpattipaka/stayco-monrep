import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { createBrowserRouter, Navigate, Outlet } from "react-router-dom";
import { PortalLoginGate } from "@/apps/PortalLoginGate";
import { AuthCallbackPage } from "@/pages/AuthCallbackPage";
import { useMobileAppIntegration } from "@/platform/useMobileAppIntegration";

const lazyNamed = <T extends Record<string, unknown>, K extends keyof T>(
  loader: () => Promise<T>,
  key: K,
): LazyExoticComponent<ComponentType<any>> =>
  lazy(() => loader().then((module) => ({ default: module[key] as ComponentType<any> })));

const AdminRoute = lazyNamed(() => import("@/features/auth/AdminRoute"), "AdminRoute");
const LogoutPage = lazyNamed(() => import("@/pages/LogoutPage"), "LogoutPage");
const NotFoundPage = lazyNamed(() => import("@/pages/NotFoundPage"), "NotFoundPage");
const RouteErrorPage = lazyNamed(() => import("@/pages/RouteErrorPage"), "RouteErrorPage");
const AdminDashboardPage = lazyNamed(
  () => import("@/pages/AdminDashboardPage"),
  "AdminDashboardPage",
);
const AdminPage = lazyNamed(() => import("@/pages/AdminPage"), "AdminPage");
const AdminPropertyDetailPage = lazyNamed(
  () => import("@/pages/AdminPropertyDetailPage"),
  "AdminPropertyDetailPage",
);
const OwnerPropertyEditorPage = lazyNamed(
  () => import("@/pages/OwnerPropertyEditorPage"),
  "OwnerPropertyEditorPage",
);
const AdminOwnerDetailPage = lazyNamed(
  () => import("@/pages/AdminOwnerDetailPage"),
  "AdminOwnerDetailPage",
);
const AdminGuestDetailPage = lazyNamed(
  () => import("@/pages/AdminGuestDetailPage"),
  "AdminGuestDetailPage",
);
const AdminStaffProfilePage = lazyNamed(
  () => import("@/pages/AdminStaffProfilePage"),
  "AdminStaffProfilePage",
);
const RoleManagementPage = lazyNamed(
  () => import("@/pages/RoleManagementPage"),
  "RoleManagementPage",
);
const AdminUnavailablePage = lazyNamed(
  () => import("@/pages/AdminUnavailablePage"),
  "AdminUnavailablePage",
);
const AdminMailTemplatesPage = lazy(() => import("@/pages/AdminMailTemplatesPage"));
const AdminStayTypesPage = lazy(() => import("@/pages/AdminStayTypesPage"));
const AdminServiceCitiesPage = lazyNamed(
  () => import("@/pages/AdminServiceCitiesPage"),
  "AdminServiceCitiesPage",
);
const AdminSubscriptionsPage = lazyNamed(
  () => import("@/pages/AdminSubscriptionsPage"),
  "AdminSubscriptionsPage",
);
const AdminTrialsPage = lazyNamed(() => import("@/pages/AdminTrialsPage"), "AdminTrialsPage");
const CouponManagementPage = lazy(() => import("@/pages/CouponManagementPage"));
const AdminBookingsPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminBookingsPage",
);
const AdminBookingDetailPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminBookingDetailPage",
);
const AdminPaymentsPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminPaymentsPage",
);
const AdminRefundsPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminRefundsPage",
);
const AdminPayoutsPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminPayoutsPage",
);
const AdminReconciliationPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminReconciliationPage",
);
const AdminSupportPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminSupportPage",
);
const AdminSupportDetailPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminSupportDetailPage",
);
const AdminReportsPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminReportsPage",
);
const AdminAuditPage = lazyNamed(() => import("@/pages/AdminOperationsPages"), "AdminAuditPage");
const AdminSystemHealthPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminSystemHealthPage",
);

function AdminRootShell() {
  useMobileAppIntegration();
  return (
    <div className="h-app-shell overflow-hidden bg-slate-50 text-[var(--color-charcoal)]">
      <Outlet />
    </div>
  );
}

export const adminRoutes = [
  {
    path: "/",
    element: <AdminRootShell />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        index: true,
        element: (
          <AdminRoute requiredApp="admin">
            <AdminDashboardPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin",
        element: (
          <AdminRoute requiredApp="admin">
            <AdminDashboardPage />
          </AdminRoute>
        ),
      },
      { path: "admin/dashboard", element: <Navigate to="/admin" replace /> },
      { path: "admin/setup", element: <Navigate to="/admin" replace /> },
      {
        path: "admin/properties",
        element: (
          <AdminRoute requiredApp="admin" permission="properties.read">
            <AdminPage title="Property review" />
          </AdminRoute>
        ),
      },
      {
        path: "admin/properties/:id",
        element: (
          <AdminRoute requiredApp="admin" permission="properties.read">
            <AdminPropertyDetailPage source="property" />
          </AdminRoute>
        ),
      },
      {
        path: "admin/properties/:id/edit",
        element: (
          <AdminRoute requiredApp="admin" permission="properties.review">
            <OwnerPropertyEditorPage adminMode />
          </AdminRoute>
        ),
      },
      {
        path: "admin/bookings",
        element: (
          <AdminRoute requiredApp="admin" permission="bookings.read">
            <AdminBookingsPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/bookings/:id",
        element: (
          <AdminRoute requiredApp="admin" permission="bookings.read">
            <AdminBookingDetailPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/payments",
        element: (
          <AdminRoute requiredApp="admin" permission="payments.read">
            <AdminPaymentsPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/refunds",
        element: (
          <AdminRoute requiredApp="admin" permission="refunds.initiate">
            <AdminRefundsPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/staff",
        element: (
          <AdminRoute requiredApp="admin" permission="staff.manage">
            <AdminPage title="Staff" collectionName="users" directory="staff" />
          </AdminRoute>
        ),
      },
      {
        path: "admin/profile",
        element: (
          <AdminRoute requiredApp="admin">
            <AdminStaffProfilePage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/staff/:id",
        element: (
          <AdminRoute requiredApp="admin" permission="staff.manage">
            <AdminStaffProfilePage />
          </AdminRoute>
        ),
      },
      { path: "admin/users", element: <Navigate to="/admin/staff" replace /> },
      { path: "admin/users/:id", element: <Navigate to="/admin/staff" replace /> },
      {
        path: "admin/roles",
        element: (
          <AdminRoute requiredApp="admin" permission="roles.manage">
            <RoleManagementPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/hosts",
        element: (
          <AdminRoute requiredApp="admin" permission="owners.read">
            <AdminPage title="Hosts" collectionName="users" directory="hosts" />
          </AdminRoute>
        ),
      },
      { path: "admin/owners", element: <Navigate to="/admin/hosts" replace /> },
      {
        path: "admin/property-submissions",
        element: (
          <AdminRoute requiredApp="admin" permission="owners.read">
            <AdminPage
              title="Property submissions"
              collectionName="ownerApplications"
              reviewQueueOnly
            />
          </AdminRoute>
        ),
      },
      {
        path: "admin/property-submissions/:id",
        element: (
          <AdminRoute requiredApp="admin" permission="owners.read">
            <AdminPropertyDetailPage source="submission" />
          </AdminRoute>
        ),
      },
      {
        path: "admin/owners/:id",
        element: (
          <AdminRoute requiredApp="admin" permission="owners.read">
            <AdminOwnerDetailPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/guests",
        element: (
          <AdminRoute requiredApp="admin" permission="guests.read">
            <AdminPage title="Guests" collectionName="users" directory="guests" />
          </AdminRoute>
        ),
      },
      {
        path: "admin/guests/:id",
        element: (
          <AdminRoute requiredApp="admin" permission="guests.read">
            <AdminGuestDetailPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/payouts",
        element: (
          <AdminRoute requiredApp="admin" permission="payouts.manage">
            <AdminPayoutsPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/reconciliation",
        element: (
          <AdminRoute requiredApp="admin" permission="payments.read">
            <AdminReconciliationPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/subscriptions",
        element: (
          <AdminRoute requiredApp="admin" permission="payments.read">
            <AdminSubscriptionsPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/trials",
        element: (
          <AdminRoute requiredApp="admin" permission="owners.read">
            <AdminTrialsPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/support",
        element: (
          <AdminRoute requiredApp="admin" permission="support.manage">
            <AdminSupportPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/support/:id",
        element: (
          <AdminRoute requiredApp="admin" permission="support.manage">
            <AdminSupportDetailPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/content",
        element: (
          <AdminRoute requiredApp="admin" permission="content.manage">
            <AdminUnavailablePage
              title="Content management"
              detail="Revisioned content publishing is not configured yet."
            />
          </AdminRoute>
        ),
      },
      {
        path: "admin/reports",
        element: (
          <AdminRoute requiredApp="admin" permission="reports.export">
            <AdminReportsPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/mail-templates",
        element: (
          <AdminRoute requiredApp="admin" permission="properties.review">
            <AdminMailTemplatesPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/coupons",
        element: (
          <AdminRoute requiredApp="admin" permission="settings.manage">
            <CouponManagementPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/stay-types",
        element: (
          <AdminRoute requiredApp="admin" permission="settings.manage">
            <AdminStayTypesPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/settings",
        element: (
          <AdminRoute requiredApp="admin" permission="settings.manage">
            <AdminPage title="Operations settings" collectionName="settings" />
          </AdminRoute>
        ),
      },
      {
        path: "admin/service-cities",
        element: (
          <AdminRoute requiredApp="admin" permission="settings.manage">
            <AdminServiceCitiesPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/audit-logs",
        element: (
          <AdminRoute requiredApp="admin" permission="audit.read">
            <AdminAuditPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/system-health",
        element: (
          <AdminRoute requiredApp="admin" permission="system.emergency_control">
            <AdminSystemHealthPage />
          </AdminRoute>
        ),
      },
      { path: "login", element: <PortalLoginGate app="admin" /> },
      { path: "auth/callback", element: <AuthCallbackPage /> },
      { path: "logout", element: <LogoutPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export function createAdminRouter() {
  return createBrowserRouter(adminRoutes);
}
