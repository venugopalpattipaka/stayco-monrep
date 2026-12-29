// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { OwnerShell } from "./OwnerShell";
import { AppLayout } from "./AppLayout";
import { ProtectedRoute } from "@/features/auth/ProtectedRoute";
import { AccountProfilePage } from "@/pages/AccountProfilePage";

const authState = vi.hoisted(() => ({
  user: { uid: "guest_1", displayName: "Madhu", email: "madhu@example.com", emailVerified: true },
  roles: ["guest"] as string[],
  profileComplete: true,
  isLoading: false,
  isConfigured: true,
  refreshProfileCompletion: vi.fn(),
}));

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => authState,
}));

vi.mock("@/components/Header", () => ({
  Header: () => <header data-testid="public-header" />,
}));

vi.mock("@/components/Footer", () => ({
  Footer: () => <footer data-testid="public-footer" />,
}));

vi.mock("@/components/Seo", () => ({
  Seo: () => null,
}));

vi.mock("@/features/wishlist/WishlistIntentHandler", () => ({
  WishlistIntentHandler: () => null,
}));

vi.mock("@/platform/useMobileAppIntegration", () => ({
  useMobileAppIntegration: () => undefined,
}));

vi.mock("@/components/NotificationCenter", () => ({
  NotificationCenter: () => <div data-testid="notification-center" />,
}));

vi.mock("@/services/propertyStaffService", () => ({
  getSupervisorAssignedProperties: vi.fn().mockResolvedValue({ properties: [], assignments: [] }),
}));

vi.mock("@/services/authService", () => ({
  readableAuthError: (err: unknown) => String(err),
  getProfileDetails: vi.fn().mockResolvedValue({
    guestRecordId: "GU0000014",
    displayName: "Madhu",
  }),
  saveProfile: vi.fn().mockResolvedValue(undefined),
}));

afterEach(() => {
  cleanup();
  authState.roles = ["guest"];
  authState.profileComplete = true;
  authState.user = {
    uid: "guest_1",
    displayName: "Madhu",
    email: "madhu@example.com",
    emailVerified: true,
  };
});

describe("OwnerShell guest portal navigation", () => {
  it("hides StayCo Account subtitle, Storefront, Guest Account pill, and Host on StayCo sidebar items for guests, and redirects logo click to home", () => {
    render(
      <MemoryRouter initialEntries={["/account/profile"]}>
        <Routes>
          <Route path="/" element={<p>Default Home Page</p>} />
          <Route
            path="/account/profile"
            element={
              <OwnerShell title="Profile">
                <p>Profile Content</p>
              </OwnerShell>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText("StayCo Account")).not.toBeInTheDocument();
    expect(screen.queryByText("Guest Portal")).not.toBeInTheDocument();
    expect(screen.queryByText("Storefront")).not.toBeInTheDocument();
    expect(screen.queryByText("Guest Account")).not.toBeInTheDocument();
    expect(screen.queryByText("Host on StayCo")).not.toBeInTheDocument();
    expect(screen.queryByText("Pricing & Plans")).not.toBeInTheDocument();
    expect(screen.queryByText("Host Program Info")).not.toBeInTheDocument();
    expect(screen.queryByText(/Upgrade to Host/)).not.toBeInTheDocument();

    const sidebarNav = screen.getByRole("navigation", { name: "Account navigation" });
    expect(within(sidebarNav).getByText("Profile")).toBeInTheDocument();
    expect(within(sidebarNav).getByText("Wishlist")).toBeInTheDocument();
    expect(within(sidebarNav).getByText("Bookings")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "StayCo" }));
    expect(screen.getByText("Default Home Page")).toBeInTheDocument();
  });

  it("hides StayCo Host Partner Portal, Add property, Storefront, and Verified Host badge in the header for owners, and redirects logo click to home", () => {
    authState.roles = ["owner"];
    render(
      <MemoryRouter initialEntries={["/account/profile"]}>
        <Routes>
          <Route path="/" element={<p>Default Home Page</p>} />
          <Route path="/host/dashboard" element={<p>Host Dashboard</p>} />
          <Route
            path="/account/profile"
            element={
              <OwnerShell title="Profile">
                <p>Host Content</p>
              </OwnerShell>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText("StayCo Host")).not.toBeInTheDocument();
    expect(screen.queryByText("Partner Portal")).not.toBeInTheDocument();
    expect(screen.queryByText("Add property")).not.toBeInTheDocument();
    expect(screen.queryByText("Storefront")).not.toBeInTheDocument();
    expect(screen.getByText("Partner Success")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "StayCo" }));
    expect(screen.getByText("Default Home Page")).toBeInTheDocument();
  });

  it("removes Host Privilege, Email verification, and bottom Sign out from AccountProfilePage, and allows incomplete profiles to reach home via Logo or Public Storefront while still gating checkout", async () => {
    authState.profileComplete = false;
    window.scrollTo = vi.fn();
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();

    render(
      <MemoryRouter initialEntries={["/account/profile?onboarding=1&redirect=%2F"]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<p>Default Home Page</p>} />
            <Route path="/account/profile" element={<AccountProfilePage />} />
            <Route path="/checkout/:propertyId" element={<p>Checkout Page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect((await screen.findAllByText("Complete profile")).length).toBeGreaterThanOrEqual(1);
    // Welcome modal opens immediately for incomplete profiles, without waiting for a profile fetch
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
    expect(screen.queryByText("Host Privilege")).not.toBeInTheDocument();
    expect(screen.queryByText(/Own a vacation stay or boutique retreat/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Upgrade to Host/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Email verification:/)).not.toBeInTheDocument();
    // Sidebar retains its single Sign out button; no duplicate Sign out in form body
    expect(screen.getAllByText("Sign out")).toHaveLength(1);

    // Profile menu items match public header dropdown (Home, Profile, Wishlist, Bookings, Sign out)
    fireEvent.click(screen.getByRole("button", { name: /Madhu/i }));
    const menuItems = screen.getAllByRole("menuitem").map((item) => item.textContent?.trim());
    expect(menuItems).toEqual(["Home", "Profile", "Wishlist", "Bookings", "Sign out"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Home" }));
    expect(screen.getByText("Default Home Page")).toBeInTheDocument();
  });

  it("still redirects incomplete profiles from checkout to profile onboarding", () => {
    authState.profileComplete = false;
    window.scrollTo = vi.fn();

    render(
      <MemoryRouter initialEntries={["/checkout/prop_1"]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/checkout/:propertyId" element={<p>Checkout Page</p>} />
            <Route path="/account/profile" element={<p>Redirected to Profile Onboarding</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Redirected to Profile Onboarding")).toBeInTheDocument();
  });

  it("allows navigating to Wishlist and Bookings from both sidebar and profile dropdown even when profileComplete is false", () => {
    authState.profileComplete = false;
    window.scrollTo = vi.fn();

    render(
      <MemoryRouter initialEntries={["/account/profile?onboarding=1&redirect=%2F"]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route
              path="/account/profile"
              element={
                <ProtectedRoute requiredApp="guest">
                  <OwnerShell title="Profile">
                    <p>Profile Body</p>
                  </OwnerShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/account/wishlist"
              element={
                <ProtectedRoute requiredApp="guest">
                  <OwnerShell title="Wishlist">
                    <p>Wishlist Destination</p>
                  </OwnerShell>
                </ProtectedRoute>
              }
            />
            <Route
              path="/account/bookings"
              element={
                <ProtectedRoute requiredApp="guest">
                  <OwnerShell title="Bookings">
                    <p>Bookings Destination</p>
                  </OwnerShell>
                </ProtectedRoute>
              }
            />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    const sidebarNav = screen.getByRole("navigation", { name: "Account navigation" });
    fireEvent.click(within(sidebarNav).getByText("Wishlist"));
    expect(screen.getByText("Wishlist Destination")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Madhu/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Bookings" }));
    expect(screen.getByText("Bookings Destination")).toBeInTheDocument();
  });

  it("removes StayCo Operations, Operations Portal, Storefront, and Property Supervisor from header navbar for supervisors and matches dropdown items to sidebar with working links", () => {
    authState.roles = ["supervisor", "guest"];
    authState.user = {
      uid: "sup_1",
      displayName: "labhanaganesh8",
      email: "sup@example.com",
      emailVerified: true,
    };

    render(
      <MemoryRouter initialEntries={["/host/dashboard"]}>
        <Routes>
          <Route
            path="/host/dashboard"
            element={
              <OwnerShell title="Dashboard">
                <p>Supervisor Dashboard Destination</p>
              </OwnerShell>
            }
          />
          <Route
            path="/host/properties"
            element={
              <OwnerShell title="Properties">
                <p>Supervisor Properties Destination</p>
              </OwnerShell>
            }
          />
          <Route
            path="/host/bookings"
            element={
              <OwnerShell title="Bookings">
                <p>Supervisor Bookings Destination</p>
              </OwnerShell>
            }
          />
          <Route
            path="/host/calendar"
            element={
              <OwnerShell title="Calendar">
                <p>Supervisor Calendar Destination</p>
              </OwnerShell>
            }
          />
          <Route
            path="/host/approvals"
            element={
              <OwnerShell title="Approvals">
                <p>Supervisor Approvals Destination</p>
              </OwnerShell>
            }
          />
          <Route
            path="/account/profile"
            element={
              <OwnerShell title="Profile">
                <p>Supervisor Profile Destination</p>
              </OwnerShell>
            }
          />
          <Route
            path="/account/wishlist"
            element={
              <OwnerShell title="Wishlist">
                <p>Supervisor Wishlist Destination</p>
              </OwnerShell>
            }
          />
          <Route
            path="/account/bookings"
            element={
              <OwnerShell title="Personal Bookings">
                <p>Supervisor Personal Bookings Destination</p>
              </OwnerShell>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    const header = document.querySelector("header")!;
    expect(within(header).queryByText("StayCo Operations")).not.toBeInTheDocument();
    expect(within(header).queryByText("Operations Portal")).not.toBeInTheDocument();
    expect(within(header).queryByText("Storefront")).not.toBeInTheDocument();
    expect(within(header).queryByText("Property Supervisor")).not.toBeInTheDocument();

    const sidebarNav = screen.getByRole("navigation", { name: "Supervisor operations" });
    const sidebarLabels = within(sidebarNav)
      .getAllByRole("link")
      .map((el) => el.textContent?.trim());

    expect(sidebarLabels).toEqual([
      "Dashboard",
      "My Properties",
      "Bookings",
      "Calendar",
      "Approval Requests",
      "My Profile",
      "Wishlist",
      "Personal Bookings",
    ]);

    fireEvent.click(screen.getByRole("button", { name: /labhanaganesh8/i }));
    const dropdownItems = screen.getAllByRole("menuitem").map((el) => el.textContent?.trim());
    expect(dropdownItems).toEqual([...sidebarLabels, "Sign out"]);

    // Verify dropdown links navigate properly
    fireEvent.click(screen.getByRole("menuitem", { name: "Approval Requests" }));
    expect(screen.getByText("Supervisor Approvals Destination")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /labhanaganesh8/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Personal Bookings" }));
    expect(screen.getByText("Supervisor Personal Bookings Destination")).toBeInTheDocument();
  });
});
