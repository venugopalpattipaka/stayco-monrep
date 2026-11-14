import React, { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  Inbox,
  RefreshCw,
} from "lucide-react";
import type { ColumnDef, ReusableTableProps, SortDirection } from "./table.types";
import { compareValues, getNestedValue } from "./table.utils";
import { ReusablePagination } from "./ReusablePagination";
import { Skeleton } from "@/components/ui/Skeleton";

export function ReusableTable<T>({
  data,
  columns,
  getRowKey,
  isLoading = false,
  skeletonRows = 5,
  error,
  retryAction,
  emptyMessage = "No records found.",
  emptyIcon,
  emptyAction,
  emptyState,
  caption,
  stickyHeader = false,
  onRowClick,
  rowClassName,
  className,
  tableClassName,
  headerClassName,
  bodyClassName,
  striped = false,
  hoverable = true,
  dense = false,
  sortField,
  sortDirection,
  onSort,
  pagination,
  paginationMode,
}: ReusableTableProps<T>) {
  // Internal client-side sorting state if not controlled externally
  const [internalSortField, setInternalSortField] = useState<string | null>(sortField ?? null);
  const [internalSortDirection, setInternalSortDirection] = useState<SortDirection>(
    sortDirection ?? null,
  );

  const activeSortField = sortField !== undefined ? sortField : internalSortField;
  const activeSortDirection = sortDirection !== undefined ? sortDirection : internalSortDirection;

  // Filter visible columns (exclude hidden)
  const visibleColumns = useMemo(
    () => columns.filter((col) => !col.hidden),
    [columns],
  );

  // Sorting Handler
  const handleHeaderSort = (column: ColumnDef<T>) => {
    if (!column.sortable) return;

    const key = column.sortKey || (typeof column.accessorKey === "string" ? column.accessorKey : column.id);
    if (!key) return;

    let nextDirection: SortDirection = "asc";
    if (activeSortField === key) {
      if (activeSortDirection === "asc") nextDirection = "desc";
      else if (activeSortDirection === "desc") nextDirection = null;
      else nextDirection = "asc";
    }

    if (onSort) {
      onSort(nextDirection ? key : "", nextDirection);
    } else {
      setInternalSortField(nextDirection ? key : null);
      setInternalSortDirection(nextDirection);
    }
  };

  // Client-side sorted data
  const sortedData = useMemo(() => {
    if (!data.length || onSort || !activeSortField || !activeSortDirection) {
      return data;
    }

    return [...data].sort((a, b) => {
      const aVal = getNestedValue(a, activeSortField);
      const bVal = getNestedValue(b, activeSortField);
      return compareValues(aVal, bVal, activeSortDirection);
    });
  }, [data, onSort, activeSortField, activeSortDirection]);

  // Determine effective pagination mode
  const effectivePaginationMode = paginationMode ?? (pagination ? "client" : "none");

  // Client-side paginated data
  const displayedData = useMemo(() => {
    if (effectivePaginationMode !== "client" || !pagination) {
      return sortedData;
    }

    const { currentPage, pageSize } = pagination;
    const startIndex = (currentPage - 1) * pageSize;
    return sortedData.slice(startIndex, startIndex + pageSize);
  }, [sortedData, effectivePaginationMode, pagination]);

  // Alignment styling helper
  const getAlignClass = (align?: "left" | "center" | "right") => {
    switch (align) {
      case "center":
        return "text-center";
      case "right":
        return "text-right";
      default:
        return "text-left";
    }
  };

  // Cell padding based on dense mode
  const cellPaddingClass = dense ? "px-3 py-2 text-xs" : "px-4 py-3.5 text-xs sm:text-sm";

  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs",
        className,
      )}
    >
      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 border-b border-red-200 bg-red-50 p-4 text-xs font-medium text-red-800"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
          {retryAction && (
            <button
              type="button"
              onClick={retryAction}
              className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {/* Table Container with Horizontal Scroll */}
      <div className="relative w-full overflow-x-auto">
        <table
          className={cn(
            "min-w-full divide-y divide-slate-200 border-collapse text-left",
            tableClassName,
          )}
        >
          {caption && <caption className="sr-only">{caption}</caption>}

          {/* Table Header */}
          <thead
            className={cn(
              "bg-slate-50/90 font-semibold uppercase tracking-wider text-slate-600 text-[11px]",
              stickyHeader && "sticky top-0 z-10 backdrop-blur-xs",
              headerClassName,
            )}
          >
            <tr>
              {visibleColumns.map((col, colIndex) => {
                const colKey = col.sortKey || (typeof col.accessorKey === "string" ? col.accessorKey : col.id);
                const isSorted = Boolean(colKey && activeSortField === colKey && activeSortDirection);
                const isSortable = Boolean(col.sortable && colKey);

                return (
                  <th
                    key={col.id || String(col.accessorKey) || colIndex}
                    scope="col"
                    style={{
                      width: col.width,
                      minWidth: col.minWidth,
                      maxWidth: col.maxWidth,
                    }}
                    className={cn(
                      cellPaddingClass,
                      getAlignClass(col.align),
                      isSortable && "cursor-pointer select-none hover:bg-slate-100/80 transition-colors",
                      col.headerClassName,
                    )}
                    onClick={() => isSortable && handleHeaderSort(col)}
                    onKeyDown={(e) => {
                      if (isSortable && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        handleHeaderSort(col);
                      }
                    }}
                    tabIndex={isSortable ? 0 : undefined}
                    aria-sort={
                      isSorted
                        ? activeSortDirection === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                  >
                    <div
                      className={cn(
                        "inline-flex items-center gap-1.5",
                        col.align === "right" && "justify-end",
                        col.align === "center" && "justify-center",
                      )}
                    >
                      <span>
                        {typeof col.header === "function"
                          ? col.header({ column: col })
                          : col.header}
                      </span>

                      {isSortable && (
                        <span className="shrink-0 text-slate-400">
                          {isSorted ? (
                            activeSortDirection === "asc" ? (
                              <ArrowUp className="h-3.5 w-3.5 text-[#1b2e4b]" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5 text-[#1b2e4b]" />
                            )
                          ) : (
                            <ChevronsUpDown className="h-3.5 w-3.5 opacity-40 hover:opacity-100" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          {/* Table Body */}
          <tbody
            className={cn(
              "divide-y divide-slate-100 bg-white text-slate-700",
              bodyClassName,
            )}
          >
            {isLoading ? (
              // Loading Skeleton Placeholder Rows
              Array.from({ length: skeletonRows }).map((_, rIdx) => (
                <tr key={`skeleton-row-${rIdx}`} className="border-b border-slate-100 last:border-0">
                  {visibleColumns.map((col, cIdx) => (
                    <td key={`skeleton-cell-${rIdx}-${cIdx}`} className={cellPaddingClass}>
                      <Skeleton className="h-4 w-full max-w-[80%] rounded" />
                    </td>
                  ))}
                </tr>
              ))
            ) : displayedData.length > 0 ? (
              // Data Rows
              displayedData.map((row, rowIndex) => {
                const rowKey = getRowKey ? getRowKey(row, rowIndex) : (row as { id?: string | number })?.id ?? rowIndex;
                const customRowClass = typeof rowClassName === "function" ? rowClassName(row, rowIndex) : rowClassName;

                return (
                  <tr
                    key={rowKey}
                    onClick={() => onRowClick?.(row, rowIndex)}
                    className={cn(
                      "transition-colors",
                      striped && rowIndex % 2 === 1 && "bg-slate-50/40",
                      hoverable && "hover:bg-slate-50/70",
                      onRowClick && "cursor-pointer focus-within:bg-blue-50/40 focus:outline-none",
                      customRowClass,
                    )}
                  >
                    {visibleColumns.map((col, colIndex) => {
                      // Extract cell value via accessorFn or accessorKey
                      let value: unknown;
                      if (col.accessorFn) {
                        value = col.accessorFn(row);
                      } else if (col.accessorKey) {
                        value = getNestedValue(row, String(col.accessorKey));
                      }

                      return (
                        <td
                          key={col.id || String(col.accessorKey) || colIndex}
                          style={{
                            width: col.width,
                            minWidth: col.minWidth,
                            maxWidth: col.maxWidth,
                          }}
                          className={cn(
                            cellPaddingClass,
                            getAlignClass(col.align),
                            col.className,
                          )}
                        >
                          {col.cell
                            ? col.cell({ row, value, index: rowIndex })
                            : (value as React.ReactNode) ?? null}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            ) : null}
          </tbody>
        </table>
      </div>

      {/* Empty State */}
      {!isLoading && displayedData.length === 0 && (
        <div className="p-8 sm:p-12 text-center">
          {emptyState ? (
            emptyState
          ) : (
            <div className="mx-auto flex max-w-sm flex-col items-center justify-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-slate-400 border border-slate-200 shadow-2xs">
                {emptyIcon || <Inbox className="h-6 w-6 text-slate-400" />}
              </div>
              <p className="mt-3 text-xs sm:text-sm font-semibold text-slate-700">
                {emptyMessage}
              </p>
              {emptyAction && <div className="mt-4">{emptyAction}</div>}
            </div>
          )}
        </div>
      )}

      {/* Pagination Footer */}
      {pagination && (effectivePaginationMode === "client" || effectivePaginationMode === "server") && (
        <div className="border-t border-slate-100 bg-white">
          <ReusablePagination {...pagination} />
        </div>
      )}
    </div>
  );
}

export default ReusableTable;

