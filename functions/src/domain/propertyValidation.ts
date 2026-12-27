export const MIN_PROPERTY_DESCRIPTION_LENGTH = 50;
export const MAX_PROPERTY_DESCRIPTION_LENGTH = 5000;
export const PROPERTY_DESCRIPTION_MIN_ERROR =
  "Property description must contain at least 50 characters.";
export const PROPERTY_DESCRIPTION_MAX_ERROR =
  "Property description must be 5,000 characters or fewer.";

/**
 * Counts meaningful Unicode characters (code points) after trimming leading and trailing whitespace.
 * Whitespace-only input counts as 0.
 */
export function countTrimmedDescriptionChars(value: unknown): number {
  if (typeof value !== "string") return 0;
  const trimmed = value.trim();
  if (!trimmed) return 0;
  return Array.from(trimmed).length;
}

/**
 * Validates a property description against the 50-character minimum (trimmed).
 * Returns a user-facing error message when invalid, or null when valid.
 */
export function validatePropertyDescription(value: unknown): string | null {
  const count = countTrimmedDescriptionChars(value);
  if (count < MIN_PROPERTY_DESCRIPTION_LENGTH) {
    return PROPERTY_DESCRIPTION_MIN_ERROR;
  }
  if (count > MAX_PROPERTY_DESCRIPTION_LENGTH) {
    return PROPERTY_DESCRIPTION_MAX_ERROR;
  }
  return null;
}
