// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => {
  const getOwnerStaffMembers = vi.fn().mockResolvedValue({
    properties: [
      { id: "prop-1", title: "Vruksha Vihaar Nature Stay" },
      { id: "prop-2", title: "Seaside Villa" },
    ],
    staff: [
      {
        id: "prop-1_user-123",
        propertyId: "prop-1",
        propertyName: "Vruksha Vihaar Nature Stay",
        userId: "user-123",
        staffPhone: "+919876543210",
        staffEmail: "supervisor@example.com",
        role: "PROPERTY_SUPERVISOR",
        status: "active",
        permissions: ["bookings.read", "guests.checkin", "guests.checkout"],
      },
      {
        id: "prop-1_user-456",
        propertyId: "prop-1",
        propertyName: "Vruksha Vihaar Nature Stay",
        userId: "user-456",
        staffPhone: "+919123456789",
        role: "PROPERTY_SUPERVISOR",
        status: "deactivated",
        permissions: ["bookings.read"],
      },
    ],
  });

  const inviteStaff = vi.fn().mockResolvedValue({
    invitationId: "inv-999",
    rawToken: "token-abc",
    inviteUrl: "https://stayo-staging.web.app/invitation/accept?id=inv-999&token=token-abc",
    expiresAt: "2026-11-30T00:00:00.000Z",
    propertyName: "Vruksha Vihaar Nature Stay",
    emailDelivered: true,
    whatsappDelivered: true,
  });

  const updateStaffStatus = vi.fn().mockResolvedValue({
    success: true,
    status: "deactivated",
  });

  const updateStaffPermissions = vi.fn().mockResolvedValue({
    success: true,
    permissions: ["bookings.read", "bookings.request_create"],
  });

  return {
    getOwnerStaffMembers,
    inviteStaff,
    updateStaffStatus,
    updateStaffPermissions,
  };
});

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({
    user: { uid: "owner-1", email: "owner@stayco.app" },
    roles: ["owner"],
    isLoading: false,
    isConfigured: true,
  }),
}));

vi.mock("@/services/propertyStaffService", () => ({
  getOwnerStaffMembers: mocks.getOwnerStaffMembers,
  inviteStaff: mocks.inviteStaff,
  updateStaffStatus: mocks.updateStaffStatus,
  updateStaffPermissions: mocks.updateStaffPermissions,
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

import { HostStaffManagementPage } from "./HostStaffManagementPage";

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.confirm = vi.fn().mockReturnValue(true);
});

describe("HostStaffManagementPage", () => {
  it("renders the Staff & Access page with top form, host controls, and staff table", async () => {
    render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/host/staff"] },
        createElement(HostStaffManagementPage),
      ),
    );

    // Header & Subtitle
    expect(await screen.findByText(/Invite staff, control permissions, and manage property access/i)).toBeDefined();

    // Top cards
    expect(screen.getByText("Add staff member")).toBeDefined();
    expect(screen.getByText("Host controls")).toBeDefined();

    // Inputs
    expect(screen.getByPlaceholderText("98765 43210")).toBeDefined();
    expect(screen.getByPlaceholderText("supervisor@example.com")).toBeDefined();
    expect(screen.getByRole("button", { name: /send invitation/i })).toBeDefined();

    // Staff Table
    expect(await screen.findByText("+919876543210")).toBeDefined();
    expect(screen.getByText("+919123456789")).toBeDefined();
    expect(screen.getByText("active")).toBeDefined();
    expect(screen.getByText("deactivated")).toBeDefined();

    // Action buttons
    expect(screen.getAllByRole("button", { name: /modify access/i }).length).toBe(2);
    expect(screen.getByRole("button", { name: /^deactivate$/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /^activate$/i })).toBeDefined();
    expect(screen.getAllByRole("button", { name: /^delete$/i }).length).toBe(2);
  });

  it("submits staff invitation with phone and email", async () => {
    render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/host/staff"] },
        createElement(HostStaffManagementPage),
      ),
    );

    await screen.findByText("+919876543210");

    const phoneInput = screen.getByPlaceholderText("98765 43210");
    const emailInput = screen.getByPlaceholderText("supervisor@example.com");
    const submitBtn = screen.getByRole("button", { name: /send invitation/i });

    fireEvent.change(phoneInput, { target: { value: "7993756362" } });
    fireEvent.change(emailInput, { target: { value: "newsup@example.com" } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mocks.inviteStaff).toHaveBeenCalledWith(
        expect.objectContaining({
          phone: "+917993756362",
          email: "newsup@example.com",
        }),
      );
    });
  });

  it("opens Modify Access modal with 12 permission pills and saves access", async () => {
    render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/host/staff"] },
        createElement(HostStaffManagementPage),
      ),
    );

    await screen.findByText("+919876543210");

    const modifyBtns = screen.getAllByRole("button", { name: /modify access/i });
    fireEvent.click(modifyBtns[0]);

    // Modal title & 12 checkboxes
    expect(screen.getByRole("heading", { name: "Modify access" })).toBeDefined();
    expect(screen.getByText("View bookings")).toBeDefined();
    expect(screen.getByText("Request create")).toBeDefined();
    expect(screen.getByText("Request modify")).toBeDefined();
    expect(screen.getByText("Request confirm")).toBeDefined();
    expect(screen.getByText("Request cancel")).toBeDefined();
    expect(screen.getByText("View guests")).toBeDefined();
    expect(screen.getByText("Manage guests")).toBeDefined();
    expect(screen.getByText("Check-in")).toBeDefined();
    expect(screen.getByText("Check-out")).toBeDefined();
    expect(screen.getByText("Payment status")).toBeDefined();
    expect(screen.getByText("Collect authorized payments")).toBeDefined();
    expect(screen.getByText("Request refunds")).toBeDefined();

    // Click Save access
    const saveBtn = screen.getByRole("button", { name: /save access/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mocks.updateStaffPermissions).toHaveBeenCalled();
    });
  });

  it("handles deactivate and delete actions", async () => {
    render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/host/staff"] },
        createElement(HostStaffManagementPage),
      ),
    );

    await screen.findByText("+919876543210");

    const deactivateBtn = screen.getByRole("button", { name: /^deactivate$/i });
    fireEvent.click(deactivateBtn);

    await waitFor(() => {
      expect(mocks.updateStaffStatus).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "user-123",
          status: "deactivated",
        }),
      );
    });

    const deleteBtns = screen.getAllByRole("button", { name: /^delete$/i });
    fireEvent.click(deleteBtns[0]);

    await waitFor(() => {
      expect(mocks.updateStaffStatus).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "user-123",
          status: "deleted",
        }),
      );
    });
  });
});
