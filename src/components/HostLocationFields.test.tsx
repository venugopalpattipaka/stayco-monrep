// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import HostLocationFields from "./HostLocationFields";

afterEach(cleanup);
it("provides linked city suggestions and fills their state", () => {
  const onChange = vi.fn();
  render(<HostLocationFields city="" state="" onChange={onChange} />);
  const city = screen.getByLabelText("City *");
  const list = document.getElementById(city.getAttribute("list")!);
  expect(list?.querySelector('option[value="Warangal"]')).not.toBeNull();
  fireEvent.change(city, { target: { value: "Warangal" } });
  expect(onChange).toHaveBeenLastCalledWith({ city: "Warangal", state: "Telangana" });
  fireEvent.change(city, { target: { value: "coorg" } });
  expect(onChange).toHaveBeenLastCalledWith({ city: "coorg", state: "Karnataka" });
});
it("allows unlisted cities and manual state corrections", () => {
  const onChange = vi.fn();
  render(<HostLocationFields city="" state="Telangana" onChange={onChange} />);
  fireEvent.change(screen.getByLabelText("City *"), { target: { value: "My village" } });
  expect(onChange).toHaveBeenLastCalledWith({ city: "My village" });
  fireEvent.change(screen.getByLabelText("State *"), { target: { value: "Karnataka" } });
  expect(onChange).toHaveBeenLastCalledWith({ state: "Karnataka" });
});
