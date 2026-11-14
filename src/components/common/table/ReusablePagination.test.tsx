// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ReusablePagination } from "./ReusablePagination";

describe("ReusablePagination Component", () => {
  afterEach(cleanup);

  it("renders correctly with standard page range", () => {
    const handlePageChange = vi.fn();

    render(
      <ReusablePagination
        currentPage={1}
        pageSize={10}
        totalRecords={50}
        onPageChange={handlePageChange}
      />,
    );

    // Record summary
    expect(screen.getByText("Showing 1–10 of 50 records")).toBeTruthy();

    // Page buttons 1 to 5
    expect(screen.getByRole("button", { name: "Page 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Page 5" })).toBeTruthy();

    // Previous button should be disabled on first page
    expect(screen.getByRole("button", { name: "Previous page" })).toHaveProperty("disabled", true);

    // Next button should be enabled
    expect(screen.getByRole("button", { name: "Next page" })).toHaveProperty("disabled", false);
  });

  it("handles navigation to next, previous, first, and last page", () => {
    const handlePageChange = vi.fn();

    render(
      <ReusablePagination
        currentPage={3}
        pageSize={10}
        totalRecords={100}
        onPageChange={handlePageChange}
      />,
    );

    // Click Next
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(handlePageChange).toHaveBeenCalledWith(4);

    // Click Previous
    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(handlePageChange).toHaveBeenCalledWith(2);

    // Click First
    fireEvent.click(screen.getByRole("button", { name: "First page" }));
    expect(handlePageChange).toHaveBeenCalledWith(1);

    // Click Last
    fireEvent.click(screen.getByRole("button", { name: "Last page" }));
    expect(handlePageChange).toHaveBeenCalledWith(10);
  });

  it("highlights current page with aria-current='page'", () => {
    render(
      <ReusablePagination
        currentPage={2}
        pageSize={10}
        totalRecords={30}
        onPageChange={vi.fn()}
      />,
    );

    const page2Button = screen.getByRole("button", { name: "Page 2" });
    expect(page2Button.getAttribute("aria-current")).toBe("page");

    const page1Button = screen.getByRole("button", { name: "Page 1" });
    expect(page1Button.getAttribute("aria-current")).toBeNull();
  });

  it("triggers onPageSizeChange and resets to page 1", () => {
    const handlePageChange = vi.fn();
    const handlePageSizeChange = vi.fn();

    render(
      <ReusablePagination
        currentPage={3}
        pageSize={10}
        totalRecords={100}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        pageSizeOptions={[10, 25, 50]}
      />,
    );

    const select = screen.getByLabelText("Rows per page");
    fireEvent.change(select, { target: { value: "25" } });

    expect(handlePageSizeChange).toHaveBeenCalledWith(25);
    expect(handlePageChange).toHaveBeenCalledWith(1);
  });

  it("handles empty totalRecords gracefully", () => {
    const handlePageChange = vi.fn();

    render(
      <ReusablePagination
        currentPage={1}
        pageSize={10}
        totalRecords={0}
        onPageChange={handlePageChange}
      />,
    );

    expect(screen.getByText("Showing 0 of 0 records")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Previous page" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Next page" })).toHaveProperty("disabled", true);
  });
});

