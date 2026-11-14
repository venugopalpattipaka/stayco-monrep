// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ReusableTable } from "./ReusableTable";
import type { ColumnDef } from "./table.types";

interface TestRow {
  id: string;
  name: string;
  city: string;
  price: number;
}

const sampleData: TestRow[] = [
  { id: "1", name: "Sunset Villa", city: "Goa", price: 12000 },
  { id: "2", name: "Mountain Retreat", city: "Manali", price: 8500 },
  { id: "3", name: "Green Valley Farm", city: "Vikarabad", price: 6000 },
  { id: "4", name: "Heritage Haveli", city: "Jaipur", price: 15000 },
];

const columns: ColumnDef<TestRow>[] = [
  {
    id: "name",
    header: "Property Name",
    accessorKey: "name",
    sortable: true,
  },
  {
    id: "city",
    header: "Location",
    accessorKey: "city",
    sortable: true,
  },
  {
    id: "price",
    header: "Price",
    accessorKey: "price",
    align: "right",
    sortable: true,
    cell: ({ value }) => `₹${value}`,
  },
];

describe("ReusableTable Component", () => {
  afterEach(cleanup);

  it("renders table headers and rows accurately", () => {
    render(<ReusableTable data={sampleData} columns={columns} />);

    // Headers
    expect(screen.getByText("Property Name")).toBeTruthy();
    expect(screen.getByText("Location")).toBeTruthy();
    expect(screen.getByText("Price")).toBeTruthy();

    // Data
    expect(screen.getByText("Sunset Villa")).toBeTruthy();
    expect(screen.getByText("Goa")).toBeTruthy();
    expect(screen.getByText("₹12000")).toBeTruthy();
  });

  it("sorts rows client-side when clicking sortable column headers", () => {
    render(<ReusableTable data={sampleData} columns={columns} />);

    const nameHeader = screen.getByText("Property Name");

    // Click to sort ascending
    fireEvent.click(nameHeader);
    const cellsAsc = screen.getAllByRole("cell");
    expect(cellsAsc[0].textContent).toBe("Green Valley Farm");

    // Click to sort descending
    fireEvent.click(nameHeader);
    const cellsDesc = screen.getAllByRole("cell");
    expect(cellsDesc[0].textContent).toBe("Sunset Villa");
  });

  it("calls onSort when server-side sorting callback is provided", () => {
    const handleSort = vi.fn();
    render(<ReusableTable data={sampleData} columns={columns} onSort={handleSort} />);

    const priceHeader = screen.getByText("Price");
    fireEvent.click(priceHeader);

    expect(handleSort).toHaveBeenCalledWith("price", "asc");
  });

  it("supports client-side pagination", () => {
    const handlePageChange = vi.fn();

    render(
      <ReusableTable
        data={sampleData}
        columns={columns}
        pagination={{
          currentPage: 1,
          pageSize: 2,
          totalRecords: sampleData.length,
          onPageChange: handlePageChange,
        }}
      />,
    );

    // Only 2 items should be rendered on page 1
    expect(screen.getByText("Sunset Villa")).toBeTruthy();
    expect(screen.getByText("Mountain Retreat")).toBeTruthy();
    expect(screen.queryByText("Green Valley Farm")).toBeNull();
    expect(screen.queryByText("Heritage Haveli")).toBeNull();

    // Next page button is functional
    const nextBtn = screen.getByRole("button", { name: "Next page" });
    fireEvent.click(nextBtn);
    expect(handlePageChange).toHaveBeenCalledWith(2);
  });

  it("renders loading skeleton rows when isLoading is true", () => {
    render(<ReusableTable data={[]} columns={columns} isLoading={true} skeletonRows={3} />);

    // When loading, data rows are not present and skeleton container is rendered
    expect(screen.queryByText("No records found.")).toBeNull();
  });

  it("renders empty message when data is empty and not loading", () => {
    render(<ReusableTable data={[]} columns={columns} emptyMessage="No stays found." />);

    expect(screen.getByText("No stays found.")).toBeTruthy();
  });

  it("renders error banner and calls retryAction", () => {
    const handleRetry = vi.fn();

    render(
      <ReusableTable
        data={[]}
        columns={columns}
        error="Network error while fetching."
        retryAction={handleRetry}
      />,
    );

    expect(screen.getByText("Network error while fetching.")).toBeTruthy();

    const retryBtn = screen.getByRole("button", { name: /retry/i });
    fireEvent.click(retryBtn);
    expect(handleRetry).toHaveBeenCalledTimes(1);
  });

  it("handles row clicks when onRowClick is provided", () => {
    const handleRowClick = vi.fn();

    render(<ReusableTable data={sampleData} columns={columns} onRowClick={handleRowClick} />);

    const firstRowText = screen.getByText("Sunset Villa");
    fireEvent.click(firstRowText);

    expect(handleRowClick).toHaveBeenCalledWith(sampleData[0], 0);
  });
});

