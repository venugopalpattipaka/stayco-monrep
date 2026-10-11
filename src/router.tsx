import { AboutPage } from "@/pages/AboutPage";
import AdminMailTemplatesPage from "@/pages/AdminMailTemplatesPage";
import AdminStayTypesPage from "@/pages/AdminStayTypesPage";
import {
  AdminBookingsPage,
  AdminBookingDetailPage,
  AdminPaymentsPage,
  AdminRefundsPage,
  AdminPayoutsPage,
  AdminReconciliationPage,
  AdminSupportPage,
  AdminSupportDetailPage,
  AdminReportsPage,
  AdminAuditPage,
  AdminSystemHealthPage,
} from "@/pages/AdminOperationsPages";
import { AccountBookingsPage } from "@/pages/AccountBookingsPage";
import { AccountPropertiesPage } from "@/pages/AccountPropertiesPage";
import { AccountProfilePage } from "@/pages/AccountProfilePage";
import { AccountWishlistPage } from "@/pages/AccountWishlistPage";
import { ContactPage } from "@/pages/ContactPage";
import { CancellationPolicyPage } from "@/pages/CancellationPolicyPage";
import { HelpPage } from "@/pages/HelpPage";
import { HomePage } from "@/pages/HomePage";
import { LoginPage } from "@/pages/LoginPage";
import { SignupPage } from "@/pages/SignupPage";
import { TermsPage } from "@/pages/TermsPage";
import { ForgotPasswordPage } from "@/pages/ForgotPasswordPage";
import { HostPage } from "@/pages/HostPage";
import { InfoPage } from "@/pages/InfoPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { PropertyPage } from "@/pages/PropertyPage";
import { PrivacyPage } from "@/pages/PrivacyPage";
import { RouteErrorPage } from "@/pages/RouteErrorPage";
import { SearchPage } from "@/pages/SearchPage";
import { AppLayout } from "@/layouts/AppLayout";
import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { OwnerRoute } from "@/features/auth/OwnerRoute";
import { OwnerCalendarPage } from "@/pages/OwnerCalendarPage";
import { OwnerDashboardPage } from "@/pages/OwnerDashboardPage";
import { OwnerOnboardingPage } from "@/pages/OwnerOnboardingPage";
import { OwnerPropertiesPage } from "@/pages/OwnerPropertiesPage";
import { OwnerPropertyEditorPage } from "@/pages/OwnerPropertyEditorPage";
import { CheckoutPage } from "@/pages/CheckoutPage";
import { BookingDetailsPage } from "@/pages/BookingDetailsPage";
import { BookingResultPage } from "@/pages/BookingResultPage";
import { OwnerBookingsPage } from "@/pages/OwnerBookingsPage";
import OwnerEarningsPage from "@/pages/OwnerEarningsPage";
import HostReports from "@/HostReports";
import { AdminRoute } from "@/features/auth/AdminRoute";
import { AdminPage } from "@/pages/AdminPage";
import { RoleManagementPage } from "@/pages/RoleManagementPage";
import { AdminUnavailablePage } from "@/pages/AdminUnavailablePage";
import { AdminDashboardPage } from "@/pages/AdminDashboardPage";
import { AdminStaffProfilePage } from "@/pages/AdminStaffProfilePage";
import { AdminPropertyDetailPage } from "@/pages/AdminPropertyDetailPage";
import CouponManagementPage from "@/pages/CouponManagementPage";
import { createBrowserRouter, Navigate } from "react-router-dom";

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
      { path: "host", element: <HostPage /> },
      {
        path: "admin",
        element: (
          <AdminRoute>
            <AdminDashboardPage />
          </AdminRoute>
        ),
      },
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
            <AdminUnavailablePage
              title="Owner detail"
              detail="Owner verification and session controls will be enabled with their audited Cloud Functions in the owner-administration milestone."
            />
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
            <AdminUnavailablePage
              title="Guest detail"
              detail="Guest suspension, data export, and deletion requests require controlled workflows and are not enabled yet."
            />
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
          <OwnerRoute>
            <OwnerDashboardPage />
          </OwnerRoute>
        ),
      },
      {
        path: "host/properties",
        element: (
          <OwnerRoute>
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
          <OwnerRoute>
            <OwnerCalendarPage />
          </OwnerRoute>
        ),
      },
      {
        path: "host/bookings",
        element: (
          <OwnerRoute>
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
      { path: "login", element: <LoginPage /> },
      { path: "signup", element: <SignupPage /> },
      { path: "forgot-password", element: <ForgotPasswordPage /> },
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
