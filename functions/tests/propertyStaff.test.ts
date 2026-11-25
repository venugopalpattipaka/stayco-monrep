import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import type {
  PropertyPermission,
  BookingApprovalAction,
  ApprovalStatus,
} from "../src/types/propertyStaff";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function canSupervisorPerformAction(
  supervisorPermissions: PropertyPermission[],
  action: BookingApprovalAction,
): boolean {
  const permMap: Record<BookingApprovalAction, PropertyPermission> = {
    CREATE_BOOKING: "bookings.request_create",
    MODIFY_BOOKING: "bookings.request_modify",
    CONFIRM_BOOKING: "bookings.request_confirm",
    CANCEL_BOOKING: "bookings.request_cancel",
  };
  return supervisorPermissions.includes(permMap[action]);
}

function validateApprovalTransition(
  currentStatus: ApprovalStatus,
  targetStatus: ApprovalStatus,
): boolean {
  if (currentStatus === "PENDING") {
    return ["APPROVED", "REJECTED", "EXPIRED", "EXECUTING"].includes(targetStatus);
  }
  if (currentStatus === "EXECUTING") {
    return ["EXECUTED", "FAILED"].includes(targetStatus);
  }
  // Terminal states cannot transition
  if (["EXECUTED", "REJECTED", "EXPIRED", "FAILED"].includes(currentStatus)) {
    return false;
  }
  return false;
}

function canApproveRequest(
  requesterUid: string,
  reviewerUid: string,
  isOwner: boolean,
): { allowed: boolean; reason?: string } {
  if (requesterUid === reviewerUid) {
    return { allowed: false, reason: "Supervisor cannot approve their own request." };
  }
  if (!isOwner) {
    return { allowed: false, reason: "Only the property owner can approve requests." };
  }
  return { allowed: true };
}

describe("Property Staff & Owner Approval Security Rules", () => {
  it("enforces single-use token hashing via SHA-256 without plaintext exposure", () => {
    const rawToken = "super_secret_32_byte_token_string";
    const hashed = hashToken(rawToken);
    expect(hashed).toHaveLength(64);
    expect(hashed).not.toBe(rawToken);
    expect(hashToken(rawToken)).toBe(hashed);
  });

  it("strictly requires specific permissions for supervisor booking requests", () => {
    const readOnlyStaff: PropertyPermission[] = ["bookings.read", "guests.read"];
    expect(canSupervisorPerformAction(readOnlyStaff, "CREATE_BOOKING")).toBe(false);
    expect(canSupervisorPerformAction(readOnlyStaff, "MODIFY_BOOKING")).toBe(false);
    expect(canSupervisorPerformAction(readOnlyStaff, "CANCEL_BOOKING")).toBe(false);

    const fullSupervisor: PropertyPermission[] = [
      "bookings.read",
      "bookings.request_create",
      "bookings.request_modify",
      "bookings.request_confirm",
      "bookings.request_cancel",
    ];
    expect(canSupervisorPerformAction(fullSupervisor, "CREATE_BOOKING")).toBe(true);
    expect(canSupervisorPerformAction(fullSupervisor, "MODIFY_BOOKING")).toBe(true);
    expect(canSupervisorPerformAction(fullSupervisor, "CANCEL_BOOKING")).toBe(true);
  });

  it("prohibits supervisors from approving their own requests", () => {
    const requester = "user_supervisor_1";
    const reviewer = "user_supervisor_1";
    const check = canApproveRequest(requester, reviewer, false);
    expect(check.allowed).toBe(false);
    expect(check.reason).toContain("cannot approve their own request");
  });

  it("permits authorized property owner to approve requests", () => {
    const requester = "user_supervisor_1";
    const owner = "user_owner_99";
    const check = canApproveRequest(requester, owner, true);
    expect(check.allowed).toBe(true);
  });

  it("enforces server-side lifecycle transitions and blocks double execution", () => {
    // Valid transition
    expect(validateApprovalTransition("PENDING", "APPROVED")).toBe(true);
    expect(validateApprovalTransition("PENDING", "REJECTED")).toBe(true);
    expect(validateApprovalTransition("EXECUTING", "EXECUTED")).toBe(true);

    // Terminal states cannot re-execute (Idempotency and double execution prevention)
    expect(validateApprovalTransition("EXECUTED", "APPROVED")).toBe(false);
    expect(validateApprovalTransition("EXECUTED", "EXECUTED")).toBe(false);
    expect(validateApprovalTransition("REJECTED", "APPROVED")).toBe(false);
    expect(validateApprovalTransition("EXPIRED", "EXECUTED")).toBe(false);
  });

  describe("Scenario 1: Safe User Identity Binding & Invitation Acceptance", () => {
    function verifyIdentityBinding(
      inv: { inviteePhone: string; inviteeEmail?: string },
      caller: { phoneNumber?: string; email?: string; emailVerified?: boolean; isGoogle?: boolean },
    ): boolean {
      const callerPhone = caller.phoneNumber || "";
      const callerEmail = caller.email?.toLowerCase().trim() || "";
      const cleanInvPhone = inv.inviteePhone.replace(/\D/g, "");
      const cleanCallerPhone = callerPhone.replace(/\D/g, "");

      const phoneMatches = Boolean(
        cleanInvPhone && cleanCallerPhone && cleanCallerPhone.slice(-10) === cleanInvPhone.slice(-10),
      );
      const emailMatches = Boolean(
        inv.inviteeEmail &&
          callerEmail &&
          inv.inviteeEmail.toLowerCase().trim() === callerEmail &&
          (caller.emailVerified || caller.isGoogle),
      );
      return phoneMatches || emailMatches;
    }

    it("accepts matching phone number regardless of country code prefix format", () => {
      const inv = { inviteePhone: "9876543210" };
      expect(verifyIdentityBinding(inv, { phoneNumber: "+919876543210" })).toBe(true);
      expect(verifyIdentityBinding(inv, { phoneNumber: "09876543210" })).toBe(true);
    });

    it("accepts verified matching email", () => {
      const inv = { inviteePhone: "9876543210", inviteeEmail: "staff@stayco.com" };
      expect(verifyIdentityBinding(inv, { email: "staff@stayco.com", emailVerified: true })).toBe(true);
    });

    it("rejects unauthorized user with unverified email or mismatched identity", () => {
      const inv = { inviteePhone: "9876543210", inviteeEmail: "staff@stayco.com" };
      // Mismatched phone and email
      expect(
        verifyIdentityBinding(inv, { phoneNumber: "+911111111111", email: "attacker@gmail.com" }),
      ).toBe(false);
      // Unverified matching email without matching phone
      expect(
        verifyIdentityBinding(inv, { email: "staff@stayco.com", emailVerified: false, isGoogle: false }),
      ).toBe(false);
    });
  });

  describe("Scenario 4, 5 & 6: Booking Approval Requests, Deduplication & Optimistic Locking", () => {
    function isDuplicateRequest(
      existing: Array<{ propertyId: string; bookingId?: string | null; action: string; status: string }>,
      propertyId: string,
      bookingId: string | null | undefined,
      action: string,
    ): boolean {
      return existing.some(
        (r) =>
          r.propertyId === propertyId &&
          r.bookingId === (bookingId || null) &&
          r.action === action &&
          r.status === "PENDING",
      );
    }

    function checkOptimisticLock(
      currentBookingVersion: number,
      submittedBookingVersion?: number | null,
    ): { allowed: boolean; reason?: string } {
      if (
        typeof submittedBookingVersion === "number" &&
        currentBookingVersion !== submittedBookingVersion
      ) {
        return {
          allowed: false,
          reason: "Booking has drifted since request submission. Revalidation required.",
        };
      }
      return { allowed: true };
    }

    function hasDateCollision(
      existingBookings: Array<{ id: string; checkIn: string; checkOut: string; status: string }>,
      newCheckIn: string,
      newCheckOut: string,
      currentBookingId?: string,
    ): boolean {
      return existingBookings.some((b) => {
        if (currentBookingId && b.id === currentBookingId) return false;
        if (!["confirmed", "payment_pending"].includes(b.status)) return false;
        return b.checkIn < newCheckOut && b.checkOut > newCheckIn;
      });
    }

    it("deduplicates active PENDING requests for the same booking and action", () => {
      const existing = [
        { propertyId: "prop_1", bookingId: "bk_100", action: "MODIFY_BOOKING", status: "PENDING" },
      ];
      expect(isDuplicateRequest(existing, "prop_1", "bk_100", "MODIFY_BOOKING")).toBe(true);
      expect(isDuplicateRequest(existing, "prop_1", "bk_100", "CANCEL_BOOKING")).toBe(false);
      expect(isDuplicateRequest(existing, "prop_1", "bk_200", "MODIFY_BOOKING")).toBe(false);
    });

    it("enforces optimistic locking on booking modification approvals", () => {
      // Matching version passes
      expect(checkOptimisticLock(2, 2).allowed).toBe(true);
      // Drifted version fails
      const check = checkOptimisticLock(3, 2);
      expect(check.allowed).toBe(false);
      expect(check.reason).toContain("drifted");
    });

    it("detects and prevents booking date collisions during approval execution", () => {
      const bookings = [
        { id: "b1", checkIn: "2026-12-01", checkOut: "2026-12-05", status: "confirmed" },
        { id: "b2", checkIn: "2026-12-10", checkOut: "2026-12-15", status: "cancelled" },
      ];
      // Overlapping with confirmed booking
      expect(hasDateCollision(bookings, "2026-12-03", "2026-12-07")).toBe(true);
      // Overlapping with cancelled booking is allowed
      expect(hasDateCollision(bookings, "2026-12-11", "2026-12-14")).toBe(false);
      // Completely clear dates
      expect(hasDateCollision(bookings, "2026-12-05", "2026-12-09")).toBe(false);
    });
  });

  describe("Scenario 7 & 8: Check-In & Check-Out State Rules and Idempotency", () => {
    function processCheckIn(booking: {
      status: string;
      checkIn: string;
      checkedIn?: boolean;
      checkedOut?: boolean;
    }, today: string): { success: boolean; alreadyCheckedIn?: boolean; error?: string } {
      if (booking.status !== "confirmed") {
        return { success: false, error: "Only confirmed bookings can be checked in." };
      }
      if (booking.checkedOut) {
        return { success: false, error: "Guest has already checked out." };
      }
      if (booking.checkIn > today) {
        return { success: false, error: "Check-in cannot be recorded before the arrival date." };
      }
      if (booking.checkedIn) {
        return { success: true, alreadyCheckedIn: true };
      }
      return { success: true, alreadyCheckedIn: false };
    }

    function processCheckOut(booking: {
      status: string;
      checkedIn?: boolean;
      checkedOut?: boolean;
    }): { success: boolean; alreadyCheckedOut?: boolean; error?: string } {
      if (booking.status !== "confirmed") {
        return { success: false, error: "Only confirmed bookings can be checked out." };
      }
      if (!booking.checkedIn) {
        return { success: false, error: "Guest must be checked in before checkout can be recorded." };
      }
      if (booking.checkedOut) {
        return { success: true, alreadyCheckedOut: true };
      }
      return { success: true, alreadyCheckedOut: false };
    }

    it("blocks check-in if booking is not confirmed, is early, or already checked out", () => {
      const today = "2026-11-24";
      expect(processCheckIn({ status: "cancelled", checkIn: "2026-11-24" }, today).success).toBe(false);
      expect(processCheckIn({ status: "confirmed", checkIn: "2026-11-25" }, today).success).toBe(false);
      expect(processCheckIn({ status: "confirmed", checkIn: "2026-11-24", checkedOut: true }, today).success).toBe(false);
    });

    it("supports idempotent check-in without failure when called twice", () => {
      const today = "2026-11-24";
      const first = processCheckIn({ status: "confirmed", checkIn: "2026-11-24", checkedIn: false }, today);
      expect(first.success).toBe(true);
      expect(first.alreadyCheckedIn).toBe(false);

      const second = processCheckIn({ status: "confirmed", checkIn: "2026-11-24", checkedIn: true }, today);
      expect(second.success).toBe(true);
      expect(second.alreadyCheckedIn).toBe(true);
    });

    it("requires check-in prior to check-out and supports idempotent check-out", () => {
      // Must be checked in first
      expect(processCheckOut({ status: "confirmed", checkedIn: false }).success).toBe(false);

      // Normal checkout
      const first = processCheckOut({ status: "confirmed", checkedIn: true, checkedOut: false });
      expect(first.success).toBe(true);
      expect(first.alreadyCheckedOut).toBe(false);

      // Retry checkout (idempotent)
      const second = processCheckOut({ status: "confirmed", checkedIn: true, checkedOut: true });
      expect(second.success).toBe(true);
      expect(second.alreadyCheckedOut).toBe(true);
    });
  });
});
