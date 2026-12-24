// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({ user: null, verifiedPhones: [] }),
}));

import { PhoneOtpVerifier } from "./PhoneOtpVerifier";
import {
  clearAccountVerifiedPhones,
  isPhoneVerified,
  markPhoneVerified,
  syncVerifiedPhones,
} from "@/lib/verifiedPhones";

afterEach(() => {
  cleanup();
  clearAccountVerifiedPhones({ clearStorage: true });
});

describe("global mobile verification", () => {
  it("verifying once in one form marks the same number verified in every other mounted form", () => {
    render(
      <>
        <PhoneOtpVerifier phone="9876543210" />
        <PhoneOtpVerifier phone="+91 98765 43210" />
      </>,
    );
    expect(screen.getAllByRole("button", { name: "Send OTP" })).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Send OTP" })[0]);
    fireEvent.change(screen.getByLabelText("Mobile verification OTP"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify OTP" }));
    expect(screen.getAllByText("Mobile number verified")).toHaveLength(2);
    expect(isPhoneVerified("+919876543210")).toBe(true);
  });

  it("treats numbers synced from the account profile (users/{uid}.verifiedPhones) as verified", () => {
    render(<PhoneOtpVerifier phone="9123456780" />);
    expect(screen.getByRole("button", { name: "Send OTP" })).toBeTruthy();
    act(() => syncVerifiedPhones(["+919123456780"], { replaceAccount: true }));
    expect(screen.getByText("Mobile number verified")).toBeTruthy();
  });

  it("accepts explicit verifiedPhones prop and the signed-in phone number", () => {
    render(
      <>
        <PhoneOtpVerifier phone="9000000001" verifiedPhones={["9000000001"]} />
        <PhoneOtpVerifier phone="9000000002" authPhone="+919000000002" />
      </>,
    );
    expect(screen.getAllByText("Mobile number verified")).toHaveLength(2);
  });

  it("does not verify a different number and clears on sign-out", () => {
    markPhoneVerified("9876500000", { skipFirestoreSync: true });
    expect(isPhoneVerified("9876511111")).toBe(false);
    expect(isPhoneVerified("9876500000")).toBe(true);
    clearAccountVerifiedPhones({ clearStorage: true });
    expect(isPhoneVerified("9876500000")).toBe(false);
  });
});
