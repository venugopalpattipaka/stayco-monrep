import { App } from "@capacitor/app";
import { Network } from "@capacitor/network";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";
import { getPlatform, isNativePlatform } from "./runtime";

export type LifecycleCleanup = () => void;

const ALLOWED_DEEP_LINK_HOSTS = new Set([
  "stayco.app",
  "www.stayco.app",
  "host.stayco.app",
  "admin.stayco.app",
  "support.stayco.app",
  "localhost",
  "127.0.0.1",
]);

const CUSTOM_URL_SCHEMES = new Set([
  "app.stayco.mobile:",
  "app.stayco.mobile.staging:",
  "app.stayco.host:",
  "app.stayco.host.staging:",
  "app.stayco.admin:",
  "app.stayco.admin.staging:",
  "app.stayco.support:",
  "app.stayco.support.staging:",
]);

/**
 * Resolves an incoming Android App Link, iOS Universal Link, or custom scheme URI
 * into a safe relative React Router path starting with '/' (or null if disallowed).
 */
export function resolveNativeDeepLinkPath(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  try {
    const parsed = new URL(rawUrl.trim());
    let candidatePath = "";
    if (CUSTOM_URL_SCHEMES.has(parsed.protocol.toLowerCase())) {
      const hostSegment = parsed.hostname ? `/${parsed.hostname}` : "";
      const pathSegment = parsed.pathname === "/" && hostSegment ? "" : parsed.pathname;
      candidatePath = `${hostSegment}${pathSegment}${parsed.search}${parsed.hash}` || "/";
    } else if (
      parsed.protocol === "https:" ||
      (parsed.protocol === "http:" &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1"))
    ) {
      const host = parsed.hostname.toLowerCase();
      const isAllowedHost =
        ALLOWED_DEEP_LINK_HOSTS.has(host) ||
        host.endsWith(".stayco.app") ||
        host.endsWith(".web.app") ||
        host.endsWith(".firebaseapp.com");
      if (!isAllowedHost) return null;
      candidatePath = `${parsed.pathname}${parsed.search}${parsed.hash}` || "/";
    } else {
      return null;
    }

    if (
      !candidatePath.startsWith("/") ||
      candidatePath.startsWith("//") ||
      /[\\\u0000-\u001f]/.test(candidatePath)
    ) {
      return null;
    }
    return candidatePath;
  } catch {
    return null;
  }
}

/**
 * Configures native mobile UI chrome (SplashScreen, StatusBar),
 * Android hardware back button handling, and Universal/App Link deep linking.
 * Safe no-op on web browsers.
 */
export function initMobileLifecycle(options: {
  navigate: (to: string | number) => void;
  canGoBack: () => boolean;
  onNetworkChange?: (connected: boolean) => void;
  onAppResume?: () => void;
}): LifecycleCleanup {
  if (!isNativePlatform()) {
    return () => undefined;
  }

  let disposed = false;
  const handles: Array<{ remove: () => Promise<void> }> = [];

  // 1. Configure StatusBar & hide SplashScreen cleanly after first React paint
  void (async () => {
    try {
      await StatusBar.setStyle({ style: Style.Light });
      if (getPlatform() === "android") {
        await StatusBar.setBackgroundColor({ color: "#ffffff" });
      }
    } catch {
      // StatusBar customization may be restricted on some OS versions
    } finally {
      window.requestAnimationFrame(() => {
        void SplashScreen.hide().catch(() => undefined);
      });
    }
  })();

  // 2. Android Hardware Back Button: dismiss open dialogs first, else navigate back, else exit on root
  if (getPlatform() === "android") {
    void App.addListener("backButton", ({ canGoBack }) => {
      // If an accessible modal/dialog is open, close native <dialog> or trigger Escape
      const nativeDialog = document.querySelector("dialog[open]") as HTMLDialogElement | null;
      if (nativeDialog) {
        nativeDialog.close();
        return;
      }
      const openDialog = document.querySelector('[role="dialog"]');
      if (openDialog) {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return;
      }

      if (canGoBack || options.canGoBack()) {
        options.navigate(-1);
        return;
      }

      void App.exitApp();
    }).then((handle) => {
      if (disposed) void handle.remove();
      else handles.push(handle);
    });
  }

  // 3. Deep Links (Android App Links / iOS Universal Links / Custom Scheme -> React Router path)
  void App.addListener("appUrlOpen", (event) => {
    const internalPath = resolveNativeDeepLinkPath(event.url);
    if (internalPath) {
      options.navigate(internalPath);
    }
  }).then((handle) => {
    if (disposed) void handle.remove();
    else handles.push(handle);
  });

  // 4. App Foreground Resume hook (refreshes token / checks role revocation on mobile resume)
  if (options.onAppResume) {
    void App.addListener("appStateChange", (state) => {
      if (!disposed && state.isActive) {
        options.onAppResume?.();
      }
    }).then((handle) => {
      if (disposed) void handle.remove();
      else handles.push(handle);
    });
  }

  // 4. Network connectivity monitoring (deduplicated so Android capability changes don't spam online toasts)
  if (options.onNetworkChange) {
    let lastConnected: boolean | null = null;
    const emitNetworkStatus = (connected: boolean) => {
      if (disposed || lastConnected === connected) return;
      lastConnected = connected;
      options.onNetworkChange?.(connected);
    };

    void Network.getStatus()
      .then((status) => {
        emitNetworkStatus(status.connected);
      })
      .catch(() => undefined);

    void Network.addListener("networkStatusChange", (status) => {
      emitNetworkStatus(status.connected);
    }).then((handle) => {
      if (disposed) void handle.remove();
      else handles.push(handle);
    });
  }

  return () => {
    disposed = true;
    for (const h of handles) {
      void h.remove().catch(() => undefined);
    }
  };
}
