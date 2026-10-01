// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import useSearchMapNavigation from "./useSearchMapNavigation";

afterEach(cleanup);
function Harness() {
  const { mapOpen, setMapOpen } = useSearchMapNavigation();
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output>
        {location.pathname}
        {location.search}
      </output>
      <p>{mapOpen ? "Map open" : "Search open"}</p>
      <button onClick={() => setMapOpen(true)}>Open</button>
      <button onClick={() => setMapOpen(false)}>Close</button>
      <button onClick={() => navigate(-1)}>Browser back</button>
      <button onClick={() => navigate(1)}>Browser forward</button>
    </>
  );
}

it("returns to the same search with browser back and supports forward", () => {
  render(
    <MemoryRouter initialEntries={["/search?destination=Goa&guests=2"]}>
      <Harness />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText("Open"));
  expect(screen.getByText("Map open")).toBeTruthy();
  fireEvent.click(screen.getByText("Browser back"));
  expect(screen.getByText("Search open")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("/search?destination=Goa&guests=2");
  fireEvent.click(screen.getByText("Browser forward"));
  expect(screen.getByText("Map open")).toBeTruthy();
  fireEvent.click(screen.getByText("Close"));
  expect(screen.getByText("Search open")).toBeTruthy();
});

it("closes a directly opened map URL without leaving search", () => {
  render(
    <MemoryRouter initialEntries={["/search?destination=Goa&map=1&guests=2"]}>
      <Harness />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText("Close"));
  expect(screen.getByText("Search open")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe("/search?destination=Goa&guests=2");
});
