"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROPERTY_DESCRIPTION_MAX_ERROR = exports.PROPERTY_DESCRIPTION_MIN_ERROR = exports.MAX_PROPERTY_DESCRIPTION_LENGTH = exports.MIN_PROPERTY_DESCRIPTION_LENGTH = void 0;
exports.countTrimmedDescriptionChars = countTrimmedDescriptionChars;
exports.validatePropertyDescription = validatePropertyDescription;
exports.MIN_PROPERTY_DESCRIPTION_LENGTH = 50;
exports.MAX_PROPERTY_DESCRIPTION_LENGTH = 5000;
exports.PROPERTY_DESCRIPTION_MIN_ERROR = "Property description must contain at least 50 characters.";
exports.PROPERTY_DESCRIPTION_MAX_ERROR = "Property description must be 5,000 characters or fewer.";
/**
 * Counts meaningful Unicode characters (code points) after trimming leading and trailing whitespace.
 * Whitespace-only input counts as 0.
 */
function countTrimmedDescriptionChars(value) {
    if (typeof value !== "string")
        return 0;
    const trimmed = value.trim();
    if (!trimmed)
        return 0;
    return Array.from(trimmed).length;
}
/**
 * Validates a property description against the 50-character minimum (trimmed).
 * Returns a user-facing error message when invalid, or null when valid.
 */
function validatePropertyDescription(value) {
    const count = countTrimmedDescriptionChars(value);
    if (count < exports.MIN_PROPERTY_DESCRIPTION_LENGTH) {
        return exports.PROPERTY_DESCRIPTION_MIN_ERROR;
    }
    if (count > exports.MAX_PROPERTY_DESCRIPTION_LENGTH) {
        return exports.PROPERTY_DESCRIPTION_MAX_ERROR;
    }
    return null;
}
