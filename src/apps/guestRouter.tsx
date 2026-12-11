import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { AppLayout } from "@/layouts/AppLayout";
import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { createBrowserRouter, Navigate } from "react-router-dom";

const lazyNamed = <T extends Record<string, unknown>, K extends keyof T>(
  loader: () => Promise<T>,
  key: K,
): LazyExoticComponent<ComponentType<any>> =>
  lazy(() => loader().then((module) => ({ default: module[key] as ComponentType<any> })));

const AboutPage = lazyNamed(() => import("@/pages/AboutPage"), "AboutPage");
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
const AuthCallbackPage = lazyNamed(() => import("@/pages/AuthCallbackPage"), "AuthCallbackPage");
const BookingDetailsPage = lazyNamed(
  () => import("@/pages/BookingDetailsPage"),
  "BookingDetailsPage",
);
const BookingResultPage = lazyNamed(() => import("@/pages/BookingResultPage"), "BookingResultPage");
const CancellationPolicyPage = lazyNamed(
  () => import("@/pages/CancellationPolicyPage"),
  "CancellationPolicyPage",
);
const CheckoutPage = lazyNamed(() => import("@/pages/CheckoutPage"), "CheckoutPage");
const ContactPage = lazyNamed(() => import("@/pages/ContactPage"), "ContactPage");
const ForgotPasswordPage = lazyNamed(
  () => import("@/pages/ForgotPasswordPage"),
  "ForgotPasswordPage",
);
const GuestBookingInvoice = lazy(() => import("@/GuestBookingInvoice"));
const HelpPage = lazyNamed(() => import("@/pages/HelpPage"), "HelpPage");
const HomePage = lazyNamed(() => import("@/pages/HomePage"), "HomePage");
const HostPage = lazyNamed(() => import("@/pages/HostPage"), "HostPage");
const LoginPage = lazyNamed(() => import("@/pages/LoginPage"), "LoginPage");
const LogoutPage = lazyNamed(() => import("@/pages/LogoutPage"), "LogoutPage");
const NotFoundPage = lazyNamed(() => import("@/pages/NotFoundPage"), "NotFoundPage");
const OwnerOnboardingPage = lazyNamed(
  () => import("@/pages/OwnerOnboardingPage"),
  "OwnerOnboardingPage",
);
const PricingPage = lazyNamed(() => import("@/pages/PricingPage"), "PricingPage");
const PrivacyPage = lazyNamed(() => import("@/pages/PrivacyPage"), "PrivacyPage");
const PropertyPage = lazyNamed(() => import("@/pages/PropertyPage"), "PropertyPage");
const RouteErrorPage = lazyNamed(() => import("@/pages/RouteErrorPage"), "RouteErrorPage");
const SearchPage = lazyNamed(() => import("@/pages/SearchPage"), "SearchPage");
const SignupPage = lazyNamed(() => import("@/pages/SignupPage"), "SignupPage");
const StaffInvitationAcceptPage = lazyNamed(
  () => import("@/pages/StaffInvitationAcceptPage"),
  "StaffInvitationAcceptPage",
);
const TermsPage = lazyNamed(() => import("@/pages/TermsPage"), "TermsPage");

export const guestRoutes = [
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
      { path: "booking/success", element: <BookingResultPage outcome="success" /> },
      { path: "booking/failed", element: <BookingResultPage outcome="failed" /> },
      { path: "booking-invoice", element: <GuestBookingInvoice /> },
      { path: "about", element: <AboutPage /> },
      { path: "pricing", element: <PricingPage /> },
      { path: "host/pricing", element: <PricingPage /> },
      { path: "host", element: <HostPage /> },
      {
        path: "host/onboarding",
        element: (
          <ProtectedRoute requiredApp="guest">
            <OwnerOnboardingPage />
          </ProtectedRoute>
        ),
      },
      { path: "invitation/accept", element: <StaffInvitationAcceptPage /> },
      { path: "staff/invite", element: <Navigate to="/invitation/accept" replace /> },
      { path: "login", element: <LoginPage /> },
      { path: "signup", element: <SignupPage /> },
      { path: "forgot-password", element: <ForgotPasswordPage /> },
      { path: "auth/callback", element: <AuthCallbackPage /> },
      { path: "logout", element: <LogoutPage /> },
      {
        path: "account/profile",
        element: (
          <ProtectedRoute requiredApp="guest">
            <AccountProfilePage />
          </ProtectedRoute>
        ),
      },
      {
        path: "account/bookings",
        element: (
          <ProtectedRoute requiredApp="guest">
            <AccountBookingsPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "account/wishlist",
        element: (
          <ProtectedRoute requiredApp="guest">
            <AccountWishlistPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "account/properties",
        element: (
          <ProtectedRoute requiredApp="guest">
            <AccountPropertiesPage />
          </ProtectedRoute>
        ),
      },
      { path: "contact", element: <ContactPage /> },
      { path: "help", element: <HelpPage /> },
      { path: "privacy-policies", element: <PrivacyPage /> },
      { path: "terms-and-conditions", element: <TermsPage /> },
      { path: "privacy", element: <Navigate to="/privacy-policies" replace /> },
      { path: "terms", element: <Navigate to="/terms-and-conditions" replace /> },
      { path: "cancellation-policy", element: <CancellationPolicyPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export function createGuestRouter() {
  return createBrowserRouter(guestRoutes);
}
