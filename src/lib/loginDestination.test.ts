import { describe, expect, it } from "vitest";
import { loginDestination } from "./loginDestination";
describe("email login destinations", () => {
  it("preserves relative paths, queries and fragments for guests and hosts", () => {
    for (const host of [false, true]) {
      expect(loginDestination("/account/bookings/abc?tab=receipt#details", false, host)).toBe(
        "/account/bookings/abc?tab=receipt#details",
      );
      expect(loginDestination("/search/../account/profile", false, host)).toBe("/account/profile");
    }
    expect(loginDestination(null, false, false)).toBe("/search");
  });
  it("rejects unsafe redirects for every account type", () => {
    for (const target of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/admin\n",
      "javascript:alert(1)",
      "relative/path",
    ]) {
      expect(loginDestination(target, false, false)).toBe("/search");
      expect(loginDestination(target, false, true)).toBe("/host/dashboard");
      expect(loginDestination(target, true, false)).toBe("/admin");
    }
  });
  it("preserves staff record links and role defaults", () => {
    expect(loginDestination("/admin/support?record=abc", true, false)).toBe(
      "/admin/support?record=abc",
    );
    expect(loginDestination(null, true, false)).toBe("/admin");
    expect(loginDestination(null, false, true)).toBe("/host/dashboard");
    expect(loginDestination("/account/profile", false, false)).toBe("/account/profile");
  });
  it("rejects external redirects and non-admin staff destinations", () => {
    for (const target of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/admin/../../search",
      "/search",
    ])
      expect(loginDestination(target, true, false)).toBe("/admin");
  });
  it("routes owners to host dashboard by default like admin portal", () => {
    expect(loginDestination("/", false, true)).toBe("/host/dashboard");
    expect(loginDestination("/search", false, true)).toBe("/host/dashboard");
    expect(loginDestination("/host", false, true)).toBe("/host/dashboard");
    expect(loginDestination("/host/calendar", false, true)).toBe("/host/calendar");
    expect(loginDestination("/host/bookings", false, true)).toBe("/host/bookings");
    expect(loginDestination("/host/earnings", false, true)).toBe("/host/earnings");
    expect(loginDestination(null, false, true)).toBe("/host/dashboard");
  });
  it("routes supervisors to host dashboard by default", () => {
    expect(loginDestination("/", false, false, true)).toBe("/host/dashboard");
    expect(loginDestination("/search", false, false, true)).toBe("/host/dashboard");
    expect(loginDestination(null, false, false, true)).toBe("/host/dashboard");
    expect(loginDestination("/host/calendar", false, false, true)).toBe("/host/calendar");
    expect(loginDestination("/host/bookings", false, false, true)).toBe("/host/bookings");
  });
});
