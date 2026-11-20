"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_TRIAL_DAYS = exports.MIN_TRIAL_DAYS = exports.DEFAULT_TRIAL_DAYS = exports.SUBSCRIPTION_PLANS = exports.GST_PERCENT = void 0;
exports.getPlan = getPlan;
exports.calculateSubscriptionTotal = calculateSubscriptionTotal;
exports.GST_PERCENT = 18;
exports.SUBSCRIPTION_PLANS = {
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
exports.DEFAULT_TRIAL_DAYS = 60;
exports.MIN_TRIAL_DAYS = 1;
exports.MAX_TRIAL_DAYS = 365;
function getPlan(id) {
    const plan = exports.SUBSCRIPTION_PLANS[id];
    if (!plan)
        return exports.SUBSCRIPTION_PLANS.starter;
    return plan;
}
function calculateSubscriptionTotal(planId, cycle) {
    const plan = getPlan(planId);
    const basePrice = cycle === "annual" ? plan.annualPrice : plan.monthlyPrice;
    const taxAmount = Math.round((basePrice * exports.GST_PERCENT) / 100);
    const totalAmount = basePrice + taxAmount;
    return {
        basePrice,
        taxPercent: exports.GST_PERCENT,
        taxAmount,
        totalAmount,
        currency: "INR",
    };
}
