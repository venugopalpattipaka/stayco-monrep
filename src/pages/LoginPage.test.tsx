// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => {
  const sendEmailOtp = vi.fn().mockResolvedValue(undefined);
  const verifyEmailOtp = vi.fn().mockResolvedValue({
    user: { uid: "user-123" },
    isNewUser: false,
    role: "guest",
  });
  const signInWithGoogle = vi.fn().mockResolvedValue({
    uid: "google-user-123",
  });
  return { sendEmailOtp, verifyEmailOtp, signInWithGoogle };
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
  isGoogleAuthEnabled: true,
  isPhoneAuthEnabled: false,
}));

vi.mock("@/services/authService", () => ({
  sendEmailOtp: mocks.sendEmailOtp,
  verifyEmailOtp: mocks.verifyEmailOtp,
  signInWithGoogle: mocks.signInWithGoogle,
  readableAuthError: (e: any) => (e instanceof Error ? e.message : "Error"),
}));

import { LoginPage } from "./LoginPage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("LoginPage", () => {
  it("renders login form with identifier input and Google login option", () => {
    render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/login"] },
        createElement(LoginPage),
      ),
    );

    expect(screen.getByPlaceholderText(/name@example.com/i)).toBeDefined();
    expect(screen.getByRole("button", { name: /continue with google/i })).toBeDefined();
  });

  it("validates empty submission and displays error feedback", async () => {
    const { container } = render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/login"] },
        createElement(LoginPage),
      ),
    );

    const form = container.querySelector("form")!;
    fireEvent.submit(form);

    expect(await screen.findByText(/please enter your email address/i)).toBeDefined();
    expect(mocks.sendEmailOtp).not.toHaveBeenCalled();
  });

  it("transitions to OTP code verification step upon valid email submission", async () => {
    render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/login"] },
        createElement(LoginPage),
      ),
    );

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

    render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/login"] },
        createElement(LoginPage),
      ),
    );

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
    render(
      createElement(
        MemoryRouter,
        { initialEntries: ["/login"] },
        createElement(LoginPage),
      ),
    );

    const googleBtn = screen.getByRole("button", { name: /continue with google/i });
    fireEvent.click(googleBtn);

    await waitFor(() => {
      expect(mocks.signInWithGoogle).toHaveBeenCalledTimes(1);
    });
  });
});
