/**
 * Safely extracts a value from an object using a property key or dot-separated path (e.g. 'guestDetails.fullName').
 */
export function getNestedValue(obj: unknown, path: string): unknown {
  if (obj === null || obj === undefined || !path) {
    return undefined;
  }

  // Direct property check first for performance
  if (typeof obj === "object" && path in (obj as Record<string, unknown>)) {
    return (obj as Record<string, unknown>)[path];
  }

  const parts = path.split(".");
  let current: unknown = obj;

  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== "object") {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }

  return current;
}

/**
 * Compares two values for sorting (numbers, strings, booleans, dates).
 */
export function compareValues(a: unknown, b: unknown, direction: "asc" | "desc"): number {
  const multiplier = direction === "desc" ? -1 : 1;

  // Handle null / undefined values
  if (a === null || a === undefined) return b === null || b === undefined ? 0 : 1;
  if (b === null || b === undefined) return -1;

  // Number comparison
  if (typeof a === "number" && typeof b === "number") {
    return (a - b) * multiplier;
  }

  // Boolean comparison
  if (typeof a === "boolean" && typeof b === "boolean") {
    return (a === b ? 0 : a ? 1 : -1) * multiplier;
  }

  // Date comparison
  if (a instanceof Date && b instanceof Date) {
    return (a.getTime() - b.getTime()) * multiplier;
  }

  // String comparison
  const strA = String(a).toLowerCase();
  const strB = String(b).toLowerCase();

  return strA.localeCompare(strB, undefined, { numeric: true, sensitivity: "base" }) * multiplier;
}

/**
 * Computes an array of page numbers and ellipsis tokens ('...') for windowed pagination navigation.
 * E.g., `[1, '...', 4, 5, 6, '...', 20]`.
 */
export function getPaginationRange(
  currentPage: number,
  totalPages: number,
  siblingCount = 1,
): (number | "...")[] {
  if (totalPages <= 1) return [1];

  // Total page numbers to show = siblingCount + firstPage + lastPage + currentPage + 2*dots
  const totalNumbers = siblingCount * 2 + 5;

  // If total pages is less than the page numbers we want to show, return the entire range
  if (totalPages <= totalNumbers) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const leftSiblingIndex = Math.max(currentPage - siblingCount, 1);
  const rightSiblingIndex = Math.min(currentPage + siblingCount, totalPages);

  const shouldShowLeftDots = leftSiblingIndex > 2;
  const shouldShowRightDots = rightSiblingIndex < totalPages - 1;

  if (!shouldShowLeftDots && shouldShowRightDots) {
    const leftItemCount = 3 + 2 * siblingCount;
    const leftRange = Array.from({ length: leftItemCount }, (_, i) => i + 1);
    return [...leftRange, "...", totalPages];
  }

  if (shouldShowLeftDots && !shouldShowRightDots) {
    const rightItemCount = 3 + 2 * siblingCount;
    const rightRange = Array.from(
      { length: rightItemCount },
      (_, i) => totalPages - rightItemCount + i + 1,
    );
    return [1, "...", ...rightRange];
  }

  if (shouldShowLeftDots && shouldShowRightDots) {
    const middleRange = Array.from(
      { length: rightSiblingIndex - leftSiblingIndex + 1 },
      (_, i) => leftSiblingIndex + i,
    );
    return [1, "...", ...middleRange, "...", totalPages];
  }

  return Array.from({ length: totalPages }, (_, i) => i + 1);
}

/**
 * Formats the summary text, e.g. "Showing 1–10 of 125 records".
 */
export function formatRecordRange(
  currentPage: number,
  pageSize: number,
  totalRecords: number,
): string {
  if (totalRecords <= 0) {
    return "Showing 0 of 0 records";
  }

  const start = Math.min((currentPage - 1) * pageSize + 1, totalRecords);
  const end = Math.min(currentPage * pageSize, totalRecords);

  return `Showing ${start}–${end} of ${totalRecords} records`;
}

