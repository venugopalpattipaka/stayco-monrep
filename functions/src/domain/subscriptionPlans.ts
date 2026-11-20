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
};

export const GST_PERCENT = 18;

export const SUBSCRIPTION_PLANS: Record<SubscriptionPlanId, SubscriptionPlan> = {
  starter: {
    id: "starter",
    name: "Starter",
    monthlyPrice: 999,
    annualPrice: 10070,
    currency: "INR",
    maximumUnits: 1,
    description: "Ideal for boutique villas, standalone cottages, and individual farmstays.",
    features: {
      propertyListing: true,
      bookingManagement: true,
      availabilityCalendar: true,
      unlimitedBookings: true,
      maximumUnits: 1,
      advancedPricing: false,
      whatsappAutomation: "add_on",
      analyticsLevel: "basic",
      guestCRM: false,
      marketingTools: false,
      promotionalEligibility: "standard",
      multiPropertyManagement: false,
      dedicatedSupport: false,
      performanceReview: false,
    },
  },
  growth: {
    id: "growth",
    name: "Growth",
    monthlyPrice: 1499,
    annualPrice: 15110,
    currency: "INR",
    maximumUnits: 5,
    description: "Perfect for multi-cottage retreats, nature resorts, and growing estate owners.",
    features: {
      propertyListing: true,
      bookingManagement: true,
      availabilityCalendar: true,
      unlimitedBookings: true,
      maximumUnits: 5,
      advancedPricing: true,
      whatsappAutomation: "limited",
      analyticsLevel: "advanced",
      guestCRM: "basic",
      marketingTools: true,
      promotionalEligibility: "eligible",
      multiPropertyManagement: "add_on",
      dedicatedSupport: false,
      performanceReview: false,
    },
  },
  premium: {
    id: "premium",
    name: "Premium",
    monthlyPrice: 2299,
    annualPrice: 23174,
    currency: "INR",
    maximumUnits: 15,
    description: "Comprehensive solution for boutique hospitality chains and multi-unit luxury estates.",
    features: {
      propertyListing: true,
      bookingManagement: true,
      availabilityCalendar: true,
      unlimitedBookings: true,
      maximumUnits: 15,
      advancedPricing: true,
      whatsappAutomation: "extended",
      analyticsLevel: "advanced",
      guestCRM: "advanced",
      marketingTools: true,
      promotionalEligibility: "priority",
      multiPropertyManagement: true,
      dedicatedSupport: true,
      performanceReview: true,
    },
  },
};

export const DEFAULT_TRIAL_DAYS = 60;
export const MIN_TRIAL_DAYS = 1;
export const MAX_TRIAL_DAYS = 365;

export function getPlan(id: string): SubscriptionPlan {
  const plan = SUBSCRIPTION_PLANS[id as SubscriptionPlanId];
  if (!plan) return SUBSCRIPTION_PLANS.starter;
  return plan;
}

export function calculateSubscriptionTotal(
  planId: SubscriptionPlanId,
  cycle: "monthly" | "annual",
) {
  const plan = getPlan(planId);
  const basePrice = cycle === "annual" ? plan.annualPrice : plan.monthlyPrice;
  const taxAmount = Math.round((basePrice * GST_PERCENT) / 100);
  const totalAmount = basePrice + taxAmount;
  return {
    basePrice,
    taxPercent: GST_PERCENT,
    taxAmount,
    totalAmount,
    currency: "INR",
  };
}

