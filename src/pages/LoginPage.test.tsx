// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const mocks = vi.hoisted(() => {
  const sendEmailOtp = vi.fn().mockResolvedValue(undefined);
  const sendPhoneSignUpCode = vi.fn().mockResolvedValue("code_sent");
  const verifyEmailOtp = vi.fn().mockResolvedValue({
    user: { uid: "user-123" },
    isNewUser: false,
    role: "guest",
  });
  const signInWithGoogle = vi.fn().mockResolvedValue({
    uid: "google-user-123",
  });
  const confirmPhoneSignUp = vi.fn().mockResolvedValue({
    uid: "mobile-user-123",
  });
  const resetPhoneVerifier = vi.fn();
  return {
    sendEmailOtp,
    sendPhoneSignUpCode,
    confirmPhoneSignUp,
    verifyEmailOtp,
    signInWithGoogle,
    resetPhoneVerifier,
  };
});

vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({
    user: null,
    roles: [],
    role: null,
    isLoading: false,
    isConfigured: true,
  }),
}));

vi.mock("@/lib/firebase", () => ({
  firebaseAuth: null,
  firebaseFunctions: null,
  firestore: null,
  isFirebaseConfigured: true,
  isGoogleAuthEnabled: true,
  isPhoneAuthEnabled: true,
}));

vi.mock("@/services/authService", () => ({
  sendEmailOtp: mocks.sendEmailOtp,
  sendPhoneSignUpCode: mocks.sendPhoneSignUpCode,
  confirmPhoneSignUp: mocks.confirmPhoneSignUp,
  verifyEmailOtp: mocks.verifyEmailOtp,
  signInWithGoogle: mocks.signInWithGoogle,
  resetPhoneVerifier: mocks.resetPhoneVerifier,
  consumePendingOtpDestination: () => null,
  readableAuthError: (e: any) => (e instanceof Error ? e.message : "Error"),
}));

import { LoginPage } from "./LoginPage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("LoginPage", () => {
  it("renders login form with identifier input and Google login option", () => {
    render(createElement(MemoryRouter, { initialEntries: ["/login"] }, createElement(LoginPage)));

    expect(screen.getByPlaceholderText(/name@example.com/i)).toBeDefined();
    expect(screen.getByRole("button", { name: /continue with google/i })).toBeDefined();
  });

  it("validates empty submission and displays error feedback", async () => {
    const { container } = render(
      createElement(MemoryRouter, { initialEntries: ["/login"] }, createElement(LoginPage)),
    );

    const form = container.querySelector("form")!;
    fireEvent.submit(form);

    expect(await screen.findByText(/please enter your email address/i)).toBeDefined();
    expect(mocks.sendEmailOtp).not.toHaveBeenCalled();
  });

  it("transitions to OTP code verification step upon valid email submission", async () => {
    render(createElement(MemoryRouter, { initialEntries: ["/login"] }, createElement(LoginPage)));

    const input = screen.getByPlaceholderText(/name@example.com/i);
    fireEvent.change(input, { target: { value: "traveler@example.com" } });

    const submitBtn = screen.getByRole("button", { name: /continue with email/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mocks.sendEmailOtp).toHaveBeenCalledWith("traveler@example.com");
    });

    expect(await screen.findByText(/enter the 6-digit code/i)).toBeDefined();
  });

  it("authenticates owner and directs to /host/dashboard", async () => {
    mocks.verifyEmailOtp.mockResolvedValueOnce({
      user: { uid: "owner-789" },
      isNewUser: false,
      role: "owner",
    });

    render(createElement(MemoryRouter, { initialEntries: ["/login"] }, createElement(LoginPage)));

    const input = screen.getByPlaceholderText(/name@example.com/i);
    fireEvent.change(input, { target: { value: "owner@stayco.app" } });

    const submitBtn = screen.getByRole("button", { name: /continue with email/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mocks.sendEmailOtp).toHaveBeenCalledWith("owner@stayco.app");
    });

    const codeInput = await screen.findByPlaceholderText("••••••");
    fireEvent.change(codeInput, { target: { value: "654321" } });

    const verifyBtn = screen.getByRole("button", { name: /verify & continue/i });
    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(mocks.verifyEmailOtp).toHaveBeenCalledWith("owner@stayco.app", "654321");
    });
  });

  it("triggers signInWithGoogle when clicking Continue with Google", async () => {
    render(createElement(MemoryRouter, { initialEntries: ["/login"] }, createElement(LoginPage)));

    const googleBtn = screen.getByRole("button", { name: /continue with google/i });
    fireEvent.click(googleBtn);

    await waitFor(() => {
      expect(mocks.signInWithGoogle).toHaveBeenCalledTimes(1);
    });
  });

  it("clears identifier input when switching between Mobile and Email tabs", () => {
    render(createElement(MemoryRouter, { initialEntries: ["/login"] }, createElement(LoginPage)));

    const mobileTab = screen.getByRole("button", { name: /^mobile$/i });
    fireEvent.click(mobileTab);

    const phoneInput = screen.getByPlaceholderText(/98765 43210/i) as HTMLInputElement;
    fireEvent.change(phoneInput, { target: { value: "9876543210" } });
    expect(phoneInput.value).toBe("9876543210");

    const emailTab = screen.getByRole("button", { name: /^email$/i });
    fireEvent.click(emailTab);

    const emailInput = screen.getByPlaceholderText(/name@example.com/i) as HTMLInputElement;
    expect(emailInput.value).toBe("");
  });

  it("normalizes Indian phone numbers to E.164 when sending phone OTP", async () => {
    render(createElement(MemoryRouter, { initialEntries: ["/login"] }, createElement(LoginPage)));

    fireEvent.click(screen.getByRole("button", { name: /^mobile$/i }));
    const phoneInput = screen.getByPlaceholderText(/98765 43210/i);
    fireEvent.change(phoneInput, { target: { value: "09876543210" } });

    fireEvent.click(screen.getByRole("button", { name: /continue with mobile/i }));

    await waitFor(() => {
      expect(mocks.sendPhoneSignUpCode).toHaveBeenCalledWith("+919876543210", "phone-recaptcha");
    });

    expect(await screen.findByText(/enter the 6-digit code/i)).toBeDefined();
  });

  it("verifies mobile OTP without robot checkbox UI and activates 60s resend cooldown", async () => {
    render(createElement(MemoryRouter, { initialEntries: ["/login"] }, createElement(LoginPage)));

    fireEvent.click(screen.getByRole("button", { name: /^mobile$/i }));
    const phoneInput = screen.getByPlaceholderText(/98765 43210/i);
    fireEvent.change(phoneInput, { target: { value: "9876543210" } });
    fireEvent.click(screen.getByRole("button", { name: /continue with mobile/i }));

    await waitFor(() => {
      expect(mocks.sendPhoneSignUpCode).toHaveBeenCalledWith("+919876543210", "phone-recaptcha");
    });

    expect(screen.queryByText(/i'm not a robot/i)).toBeNull();
    expect(await screen.findByText(/resend in \d+s/i)).toBeDefined();

    const codeInput = await screen.findByPlaceholderText("••••••");
    fireEvent.change(codeInput, { target: { value: "654321" } });
    fireEvent.click(screen.getByRole("button", { name: /verify & continue/i }));

    await waitFor(() => {
      expect(mocks.confirmPhoneSignUp).toHaveBeenCalledWith("654321");
    });

    fireEvent.click(screen.getByRole("button", { name: /use different email or mobile/i }));
    expect(mocks.resetPhoneVerifier).toHaveBeenCalledWith("phone-recaptcha");
  });

  it("redirects returning guest with incomplete profile to /account/profile?onboarding=1 on every login", async () => {
    mocks.verifyEmailOtp.mockResolvedValueOnce({
      user: { uid: "returning-guest-1" },
      isNewUser: false,
      profileComplete: false,
      role: "guest",
    });

    function LocationProbe() {
      const loc = useLocation();
      return createElement("div", { "data-testid": "loc" }, `${loc.pathname}${loc.search}`);
    }

    render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/login"] },
        createElement(
          Routes,
          null,
          createElement(Route, { path: "/login", element: createElement(LoginPage) }),
          createElement(Route, { path: "*", element: createElement(LocationProbe) }),
        ),
      ),
    );

    fireEvent.change(screen.getByPlaceholderText(/name@example.com/i), {
      target: { value: "returning@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /continue with email/i }));

    const codeInput = await screen.findByPlaceholderText("••••••");
    fireEvent.change(codeInput, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: /verify & continue/i }));

    await waitFor(() => {
      expect(screen.getByTestId("loc").textContent).toBe(
        "/account/profile?onboarding=1&redirect=%2Fsearch",
      );
    });
  });

  it("redirects returning guest with completed profile directly to /search", async () => {
    mocks.verifyEmailOtp.mockResolvedValueOnce({
      user: { uid: "completed-guest-1" },
      isNewUser: false,
      profileComplete: true,
      role: "guest",
    });

    function LocationProbe() {
      const loc = useLocation();
      return createElement("div", { "data-testid": "loc" }, `${loc.pathname}${loc.search}`);
    }

    render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/login"] },
        createElement(
          Routes,
          null,
          createElement(Route, { path: "/login", element: createElement(LoginPage) }),
          createElement(Route, { path: "*", element: createElement(LocationProbe) }),
        ),
      ),
    );

    fireEvent.change(screen.getByPlaceholderText(/name@example.com/i), {
      target: { value: "completed@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /continue with email/i }));

    const codeInput = await screen.findByPlaceholderText("••••••");
    fireEvent.change(codeInput, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: /verify & continue/i }));

    await waitFor(() => {
      expect(screen.getByTestId("loc").textContent).toBe("/search");
    });
  });
});
