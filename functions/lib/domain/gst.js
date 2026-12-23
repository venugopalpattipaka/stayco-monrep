"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GST_HIGHER_SLAB_PERCENT = exports.GST_LOWER_SLAB_PERCENT = exports.GST_TARIFF_THRESHOLD_INR = void 0;
exports.resolveGstSlabPercent = resolveGstSlabPercent;
exports.calculateSlabGstForUnits = calculateSlabGstForUnits;
exports.GST_TARIFF_THRESHOLD_INR = 7500;
exports.GST_LOWER_SLAB_PERCENT = 5;
exports.GST_HIGHER_SLAB_PERCENT = 18;
/**
 * Resolves Indian GST accommodation rate under SAC 996311 per unit per night:
 * - <= INR 7,500 per unit per night -> 5% (2.5% CGST + 2.5% SGST)
 * - > INR 7,500 per unit per night -> 18% (9% CGST + 9% SGST)
 */
function resolveGstSlabPercent(unitNightlyTariffInr) {
    const tariff = Math.max(0, Number(unitNightlyTariffInr) || 0);
    return tariff > exports.GST_TARIFF_THRESHOLD_INR ? exports.GST_HIGHER_SLAB_PERCENT : exports.GST_LOWER_SLAB_PERCENT;
}
/**
 * Calculates GST across one or more unit selections independently per unit/night
 * so multi-unit bookings evaluate the INR 7,500 threshold per unit rather than
 * combining nightly rates across units.
 */
function calculateSlabGstForUnits(lines, extraTaxableAmount = 0) {
    const normalized = lines.filter((line) => (Number(line.taxableAmount) || 0) >= 0);
    const extraTaxable = Math.max(0, Number(extraTaxableAmount) || 0);
    if (normalized.length === 0) {
        const slab = resolveGstSlabPercent(extraTaxable);
        return {
            taxes: Math.round((extraTaxable * slab) / 100),
            taxPercent: slab,
            cgstPercent: slab / 2,
            sgstPercent: slab / 2,
            slabLabel: `${slab}%`,
            hasMixedSlabs: false,
        };
    }
    let taxes = 0;
    let has5 = false;
    let has18 = false;
    let maxSlab = exports.GST_LOWER_SLAB_PERCENT;
    for (const line of normalized) {
        const slab = resolveGstSlabPercent(line.nightlyTariffPerUnit);
        if (slab === exports.GST_HIGHER_SLAB_PERCENT) {
            has18 = true;
            maxSlab = exports.GST_HIGHER_SLAB_PERCENT;
        }
        else {
            has5 = true;
        }
        taxes += Math.round((Math.max(0, Number(line.taxableAmount) || 0) * slab) / 100);
    }
    if (extraTaxable > 0) {
        taxes += Math.round((extraTaxable * maxSlab) / 100);
    }
    const totalTaxable = normalized.reduce((sum, line) => sum + Math.max(0, Number(line.taxableAmount) || 0), 0) +
        extraTaxable;
    const hasMixedSlabs = has5 && has18;
    const effectivePercent = hasMixedSlabs
        ? totalTaxable > 0
            ? Number(((taxes / totalTaxable) * 100).toFixed(2))
            : maxSlab
        : maxSlab;
    return {
        taxes,
        taxPercent: effectivePercent,
        cgstPercent: Number((effectivePercent / 2).toFixed(2)),
        sgstPercent: Number((effectivePercent / 2).toFixed(2)),
        slabLabel: hasMixedSlabs ? "5% / 18%" : `${effectivePercent}%`,
        hasMixedSlabs,
    };
}
