import type { ReactNode } from "react";

export type ColumnAlign = "left" | "center" | "right";
export type SortDirection = "asc" | "desc" | null;

export interface ColumnDef<T> {
  /**
   * Unique identifier for the column. Defaults to accessorKey if not provided.
   */
  id?: string;

  /**
   * Header title or render function for the column header.
   */
  header: ReactNode | ((context: { column: ColumnDef<T> }) => ReactNode);

  /**
   * Property name or dot-separated nested path in the row object (e.g. 'guestDetails.fullName').
   */
  accessorKey?: keyof T | string;

  /**
   * Custom accessor function to extract the value from the row.
   */
  accessorFn?: (row: T) => unknown;

  /**
   * Custom cell renderer.
   */
  cell?: (context: {
    row: T;
    value: unknown;
    index: number;
  }) => ReactNode;

  /**
   * Text alignment for the column header and cells.
   */
  align?: ColumnAlign;

  /**
   * Width specification (e.g. '120px', '25%', 160).
   */
  width?: string | number;

  /**
   * Minimum width specification.
   */
  minWidth?: string | number;

  /**
   * Maximum width specification.
   */
  maxWidth?: string | number;

  /**
   * Additional CSS classes for the cell `<td>`.
   */
  className?: string;

  /**
   * Additional CSS classes for the header `<th>`.
   */
  headerClassName?: string;

  /**
   * Whether this column supports sorting.
   */
  sortable?: boolean;

  /**
   * Field key used when reporting sort changes or comparing values. Defaults to accessorKey.
   */
  sortKey?: string;

  /**
   * Whether this column is hidden from view.
   */
  hidden?: boolean;
}

export interface PaginationProps {
  /**
   * Current active page (1-indexed).
   */
  currentPage: number;

  /**
   * Number of records displayed per page.
   */
  pageSize: number;

  /**
   * Total number of records across all pages.
   */
  totalRecords: number;

  /**
   * Callback fired when page number changes.
   */
  onPageChange: (page: number) => void;

  /**
   * Callback fired when page size changes.
   */
  onPageSizeChange?: (pageSize: number) => void;

  /**
   * Available page size choices (default: [5, 10, 20, 50]).
   */
  pageSizeOptions?: number[];

  /**
   * Whether to display the page size selector dropdown.
   */
  showPageSizeSelector?: boolean;

  /**
   * Whether to display the "Showing X–Y of Z records" summary text.
   */
  showRecordSummary?: boolean;

  /**
   * Whether the pagination controls are disabled (e.g. during loading).
   */
  disabled?: boolean;

  /**
   * Additional container CSS classes.
   */
  className?: string;

  /**
   * Display size variant.
   */
  size?: "sm" | "md" | "lg";
}

export interface ReusableTableProps<T> {
  /**
   * Data records array to display in the table.
   */
  data: T[];

  /**
   * Column definitions.
   */
  columns: ColumnDef<T>[];

  /**
   * Extracts a unique React key for each row. Defaults to `row.id ?? index`.
   */
  getRowKey?: (row: T, index: number) => string | number;

  /**
   * Whether the table is currently loading data. Displays skeleton placeholder rows.
   */
  isLoading?: boolean;

  /**
   * Number of skeleton placeholder rows to render during loading.
   */
  skeletonRows?: number;

  /**
   * Error message or alert to display above or in place of table body.
   */
  error?: ReactNode;

  /**
   * Optional retry callback when an error is present.
   */
  retryAction?: () => void;

  /**
   * Empty state message when `data` is empty and not loading.
   */
  emptyMessage?: ReactNode;

  /**
   * Optional custom icon for the empty state.
   */
  emptyIcon?: ReactNode;

  /**
   * Optional action button or link for the empty state (e.g. "Add record").
   */
  emptyAction?: ReactNode;

  /**
   * Fully custom empty state component.
   */
  emptyState?: ReactNode;

  /**
   * Optional accessible table caption.
   */
  caption?: string;

  /**
   * Whether table headers stick to the top during vertical scrolling.
   */
  stickyHeader?: boolean;

  /**
   * Callback fired when a table row is clicked.
   */
  onRowClick?: (row: T, index: number) => void;

  /**
   * Additional CSS classes for rows, or a function calculating row class.
   */
  rowClassName?: string | ((row: T, index: number) => string);

  /**
   * Outer card/wrapper CSS classes.
   */
  className?: string;

  /**
   * `<table>` element CSS classes.
   */
  tableClassName?: string;

  /**
   * `<thead>` element CSS classes.
   */
  headerClassName?: string;

  /**
   * `<tbody>` element CSS classes.
   */
  bodyClassName?: string;

  /**
   * Whether alternating rows have zebra striping.
   */
  striped?: boolean;

  /**
   * Whether rows highlight on hover (default: true).
   */
  hoverable?: boolean;

  /**
   * Whether table cells use compact padding.
   */
  dense?: boolean;

  /**
   * Currently active sort field key.
   */
  sortField?: string | null;

  /**
   * Currently active sort direction ('asc' | 'desc' | null).
   */
  sortDirection?: SortDirection;

  /**
   * Callback fired when a sortable column header is clicked.
   * If omitted, client-side sorting is performed automatically.
   */
  onSort?: (field: string, direction: SortDirection) => void;

  /**
   * Optional pagination configuration.
   */
  pagination?: PaginationProps;

  /**
   * Pagination mode:
   * - 'client': table slices `data` in memory based on `pagination.currentPage` and `pagination.pageSize`.
   * - 'server': table assumes `data` already represents the current server page.
   * - 'none': no pagination controls or slicing.
   */
  paginationMode?: "client" | "server" | "none";
}

