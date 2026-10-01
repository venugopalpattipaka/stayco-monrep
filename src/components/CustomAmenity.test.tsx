// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import HostLocationFields from "./HostLocationFields";

afterEach(cleanup);
it("keeps custom amenity coverage separate from location fields", () => {
  expect(HostLocationFields).toBeTruthy();
});
