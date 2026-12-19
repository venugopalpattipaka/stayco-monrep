import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  SUBSCRIPTION_PLANS,
  calculateSubscriptionPricing,
} from "./subscriptionPlans";
const { callableSpy } = vi.hoisted(() => ({ callableSpy: vi.fn() }));
vi.mock("@/lib/firebase", () => ({
  firebaseFunctions: {},
  firestore: {},
}));
vi.mock("firebase/functions", () => ({
  httpsCallable: () => callableSpy,
}));
import {
  adminAdjustTrial,
  calculateDaysRemaining,
  getAdminTrialQueue,
  isSubscriptionActive,
} from "./subscriptionService";
import { HostSubscriptionDocument } from "@/types/subscription";

describe("Subscription System - Pricing and Entitlement Calculations", () => {
  it("should configure exact monthly and annual pricing for STARTER plan", () => {
    const starter = SUBSCRIPTION_PLANS.starter;
    expect(starter.monthlyPrice).toBe(999);
    expect(starter.annualPrice).toBe(10070);
    expect(starter.maximumUnits).toBe(1);

    const monthly = calculateSubscriptionPricing("starter", "monthly");
    expect(monthly.baseAmount).toBe(999);
    expect(monthly.taxRate).toBe(0.18);
    expect(monthly.taxAmount).toBe(180); // Math.round(999 * 0.18) = 180
    expect(monthly.totalAmount).toBe(1179);

    const annual = calculateSubscriptionPricing("starter", "annual");
    expect(annual.baseAmount).toBe(10070);
    expect(annual.taxAmount).toBe(1813); // Math.round(10070 * 0.18) = 1813
    expect(annual.totalAmount).toBe(11883);
    // Annual saves approximately 16% compared to 12 * 999 = 11,988
    const savingsPercent = Math.round(((12 * 999 - 10070) / (12 * 999)) * 100);
    expect(savingsPercent).toBe(16);
  });

  it("should configure exact monthly and annual pricing for GROWTH plan", () => {
    const growth = SUBSCRIPTION_PLANS.growth;
    expect(growth.monthlyPrice).toBe(1499);
    expect(growth.annualPrice).toBe(15110);
    expect(growth.maximumUnits).toBe(5);

    const monthly = calculateSubscriptionPricing("growth", "monthly");
    expect(monthly.baseAmount).toBe(1499);
    expect(monthly.taxAmount).toBe(270);
    expect(monthly.totalAmount).toBe(1769);

    const annual = calculateSubscriptionPricing("growth", "annual");
    expect(annual.baseAmount).toBe(15110);
    expect(annual.taxAmount).toBe(2720);
    expect(annual.totalAmount).toBe(17830);
    // Savings ~16% compared to 12 * 1499 = 17,988
    const savingsPercent = Math.round(((12 * 1499 - 15110) / (12 * 1499)) * 100);
    expect(savingsPercent).toBe(16);
  });

  it("should configure exact monthly and annual pricing for PREMIUM plan", () => {
    const premium = SUBSCRIPTION_PLANS.premium;
    expect(premium.monthlyPrice).toBe(2299);
    expect(premium.annualPrice).toBe(23174);
    expect(premium.maximumUnits).toBe(10);

    const monthly = calculateSubscriptionPricing("premium", "monthly");
    expect(monthly.baseAmount).toBe(2299);
    expect(monthly.taxAmount).toBe(414);
    expect(monthly.totalAmount).toBe(2713);

    const annual = calculateSubscriptionPricing("premium", "annual");
    expect(annual.baseAmount).toBe(23174);
    expect(annual.taxAmount).toBe(4171);
    expect(annual.totalAmount).toBe(27345);
    // Savings ~16% compared to 12 * 2299 = 27,588
    const savingsPercent = Math.round(((12 * 2299 - 23174) / (12 * 2299)) * 100);
    expect(savingsPercent).toBe(16);
  });

  it("should enforce feature tiering across plan configurations", () => {
    // Dynamic pricing capabilities
    expect(SUBSCRIPTION_PLANS.starter.features.advancedPricing).toBe(false);
    expect(SUBSCRIPTION_PLANS.growth.features.advancedPricing).toBe(true);
    expect(SUBSCRIPTION_PLANS.premium.features.advancedPricing).toBe(true);

    // Guest CRM capabilities
    expect(SUBSCRIPTION_PLANS.starter.features.guestCRM).toBe(false);
    expect(SUBSCRIPTION_PLANS.growth.features.guestCRM).toBe("basic");
    expect(SUBSCRIPTION_PLANS.premium.features.guestCRM).toBe("advanced");

    // WhatsApp Automation
    expect(SUBSCRIPTION_PLANS.starter.features.whatsappAutomation).toBe("add_on");
    expect(SUBSCRIPTION_PLANS.growth.features.whatsappAutomation).toBe("limited");
    expect(SUBSCRIPTION_PLANS.premium.features.whatsappAutomation).toBe("extended");

    // Dedicated account manager & review only for Premium
    expect(SUBSCRIPTION_PLANS.starter.features.dedicatedSupport).toBe(false);
    expect(SUBSCRIPTION_PLANS.growth.features.dedicatedSupport).toBe(false);
    expect(SUBSCRIPTION_PLANS.premium.features.dedicatedSupport).toBe(true);

    expect(SUBSCRIPTION_PLANS.starter.features.performanceReview).toBe(false);
    expect(SUBSCRIPTION_PLANS.premium.features.performanceReview).toBe(true);
  });

  it("should calculate days remaining correctly for trial and active subscriptions", () => {
    const now = Date.now();
    const tenDaysFromNow = new Date(now + 10 * 86400000).toISOString();
    const pastDate = new Date(now - 2 * 86400000).toISOString();

    const trialSub: HostSubscriptionDocument = {
      id: "sub-1",
      hostId: "host-1",
      planId: "starter",
      planVersion: 1,
      billingCycle: "monthly",
      status: "trialing",
      trialStart: new Date(now - 20 * 86400000).toISOString(),
      trialEnd: tenDaysFromNow,
      currentPeriodStart: new Date(now - 20 * 86400000).toISOString(),
      currentPeriodEnd: tenDaysFromNow,
      cancelAtPeriodEnd: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    expect(calculateDaysRemaining(trialSub)).toBe(10);

    const expiredSub: HostSubscriptionDocument = {
      ...trialSub,
      status: "expired",
      trialEnd: pastDate,
      currentPeriodEnd: pastDate,
    };

    expect(calculateDaysRemaining(expiredSub)).toBe(0);
  });

  it("should identify active subscription statuses correctly", () => {
    expect(isSubscriptionActive("active")).toBe(true);
    expect(isSubscriptionActive("trialing")).toBe(true);
    expect(isSubscriptionActive("grace_period")).toBe(true);
    expect(isSubscriptionActive("cancel_scheduled")).toBe(true);

    expect(isSubscriptionActive("expired")).toBe(false);
    expect(isSubscriptionActive("canceled")).toBe(false);
    expect(isSubscriptionActive("past_due")).toBe(false);
    expect(isSubscriptionActive("payment_pending")).toBe(false);
    expect(isSubscriptionActive("suspended")).toBe(false);
  });

  describe("adminAdjustTrial serialization", () => {
    beforeEach(() => {
      callableSpy.mockReset();
      callableSpy.mockResolvedValue({
        data: { success: true, propertyId: "prop-1", newTrialEnd: "2026-12-25T00:00:00.000Z" },
      });
    });

    it("omits customDate when extending trial so httpsCallable does not send null", async () => {
      await adminAdjustTrial({
        propertyId: "prop-1",
        action: "extend",
        days: 15,
        reason: "Extended per client request",
      });
      expect(callableSpy).toHaveBeenCalledTimes(1);
      const payload = callableSpy.mock.calls[0][0];
      expect(payload).toEqual({
        action: "adjust_trial",
        propertyId: "prop-1",
        adjustmentType: "extension",
        days: 15,
        reason: "Extended per client request",
      });
      expect("customDate" in payload).toBe(false);
    });

    it("omits days when setting custom trial expiry date", async () => {
      await adminAdjustTrial({
        propertyId: "prop-1",
        action: "custom_date",
        customDate: "2027-01-15",
        reason: "Custom onboarding date",
      });
      const payload = callableSpy.mock.calls[0][0];
      expect(payload).toEqual({
        action: "adjust_trial",
        propertyId: "prop-1",
        adjustmentType: "custom_date",
        customDate: "2027-01-15",
        reason: "Custom onboarding date",
      });
      expect("days" in payload).toBe(false);
    });

    it("preserves resolved owner, plan, and unit details in getAdminTrialQueue", async () => {
      callableSpy.mockResolvedValueOnce({
        data: {
          defaultTrialDays: 60,
          properties: [
            {
              propertyId: "prop-1",
              propertyName: "Vruksha Vihaar Nature Stay",
              hostId: "host-1",
              ownerName: "Vruksha Vihaar Resorts",
              ownerEmail: "vrukshavihaarresorts@gmail.com",
              planId: "growth",
              subscriptionStatus: "trialing",
              totalUnits: 3,
              listingStatus: "published",
              trialStartAt: "2026-12-17T00:00:00.000Z",
              trialEndAt: "2027-02-15T00:00:00.000Z",
              remainingDays: 60,
              status: "active",
              isDeactivated: false,
              deactivationReason: null,
            },
          ],
        },
      });
      const res = await getAdminTrialQueue();
      expect(res.trials).toHaveLength(1);
      expect(res.trials[0]).toMatchObject({
        propertyName: "Vruksha Vihaar Nature Stay",
        ownerName: "Vruksha Vihaar Resorts",
        ownerEmail: "vrukshavihaarresorts@gmail.com",
        planId: "growth",
        totalUnits: 3,
        status: "trialing",
      });
    });
  });
});
