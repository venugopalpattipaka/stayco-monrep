import { App } from "@capacitor/app";
import { Network } from "@capacitor/network";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";
import { getPlatform, isNativePlatform } from "./runtime";

export type LifecycleCleanup = () => void;

/**
 * Configures native mobile UI chrome (SplashScreen, StatusBar),
 * Android hardware back button handling, and Universal/App Link deep linking.
 * Safe no-op on web browsers.
 */
export function initMobileLifecycle(options: {
  navigate: (to: string | number) => void;
  canGoBack: () => boolean;
  onNetworkChange?: (connected: boolean) => void;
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

  // 3. Deep Links (Android App Links / iOS Universal Links -> internal React Router path)
  void App.addListener("appUrlOpen", (event) => {
    try {
      const parsed = new URL(event.url);
      const internalPath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
      if (internalPath && internalPath.startsWith("/")) {
        options.navigate(internalPath);
      }
    } catch {
      // Ignore malformed deep links
    }
  }).then((handle) => {
    if (disposed) void handle.remove();
    else handles.push(handle);
  });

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
