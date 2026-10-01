// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import UnitDetailsModal from "./UnitDetailsModal";
import { projectUnitDetails } from "../../functions/src/domain/unitDetails";
afterEach(cleanup);
it("shows saved details and lets guests navigate photos and close", () => {
  const close = vi.fn();
  render(
    <UnitDetailsModal
      onClose={close}
      details={projectUnitDetails({
        name: "Cottage",
        description: "Garden-facing room",
        roomSize: 25,
        amenities: ["WiFi"],
        images: ["https://example.invalid/1.jpg", "https://example.invalid/2.jpg"],
      })}
    />,
  );
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(screen.getByText("Garden-facing room")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Next image" }));
  expect(screen.getByAltText("Cottage, image 2").getAttribute("src")).toContain("2.jpg");
  fireEvent.keyDown(window, { key: "Escape" });
  expect(close).toHaveBeenCalled();
});
it("uses an honest empty gallery when no photos exist", () => {
  render(<UnitDetailsModal onClose={() => {}} details={projectUnitDetails({ name: "Cottage" })} />);
  expect(screen.getByText("No unit photos added yet.")).toBeTruthy();
});
