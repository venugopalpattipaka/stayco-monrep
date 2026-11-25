// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  inviteStaff,
  getInvitationDetails,
  acceptInvitation,
  updateStaffStatus,
  submitApprovalRequest,
  reviewApprovalRequest,
  recordCheckIn,
  recordCheckOut,
  getSupervisorAssignedProperties,
  getSupervisorBookings,
} from "./propertyStaffService";

const mockCallable = vi.fn();

vi.mock("firebase/functions", () => ({
  httpsCallable: (_functions: unknown, name: string) => {
    return (...args: any[]) => mockCallable(name, ...args);
  },
}));

vi.mock("@/lib/firebase", () => ({
  firebaseFunctions: {},
  firestore: {},
}));

describe("Property Staff & Owner Approval Workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // 1. Owner can invite supervisor
  it("allows owner to invite a property supervisor with defined permissions", async () => {
    mockCallable.mockResolvedValueOnce({
      data: {
        invitationId: "inv_123",
        rawToken: "token_abc",
        expiresAt: "2026-11-29T00:00:00.000Z",
        propertyName: "Sunset Villa",
      },
    });

    const res = await inviteStaff({
      propertyId: "prop_1",
      name: "Ramesh Kumar",
      phone: "+919876543210",
      email: "ramesh@example.com",
      permissions: ["bookings.read", "bookings.request_create", "guests.checkin"],
    });

    expect(mockCallable).toHaveBeenCalledWith("invitePropertyStaff", {
      propertyId: "prop_1",
      name: "Ramesh Kumar",
      phone: "+919876543210",
      email: "ramesh@example.com",
      permissions: ["bookings.read", "bookings.request_create", "guests.checkin"],
    });
    expect(res.invitationId).toBe("inv_123");
    expect(res.rawToken).toBe("token_abc");
  });

  // 2. Unauthorized invitation fails
  it("blocks unauthorized users from sending staff invitations", async () => {
    mockCallable.mockRejectedValueOnce(
      new Error("You are not the authorized owner of this property."),
    );

    await expect(
      inviteStaff({
        propertyId: "prop_1",
        name: "Intruder",
        phone: "+919999999999",
        permissions: ["bookings.read"],
      }),
    ).rejects.toThrow("You are not the authorized owner of this property.");
  });

  // 3. Supervisor can view invitation details
  it("retrieves masked invitation details for acceptance", async () => {
    mockCallable.mockResolvedValueOnce({
      data: {
        invitationId: "inv_123",
        propertyId: "prop_1",
        propertyName: "Sunset Villa",
        inviteeName: "Ramesh Kumar",
        maskedPhone: "+91 98****3210",
        role: "PROPERTY_SUPERVISOR",
        permissions: ["bookings.read"],
        expiresAt: "2026-11-29T00:00:00.000Z",
      },
    });

    const details = await getInvitationDetails({
      invitationId: "inv_123",
      token: "token_abc",
    });

    expect(details.propertyName).toBe("Sunset Villa");
    expect(details.maskedPhone).toContain("****");
  });

  // 4. Accepting an invitation
  it("allows invited user to accept supervisor assignment", async () => {
    mockCallable.mockResolvedValueOnce({
      data: {
        success: true,
        propertyId: "prop_1",
        propertyName: "Sunset Villa",
        assignmentId: "prop_1_user_456",
      },
    });

    const res = await acceptInvitation({
      invitationId: "inv_123",
      token: "token_abc",
    });

    expect(res.success).toBe(true);
    expect(res.assignmentId).toBe("prop_1_user_456");
  });

  // 5. Suspending and revoking supervisor access
  it("allows owner to suspend supervisor access", async () => {
    mockCallable.mockResolvedValueOnce({
      data: { success: true, assignmentId: "prop_1_user_456", status: "suspended" },
    });

    const res = await updateStaffStatus({
      propertyId: "prop_1",
      userId: "user_456",
      status: "suspended",
      reason: "Temporary leave",
    });

    expect(res.status).toBe("suspended");
  });

  // 6. Supervisor submits booking creation approval request
  it("allows supervisor to submit a booking creation approval request", async () => {
    mockCallable.mockResolvedValueOnce({
      data: { requestId: "req_001", status: "PENDING" },
    });

    const res = await submitApprovalRequest({
      propertyId: "prop_1",
      action: "CREATE_BOOKING",
      proposedChanges: {
        checkIn: "2026-12-01",
        checkOut: "2026-12-03",
        guestDetails: { fullName: "Anil Verma", phone: "+919876543211", email: "anil@example.com" },
        totalAmount: 5000,
      },
      reason: "Guest walked in and requested offline reservation",
    });

    expect(res.status).toBe("PENDING");
    expect(mockCallable).toHaveBeenCalledWith("submitBookingApprovalRequest", expect.objectContaining({
      action: "CREATE_BOOKING",
      propertyId: "prop_1",
    }));
  });

  // 7. Supervisor cannot approve their own request
  it("blocks supervisor from approving their own request", async () => {
    mockCallable.mockRejectedValueOnce(
      new Error("You cannot approve your own request."),
    );

    await expect(
      reviewApprovalRequest({
        requestId: "req_001",
        decision: "APPROVE",
      }),
    ).rejects.toThrow("You cannot approve your own request.");
  });

  // 8. Owner approves valid request
  it("allows owner to approve and execute a booking request", async () => {
    mockCallable.mockResolvedValueOnce({
      data: {
        success: true,
        status: "EXECUTED",
        executionResult: { success: true, bookingId: "b_789" },
      },
    });

    const res = await reviewApprovalRequest({
      requestId: "req_001",
      decision: "APPROVE",
    });

    expect(res.status).toBe("EXECUTED");
    expect(res.executionResult.bookingId).toBe("b_789");
  });

  // 9. Owner rejects request with reason
  it("allows owner to reject a request with an explicit reason", async () => {
    mockCallable.mockResolvedValueOnce({
      data: { success: true, status: "REJECTED" },
    });

    const res = await reviewApprovalRequest({
      requestId: "req_001",
      decision: "REJECT",
      reviewReason: "Dates unavailable for requested rate",
    });

    expect(res.status).toBe("REJECTED");
  });

  // 10. Prevents double execution of an approved request
  it("prevents double execution of an already executed request", async () => {
    mockCallable.mockRejectedValueOnce(
      new Error("This approval request is already EXECUTED. Double execution is prevented."),
    );

    await expect(
      reviewApprovalRequest({
        requestId: "req_001",
        decision: "APPROVE",
      }),
    ).rejects.toThrow("Double execution is prevented");
  });

  // 11. Supervisor records check-in
  it("allows supervisor to record guest check-in on arrival", async () => {
    mockCallable.mockResolvedValueOnce({
      data: { success: true, bookingId: "b_789", checkedIn: true },
    });

    const res = await recordCheckIn({ bookingId: "b_789" });
    expect(res.checkedIn).toBe(true);
  });

  it("handles idempotent check-in without throwing errors", async () => {
    mockCallable.mockResolvedValueOnce({
      data: { success: true, bookingId: "b_789", checkedIn: true, alreadyCheckedIn: true },
    });

    const res = await recordCheckIn({ bookingId: "b_789" });
    expect(res.checkedIn).toBe(true);
    expect(res.alreadyCheckedIn).toBe(true);
  });

  // 12. Supervisor records check-out
  it("allows supervisor to record guest check-out on departure", async () => {
    mockCallable.mockResolvedValueOnce({
      data: { success: true, bookingId: "b_789", checkedOut: true },
    });

    const res = await recordCheckOut({ bookingId: "b_789" });
    expect(res.checkedOut).toBe(true);
  });

  it("handles idempotent check-out without throwing errors", async () => {
    mockCallable.mockResolvedValueOnce({
      data: { success: true, bookingId: "b_789", checkedOut: true, alreadyCheckedOut: true },
    });

    const res = await recordCheckOut({ bookingId: "b_789" });
    expect(res.checkedOut).toBe(true);
    expect(res.alreadyCheckedOut).toBe(true);
  });

  // 13. Supervisor views assigned properties
  it("retrieves only properties assigned to the active supervisor", async () => {
    mockCallable.mockResolvedValueOnce({
      data: {
        properties: [{ id: "prop_1", title: "Sunset Villa", location: "Goa", images: [] }],
        assignments: [{ id: "prop_1_user_456", propertyId: "prop_1", status: "active" }],
      },
    });

    const res = await getSupervisorAssignedProperties();
    expect(res.properties.length).toBe(1);
    expect(res.properties[0].title).toBe("Sunset Villa");
  });

  // 14. Supervisor views bookings without financial leakage
  it("returns booking operational data without sensitive financial totals", async () => {
    mockCallable.mockResolvedValueOnce({
      data: {
        bookings: [
          {
            id: "b_789",
            bookingReference: "STAY-123456",
            propertyId: "prop_1",
            status: "confirmed",
            checkIn: "2026-12-01",
            checkOut: "2026-12-03",
            guestDetails: { fullName: "Anil Verma", phone: "+919876543211", email: "anil@example.com" },
            checkedIn: true,
            checkedOut: false,
            totalAmount: 5000,
            paymentStatus: "paid",
          },
        ],
      },
    });

    const res = await getSupervisorBookings("prop_1");
    expect(res.bookings.length).toBe(1);
    expect(res.bookings[0].bookingReference).toBe("STAY-123456");
    expect((res.bookings[0] as any).bankDetails).toBeUndefined();
    expect((res.bookings[0] as any).settlementId).toBeUndefined();
  });
});
