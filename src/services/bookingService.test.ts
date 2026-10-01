// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
vi.mock("@/lib/firebase", () => ({ firebaseFunctions: null, isFirebaseConfigured: false }));
afterEach(() => {
  document
    .querySelectorAll('script[src*="checkout.razorpay.com"]')
    .forEach((script) => script.remove());
  vi.useRealTimers();
  vi.resetModules();
});
it("shares a single payment script load between preload and checkout", async () => {
  const { loadRazorpay } = await import("./bookingService");
  const first = loadRazorpay();
  const second = loadRazorpay();
  const scripts = document.querySelectorAll('script[src*="checkout.razorpay.com"]');
  expect(scripts).toHaveLength(1);
  scripts[0].dispatchEvent(new Event("load"));
  await Promise.all([first, second]);
});
it("times out a stalled payment script and permits a fresh retry", async () => {
  vi.useFakeTimers();
  const { loadRazorpay } = await import("./bookingService");
  const failed = expect(loadRazorpay()).rejects.toThrow("Payment window could not load");
  await vi.advanceTimersByTimeAsync(15000);
  await failed;
  expect(document.querySelector('script[src*="checkout.razorpay.com"]')).toBeNull();
  const retry = loadRazorpay();
  document.querySelector('script[src*="checkout.razorpay.com"]')!.dispatchEvent(new Event("load"));
  await retry;
});
