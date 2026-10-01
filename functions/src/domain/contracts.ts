/** Structural Firebase Timestamp: both client and Admin SDK timestamps implement this.
 * Dates remain YYYY-MM-DD strings; money remains INR major units unless stated otherwise.
 * Optional audit timestamps permit reading older documents without inventing history.
 */
export interface FirestoreTimestamp {
  seconds: number;
  nanoseconds: number;
  toDate(): Date;
  toMillis(): number;
}
export interface DomainRecord {
  id: string;
  createdAt?: FirestoreTimestamp;
  updatedAt?: FirestoreTimestamp;
  schemaVersion?: number;
  migrationVersion?: number;
}
export type PropertyStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "changes_requested"
  | "approved"
  | "published"
  | "suspended"
  | "rejected"
  | "pending_review";
export type BookingStatus =
  | "draft"
  | "requested"
  | "held"
  | "owner_accepted"
  | "owner_rejected"
  | "payment_pending"
  | "payment_processing"
  | "confirmed"
  | "payment_failed"
  | "cancelled"
  | "cancelled_by_guest"
  | "cancelled_by_owner"
  | "rejected"
  | "refund_pending"
  | "refunded"
  | "expired"
  | "completed"
  | "no_show";
export type PaymentStatus =
  | "pending"
  | "processing"
  | "authorised"
  | "authorized"
  | "paid"
  | "failed"
  | "partially_refunded"
  | "refunded";
export type InventoryMode = "individual_units" | "quantity";
export interface Property extends DomainRecord {
  /** Server-managed opt-in; quantity inventory is never exposed by this MVP. */
  individualUnitBookingEnabled?: boolean;
  ownerId: string;
  name: string;
  description?: string;
  status: PropertyStatus;
  approvalStatus?: "pending" | "approved" | "rejected";
  /** Legacy free-text address, category, images and pricing remain stored unchanged. */
  address?: string;
  category?: string;
  title?: string;
  basePrice?: number;
  guests?: number;
  propertyType?: "farmhouse" | "resort" | "hotel" | "villa" | "homestay" | "other";
  coverImageUrl?: string;
  checkInTime?: string;
  checkOutTime?: string;
  addressDetails?: {
    addressLine1?: string;
    city?: string;
    state?: string;
    country?: string;
    postalCode?: string;
    latitude?: number;
    longitude?: number;
  };
  gallery?: string[];
  sharedAmenities?: string[];
  houseRules?: string[];
  checkIn?: string;
  checkOut?: string;
  cancellationPolicy?: string;
  cancellationPolicyId?: string;
  inventoryVersion?: 1 | 2;
  defaultUnitTypeId?: string;
  defaultUnitId?: string;
}
export interface UnitType extends DomainRecord {
  propertyId: string;
  ownerId: string;
  name: string;
  description: string;
  inventoryMode: InventoryMode;
  /** Present only for pooled stock. Individual stock derives from eligible child units. */
  quantity?: number;
  maxGuests: number;
  baseGuests: number;
  extraGuestCapacity: number;
  pricePerNight: number;
  extraGuestPrice?: number;
  cleaningFee?: number;
  securityDeposit?: number;
  beds: { type: string; count: number }[];
  amenities: string[];
  images: string[];
  status: "active" | "inactive";
  version: number;
  bookingEnabled: false;
  createdBy: string;
  updatedBy: string;
}
export interface PropertyUnit extends DomainRecord {
  propertyId: string;
  ownerId: string;
  unitTypeId?: string;
  name: string;
  unitNumber?: string;
  maxGuests: number;
  priceOverride?: number;
  images?: string[];
  /** active/pending/cancelled are legacy scaffold values, not new write states. */
  status: "available" | "blocked" | "maintenance" | "inactive" | "active" | "pending" | "cancelled";
  version?: number;
  bookingEnabled?: false;
  createdBy?: string;
  updatedBy?: string;
}
export interface Booking extends DomainRecord {
  propertyId: string;
  guestId: string;
  ownerId?: string;
  status: BookingStatus;
  checkIn: string;
  checkOut: string;
  /** Legacy numeric occupancy; guestDetails is contact information, never a guest breakdown. */
  guestCount?: number;
  guestDetails?: { fullName: string; email: string; phone: string };
  guestBreakdown?: { adults: number; children: number; infants?: number };
  unitTypeId?: string;
  unitId?: string;
  quantity?: number;
  inventoryVersion?: 1 | 2;
  totalAmount: number;
  currency: string;
  paymentStatus: PaymentStatus;
  nightlyRate?: number;
  numberOfNights?: number;
  subtotal?: number;
  taxes?: number;
  serviceFee?: number;
  discount?: number;
  specialRequests?: string;
  quote?: {
    accommodation?: number;
    nights?: number;
    cleaningFee?: number;
    extraGuestFee?: number;
    serviceFee?: number;
    taxes?: number;
    discount?: number;
  };
  bookingMode?: "instant" | "request";
  holdExpiresAt?: FirestoreTimestamp | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string;
  bookingReference?: string;
  cancellationPolicyVersion?: string;
  confirmedAt?: FirestoreTimestamp;
  cancelledAt?: FirestoreTimestamp;
}
export interface BookingHold extends DomainRecord {
  propertyId: string;
  guestId: string;
  bookingId?: string;
  bookingRequestId?: string;
  unitTypeId?: string;
  unitId?: string;
  quantity?: number;
  checkIn: string;
  checkOut: string;
  expiresAt: FirestoreTimestamp;
  status: "held" | "confirmed" | "expired" | "released";
}
export interface AvailabilityBlock extends DomainRecord {
  propertyId: string;
  unitTypeId?: string;
  unitId?: string;
  date?: string;
  checkIn?: string;
  checkOut?: string;
  quantity?: number;
  blockReason?: string;
  /** available/held/booked retain availabilityDays compatibility. */
  status: "available" | "held" | "booked" | "blocked" | "maintenance" | "released";
  bookingId?: string | null;
}
export interface Payment extends DomainRecord {
  bookingId: string;
  guestId: string;
  status: PaymentStatus;
  /** Legacy payments.amount is paise, NOT bookings.totalAmount (rupees). */
  amount: number;
  amountRupees?: number;
  currency: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
}
export interface CancellationPolicy extends DomainRecord {
  name: string;
  version: string;
  status: "draft" | "active" | "inactive";
  rules: { hoursBeforeCheckIn: number; refundPercent: number }[];
}
export interface Refund extends DomainRecord {
  bookingId: string;
  paymentId: string;
  amount: number;
  currency: string;
  amountUnit: "paise";
  status: "requested" | "approved" | "processing" | "succeeded" | "failed" | "rejected";
  providerRefundId?: string;
}
export interface Notification extends DomainRecord {
  userId: string;
  title: string;
  body: string;
  status: "read" | "unread";
  bookingId?: string;
  propertyId?: string;
  actionUrl?: string;
}
export interface PricingModel {
  currency: "INR";
  amountUnit: "rupees";
  pricePerNight?: number;
  cleaningFee?: number;
  extraGuestPrice?: number;
  serviceFeePercent?: number;
}
