// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  isNativeMock,
  getPlatformMock,
  checkoutOpenMock,
  shareMock,
  writeFileMock,
  geoCheckMock,
  geoReqMock,
  geoPosMock,
  googleSignInMock,
  networkGetStatusMock,
  networkAddListenerMock,
} = vi.hoisted(() => ({
  isNativeMock: vi.fn(() => false),
  getPlatformMock: vi.fn(() => "web"),
  checkoutOpenMock: vi.fn(),
  shareMock: vi.fn(),
  writeFileMock: vi.fn(),
  geoCheckMock: vi.fn(),
  geoReqMock: vi.fn(),
  geoPosMock: vi.fn(),
  googleSignInMock: vi.fn(),
  networkGetStatusMock: vi.fn(),
  networkAddListenerMock: vi.fn(),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: isNativeMock,
    getPlatform: getPlatformMock,
    Plugins: {},
  },
  registerPlugin: vi.fn(() => ({
    open: checkoutOpenMock,
  })),
}));

vi.mock("@capacitor/share", () => ({
  Share: {
    share: shareMock,
  },
}));

vi.mock("@capacitor/filesystem", () => ({
  Directory: { Cache: "CACHE" },
  Encoding: { UTF8: "utf8" },
  Filesystem: {
    writeFile: writeFileMock,
  },
}));

vi.mock("@capacitor/geolocation", () => ({
  Geolocation: {
    checkPermissions: geoCheckMock,
    requestPermissions: geoReqMock,
    getCurrentPosition: geoPosMock,
  },
}));

vi.mock("@capacitor-firebase/authentication", () => ({
  FirebaseAuthentication: {
    signInWithGoogle: googleSignInMock,
    signOut: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("@capacitor/app", () => ({
  App: {
    addListener: vi.fn().mockResolvedValue({ remove: vi.fn().mockResolvedValue(undefined) }),
    exitApp: vi.fn(),
  },
}));

vi.mock("@capacitor/splash-screen", () => ({
  SplashScreen: { hide: vi.fn().mockResolvedValue(undefined) },
}));

vi.mock("@capacitor/status-bar", () => ({
  Style: { Light: "LIGHT" },
  StatusBar: {
    setStyle: vi.fn().mockResolvedValue(undefined),
    setBackgroundColor: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("@capacitor/network", () => ({
  Network: {
    getStatus: networkGetStatusMock,
    addListener: networkAddListenerMock,
  },
}));

import {
  getCurrentCoordinates,
  getPlatform,
  getPublicSiteOrigin,
  initMobileLifecycle,
  isNativePlatform,
  launchRazorpayCheckout,
  resolveNativeDeepLinkPath,
  shareLinkOrCopy,
  exportTextFile,
  signInWithGoogleNative,
} from "../index";

describe("Capacitor platform adapters", () => {
  beforeEach(() => {
    isNativeMock.mockReturnValue(false);
    getPlatformMock.mockReturnValue("web");
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports web platform and browser origin outside native runtime", () => {
    expect(isNativePlatform()).toBe(false);
    expect(getPlatform()).toBe("web");
    expect(getPublicSiteOrigin()).toBe(window.location.origin);
  });

  it("returns configured HTTPS public site origin on native platforms instead of localhost", () => {
    isNativeMock.mockReturnValue(true);
    getPlatformMock.mockReturnValue("android");

    expect(isNativePlatform()).toBe(true);
    expect(getPlatform()).toBe("android");
    expect(getPublicSiteOrigin()).toMatch(/^https:\/\//);
    expect(getPublicSiteOrigin()).not.toContain("localhost");
  });

  it("routes Razorpay checkout through native plugin and normalizes JSON string responses", async () => {
    isNativeMock.mockReturnValue(true);
    checkoutOpenMock.mockResolvedValue({
      response: JSON.stringify({
        razorpay_payment_id: "pay_native_123",
        razorpay_order_id: "order_native_456",
        razorpay_signature: "sig_native_789",
      }),
    });

    const result = await launchRazorpayCheckout({
      key: "rzp_test_123",
      orderId: "order_native_456",
      amount: 500000,
      currency: "INR",
      name: "StayCo",
      description: "Stay booking",
    });

    expect(checkoutOpenMock).toHaveBeenCalledWith(
      expect.objectContaining({
        key: "rzp_test_123",
        amount: "500000",
        order_id: "order_native_456",
      }),
    );
    expect(result).toEqual({
      razorpay_payment_id: "pay_native_123",
      razorpay_order_id: "order_native_456",
      razorpay_signature: "sig_native_789",
    });
  });

  it("normalizes native Razorpay cancellation errors cleanly", async () => {
    isNativeMock.mockReturnValue(true);
    checkoutOpenMock.mockRejectedValue({
      code: 2,
      description: "Payment Cancelled by User",
    });

    await expect(
      launchRazorpayCheckout({
        key: "rzp_test_123",
        orderId: "order_1",
        amount: 1000,
        currency: "INR",
        name: "StayCo",
        description: "Test",
      }),
    ).rejects.toThrow("Payment was cancelled by user.");
  });

  it("uses @capacitor/share on native and navigator.clipboard fallback on web", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    const webOutcome = await shareLinkOrCopy({
      title: "StayCo Villa",
      url: "https://stayco.app/properties/villa",
    });
    expect(webOutcome).toBe("copied");
    expect(writeText).toHaveBeenCalledWith("https://stayco.app/properties/villa");

    isNativeMock.mockReturnValue(true);
    shareMock.mockResolvedValue({ activityType: "whatsapp" });

    const nativeOutcome = await shareLinkOrCopy({
      title: "StayCo Villa",
      url: "https://stayco.app/properties/villa",
    });
    expect(nativeOutcome).toBe("shared");
    expect(shareMock).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "https://stayco.app/properties/villa",
      }),
    );
  });

  it("exports files through Filesystem + Share on native platforms", async () => {
    isNativeMock.mockReturnValue(true);
    writeFileMock.mockResolvedValue({
      uri: "file:///cache/StayCo-Payout-1.csv",
    });
    shareMock.mockResolvedValue({});

    await exportTextFile({
      fileName: "StayCo-Payout-1.csv",
      content: "a,b\n1,2",
      mimeType: "text/csv",
      title: "Payout CSV",
    });

    expect(writeFileMock).toHaveBeenCalledOnce();
    expect(shareMock).toHaveBeenCalledWith(
      expect.objectContaining({
        files: ["file:///cache/StayCo-Payout-1.csv"],
      }),
    );
  });

  it("requests native geolocation permissions before fetching coordinates", async () => {
    isNativeMock.mockReturnValue(true);
    geoCheckMock.mockResolvedValue({
      location: "prompt",
      coarseLocation: "prompt",
    });
    geoReqMock.mockResolvedValue({
      location: "granted",
      coarseLocation: "granted",
    });
    geoPosMock.mockResolvedValue({
      timestamp: Date.now(),
      coords: {
        latitude: 15.2993,
        longitude: 74.124,
      },
    });

    const coords = await getCurrentCoordinates();
    expect(geoReqMock).toHaveBeenCalledOnce();
    expect(coords).toEqual({ latitude: 15.2993, longitude: 74.124 });
  });

  it("rejects native Google Sign-In when no credential token is returned", async () => {
    googleSignInMock.mockResolvedValue({
      user: null,
      credential: null,
      additionalUserInfo: null,
    });

    await expect(signInWithGoogleNative({} as never)).rejects.toThrow(
      "Google sign-in did not return an authentication credential.",
    );
  });

  it("deduplicates repeated connected network events so Back online toast never loops", async () => {
    isNativeMock.mockReturnValue(true);
    getPlatformMock.mockReturnValue("android");

    let listenerCb: ((status: { connected: boolean; connectionType: string }) => void) | undefined;
    networkGetStatusMock.mockResolvedValue({ connected: true, connectionType: "wifi" });
    networkAddListenerMock.mockImplementation(
      async (
        _event: string,
        cb: (status: { connected: boolean; connectionType: string }) => void,
      ) => {
        listenerCb = cb;
        return { remove: vi.fn().mockResolvedValue(undefined) };
      },
    );

    const onNetworkChange = vi.fn();
    const cleanup = initMobileLifecycle({
      navigate: vi.fn(),
      canGoBack: () => false,
      onNetworkChange,
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(onNetworkChange).toHaveBeenCalledTimes(1);
    expect(onNetworkChange).toHaveBeenLastCalledWith(true);

    // Simulate repeated Android capability change events while staying online
    listenerCb?.({ connected: true, connectionType: "wifi" });
    listenerCb?.({ connected: true, connectionType: "cellular" });
    listenerCb?.({ connected: true, connectionType: "wifi" });
    expect(onNetworkChange).toHaveBeenCalledTimes(1);

    // Only real transitions (true -> false -> true) should emit
    listenerCb?.({ connected: false, connectionType: "none" });
    listenerCb?.({ connected: false, connectionType: "none" });
    listenerCb?.({ connected: true, connectionType: "wifi" });
    expect(onNetworkChange).toHaveBeenCalledTimes(3);
    expect(onNetworkChange.mock.calls.map((c) => c[0])).toEqual([true, false, true]);

    cleanup();
  });

  it("sanitizes HTTPS App Links and custom scheme deep links while blocking external hosts", () => {
    expect(resolveNativeDeepLinkPath("https://stayco.app/properties/neem-grove?guests=2")).toBe(
      "/properties/neem-grove?guests=2",
    );
    expect(resolveNativeDeepLinkPath("https://host.stayco.app/host/bookings?tab=upcoming")).toBe(
      "/host/bookings?tab=upcoming",
    );
    expect(resolveNativeDeepLinkPath("app.stayco.mobile://booking/bk-123")).toBe("/booking/bk-123");
    expect(resolveNativeDeepLinkPath("app.stayco.host://host/calendar")).toBe("/host/calendar");
    expect(resolveNativeDeepLinkPath("https://admin.stayco.app/admin/properties")).toBe(
      "/admin/properties",
    );
    expect(resolveNativeDeepLinkPath("https://support.stayco.app/tickets/tk-1")).toBe(
      "/tickets/tk-1",
    );
    expect(resolveNativeDeepLinkPath("app.stayco.admin://admin/bookings")).toBe("/admin/bookings");
    expect(resolveNativeDeepLinkPath("app.stayco.support://tickets/tk-1")).toBe("/tickets/tk-1");
    expect(resolveNativeDeepLinkPath("https://evil.example.com/host/dashboard")).toBeNull();
    expect(resolveNativeDeepLinkPath("javascript:alert(1)")).toBeNull();
    expect(resolveNativeDeepLinkPath("https://stayco.app//evil.com")).toBeNull();
  });
});
