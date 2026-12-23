// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
const api = vi.hoisted(() => ({ property: vi.fn(), start: vi.fn() }));
vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({
    user: { uid: "guest", displayName: "Guest", email: "guest@example.com" },
    isConfigured: true,
  }),
}));
vi.mock("@/services/propertyService", () => ({
  publicPropertyRepository: { getBySlug: api.property },
}));
vi.mock("@/services/individualBookingService", () => ({ startIndividualBooking: api.start }));
vi.mock("@/services/bookingService", () => ({
  startBooking: api.start,
  openRazorpayCheckout: vi.fn(),
  loadRazorpay: vi.fn().mockResolvedValue(undefined),
}));
import { CheckoutPage } from "./CheckoutPage";
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});
function verifyDemoPhoneOtp(phone = "9876543210") {
  fireEvent.change(screen.getByLabelText("Phone"), { target: { value: phone } });
  fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));
  fireEvent.change(screen.getByLabelText("Mobile verification OTP"), {
    target: { value: "123456" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Verify OTP" }));
}
function renderCheckout() {
  render(
    <MemoryRouter
      initialEntries={["/checkout/p?checkIn=2030-01-10&checkOut=2030-01-12&unitId=u&unitTypeId=t"]}
    >
      <Routes>
        <Route path="/checkout/:propertyId" element={<CheckoutPage />} />
        <Route path="/booking/:id" element={<p>Booking created</p>} />
      </Routes>
    </MemoryRouter>,
  );
  verifyDemoPhoneOtp();
  fireEvent.click(screen.getByLabelText(/I accept StayCo/));
  fireEvent.click(screen.getByRole("button", { name: "Continue to secure payment" }));
}
it("shows saved house rules before creating a booking and requires agreement", async () => {
  api.property.mockResolvedValue({
    title: "Chosen stay",
    houseRules: ["No loud music after 10 PM"],
  });
  api.start.mockResolvedValue({ mode: "request", bookingId: "b" });
  renderCheckout();
  await screen.findByText("No loud music after 10 PM");
  expect(api.property).toHaveBeenCalledWith("p");
  const confirm = screen.getByRole("button", { name: "Agree & continue to payment" });
  expect(confirm).toHaveProperty("disabled", true);
  expect(api.start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText(/I have reviewed the house rules/));
  fireEvent.click(confirm);
  await screen.findByText("Booking created");
  expect(api.start).toHaveBeenCalledTimes(1);
});
it("blocks payment when house rules cannot be loaded", async () => {
  api.property.mockRejectedValue(new Error("offline"));
  renderCheckout();
  await screen.findByText("Could not load the property house rules. Please retry.");
  expect(screen.getByRole("button", { name: "Agree & continue to payment" })).toHaveProperty(
    "disabled",
    true,
  );
  expect(api.start).not.toHaveBeenCalled();
});
it("bypasses house rules agreement and proceeds directly when property has no house rules", async () => {
  api.property.mockResolvedValue({
    title: "Vruksha Vihaar Nature Stay",
    houseRules: [],
  });
  api.start.mockResolvedValue({ mode: "request", bookingId: "b-no-rules" });
  render(
    <MemoryRouter
      initialEntries={["/checkout/p?checkIn=2030-01-10&checkOut=2030-01-12&unitId=u&unitTypeId=t"]}
    >
      <Routes>
        <Route path="/checkout/:propertyId" element={<CheckoutPage />} />
        <Route path="/booking/:id" element={<p>Booking created directly</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText(/Vruksha Vihaar/);
  verifyDemoPhoneOtp();
  fireEvent.click(screen.getByLabelText(/I accept StayCo/));
  fireEvent.click(screen.getByRole("button", { name: "Continue to secure payment" }));

  await screen.findByText("Booking created directly");
  expect(api.start).toHaveBeenCalledTimes(1);
});
it("blocks booking submission until mobile number is verified with demo OTP 123456", async () => {
  api.property.mockResolvedValue({
    title: "Vruksha Vihaar Nature Stay",
    houseRules: [],
  });
  api.start.mockResolvedValue({ mode: "request", bookingId: "b-otp-verified" });
  render(
    <MemoryRouter
      initialEntries={["/checkout/p?checkIn=2030-01-10&checkOut=2030-01-12&unitId=u&unitTypeId=t"]}
    >
      <Routes>
        <Route path="/checkout/:propertyId" element={<CheckoutPage />} />
        <Route path="/booking/:id" element={<p>Booking created after OTP</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText(/Vruksha Vihaar/);
  fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "9876543210" } });
  fireEvent.click(screen.getByLabelText(/I accept StayCo/));
  fireEvent.click(screen.getByRole("button", { name: "Continue to secure payment" }));

  expect(
    await screen.findByText(
      "Please verify your mobile number with OTP before continuing to payment.",
    ),
  ).toBeTruthy();
  expect(api.start).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));
  expect(screen.getByText("123456")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Mobile verification OTP"), {
    target: { value: "000000" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Verify OTP" }));
  expect(screen.getByText("Invalid OTP. Use demo code 123456 to verify.")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Mobile verification OTP"), {
    target: { value: "123456" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Verify OTP" }));
  expect(screen.getByText("Mobile number verified")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Continue to secure payment" }));
  await screen.findByText("Booking created after OTP");
  expect(api.start).toHaveBeenCalledTimes(1);
});
