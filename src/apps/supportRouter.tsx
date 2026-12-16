import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { createBrowserRouter, Navigate, Outlet } from "react-router-dom";
import { PortalLoginGate } from "@/apps/PortalLoginGate";
import { useMobileAppIntegration } from "@/platform/useMobileAppIntegration";

const lazyNamed = <T extends Record<string, unknown>, K extends keyof T>(
  loader: () => Promise<T>,
  key: K,
): LazyExoticComponent<ComponentType<any>> =>
  lazy(() => loader().then((module) => ({ default: module[key] as ComponentType<any> })));

const SupportRoute = lazyNamed(() => import("@/features/auth/SupportRoute"), "SupportRoute");
const AuthCallbackPage = lazyNamed(() => import("@/pages/AuthCallbackPage"), "AuthCallbackPage");
const LogoutPage = lazyNamed(() => import("@/pages/LogoutPage"), "LogoutPage");
const NotFoundPage = lazyNamed(() => import("@/pages/NotFoundPage"), "NotFoundPage");
const RouteErrorPage = lazyNamed(() => import("@/pages/RouteErrorPage"), "RouteErrorPage");
const SupportDashboardPage = lazyNamed(
  () => import("@/pages/SupportDashboardPage"),
  "SupportDashboardPage",
);
const AdminSupportPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminSupportPage",
);
const AdminSupportDetailPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminSupportDetailPage",
);
const AdminBookingsPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminBookingsPage",
);
const AdminBookingDetailPage = lazyNamed(
  () => import("@/pages/AdminOperationsPages"),
  "AdminBookingDetailPage",
);

function SupportRootShell() {
  useMobileAppIntegration();
  return (
    <div className="h-app-shell overflow-hidden bg-slate-50 text-[var(--color-charcoal)]">
      <Outlet />
    </div>
  );
}

export const supportRoutes = [
  {
    path: "/",
    element: <SupportRootShell />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        index: true,
        element: (
          <SupportRoute permission="support.manage">
            <SupportDashboardPage />
          </SupportRoute>
        ),
      },
      {
        path: "tickets",
        element: (
          <SupportRoute permission="support.manage">
            <AdminSupportPage />
          </SupportRoute>
        ),
      },
      {
        path: "tickets/:id",
        element: (
          <SupportRoute permission="support.manage">
            <AdminSupportDetailPage />
          </SupportRoute>
        ),
      },
      {
        path: "admin/support",
        element: (
          <SupportRoute permission="support.manage">
            <AdminSupportPage />
          </SupportRoute>
        ),
      },
      {
        path: "admin/support/:id",
        element: (
          <SupportRoute permission="support.manage">
            <AdminSupportDetailPage />
          </SupportRoute>
        ),
      },
      {
        path: "bookings",
        element: (
          <SupportRoute permission="bookings.read">
            <AdminBookingsPage />
          </SupportRoute>
        ),
      },
      {
        path: "bookings/:id",
        element: (
          <SupportRoute permission="bookings.read">
            <AdminBookingDetailPage />
          </SupportRoute>
        ),
      },
      {
        path: "admin/bookings",
        element: (
          <SupportRoute permission="bookings.read">
            <AdminBookingsPage />
          </SupportRoute>
        ),
      },
      {
        path: "admin/bookings/:id",
        element: (
          <SupportRoute permission="bookings.read">
            <AdminBookingDetailPage />
          </SupportRoute>
        ),
      },
      { path: "admin", element: <Navigate to="/" replace /> },
      { path: "login", element: <PortalLoginGate app="support" /> },
      { path: "auth/callback", element: <AuthCallbackPage /> },
      { path: "logout", element: <LogoutPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export function createSupportRouter() {
  return createBrowserRouter(supportRoutes);
}
