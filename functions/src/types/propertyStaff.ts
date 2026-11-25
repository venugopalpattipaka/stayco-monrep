import type { FieldValue, Timestamp } from "firebase-admin/firestore";

export type PropertyStaffRole = "PROPERTY_SUPERVISOR";

export type PropertyPermission =
  | "bookings.read"
  | "bookings.request_create"
  | "bookings.request_modify"
  | "bookings.request_confirm"
  | "bookings.request_cancel"
  | "guests.read"
  | "guests.manage"
  | "guests.checkin"
  | "guests.checkout"
  | "payments.read_booking_status"
  | "payments.collect_authorized"
  | "refunds.request";

export const DEFAULT_SUPERVISOR_PERMISSIONS: PropertyPermission[] = [
  "bookings.read",
  "bookings.request_create",
  "bookings.request_modify",
  "bookings.request_confirm",
  "bookings.request_cancel",
  "guests.read",
  "guests.manage",
  "guests.checkin",
  "guests.checkout",
  "payments.read_booking_status",
  "payments.collect_authorized",
  "refunds.request",
];

export type PropertyStaffStatus = "active" | "suspended" | "deactivated" | "revoked" | "deleted";

export type PropertyStaffDocument = {
  id: string; // `${propertyId}_${userId}`
  propertyId: string;
  propertyName?: string;
  userId: string;
  staffName?: string;
  staffPhone?: string;
  staffEmail?: string;
  role: PropertyStaffRole;
  permissions: PropertyPermission[];
  status: PropertyStaffStatus;
  invitedBy: string;
  invitedAt: Timestamp | FieldValue | string;
  acceptedAt?: Timestamp | FieldValue | string | null;
  expiresAt?: Timestamp | FieldValue | string | null;
  createdAt: Timestamp | FieldValue | string;
  updatedAt: Timestamp | FieldValue | string;
};

export type StaffInvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export type StaffInvitationDocument = {
  id: string;
  propertyId: string;
  propertyName?: string;
  invitedBy: string;
  inviteeName: string;
  inviteePhone: string;
  inviteeEmail?: string;
  role: PropertyStaffRole;
  permissions: PropertyPermission[];
  tokenHash: string; // SHA-256 hash of token, never stored raw
  status: StaffInvitationStatus;
  expiresAt: Timestamp | FieldValue | string;
  acceptedAt?: Timestamp | FieldValue | string | null;
  createdAt: Timestamp | FieldValue | string;
  updatedAt: Timestamp | FieldValue | string;
};

export type BookingApprovalAction =
  | "CREATE_BOOKING"
  | "MODIFY_BOOKING"
  | "CONFIRM_BOOKING"
  | "CANCEL_BOOKING";

export type ApprovalStatus =
  | "PENDING"
  | "APPROVED"
  | "EXECUTING"
  | "EXECUTED"
  | "REJECTED"
  | "EXPIRED"
  | "FAILED";

export interface BookingProposedChanges {
  checkIn?: string;
  checkOut?: string;
  unitSelections?: Array<{
    unitId?: string;
    unitTypeId?: string;
    name: string;
    quantity: number;
    pricePerNight?: number;
  }>;
  guestDetails?: {
    fullName: string;
    email: string;
    phone: string;
  };
  totalAmount?: number;
  paymentMode?: "online" | "pay_at_property";
  reason?: string;
  notes?: string;
  [key: string]: unknown;
}

export type BookingApprovalRequestDocument = {
  id: string;
  propertyId: string;
  propertyName?: string;
  bookingId?: string;
  bookingReference?: string;
  requestedBy: string;
  requestedByName?: string;
  action: BookingApprovalAction;
  proposedChanges: BookingProposedChanges;
  bookingVersion?: number;
  reason: string;
  status: ApprovalStatus;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: Timestamp | FieldValue | string | null;
  reviewReason?: string;
  executionResult?: {
    success: boolean;
    bookingId?: string;
    error?: string;
    executedAt?: string;
  };
  idempotencyKey?: string;
  createdAt: Timestamp | FieldValue | string;
  updatedAt: Timestamp | FieldValue | string;
};

export type StaffAuditLogDocument = {
  id: string;
  propertyId: string;
  actorUid: string;
  actorName?: string;
  actorRole: "OWNER" | "PROPERTY_SUPERVISOR" | string;
  action: string;
  targetType: "STAFF" | "INVITATION" | "APPROVAL_REQUEST" | "BOOKING" | "GUEST";
  targetId: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
  timestamp: Timestamp | FieldValue | string;
};
