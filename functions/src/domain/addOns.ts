import { z } from "zod";

export const addOnPricingTypes = [
  "per_stay",
  "per_night",
  "per_guest",
  "per_guest_per_night",
] as const;

export type AddOnPricingType = (typeof addOnPricingTypes)[number];

export const addOnCategories = ["food", "experience", "timing", "comfort", "other"] as const;
export type AddOnCategory = (typeof addOnCategories)[number];

export const propertyAddOnSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    title: z.string().trim().min(2).max(80),
    description: z.string().trim().max(240).optional(),
    price: z.number().finite().nonnegative().max(100000),
    pricingType: z.enum(addOnPricingTypes).default("per_stay"),
    maxQuantity: z.number().int().min(1).max(20).optional(),
    category: z.enum(addOnCategories).optional(),
    enabled: z.boolean().optional(),
  })
  .strict();

export type PropertyAddOn = z.infer<typeof propertyAddOnSchema>;

export const selectedAddOnInputSchema = z
  .object({
    addOnId: z.string().trim().min(1).max(64),
    quantity: z.number().int().min(1).max(20),
  })
  .strict();

export type SelectedAddOnInput = z.infer<typeof selectedAddOnInputSchema>;

export const selectedAddOnsSchema = z.array(selectedAddOnInputSchema).max(25);

export type BookingAddOnLine = {
  id: string;
  title: string;
  pricingType: AddOnPricingType;
  unitPrice: number;
  quantity: number;
  amount: number;
};

export const ADDON_TEMPLATES: PropertyAddOn[] = [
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

export function canonicalAddOnTitle(title: string, id?: string): string {
  const trimmed = title.trim();
  const normalizedId = (id ?? "").trim().toLowerCase();
  if (normalizedId === "bonfire" || /^bonfire(\s*(setup|&\s*campfire\s*setup))?$/i.test(trimmed)) {
    return "Bonfire Setup";
  }
  if (
    normalizedId === "bbq_kit" ||
    /^(bbq|barbeque)(\s*(grill|kit))?(\s*(setup|kit))?$/i.test(trimmed) ||
    /^bbq\s*&\s*barbeque\s*grill\s*setup$/i.test(trimmed)
  ) {
    return "Barbeque Grill Setup";
  }
  return trimmed;
}

export function isSingleUseAddOn(id?: string, title?: string): boolean {
  const normalizedId = (id ?? "").trim().toLowerCase();
  const canonical = canonicalAddOnTitle(title ?? "", id);
  return (
    normalizedId === "bonfire" ||
    normalizedId === "bbq_kit" ||
    canonical === "Bonfire Setup" ||
    canonical === "Barbeque Grill Setup"
  );
}

export function resolveEffectiveAddOnMaxQuantity(
  addOn: Pick<PropertyAddOn, "id" | "title" | "maxQuantity">,
): number {
  if (isSingleUseAddOn(addOn.id, addOn.title)) return 1;
  const maxQtyRaw = Number(addOn.maxQuantity);
  return Number.isInteger(maxQtyRaw) && maxQtyRaw >= 1 && maxQtyRaw <= 20 ? maxQtyRaw : 5;
}

export function formatAddOnPricingLabel(pricingType: AddOnPricingType): string {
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

export function normalizePropertyAddOns(raw: unknown): PropertyAddOn[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const normalized: PropertyAddOn[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const candidate = item as Record<string, unknown>;
    const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
    const title = typeof candidate.title === "string" ? candidate.title.trim() : "";
    const price = Number(candidate.price);
    const pricingType = addOnPricingTypes.includes(candidate.pricingType as AddOnPricingType)
      ? (candidate.pricingType as AddOnPricingType)
      : "per_stay";

    if (!id || !title || !Number.isFinite(price) || price < 0 || seen.has(id)) continue;
    seen.add(id);

    const maxQtyRaw = Number(candidate.maxQuantity);
    const category = addOnCategories.includes(candidate.category as AddOnCategory)
      ? (candidate.category as AddOnCategory)
      : "other";

    const canonicalTitle = canonicalAddOnTitle(title, id);
    const maxQuantity = resolveEffectiveAddOnMaxQuantity({
      id,
      title: canonicalTitle,
      maxQuantity:
        Number.isInteger(maxQtyRaw) && maxQtyRaw >= 1 && maxQtyRaw <= 20 ? maxQtyRaw : undefined,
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

export function calculateAddOnUnitTotal(
  addOn: Pick<PropertyAddOn, "price" | "pricingType">,
  quantity: number,
  context: { nights: number; guests: number },
): number {
  const safeNights = Math.max(1, Math.round(context.nights));
  const safeGuests = Math.max(1, Math.round(context.guests));
  const safeQty = Math.max(1, Math.round(quantity));

  let multiplier = 1;
  if (addOn.pricingType === "per_night") multiplier = safeNights;
  else if (addOn.pricingType === "per_guest") multiplier = safeGuests;
  else if (addOn.pricingType === "per_guest_per_night") multiplier = safeNights * safeGuests;

  return Math.round(addOn.price * safeQty * multiplier);
}

export function calculateSelectedAddOns(
  rawCatalog: unknown,
  rawSelections: SelectedAddOnInput[] | undefined,
  context: { nights: number; guests: number },
): { lines: BookingAddOnLine[]; addOnsTotal: number } {
  if (!Array.isArray(rawSelections) || rawSelections.length === 0) {
    return { lines: [], addOnsTotal: 0 };
  }

  const catalog = normalizePropertyAddOns(rawCatalog).filter((item) => item.enabled !== false);
  const byId = new Map(catalog.map((item) => [item.id, item]));
  const mergedQuantities = new Map<string, number>();

  for (const selection of rawSelections) {
    if (!selection || typeof selection.addOnId !== "string") continue;
    const item = byId.get(selection.addOnId);
    if (!item) continue;
    const qty = Math.max(1, Math.round(Number(selection.quantity) || 0));
    const maxAllowed = resolveEffectiveAddOnMaxQuantity(item);
    const prev = mergedQuantities.get(item.id) ?? 0;
    mergedQuantities.set(item.id, Math.min(maxAllowed, prev + qty));
  }

  const lines: BookingAddOnLine[] = [];
  let addOnsTotal = 0;

  for (const [id, quantity] of mergedQuantities.entries()) {
    const item = byId.get(id)!;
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
