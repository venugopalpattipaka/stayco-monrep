import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { createBrowserRouter, Navigate, Outlet } from "react-router-dom";
import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { PortalLoginGate } from "@/apps/PortalLoginGate";
import { AuthCallbackPage } from "@/pages/AuthCallbackPage";
import { useMobileAppIntegration } from "@/platform/useMobileAppIntegration";

const lazyNamed = <T extends Record<string, unknown>, K extends keyof T>(
  loader: () => Promise<T>,
  key: K,
): LazyExoticComponent<ComponentType<any>> =>
  lazy(() => loader().then((module) => ({ default: module[key] as ComponentType<any> })));

const OwnerRoute = lazyNamed(() => import("@/features/auth/OwnerRoute"), "OwnerRoute");
const LogoutPage = lazyNamed(() => import("@/pages/LogoutPage"), "LogoutPage");
const NotFoundPage = lazyNamed(() => import("@/pages/NotFoundPage"), "NotFoundPage");
const RouteErrorPage = lazyNamed(() => import("@/pages/RouteErrorPage"), "RouteErrorPage");
const OwnerDashboardPage = lazyNamed(
  () => import("@/pages/OwnerDashboardPage"),
  "OwnerDashboardPage",
);
const OwnerOnboardingPage = lazyNamed(
  () => import("@/pages/OwnerOnboardingPage"),
  "OwnerOnboardingPage",
);
const OwnerPropertiesPage = lazyNamed(
  () => import("@/pages/OwnerPropertiesPage"),
  "OwnerPropertiesPage",
);
const OwnerPropertyEditorPage = lazyNamed(
  () => import("@/pages/OwnerPropertyEditorPage"),
  "OwnerPropertyEditorPage",
);
const OwnerCalendarPage = lazyNamed(() => import("@/pages/OwnerCalendarPage"), "OwnerCalendarPage");
const OwnerBookingsPage = lazyNamed(() => import("@/pages/OwnerBookingsPage"), "OwnerBookingsPage");
const OwnerEarningsPage = lazy(() => import("@/pages/OwnerEarningsPage"));
const HostReports = lazy(() => import("@/HostReports"));
const CouponManagementPage = lazy(() => import("@/pages/CouponManagementPage"));
const HostSubscriptionPage = lazyNamed(
  () => import("@/pages/HostSubscriptionPage"),
  "HostSubscriptionPage",
);
const PricingPage = lazyNamed(() => import("@/pages/PricingPage"), "PricingPage");
const OwnerApprovalCenterPage = lazyNamed(
  () => import("@/pages/OwnerApprovalCenterPage"),
  "OwnerApprovalCenterPage",
);
const HostStaffManagementPage = lazyNamed(
  () => import("@/pages/HostStaffManagementPage"),
  "HostStaffManagementPage",
);
const PropertyStaffPage = lazyNamed(() => import("@/pages/PropertyStaffPage"), "PropertyStaffPage");
const StaffInvitationAcceptPage = lazyNamed(
  () => import("@/pages/StaffInvitationAcceptPage"),
  "StaffInvitationAcceptPage",
);
const BookingDetailsPage = lazyNamed(
  () => import("@/pages/BookingDetailsPage"),
  "BookingDetailsPage",
);
const GuestBookingInvoice = lazy(() => import("@/GuestBookingInvoice"));

function HostRootShell() {
  useMobileAppIntegration();
  return (
    <div className="h-app-shell overflow-hidden bg-slate-50 text-[var(--color-charcoal)]">
      <Outlet />
    </div>
  );
}

export const hostRoutes = [
  {
    path: "/",
    element: <HostRootShell />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        index: true,
        element: (
          <OwnerRoute allowSupervisor>
            <OwnerDashboardPage />
          </OwnerRoute>
        ),
      },
      { path: "host", element: <Navigate to="/host/dashboard" replace /> },
      {
        path: "host/onboarding",
        element: (
          <ProtectedRoute requiredApp="host">
            <OwnerOnboardingPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "host/dashboard",
        element: (
          <OwnerRoute allowSupervisor>
            <OwnerDashboardPage />
          </OwnerRoute>
        ),
      },
      {
        path: "host/properties",
        element: (
          <OwnerRoute allowSupervisor>
            <OwnerPropertiesPage />
          </OwnerRoute>
        ),
      },
      {
        path: "host/properties/new",
        element: (
          <OwnerRoute>
            <OwnerPropertyEditorPage isNew />
          </OwnerRoute>
        ),
      },
      {
        path: "host/properties/:id/edit",
        element: (
          <OwnerRoute>
            <OwnerPropertyEditorPage />
          </OwnerRoute>
        ),
      },
      {
        path: "host/calendar",
        element: (
          <OwnerRoute allowSupervisor>
            <OwnerCalendarPage />
          </OwnerRoute>
        ),
      },
      {
        path: "host/bookings",
        element: (
          <OwnerRoute allowSupervisor>
            <OwnerBookingsPage />
          </OwnerRoute>
        ),
      },
      {
        path: "host/earnings",
        element: (
          <OwnerRoute>
            <OwnerEarningsPage />
          </OwnerRoute>
        ),
      },
      {
        path: "host/payouts",
        element: <Navigate to="/host/earnings" replace />,
      },
      {
        path: "host/reports",
        element: (
          <OwnerRoute>
            <HostReports />
          </OwnerRoute>
        ),
      },
      {
        path: "host/coupons",
        element: (
          <OwnerRoute>
            <CouponManagementPage hostMode />
          </OwnerRoute>
        ),
      },
      {
        path: "host/subscription",
        element: (
          <OwnerRoute>
            <HostSubscriptionPage />
          </OwnerRoute>
        ),
      },
      {
        path: "host/pricing",
        element: (
          <div className="h-full overflow-y-auto">
            <PricingPage />
          </div>
        ),
      },
      {
        path: "host/approvals",
        element: (
          <OwnerRoute allowSupervisor>
            <OwnerApprovalCenterPage />
          </OwnerRoute>
        ),
      },
      { path: "host/approval-center", element: <Navigate to="/host/approvals" replace /> },
      {
        path: "host/staff",
        element: (
          <OwnerRoute>
            <HostStaffManagementPage />
          </OwnerRoute>
        ),
      },
      {
        path: "host/properties/:id/staff",
        element: (
          <OwnerRoute>
            <PropertyStaffPage />
          </OwnerRoute>
        ),
      },
      {
        path: "booking/:bookingId",
        element: (
          <OwnerRoute>
            <div className="h-full overflow-y-auto">
              <BookingDetailsPage />
            </div>
          </OwnerRoute>
        ),
      },
      {
        path: "booking-invoice",
        element: (
          <OwnerRoute>
            <div className="h-full overflow-y-auto">
              <GuestBookingInvoice />
            </div>
          </OwnerRoute>
        ),
      },
      { path: "supervisor/operations", element: <Navigate to="/host/dashboard" replace /> },
      { path: "invitation/accept", element: <StaffInvitationAcceptPage /> },
      { path: "staff/invite", element: <Navigate to="/invitation/accept" replace /> },
      { path: "login", element: <PortalLoginGate app="host" /> },
      { path: "auth/callback", element: <AuthCallbackPage /> },
      { path: "logout", element: <LogoutPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export function createHostRouter() {
  return createBrowserRouter(hostRoutes);
}
