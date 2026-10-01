"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mapLegacyPropertyToPropertyModel = mapLegacyPropertyToPropertyModel;
exports.mapLegacyBookingToBookingModel = mapLegacyBookingToBookingModel;
exports.mapPropertyUnitToUnitModel = mapPropertyUnitToUnitModel;
exports.mapLegacyPricingToPricingModel = mapLegacyPricingToPricingModel;
const number = (value) => typeof value === "number" && Number.isFinite(value) ? value : undefined;
/** Read projections only: spread preserves unknown fields; never persist a projection as a replacement. */
function mapLegacyPropertyToPropertyModel(id, raw) {
    const images = Array.isArray(raw.images) ? raw.images : [];
    return {
        ...raw,
        id,
        name: raw.name ?? raw.title ?? "",
        gallery: raw.gallery ??
            images.flatMap((image) => typeof image === "string"
                ? [image]
                : image && typeof image.url === "string"
                    ? [image.url]
                    : []),
        sharedAmenities: raw.sharedAmenities ?? raw.amenities,
        addressDetails: raw.addressDetails ?? {
            addressLine1: raw.address,
            city: raw.city,
            state: raw.state,
            postalCode: raw.postcode,
            latitude: number(raw.latitude),
            longitude: number(raw.longitude),
        },
    };
}
function mapLegacyBookingToBookingModel(id, raw) {
    // Do not infer adults/children, a unit selection, a policy or a paid amount.
    return { ...raw, id };
}
function mapPropertyUnitToUnitModel(id, raw) {
    // Legacy active does not prove a unit is available for a date range.
    return { ...raw, id };
}
function mapLegacyPricingToPricingModel(raw) {
    return {
        currency: "INR",
        amountUnit: "rupees",
        pricePerNight: number(raw.basePrice ?? raw.pricePerNight),
        cleaningFee: number(raw.cleaningFee),
        extraGuestPrice: number(raw.extraGuestFee),
        serviceFeePercent: number(raw.serviceFeePercent),
    };
}
