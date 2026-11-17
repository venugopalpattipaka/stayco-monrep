// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SearchBar } from "./SearchBar";

const propertySearch = vi.hoisted(() => vi.fn().mockResolvedValue({ items: [] }));

vi.mock("@/services/propertyService", () => ({
  publicPropertyRepository: { search: propertySearch },
}));
vi.mock("@/services/locationSearch", () => ({
  searchLocationSuggestions: vi.fn().mockResolvedValue([]),
}));
beforeEach(() => {
  propertySearch.mockReset();
  propertySearch.mockResolvedValue({ items: [] });
});
afterEach(cleanup);

it("rejects identical check-in and check-out before submitting", () => {
  const onSearch = vi.fn();
  render(<SearchBar onSearch={onSearch} />);
  fireEvent.change(screen.getByLabelText("Check-in"), { target: { value: "2027-10-15" } });
  fireEvent.change(screen.getByLabelText("Check-out"), { target: { value: "2027-10-15" } });
  fireEvent.submit(screen.getByRole("button", { name: "Search" }).closest("form")!);
  expect(onSearch).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toContain("after check-in");
});

it("exposes the destination suggestions as an editable combobox", async () => {
  propertySearch.mockResolvedValueOnce({
    items: [{ title: "Bandra House", location: "Bandra, Mumbai", region: "Mumbai" }],
  });
  render(<SearchBar onSearch={vi.fn()} />);

  const input = screen.getByRole("combobox", { name: "Destination" });
  expect(input).toHaveAttribute("aria-autocomplete", "list");
  expect(input).toHaveAttribute("aria-controls", "stay-destination-suggestions");
  expect(input).toHaveAttribute("aria-expanded", "false");

  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "Bandra" } });
  const listbox = await screen.findByRole("listbox");
  const options = screen.getAllByRole("option");
  expect(listbox).toHaveAttribute("id", "stay-destination-suggestions");
  expect(input).toHaveAttribute("aria-expanded", "true");

  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(input).toHaveAttribute("aria-activedescendant", options[0].id);
  const selectedLabel = options[0].querySelector("span.text-sm")?.textContent?.trim();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input).toHaveValue(selectedLabel);
});

it("closes destination suggestions on Escape without trapping focus", async () => {
  propertySearch.mockResolvedValueOnce({
    items: [{ title: "Bandra House", location: "Bandra, Mumbai", region: "Mumbai" }],
  });
  render(<SearchBar onSearch={vi.fn()} />);
  const input = screen.getByRole("combobox", { name: "Destination" });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "Bandra" } });
  await screen.findByRole("listbox");

  fireEvent.keyDown(input, { key: "Escape" });
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  expect(input).toHaveAttribute("aria-expanded", "false");
});
