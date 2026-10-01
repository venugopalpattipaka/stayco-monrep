import { expect, it } from "vitest";
import { notificationLink } from "./notificationLink";
it("uses the local private booking route, never an external redirect", () => {
  expect(notificationLink("https://stayo-staging.web.app/booking/iu_123")).toBe("/booking/iu_123");
  expect(notificationLink("javascript:alert(1)")).toBeUndefined();
  expect(notificationLink("https://example.com/other")).toBeUndefined();
  expect(notificationLink(undefined)).toBeUndefined();
});
