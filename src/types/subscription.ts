export type SubscriptionPlanId = "starter" | "growth" | "premium";
export type BillingCycle = "monthly" | "annual";

export type SubscriptionStatus =
  | "trialing"
  | "payment_pending"
  | "active"
  | "past_due"
  | "grace_period"
  | "cancel_scheduled"
  | "canceled"
  | "expired"
  | "suspended";

export type PlanFeatures = {
  propertyListing: boolean;
  bookingManagement: boolean;
  availabilityCalendar: boolean;
  unlimitedBookings: boolean;
  maximumUnits: number;
  advancedPricing: boolean;
  whatsappAutomation: "add_on" | "limited" | "extended";
  analyticsLevel: "basic" | "advanced";
  guestCRM: boolean | "basic" | "advanced";
  marketingTools: boolean;
  promotionalEligibility: "standard" | "eligible" | "priority";
  multiPropertyManagement: boolean | "add_on";
  dedicatedSupport: boolean;
  performanceReview: boolean;
};

export type SubscriptionPlan = {
  id: SubscriptionPlanId;
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  currency: string;
  maximumUnits: number;
  features: PlanFeatures;
  description: string;
  popular?: boolean;
};

export type HostSubscriptionDocument = {
  id: string;
  hostId: string;
  propertyId?: string; // Optional property scope, or billingScopeId
  planId: SubscriptionPlanId;
  planVersion: number;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  trialStart?: string;
  trialEnd?: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  gracePeriodEnd?: string;
  cancelAtPeriodEnd: boolean;
  canceledAt?: string;
  razorpaySubscriptionId?: string;
  razorpayCustomerId?: string;
  lastPaymentId?: string;
  createdAt: any;
  updatedAt: any;
};

export type SubscriptionPaymentDocument = {
  id: string;
  subscriptionId: string;
  hostId: string;
  amount: number;
  currency: string;
  taxAmount: number; // GST 18%
  totalAmount: number;
  billingCycle: BillingCycle;
  planId: SubscriptionPlanId;
  razorpayPaymentId?: string;
  razorpayOrderId?: string;
  razorpayInvoiceId?: string;
  status: "created" | "paid" | "failed" | "refunded";
  invoiceNumber: string;
  paidAt?: string;
  createdAt: any;
  updatedAt: any;
};

export type TrialPolicyConfig = {
  defaultTrialDays: number; // Initially 60
  minimumTrialDays: number; // 1
  maximumTrialDays: number; // 365
  reminderOffsets: number[]; // [15, 7, 3, 1, 0, -3, -7]
  updatedBy?: string;
  updatedAt?: any;
};

export type TrialAdjustmentDocument = {
  id: string;
  propertyId: string;
  hostId: string;
  previousTrialEnd: string;
  newTrialEnd: string;
  adjustmentType: "extension" | "reduction" | "custom_date";
  adjustmentDays?: number;
  reason: string;
  performedBy: string;
  performedAt: any;
};

export type PropertySubscriptionEnforcement = {
  subscriptionRestrictionActive: boolean;
  subscriptionRestrictionReason?: string;
  subscriptionRestrictionAppliedAt?: any;
  subscriptionRestrictionAppliedBy?: string;
  subscriptionRestrictionRemovedAt?: any;
  subscriptionRestrictionRemovedBy?: string;
};

