// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const authUser = {
    uid: "guest-ver-1",
    displayName: "Aarav Guest",
    email: "aarav@example.com",
    emailVerified: false,
    phoneNumber: "+919876543210",
  };
  const sendVerification = vi.fn().mockResolvedValue(undefined);
  const refreshEmailVerificationStatus = vi.fn().mockResolvedValue({
    email: "aarav@example.com",
    emailVerified: true,
  });
  const requestEmailChangeVerification = vi.fn().mockResolvedValue(undefined);
  const refreshProfileCompletion = vi.fn().mockResolvedValue(undefined);
  const startIndividualBooking = vi.fn();
  const openRazorpayCheckout = vi.fn();
  const getBySlug = vi.fn();
  const authState = {
    user: authUser,
    role: "guest" as const,
    roles: ["guest"] as const,
    permissions: [] as const,
    authorizedApps: ["guest"] as const,
    profileComplete: true,
    profileData: {
      displayName: "Aarav Guest",
      mobileNumber: "+919876543210",
    },
    verifiedPhones: ["9876543210"],
    refreshProfileCompletion,
    isLoading: false,
    isConfigured: true,
  };
  return {
    authUser,
    authState,
    sendVerification,
    refreshEmailVerificationStatus,
    requestEmailChangeVerification,
    refreshProfileCompletion,
    startIndividualBooking,
    openRazorpayCheckout,
    getBySlug,
  };
});

vi.mock("@/lib/firebase", () => ({
  firebaseAuth: { currentUser: mocks.authUser },
  firestore: null,
  firebaseFunctions: null,
  isFirebaseConfigured: true,
  isGoogleAuthEnabled: true,
  isPhoneAuthEnabled: true,
}));

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => mocks.authState,
}));

vi.mock("@/features/auth/useHostWorkspace", () => ({
  useHostWorkspace: () => ({ hasSupervisorAccess: false }),
}));

vi.mock("@/services/authService", () => ({
  getProfileDetails: vi.fn().mockResolvedValue({}),
  saveProfile: vi.fn().mockResolvedValue(undefined),
  sendVerification: mocks.sendVerification,
  refreshEmailVerificationStatus: mocks.refreshEmailVerificationStatus,
  requestEmailChangeVerification: mocks.requestEmailChangeVerification,
  readableAuthError: (e: unknown) => (e instanceof Error ? e.message : "Error"),
  signOutUser: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/services/propertyService", () => ({
  publicPropertyRepository: { getBySlug: mocks.getBySlug },
}));

vi.mock("@/services/individualBookingService", () => ({
  startIndividualBooking: mocks.startIndividualBooking,
  startMultiIndividualBooking: vi.fn(),
  individualCommand: vi.fn().mockResolvedValue({ units: [] }),
}));

vi.mock("@/services/bookingService", () => ({
  startBooking: vi.fn(),
  openRazorpayCheckout: mocks.openRazorpayCheckout,
  loadRazorpay: vi.fn().mockResolvedValue(undefined),
}));

import { AccountProfilePage } from "./AccountProfilePage";
import { CheckoutPage } from "./CheckoutPage";
import { AdminPropertyEditModal } from "@/components/AdminPropertyEditModal";

beforeEach(() => {
  mocks.authUser.emailVerified = false;
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("Client-reported UI regressions", () => {
  it("Issue 5: renders email verification badge, sends verification email, and refreshes verified status via trusted backend sync", async () => {
    render(
      <MemoryRouter initialEntries={["/account/profile"]}>
        <AccountProfilePage />
      </MemoryRouter>,
    );

    const badge = screen.getByTestId("email-verification-badge");
    expect(badge.textContent).toBe("Not verified");

    fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
    await waitFor(() => {
      expect(mocks.sendVerification).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText(/Verification email sent/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Refresh status" }));
    await waitFor(() => {
      expect(mocks.refreshEmailVerificationStatus).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("email-verification-badge").textContent).toBe("Verified");
    });
  });

  it("Issue 6: translates 409 inventory conflict into a friendly message without charging or exposing raw 409", async () => {
    mocks.getBySlug.mockResolvedValue({
      id: "prop-conflict-1",
      slug: "dec30-villa",
      title: "Hillside Villa",
      location: "Hyderabad, Telangana",
      region: "Hyderabad",
      type: "Villa",
      pricePerNight: 12000,
      cleaningFee: 0,
      taxPercent: 18,
      bedrooms: 2,
      beds: 2,
      bathrooms: 2,
      guests: 4,
      images: [],
      summary: "A".repeat(60),
      description: "A".repeat(60),
      highlights: [],
      amenities: [],
      houseRules: [],
      checkIn: "14:00",
      checkOut: "11:00",
      cancellationPolicy: "Flexible",
      instantBook: true,
      individualUnitBookingEnabled: true,
      inventoryVersion: 2,
      addOns: [],
      availability: { label: "Open", detail: "Open" },
      host: { name: "Host", role: "Owner", note: "" },
    });
    const conflictErr = Object.assign(new Error("Inventory is no longer available. [409]"), {
      code: "functions/aborted",
    });
    mocks.startIndividualBooking.mockRejectedValueOnce(conflictErr);

    render(
      <MemoryRouter
        initialEntries={[
          "/checkout/prop-conflict-1?checkIn=2026-12-30&checkOut=2026-12-31&unitId=u1&unitTypeId=t1",
        ]}
      >
        <Routes>
          <Route path="/checkout/:propertyId" element={<CheckoutPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText("Hillside Villa");
    fireEvent.click(screen.getByLabelText(/I accept StayCo/i));
    fireEvent.click(screen.getByRole("button", { name: "Continue to secure payment" }));

    const alert = await screen.findByText(/Availability has changed/i);
    expect(alert.textContent).not.toContain("409");
    expect(alert.textContent).not.toContain("Inventory is no longer available");
    expect(screen.getByRole("link", { name: "Change dates" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Search available stays" })).toBeTruthy();
    expect(mocks.openRazorpayCheckout).not.toHaveBeenCalled();
  });

  it("Issue 1: enforces 50-character description minimum with character counter and disables submit when invalid", () => {
    render(
      <AdminPropertyEditModal
        property={{
          id: "prop-edit-1",
          data: {
            name: "Meadow Farmstay",
            category: "Farmstay",
            description: "A",
            basePrice: 20000,
            city: "Hyderabad",
            state: "Telangana",
          },
        }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(screen.getByText("1 / 50 min characters")).toBeTruthy();
    expect(
      screen.getByText("Property description must contain at least 50 characters."),
    ).toBeTruthy();
    const updateBtn = screen.getByRole("button", { name: "Update property" }) as HTMLButtonElement;
    expect(updateBtn.disabled).toBe(true);

    const textarea = screen.getByDisplayValue("A");
    fireEvent.change(textarea, {
      target: {
        value:
          "Peaceful private farmstay surrounded by mango orchards, lawn seating, and private pool near Hyderabad.",
      },
    });
    expect(updateBtn.disabled).toBe(false);
  });
});
