"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ADDON_TEMPLATES = exports.selectedAddOnsSchema = exports.selectedAddOnInputSchema = exports.propertyAddOnSchema = exports.addOnCategories = exports.addOnPricingTypes = void 0;
exports.canonicalAddOnTitle = canonicalAddOnTitle;
exports.isSingleUseAddOn = isSingleUseAddOn;
exports.resolveEffectiveAddOnMaxQuantity = resolveEffectiveAddOnMaxQuantity;
exports.formatAddOnPricingLabel = formatAddOnPricingLabel;
exports.normalizePropertyAddOns = normalizePropertyAddOns;
exports.calculateAddOnUnitTotal = calculateAddOnUnitTotal;
exports.calculateSelectedAddOns = calculateSelectedAddOns;
const zod_1 = require("zod");
exports.addOnPricingTypes = [
    "per_stay",
    "per_night",
    "per_guest",
    "per_guest_per_night",
];
exports.addOnCategories = ["food", "experience", "timing", "comfort", "other"];
exports.propertyAddOnSchema = zod_1.z
    .object({
    id: zod_1.z.string().trim().min(1).max(64),
    title: zod_1.z.string().trim().min(2).max(80),
    description: zod_1.z.string().trim().max(240).optional(),
    price: zod_1.z.number().finite().nonnegative().max(100000),
    pricingType: zod_1.z.enum(exports.addOnPricingTypes).default("per_stay"),
    maxQuantity: zod_1.z.number().int().min(1).max(20).optional(),
    category: zod_1.z.enum(exports.addOnCategories).optional(),
    enabled: zod_1.z.boolean().optional(),
})
    .strict();
exports.selectedAddOnInputSchema = zod_1.z
    .object({
    addOnId: zod_1.z.string().trim().min(1).max(64),
    quantity: zod_1.z.number().int().min(1).max(20),
})
    .strict();
exports.selectedAddOnsSchema = zod_1.z.array(exports.selectedAddOnInputSchema).max(25);
exports.ADDON_TEMPLATES = [
    {
        id: "bonfire",
        title: "Bonfire Setup",
        description: "Private evening firewood & seating setup for your group",
        price: 1000,
        pricingType: "per_stay",
        maxQuantity: 1,
        category: "experience",
        enabled: true,
    },
    {
        id: "bbq_kit",
        title: "Barbeque Grill Setup",
        description: "Charcoal grill, skewers & setup ready by the lawn",
        price: 1500,
        pricingType: "per_stay",
        maxQuantity: 1,
        category: "food",
        enabled: true,
    },
    {
        id: "breakfast",
        title: "Homestyle Breakfast",
        description: "Freshly prepared morning breakfast per guest",
        price: 350,
        pricingType: "per_guest_per_night",
        maxQuantity: 1,
        category: "food",
        enabled: true,
    },
    {
        id: "extra_mattress",
        title: "Extra Mattress & Bedding",
        description: "Floor mattress with fresh pillows & blanket",
        price: 750,
        pricingType: "per_night",
        maxQuantity: 6,
        category: "comfort",
        enabled: true,
    },
    {
        id: "early_checkin",
        title: "Early Check-in (2 Hours)",
        description: "Arrive 2 hours earlier than standard check-in time",
        price: 1000,
        pricingType: "per_stay",
        maxQuantity: 1,
        category: "timing",
        enabled: true,
    },
    {
        id: "late_checkout",
        title: "Late Check-out (2 Hours)",
        description: "Extend your departure by 2 extra hours",
        price: 1000,
        pricingType: "per_stay",
        maxQuantity: 1,
        category: "timing",
        enabled: true,
    },
    {
        id: "pet_fee",
        title: "Pet-Friendly Stay Pass",
        description: "Cleaning & pet-safe welcome prep for furry companions",
        price: 600,
        pricingType: "per_stay",
        maxQuantity: 3,
        category: "comfort",
        enabled: true,
    },
    {
        id: "celebration_decor",
        title: "Birthday / Celebration Decor",
        description: "Balloons, fairy lights & dining table styling",
        price: 2500,
        pricingType: "per_stay",
        maxQuantity: 1,
        category: "experience",
        enabled: true,
    },
];
function canonicalAddOnTitle(title, id) {
    const trimmed = title.trim();
    const normalizedId = (id ?? "").trim().toLowerCase();
    if (normalizedId === "bonfire" || /^bonfire(\s*(setup|&\s*campfire\s*setup))?$/i.test(trimmed)) {
        return "Bonfire Setup";
    }
    if (normalizedId === "bbq_kit" ||
        /^(bbq|barbeque)(\s*(grill|kit))?(\s*(setup|kit))?$/i.test(trimmed) ||
        /^bbq\s*&\s*barbeque\s*grill\s*setup$/i.test(trimmed)) {
        return "Barbeque Grill Setup";
    }
    return trimmed;
}
function isSingleUseAddOn(id, title) {
    const normalizedId = (id ?? "").trim().toLowerCase();
    const canonical = canonicalAddOnTitle(title ?? "", id);
    return (normalizedId === "bonfire" ||
        normalizedId === "bbq_kit" ||
        canonical === "Bonfire Setup" ||
        canonical === "Barbeque Grill Setup");
}
function resolveEffectiveAddOnMaxQuantity(addOn) {
    if (isSingleUseAddOn(addOn.id, addOn.title))
        return 1;
    const maxQtyRaw = Number(addOn.maxQuantity);
    return Number.isInteger(maxQtyRaw) && maxQtyRaw >= 1 && maxQtyRaw <= 20 ? maxQtyRaw : 5;
}
function formatAddOnPricingLabel(pricingType) {
    switch (pricingType) {
        case "per_night":
            return "per night";
        case "per_guest":
            return "per guest";
        case "per_guest_per_night":
            return "per guest / night";
        case "per_stay":
        default:
            return "per stay";
    }
}
function normalizePropertyAddOns(raw) {
    if (!Array.isArray(raw))
        return [];
    const seen = new Set();
    const normalized = [];
    for (const item of raw) {
        if (!item || typeof item !== "object")
            continue;
        const candidate = item;
        const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
        const title = typeof candidate.title === "string" ? candidate.title.trim() : "";
        const price = Number(candidate.price);
        const pricingType = exports.addOnPricingTypes.includes(candidate.pricingType)
            ? candidate.pricingType
            : "per_stay";
        if (!id || !title || !Number.isFinite(price) || price < 0 || seen.has(id))
            continue;
        seen.add(id);
        const maxQtyRaw = Number(candidate.maxQuantity);
        const category = exports.addOnCategories.includes(candidate.category)
            ? candidate.category
            : "other";
        const canonicalTitle = canonicalAddOnTitle(title, id);
        const maxQuantity = resolveEffectiveAddOnMaxQuantity({
            id,
            title: canonicalTitle,
            maxQuantity: Number.isInteger(maxQtyRaw) && maxQtyRaw >= 1 && maxQtyRaw <= 20 ? maxQtyRaw : undefined,
        });
        normalized.push({
            id,
            title: canonicalTitle.slice(0, 80),
            ...(typeof candidate.description === "string" && candidate.description.trim()
                ? { description: candidate.description.trim().slice(0, 240) }
                : {}),
            price: Math.round(price),
            pricingType,
            maxQuantity,
            category,
            enabled: candidate.enabled !== false,
        });
    }
    return normalized;
}
function calculateAddOnUnitTotal(addOn, quantity, context) {
    const safeNights = Math.max(1, Math.round(context.nights));
    const safeGuests = Math.max(1, Math.round(context.guests));
    const safeQty = Math.max(1, Math.round(quantity));
    let multiplier = 1;
    if (addOn.pricingType === "per_night")
        multiplier = safeNights;
    else if (addOn.pricingType === "per_guest")
        multiplier = safeGuests;
    else if (addOn.pricingType === "per_guest_per_night")
        multiplier = safeNights * safeGuests;
    return Math.round(addOn.price * safeQty * multiplier);
}
function calculateSelectedAddOns(rawCatalog, rawSelections, context) {
    if (!Array.isArray(rawSelections) || rawSelections.length === 0) {
        return { lines: [], addOnsTotal: 0 };
    }
    const catalog = normalizePropertyAddOns(rawCatalog).filter((item) => item.enabled !== false);
    const byId = new Map(catalog.map((item) => [item.id, item]));
    const mergedQuantities = new Map();
    for (const selection of rawSelections) {
        if (!selection || typeof selection.addOnId !== "string")
            continue;
        const item = byId.get(selection.addOnId);
        if (!item)
            continue;
        const qty = Math.max(1, Math.round(Number(selection.quantity) || 0));
        const maxAllowed = resolveEffectiveAddOnMaxQuantity(item);
        const prev = mergedQuantities.get(item.id) ?? 0;
        mergedQuantities.set(item.id, Math.min(maxAllowed, prev + qty));
    }
    const lines = [];
    let addOnsTotal = 0;
    for (const [id, quantity] of mergedQuantities.entries()) {
        const item = byId.get(id);
        const amount = calculateAddOnUnitTotal(item, quantity, context);
        addOnsTotal += amount;
        lines.push({
            id: item.id,
            title: item.title,
            pricingType: item.pricingType,
            unitPrice: item.price,
            quantity,
            amount,
        });
    }
    return { lines, addOnsTotal };
}
