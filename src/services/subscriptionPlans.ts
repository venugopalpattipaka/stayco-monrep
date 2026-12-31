import type { SubscriptionPlan, SubscriptionPlanId, BillingCycle } from "@/types/subscription";

export const GST_PERCENT = 18;

export const SUBSCRIPTION_PLANS: Record<SubscriptionPlanId, SubscriptionPlan> = {
  starter: {
    id: "starter",
    name: "Starter",
    monthlyPrice: 999,
    annualPrice: 10070, // ~16% savings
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
    annualPrice: 15110, // ~16% savings
    currency: "INR",
    maximumUnits: 5,
    popular: true,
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
    annualPrice: 23174, // ~16% savings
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

export function calculateSubscriptionPricing(
  planId: SubscriptionPlanId,
  cycle: BillingCycle,
) {
  const plan = getPlan(planId);
  const baseAmount = cycle === "annual" ? plan.annualPrice : plan.monthlyPrice;
  const taxRate = GST_PERCENT / 100;
  const taxAmount = Math.round(baseAmount * taxRate);
  const totalAmount = baseAmount + taxAmount;
  const effectiveMonthlyRate = cycle === "annual" ? Math.round(baseAmount / 12) : baseAmount;

  return {
    baseAmount,
    basePrice: baseAmount,
    taxRate,
    taxPercent: GST_PERCENT,
    taxAmount,
    totalAmount,
    effectiveMonthlyRate,
    currency: "INR",
  };
}

export const PLAN_FEATURE_LABELS: Record<string, string> = {
  propertyListing: "Property Listing",
  zeroCommission: "0% StayCo Booking Commission",
  unlimitedBookings: "Unlimited Confirmed Bookings",
  bookingManagement: "Booking Management",
  availabilityCalendar: "Availability & Rate Calendar",
  maximumUnits: "Bookable Units Allowance",
  pricingManagement: "Dynamic Pricing Rules",
  bookingNotifications: "Booking Notifications",
  whatsappAutomation: "WhatsApp Automation",
  analyticsLevel: "Revenue Analytics",
  guestCRM: "Guest CRM",
  marketingTools: "Marketing & Coupon Tools",
  promotionalEligibility: "Promotional Placement",
  multiPropertyManagement: "Multi-Property Management",
  dedicatedSupport: "Dedicated Support",
  performanceReview: "Monthly Performance Review",
};
