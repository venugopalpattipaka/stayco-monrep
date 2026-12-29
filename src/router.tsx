import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { AppLayout } from "@/layouts/AppLayout";
import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { OwnerRoute } from "@/features/auth/OwnerRoute";
import { AdminRoute } from "@/features/auth/AdminRoute";
import { createBrowserRouter, Navigate } from "react-router-dom";

const lazyNamed = <T extends Record<string, unknown>, K extends keyof T>(
  loader: () => Promise<T>,
  key: K,
): LazyExoticComponent<ComponentType<any>> =>
  lazy(() => loader().then((module) => ({ default: module[key] as ComponentType<any> })));

const prefetchedRoutes = new Set<string>();
const routePrefetchers: Record<string, () => Promise<unknown>> = {
  "/": () => import("@/pages/HomePage"),
  "/search": () => import("@/pages/SearchPage"),
  "/about": () => import("@/pages/AboutPage"),
  "/pricing": () => import("@/pages/PricingPage"),
  "/host/pricing": () => import("@/pages/PricingPage"),
  "/host": () => import("@/pages/HostPage"),
  "/contact": () => import("@/pages/ContactPage"),
  "/help": () => import("@/pages/HelpPage"),
  "/account/bookings": () => import("@/pages/AccountBookingsPage"),
  "/account/properties": () => import("@/pages/AccountPropertiesPage"),
  "/account/profile": () => import("@/pages/AccountProfilePage"),
  "/account/wishlist": () => import("@/pages/AccountWishlistPage"),
  "/host/dashboard": () => import("@/pages/OwnerDashboardPage"),
  "/host/properties": () => import("@/pages/OwnerPropertiesPage"),
  "/host/bookings": () => import("@/pages/OwnerBookingsPage"),
  "/host/calendar": () => import("@/pages/OwnerCalendarPage"),
  "/host/earnings": () => import("@/pages/OwnerEarningsPage"),
  "/host/reports": () => import("@/HostReports"),
  "/host/coupons": () => import("@/pages/CouponManagementPage"),
  "/host/subscription": () => import("@/pages/HostSubscriptionPage"),
  "/host/staff": () => import("@/pages/HostStaffManagementPage"),
  "/host/approvals": () => import("@/pages/OwnerApprovalCenterPage"),
  "/host/onboarding": () => import("@/pages/OwnerOnboardingPage"),
  "/admin": () => import("@/pages/AdminDashboardPage"),
  "/admin/properties": () => import("@/pages/AdminPage"),
  "/admin/bookings": () => import("@/pages/AdminOperationsPages"),
  "/admin/payments": () => import("@/pages/AdminOperationsPages"),
  "/admin/refunds": () => import("@/pages/AdminOperationsPages"),
  "/admin/payouts": () => import("@/pages/AdminOperationsPages"),
  "/admin/reconciliation": () => import("@/pages/AdminOperationsPages"),
  "/admin/support": () => import("@/pages/AdminOperationsPages"),
  "/admin/reports": () => import("@/pages/AdminOperationsPages"),
  "/admin/audit": () => import("@/pages/AdminOperationsPages"),
  "/admin/system-health": () => import("@/pages/AdminOperationsPages"),
  "/admin/roles": () => import("@/pages/RoleManagementPage"),
  "/admin/subscriptions": () => import("@/pages/AdminSubscriptionsPage"),
  "/admin/trials": () => import("@/pages/AdminTrialsPage"),
  "/admin/service-cities": () => import("@/pages/AdminServiceCitiesPage"),
  "/admin/stay-types": () => import("@/pages/AdminStayTypesPage"),
  "/admin/mail-templates": () => import("@/pages/AdminMailTemplatesPage"),
  "/admin/profile": () => import("@/pages/AdminStaffProfilePage"),
  "/supervisor": () => import("@/pages/SupervisorOperationsPage"),
};

export function prefetchRoute(pathname: string): void {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (prefetchedRoutes.has(normalized)) return;
  const loader = routePrefetchers[normalized];
  if (!loader) return;
  prefetchedRoutes.add(normalized);
  void loader().catch(() => {
    prefetchedRoutes.delete(normalized);
  });
}

const AboutPage = lazyNamed(() => import("@/pages/AboutPage"), "AboutPage");
const AdminMailTemplatesPage = lazy(() => import("@/pages/AdminMailTemplatesPage"));
const AdminStayTypesPage = lazy(() => import("@/pages/AdminStayTypesPage"));
const AdminServiceCitiesPage = lazyNamed(
  () => import("@/pages/AdminServiceCitiesPage"),
  "AdminServiceCitiesPage",
);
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
const AccountBookingsPage = lazyNamed(
  () => import("@/pages/AccountBookingsPage"),
  "AccountBookingsPage",
);
const AccountPropertiesPage = lazyNamed(
  () => import("@/pages/AccountPropertiesPage"),
  "AccountPropertiesPage",
);
const AccountProfilePage = lazyNamed(
  () => import("@/pages/AccountProfilePage"),
  "AccountProfilePage",
);
const AccountWishlistPage = lazyNamed(
  () => import("@/pages/AccountWishlistPage"),
  "AccountWishlistPage",
);
const ContactPage = lazyNamed(() => import("@/pages/ContactPage"), "ContactPage");
const CancellationPolicyPage = lazyNamed(
  () => import("@/pages/CancellationPolicyPage"),
  "CancellationPolicyPage",
);
const HelpPage = lazyNamed(() => import("@/pages/HelpPage"), "HelpPage");
const HomePage = lazyNamed(() => import("@/pages/HomePage"), "HomePage");
const LoginPage = lazyNamed(() => import("@/pages/LoginPage"), "LoginPage");
const SignupPage = lazyNamed(() => import("@/pages/SignupPage"), "SignupPage");
const AuthCallbackPage = lazyNamed(() => import("@/pages/AuthCallbackPage"), "AuthCallbackPage");
const LogoutPage = lazyNamed(() => import("@/pages/LogoutPage"), "LogoutPage");
const TermsPage = lazyNamed(() => import("@/pages/TermsPage"), "TermsPage");
const ForgotPasswordPage = lazyNamed(
  () => import("@/pages/ForgotPasswordPage"),
  "ForgotPasswordPage",
);
const HostPage = lazyNamed(() => import("@/pages/HostPage"), "HostPage");
const NotFoundPage = lazyNamed(() => import("@/pages/NotFoundPage"), "NotFoundPage");
const PropertyPage = lazyNamed(() => import("@/pages/PropertyPage"), "PropertyPage");
const PrivacyPage = lazyNamed(() => import("@/pages/PrivacyPage"), "PrivacyPage");
const RouteErrorPage = lazyNamed(() => import("@/pages/RouteErrorPage"), "RouteErrorPage");
const SearchPage = lazyNamed(() => import("@/pages/SearchPage"), "SearchPage");
const OwnerCalendarPage = lazyNamed(() => import("@/pages/OwnerCalendarPage"), "OwnerCalendarPage");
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
const CheckoutPage = lazyNamed(() => import("@/pages/CheckoutPage"), "CheckoutPage");
const BookingDetailsPage = lazyNamed(
  () => import("@/pages/BookingDetailsPage"),
  "BookingDetailsPage",
);
const BookingResultPage = lazyNamed(() => import("@/pages/BookingResultPage"), "BookingResultPage");
const OwnerBookingsPage = lazyNamed(() => import("@/pages/OwnerBookingsPage"), "OwnerBookingsPage");
const OwnerEarningsPage = lazy(() => import("@/pages/OwnerEarningsPage"));
const HostReports = lazy(() => import("@/HostReports"));
const AdminPage = lazyNamed(() => import("@/pages/AdminPage"), "AdminPage");
const RoleManagementPage = lazyNamed(
  () => import("@/pages/RoleManagementPage"),
  "RoleManagementPage",
);
const AdminUnavailablePage = lazyNamed(
  () => import("@/pages/AdminUnavailablePage"),
  "AdminUnavailablePage",
);
const AdminDashboardPage = lazyNamed(
  () => import("@/pages/AdminDashboardPage"),
  "AdminDashboardPage",
);
const AdminStaffProfilePage = lazyNamed(
  () => import("@/pages/AdminStaffProfilePage"),
  "AdminStaffProfilePage",
);
const AdminOwnerDetailPage = lazyNamed(
  () => import("@/pages/AdminOwnerDetailPage"),
  "AdminOwnerDetailPage",
);
const AdminGuestDetailPage = lazyNamed(
  () => import("@/pages/AdminGuestDetailPage"),
  "AdminGuestDetailPage",
);
const AdminPropertyDetailPage = lazyNamed(
  () => import("@/pages/AdminPropertyDetailPage"),
  "AdminPropertyDetailPage",
);
const CouponManagementPage = lazy(() => import("@/pages/CouponManagementPage"));
const GuestBookingInvoice = lazy(() => import("@/GuestBookingInvoice"));
const PricingPage = lazyNamed(() => import("@/pages/PricingPage"), "PricingPage");
const HostSubscriptionPage = lazyNamed(
  () => import("@/pages/HostSubscriptionPage"),
  "HostSubscriptionPage",
);
const AdminSubscriptionsPage = lazyNamed(
  () => import("@/pages/AdminSubscriptionsPage"),
  "AdminSubscriptionsPage",
);
const AdminTrialsPage = lazyNamed(() => import("@/pages/AdminTrialsPage"), "AdminTrialsPage");
const HostStaffManagementPage = lazyNamed(
  () => import("@/pages/HostStaffManagementPage"),
  "HostStaffManagementPage",
);
const PropertyStaffPage = lazyNamed(() => import("@/pages/PropertyStaffPage"), "PropertyStaffPage");
const OwnerApprovalCenterPage = lazyNamed(
  () => import("@/pages/OwnerApprovalCenterPage"),
  "OwnerApprovalCenterPage",
);
const SupervisorOperationsPage = lazyNamed(
  () => import("@/pages/SupervisorOperationsPage"),
  "SupervisorOperationsPage",
);
const StaffInvitationAcceptPage = lazyNamed(
  () => import("@/pages/StaffInvitationAcceptPage"),
  "StaffInvitationAcceptPage",
);

export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "search", element: <SearchPage /> },
      { path: "properties/:slug", element: <PropertyPage /> },
      { path: "checkout/:propertyId", element: <CheckoutPage /> },
      { path: "booking/:bookingId", element: <BookingDetailsPage /> },
      {
        path: "booking/success",
        element: <BookingResultPage outcome="success" />,
      },
      {
        path: "booking/failed",
        element: <BookingResultPage outcome="failed" />,
      },
      { path: "about", element: <AboutPage /> },
      { path: "pricing", element: <PricingPage /> },
      { path: "host/pricing", element: <PricingPage /> },
      { path: "host", element: <HostPage /> },
      {
        path: "admin",
        element: (
          <AdminRoute>
            <AdminDashboardPage />
          </AdminRoute>
        ),
      },
      { path: "admin/dashboard", element: <Navigate to="/admin" replace /> },
      { path: "admin/setup", element: <Navigate to="/admin" replace /> },
      {
        path: "admin/properties",
        element: (
          <AdminRoute permission="properties.read">
            <AdminPage title="Property review" />
          </AdminRoute>
        ),
      },
      {
        path: "admin/properties/:id",
        element: (
          <AdminRoute permission="properties.read">
            <AdminPropertyDetailPage source="property" />
          </AdminRoute>
        ),
      },
      {
        path: "admin/properties/:id/edit",
        element: (
          <AdminRoute permission="properties.review">
            <OwnerPropertyEditorPage adminMode />
          </AdminRoute>
        ),
      },
      {
        path: "admin/bookings",
        element: (
          <AdminRoute permission="bookings.read">
            <AdminBookingsPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/payments",
        element: (
          <AdminRoute permission="payments.read">
            <AdminPaymentsPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/refunds",
        element: (
          <AdminRoute permission="refunds.initiate">
            <AdminRefundsPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/staff",
        element: (
          <AdminRoute permission="staff.manage">
            <AdminPage title="Staff" collectionName="users" directory="staff" />
          </AdminRoute>
        ),
      },
      {
        path: "admin/profile",
        element: (
          <AdminRoute>
            <AdminStaffProfilePage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/staff/:id",
        element: (
          <AdminRoute permission="staff.manage">
            <AdminStaffProfilePage />
          </AdminRoute>
        ),
      },
      { path: "admin/users", element: <Navigate to="/admin/staff" replace /> },
      { path: "admin/users/:id", element: <Navigate to="/admin/staff" replace /> },
      {
        path: "admin/roles",
        element: (
          <AdminRoute permission="roles.manage">
            <RoleManagementPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/hosts",
        element: (
          <AdminRoute permission="owners.read">
            <AdminPage title="Hosts" collectionName="users" directory="hosts" />
          </AdminRoute>
        ),
      },
      { path: "admin/owners", element: <Navigate to="/admin/hosts" replace /> },
      {
        path: "admin/property-submissions",
        element: (
          <AdminRoute permission="owners.read">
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
          <AdminRoute permission="owners.read">
            <AdminPropertyDetailPage source="submission" />
          </AdminRoute>
        ),
      },
      {
        path: "admin/owners/:id",
        element: (
          <AdminRoute permission="owners.read">
            <AdminOwnerDetailPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/guests",
        element: (
          <AdminRoute permission="guests.read">
            <AdminPage title="Guests" collectionName="users" directory="guests" />
          </AdminRoute>
        ),
      },
      {
        path: "admin/guests/:id",
        element: (
          <AdminRoute permission="guests.read">
            <AdminGuestDetailPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/bookings/:id",
        element: (
          <AdminRoute permission="bookings.read">
            <AdminBookingDetailPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/payouts",
        element: (
          <AdminRoute permission="payouts.manage">
            <AdminPayoutsPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/reconciliation",
        element: (
          <AdminRoute permission="payments.read">
            <AdminReconciliationPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/subscriptions",
        element: (
          <AdminRoute permission="payments.read">
            <AdminSubscriptionsPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/trials",
        element: (
          <AdminRoute permission="owners.read">
            <AdminTrialsPage />
          </AdminRoute>
        ),
      },
      {
        path: "tickets",
        element: (
          <AdminRoute permission="support.manage">
            <AdminSupportPage />
          </AdminRoute>
        ),
      },
      {
        path: "tickets/:id",
        element: (
          <AdminRoute permission="support.manage">
            <AdminSupportDetailPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/support",
        element: (
          <AdminRoute permission="support.manage">
            <AdminSupportPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/support/:id",
        element: (
          <AdminRoute permission="support.manage">
            <AdminSupportDetailPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/content",
        element: (
          <AdminRoute permission="content.manage">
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
          <AdminRoute permission="reports.export">
            <AdminReportsPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/mail-templates",
        element: (
          <AdminRoute>
            <AdminMailTemplatesPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/coupons",
        element: (
          <AdminRoute>
            <CouponManagementPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/stay-types",
        element: (
          <AdminRoute permission="settings.manage">
            <AdminStayTypesPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/settings",
        element: (
          <AdminRoute permission="settings.manage">
            <AdminPage title="Operations settings" collectionName="settings" />
          </AdminRoute>
        ),
      },
      {
        path: "admin/service-cities",
        element: (
          <AdminRoute permission="settings.manage">
            <AdminServiceCitiesPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/audit-logs",
        element: (
          <AdminRoute permission="audit.read">
            <AdminAuditPage />
          </AdminRoute>
        ),
      },
      {
        path: "admin/system-health",
        element: (
          <AdminRoute permission="system.emergency_control">
            <AdminSystemHealthPage />
          </AdminRoute>
        ),
      },
      {
        path: "host/onboarding",
        element: (
          <ProtectedRoute>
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
        path: "supervisor/operations",
        element: <Navigate to="/host/dashboard" replace />,
      },
      {
        path: "invitation/accept",
        element: <StaffInvitationAcceptPage />,
      },
      { path: "staff/invite", element: <Navigate to="/invitation/accept" replace /> },
      { path: "booking-invoice", element: <GuestBookingInvoice /> },
      { path: "host-reports", element: <Navigate to="/host/reports" replace /> },
      { path: "host-account/reports", element: <Navigate to="/host/reports" replace /> },
      { path: "login", element: <LoginPage /> },
      { path: "signup", element: <SignupPage /> },
      { path: "forgot-password", element: <ForgotPasswordPage /> },
      { path: "auth/callback", element: <AuthCallbackPage /> },
      { path: "logout", element: <LogoutPage /> },
      {
        path: "account/profile",
        element: (
          <ProtectedRoute>
            <AccountProfilePage />
          </ProtectedRoute>
        ),
      },
      {
        path: "account/bookings",
        element: (
          <ProtectedRoute>
            <AccountBookingsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "account/wishlist",
        element: (
          <ProtectedRoute>
            <AccountWishlistPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "account/properties",
        element: (
          <ProtectedRoute>
            <AccountPropertiesPage />
          </ProtectedRoute>
        ),
      },
      { path: "contact", element: <ContactPage /> },
      { path: "help", element: <HelpPage /> },
      {
        path: "privacy-policies",
        element: <PrivacyPage />,
      },
      {
        path: "terms-and-conditions",
        element: <TermsPage />,
      },
      { path: "privacy", element: <Navigate to="/privacy-policies" replace /> },
      { path: "terms", element: <Navigate to="/terms-and-conditions" replace /> },
      {
        path: "cancellation-policy",
        element: <CancellationPolicyPage />,
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);
