"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_PLATFORM_COMMISSION_PERCENT = void 0;
exports.resolveCommissionPercent = resolveCommissionPercent;
exports.calculateCommissionSplit = calculateCommissionSplit;
exports.DEFAULT_PLATFORM_COMMISSION_PERCENT = 8;
function resolveCommissionPercent(bookingCommissionPercent, propertyCommissionPercent, defaultCommissionPercent = exports.DEFAULT_PLATFORM_COMMISSION_PERCENT) {
    const defaultRate = Number.isFinite(Number(defaultCommissionPercent)) && Number(defaultCommissionPercent) > 0
        ? Number(defaultCommissionPercent)
        : exports.DEFAULT_PLATFORM_COMMISSION_PERCENT;
    const bookingRate = Number(bookingCommissionPercent);
    if (Number.isFinite(bookingRate) && bookingRate > 0 && bookingRate <= 100) {
        return bookingRate;
    }
    const propertyRate = Number(propertyCommissionPercent);
    if (Number.isFinite(propertyRate) && propertyRate > 0 && propertyRate <= 100) {
        return propertyRate;
    }
    return defaultRate;
}
function calculateCommissionSplit(grossRupees, commissionPercent = exports.DEFAULT_PLATFORM_COMMISSION_PERCENT) {
    const gross = Math.max(0, Number(grossRupees) || 0);
    const rate = Number.isFinite(commissionPercent) && commissionPercent >= 0 && commissionPercent <= 100
        ? commissionPercent
        : exports.DEFAULT_PLATFORM_COMMISSION_PERCENT;
    const commissionAmount = Math.round((gross * rate) / 100);
    const hostNetAmount = Math.max(0, gross - commissionAmount);
    return {
        gross,
        commissionPercent: rate,
        commissionAmount,
        hostNetAmount,
    };
}
