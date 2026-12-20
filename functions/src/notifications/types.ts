import type { FieldValue, Timestamp } from "firebase-admin/firestore";

export type NotificationChannel = "email" | "whatsapp" | "sms";

export type NotificationStatus =
  | "PENDING"
  | "PROCESSING"
  | "ACCEPTED"
  | "SENT"
  | "DELIVERED"
  | "FAILED"
  | "RETRY_PENDING";

export type RecipientRole = "guest" | "host" | "admin";

export interface NotificationRecipient {
  uid?: string;
  role: RecipientRole;
  name: string;
  email?: string;
  phone?: string;
  whatsappOptIn?: boolean;
}

export interface BookingNotificationContext {
  bookingId: string;
  bookingReference: string;
  propertyName: string;
  propertyLocation?: string;
  propertyPhone?: string;
  propertyEmail?: string;
  guestName?: string;
  guestPhone?: string;
  guestEmail?: string;
  unitName: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  totalAmountRupees: number;
  refundAmountRupees?: number;
  paymentStatus: string;
  paymentReference?: string;
  cancellationReason?: string;
  bookingDetailsUrl: string;
  hostBookingDetailsUrl?: string;
  supportEmail: string;
  supportPhone?: string;
}

export interface NotificationOutboxRecord {
  id: string; // sha256(channel:bookingId:eventType:role)
  bookingId: string;
  notificationEventId: string;
  eventType: string; // "booking_confirmed"
  channel: NotificationChannel;
  recipient: NotificationRecipient;
  context: BookingNotificationContext;
  status: NotificationStatus;
  attemptCount: number;
  maxAttempts: number;
  nextAttemptMs: number;
  provider: string;
  providerMessageId?: string;
  errorReason?: string;
  createdAt: Timestamp | FieldValue;
  updatedAt: Timestamp | FieldValue;
  lastAttemptAt?: Timestamp | FieldValue;
  deliveredAt?: Timestamp | FieldValue;
}

export interface ProviderDispatchResult {
  status: "ACCEPTED" | "SENT" | "DELIVERED" | "FAILED" | "RETRY_PENDING";
  provider: string;
  providerMessageId?: string;
  errorReason?: string;
  retryable?: boolean;
}

