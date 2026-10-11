// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SearchBar } from "./SearchBar";

vi.mock("@/services/propertyService", () => ({
  publicPropertyRepository: { search: vi.fn() },
}));
vi.mock("@/services/locationSearch", () => ({
  searchLocationSuggestions: vi.fn().mockResolvedValue([]),
}));
afterEach(cleanup);

it("rejects identical check-in and check-out before submitting", () => {
  const onSearch = vi.fn();
  render(<SearchBar onSearch={onSearch} />);
  fireEvent.change(screen.getByLabelText("Check-in"), { target: { value: "2026-10-15" } });
  fireEvent.change(screen.getByLabelText("Check-out"), { target: { value: "2026-10-15" } });
  fireEvent.submit(screen.getByRole("button", { name: "Search" }).closest("form")!);
  expect(onSearch).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toContain("after check-in");
});
