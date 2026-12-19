"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_PLATFORM_COMMISSION_PERCENT = void 0;
exports.resolveCommissionPercent = resolveCommissionPercent;
exports.calculateCommissionSplit = calculateCommissionSplit;
exports.DEFAULT_PLATFORM_COMMISSION_PERCENT = 0;
function resolveCommissionPercent(_bookingCommissionPercent, _propertyCommissionPercent, _defaultCommissionPercent = exports.DEFAULT_PLATFORM_COMMISSION_PERCENT) {
    return 0;
}
function calculateCommissionSplit(grossRupees, _commissionPercent = exports.DEFAULT_PLATFORM_COMMISSION_PERCENT) {
    const gross = Math.max(0, Number(grossRupees) || 0);
    return {
        gross,
        commissionPercent: 0,
        commissionAmount: 0,
        hostNetAmount: gross,
    };
}
