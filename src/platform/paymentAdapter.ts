import { Capacitor, registerPlugin } from "@capacitor/core";
import type { CheckoutPlugin } from "capacitor-razorpay";
import { isNativePlatform } from "./runtime";

let nativeCheckoutPlugin: CheckoutPlugin | null = null;

export function getNativeRazorpayCheckout(): CheckoutPlugin {
  if (!nativeCheckoutPlugin) {
    const existing = (Capacitor as { Plugins?: Record<string, unknown> }).Plugins?.Checkout as
      | CheckoutPlugin
      | undefined;
    nativeCheckoutPlugin = existing ?? registerPlugin<CheckoutPlugin>("Checkout");
  }
  return nativeCheckoutPlugin;
}

export type RazorpayCheckoutOptions = {
  key: string;
  orderId: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
};

export type RazorpaySuccessPayload = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

type RazorpayWindow = Window & {
  Razorpay?: new (options: Record<string, unknown>) => { open(): void };
};

let razorpayLoading: Promise<void> | undefined;

/**
 * Preloads Razorpay Web Checkout SDK in browser environments.
 * On native mobile, returns immediately because the native Razorpay SDK is bundled.
 */
export async function preloadRazorpaySdk(): Promise<void> {
  if (isNativePlatform()) return;
  if (typeof window === "undefined") return;
  if ((window as RazorpayWindow).Razorpay) return;
  if (razorpayLoading) return razorpayLoading;

  razorpayLoading = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      reject(
        new Error(
          "Payment window could not load. Check your connection or content blocker and try again.",
        ),
      );
    };
    const timer = setTimeout(fail, 15000);
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    script.onerror = fail;
    document.head.append(script);
  }).catch((error) => {
    razorpayLoading = undefined;
    throw error;
  });

  return razorpayLoading;
}

function parseNativeRazorpayResponse(
  raw: unknown,
  fallbackOrderId: string,
): RazorpaySuccessPayload {
  const payload =
    typeof raw === "string"
      ? (JSON.parse(raw) as Record<string, unknown>)
      : ((raw ?? {}) as Record<string, unknown>);

  const paymentId = String(payload.razorpay_payment_id ?? "");
  const orderId = String(payload.razorpay_order_id ?? fallbackOrderId);
  const signature = String(payload.razorpay_signature ?? "");

  if (!paymentId || !signature) {
    throw new Error("Payment response was incomplete. Please verify your booking status.");
  }

  return {
    razorpay_payment_id: paymentId,
    razorpay_order_id: orderId,
    razorpay_signature: signature,
  };
}

function normalizeNativeRazorpayError(error: unknown): Error {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : JSON.stringify(error ?? "");
  const lower = rawMessage.toLowerCase();
  if (
    lower.includes("cancel") ||
    lower.includes("dismiss") ||
    lower.includes('"code":2') ||
    lower.includes("payment_cancelled")
  ) {
    return new Error("Payment was cancelled by user.");
  }
  return new Error(rawMessage || "Razorpay payment could not be completed.");
}

/**
 * Opens Razorpay Checkout using the native Android/iOS SDK inside Capacitor
 * (enabling UPI app intents and resilient background transitions), or standard
 * checkout.js modal in web browsers.
 */
export async function launchRazorpayCheckout(
  options: RazorpayCheckoutOptions,
  onWebDismiss?: () => void,
): Promise<RazorpaySuccessPayload> {
  if (isNativePlatform()) {
    try {
      const nativeOptions: Record<string, unknown> = {
        key: options.key,
        amount: String(options.amount),
        currency: options.currency,
        name: options.name,
        description: options.description,
        order_id: options.orderId,
        prefill: {
          name: options.prefill?.name ?? "",
          email: options.prefill?.email ?? "",
          contact: options.prefill?.contact ?? "",
        },
        ...(options.theme ? { theme: options.theme } : {}),
      };
      const result = await getNativeRazorpayCheckout().open(
        nativeOptions as unknown as { key: string; amount: string },
      );
      return parseNativeRazorpayResponse(result?.response, options.orderId);
    } catch (error) {
      throw normalizeNativeRazorpayError(error);
    }
  }

  await preloadRazorpaySdk();
  const CheckoutWeb = (window as RazorpayWindow).Razorpay;
  if (!CheckoutWeb) {
    throw new Error("Razorpay checkout is unavailable.");
  }

  return new Promise<RazorpaySuccessPayload>((resolve, reject) => {
    const checkout = new CheckoutWeb({
      key: options.key,
      order_id: options.orderId,
      amount: options.amount,
      currency: options.currency,
      name: options.name,
      description: options.description,
      prefill: options.prefill,
      ...(options.theme ? { theme: options.theme } : {}),
      handler: (response: RazorpaySuccessPayload) => resolve(response),
      modal: {
        ondismiss: () => {
          onWebDismiss?.();
          reject(new Error("Payment was cancelled by user."));
        },
      },
    });
    checkout.open();
  });
}
