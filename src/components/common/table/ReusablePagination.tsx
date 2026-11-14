import React, { useMemo } from "react";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import type { PaginationProps } from "./table.types";
import { formatRecordRange, getPaginationRange } from "./table.utils";

export function ReusablePagination({
  currentPage,
  pageSize,
  totalRecords,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [5, 10, 20, 50],
  showPageSizeSelector = true,
  showRecordSummary = true,
  disabled = false,
  className,
  size = "md",
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalRecords / Math.max(1, pageSize)));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginationRange = useMemo(
    () => getPaginationRange(safeCurrentPage, totalPages, 1),
    [safeCurrentPage, totalPages],
  );

  const isFirstPage = safeCurrentPage <= 1 || disabled;
  const isLastPage = safeCurrentPage >= totalPages || disabled;

  // Size styling variants with mobile touch friendliness
  const buttonSizeClasses = {
    sm: "min-h-[32px] min-w-[32px] px-2 text-xs",
    md: "min-h-[36px] min-w-[36px] sm:min-h-[32px] sm:min-w-[32px] px-2.5 text-xs sm:text-sm",
    lg: "min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] px-3 text-sm",
  }[size];

  const iconSizeClasses = {
    sm: "h-3 w-3",
    md: "h-3.5 w-3.5",
    lg: "h-4 w-4",
  }[size];

  return (
    <nav
      role="navigation"
      aria-label="Pagination Navigation"
      className={cn(
        "flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-600",
        className,
      )}
    >
      {/* Left Section: Record Summary */}
      <div className="flex flex-wrap items-center gap-3">
        {showRecordSummary && (
          <p className="text-slate-500 font-medium">
            {formatRecordRange(safeCurrentPage, pageSize, totalRecords)}
          </p>
        )}

        {/* Page Size Selector */}
        {showPageSizeSelector && onPageSizeChange && pageSizeOptions.length > 0 && (
          <div className="flex items-center gap-1.5 text-slate-500">
            <label htmlFor="reusable-table-page-size" className="font-medium whitespace-nowrap">
              Rows per page:
            </label>
            <select
              id="reusable-table-page-size"
              aria-label="Rows per page"
              disabled={disabled || totalRecords <= 0}
              value={pageSize}
              onChange={(e) => {
                const nextSize = Number(e.target.value);
                if (nextSize > 0) {
                  onPageSizeChange(nextSize);
                  // Reset to page 1 if changing page size
                  onPageChange(1);
                }
              }}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800 outline-none transition hover:border-slate-300 focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:opacity-50 cursor-pointer"
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Right Section: Page Navigation Buttons */}
      <div className="flex items-center gap-1 self-center sm:self-auto overflow-x-auto max-w-full pb-1 sm:pb-0">
        {/* First Page Button (optional on larger page counts) */}
        {totalPages > 3 && (
          <button
            type="button"
            aria-label="First page"
            disabled={isFirstPage}
            onClick={() => onPageChange(1)}
            className={cn(
              "inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white font-medium text-slate-600 transition outline-none hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-white",
              buttonSizeClasses,
            )}
          >
            <ChevronsLeft className={iconSizeClasses} />
          </button>
        )}

        {/* Previous Page Button */}
        <button
          type="button"
          aria-label="Previous page"
          disabled={isFirstPage}
          onClick={() => onPageChange(safeCurrentPage - 1)}
          className={cn(
            "inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white font-medium text-slate-600 transition outline-none hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-white",
            buttonSizeClasses,
          )}
        >
          <ChevronLeft className={iconSizeClasses} />
        </button>

        {/* Page Number Buttons */}
        {paginationRange.map((pageNumber, index) => {
          if (pageNumber === "...") {
            return (
              <span
                key={`dots-${index}`}
                aria-hidden="true"
                className="flex items-center justify-center px-1 text-slate-400 font-bold select-none"
              >
                …
              </span>
            );
          }

          const isActive = pageNumber === safeCurrentPage;

          return (
            <button
              key={`page-${pageNumber}`}
              type="button"
              aria-label={`Page ${pageNumber}`}
              aria-current={isActive ? "page" : undefined}
              disabled={disabled}
              onClick={() => onPageChange(Number(pageNumber))}
              className={cn(
                "inline-flex items-center justify-center rounded-lg font-semibold transition outline-none focus-visible:ring-2 focus-visible:ring-[#1b2e4b]",
                buttonSizeClasses,
                isActive
                  ? "bg-[#1b2e4b] text-white shadow-xs"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50",
              )}
            >
              {pageNumber}
            </button>
          );
        })}

        {/* Next Page Button */}
        <button
          type="button"
          aria-label="Next page"
          disabled={isLastPage}
          onClick={() => onPageChange(safeCurrentPage + 1)}
          className={cn(
            "inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white font-medium text-slate-600 transition outline-none hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-white",
            buttonSizeClasses,
          )}
        >
          <ChevronRight className={iconSizeClasses} />
        </button>

        {/* Last Page Button */}
        {totalPages > 3 && (
          <button
            type="button"
            aria-label="Last page"
            disabled={isLastPage}
            onClick={() => onPageChange(totalPages)}
            className={cn(
              "inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white font-medium text-slate-600 transition outline-none hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-[#1b2e4b] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-white",
              buttonSizeClasses,
            )}
          >
            <ChevronsRight className={iconSizeClasses} />
          </button>
        )}
      </div>
    </nav>
  );
}

export default ReusablePagination;

