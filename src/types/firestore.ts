import type { Timestamp } from "firebase/firestore";
import type { BookingAddOnLine, PropertyAddOn } from "../../functions/src/domain/addOns";

export type CustomerRole = "guest" | "owner" | "supervisor";
export type StaffRole =
  | "super_admin"
  | "operations_admin"
  | "property_reviewer"
  | "finance_admin"
  | "support_agent"
  | "content_manager"
  | "analyst";
export type CustomStaffRole = `custom_${string}`;
export type UserRole = CustomerRole | StaffRole | CustomStaffRole;
export type RecordStatus = "active" | "inactive" | "pending" | "cancelled";
export type PropertyStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "changes_requested"
  | "approved"
  | "published"
  | "suspended"
  | "rejected";
export type ApprovalStatus = "pending" | "approved" | "rejected";
export type BookingStatus =
  | "draft"
  | "requested"
  | "owner_accepted"
  | "owner_rejected"
  | "payment_pending"
  | "payment_processing"
  | "confirmed"
  | "payment_failed"
  | "cancelled"
  | "refund_pending"
  | "refunded"
  | "expired";
export type PaymentStatus =
  | "pending"
  | "processing"
  | "authorised"
  | "paid"
  | "refunded"
  | "failed";

export type FirestoreRecord = {
  id: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};
export type UserDocument = FirestoreRecord & {
  guestRecordId?: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  dateOfBirth?: string;
  mobileNumber?: string;
  alternateMobileNumber?: string;
  preferredContactMethod?: "email" | "mobile" | "alternative_mobile";
  interests?: string[];
  role: UserRole;
  accountCategory?: "guest" | "host" | "staff";
  ownerRecordId?: string;
  staffRecordId?: string;
  staffProvisionedAt?: Timestamp;
  status: RecordStatus;
  emailVerified: boolean;
};
export type PropertyDocument = FirestoreRecord & {
  ownerId: string;
  ownerRecordId?: string;
  propertyRecordId?: string;
  status: PropertyStatus;
  approvalStatus: ApprovalStatus;
  publishedAt: Timestamp | null;
  title: string;
  slug: string;
  location: string;
};
export type OwnerApplicationDocument = FirestoreRecord & {
  userId: string;
  status: "pending" | "approved" | "rejected";
  message: string;
};
export type OwnerPropertyImage = {
  id: string;
  url: string;
  path: string;
  name: string;
  isCover: boolean;
};
export type OwnerPropertyDraft = {
  pendingChanges?: Record<string, unknown>;
  pendingChangeStatus?: "draft" | "submitted";
  individualUnitBookingEnabled?: boolean;
  hasMultipleUnits?: boolean;
  units?: import("../../functions/src/domain/submittedUnits").SubmittedUnit[];
  inventoryVersion?: number;
  migrationLock?: boolean;
  id: string;
  ownerId: string;
  ownerRecordId?: string;
  propertyRecordId?: string;
  status: PropertyStatus;
  category: string;
  name: string;
  tagline: string;
  description: string;
  address: string;
  city: string;
  state: string;
  postcode: string;
  landmark: string;
  publicLocation?: string;
  transportDetails?: string;
  googleMapsLink?: string;
  latitude: number | null;
  longitude: number | null;
  guests: number;
  bedrooms: number;
  beds: number;
  bathrooms: number;
  amenities: string[];
  addOns?: PropertyAddOn[];
  houseRules: string[];
  checkIn: string;
  checkOut: string;
  cancellationPolicy: string;
  images: OwnerPropertyImage[];
  basePrice: number;
  cleaningFee: number;
  serviceFee: number;
  serviceFeePercent: number;
  taxPercent: number;
  weekendPremium: number;
  minimumStay: number;
  bookingMode: "request" | "instant";
  freeCancellation: boolean;
  currentStep: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
};
export type PropertyUnitDocument = FirestoreRecord & {
  propertyId: string;
  ownerId: string;
  status: RecordStatus;
  name: string;
  maxGuests: number;
};
export type AvailabilityDayDocument = FirestoreRecord & {
  propertyId: string;
  unitId: string;
  date: string;
  status: "available" | "held" | "booked";
  bookingId: string | null;
  price: number | null;
  minimumStay: number | null;
  bookingDetailsName?: string | null;
  bookingPurpose?: string | null;
  blockReason?: string | null;
};
export type WishlistDocument = FirestoreRecord & {
  userId: string;
  propertyId: string;
  propertySlug: string;
};
export type NotificationDocument = FirestoreRecord & {
  userId: string;
  status: "read" | "unread";
  title: string;
  body: string;
};
export type BookingRequestDocument = FirestoreRecord & {
  guestId: string;
  propertyId: string;
  unitId: string;
  status: BookingStatus;
  checkIn: string;
  checkOut: string;
  guestCount: number;
};
export type BookingHoldDocument = FirestoreRecord & {
  guestId: string;
  propertyId: string;
  unitId: string;
  bookingRequestId: string;
  checkIn: string;
  checkOut: string;
  expiresAt: Timestamp;
  status: BookingStatus;
};
export type BookingDocument = FirestoreRecord & {
  bookingReference?: string;
  guestId: string;
  propertyId: string;
  status: BookingStatus;
  checkIn: string;
  checkOut: string;
  totalAmount: number;
  selectedAddOns?: BookingAddOnLine[];
  addOnsTotal?: number;
  currency: "INR";
  paymentStatus: PaymentStatus;
  bookingMode: "request" | "instant";
  holdExpiresAt: Timestamp | null;
  razorpayOrderId: string | null;
  guestDetails: { fullName: string; email: string; phone: string };
};
export type BookingEventDocument = FirestoreRecord & {
  bookingId: string;
  actorId: string;
  eventType: string;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  metadata: Record<string, string>;
};
export type PaymentDocument = FirestoreRecord & {
  guestId: string;
  bookingId: string;
  status: PaymentStatus;
  amount: number;
  currency: "INR";
};
export type ReviewDocument = FirestoreRecord & {
  authorId: string;
  propertyId: string;
  bookingId: string;
  status: RecordStatus;
  body: string;
};
export type AuditLogDocument = FirestoreRecord & {
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  status: RecordStatus;
};
export type StaffProfileDocument = FirestoreRecord & {
  userId: string;
  roles: StaffRole[];
  status: "active" | "inactive";
  lastRoleChangeAt: Timestamp;
  lastRoleChangeBy: string;
};
export type RoleDefinitionDocument = FirestoreRecord & {
  name: StaffRole;
  permissions: string[];
  status: "active" | "inactive";
};
