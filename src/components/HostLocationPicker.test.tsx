// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import HostLocationPicker, { validCoordinates } from "./HostLocationPicker";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("accepts coordinate boundaries and rejects missing or invalid coordinates", () => {
  expect(validCoordinates(0, 0)).toBe(true);
  expect(validCoordinates(-90, 180)).toBe(true);
  for (const pair of [
    [null, 20],
    [91, 20],
    [20, 181],
    [NaN, 20],
    [20, Infinity],
    ["20", 20],
  ]) {
    expect(validCoordinates(pair[0], pair[1])).toBe(false);
  }
});

it("restores, changes and clears the selected pin", () => {
  function Harness() {
    const [point, setPoint] = useState<{ latitude: number | null; longitude: number | null }>({
      latitude: 17.98,
      longitude: 79.6,
    });
    return <HostLocationPicker {...point} onChange={setPoint} />;
  }
  render(<Harness />);
  expect(screen.getByRole("status").textContent).toContain("17.980000, 79.600000");
  fireEvent.change(screen.getByLabelText("Latitude"), { target: { value: "18.1" } });
  fireEvent.click(screen.getByRole("button", { name: "Set pin" }));
  expect(screen.getByRole("status").textContent).toContain("18.100000, 79.600000");
  fireEvent.click(screen.getByRole("button", { name: "Clear pin" }));
  expect(screen.getByRole("status").textContent).toContain("No pin selected");
});

it("does not save blank coordinates or request device location automatically", () => {
  const getCurrentPosition = vi.fn();
  vi.stubGlobal("navigator", { geolocation: { getCurrentPosition }, platform: "", userAgent: "" });
  const onChange = vi.fn();
  render(<HostLocationPicker latitude={null} longitude={null} onChange={onChange} />);
  expect(getCurrentPosition).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Set pin" }));
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toContain("Enter a latitude");
  fireEvent.click(screen.getByRole("button", { name: "Use my current location" }));
  expect(getCurrentPosition).toHaveBeenCalledOnce();
});
