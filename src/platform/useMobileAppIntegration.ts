import { useAuth } from "@/features/auth/AuthProvider";
import { firestore } from "@/lib/firebase";
import { onlineManager } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { initMobileLifecycle } from "./lifecycle";
import { registerNativePushNotifications } from "./pushAdapter";

/**
 * Shared native/browser connectivity, mobile lifecycle (SplashScreen, StatusBar, Back button,
 * App Links), and push notification registration hook used across top-level app shells.
 */
export function useMobileAppIntegration(): void {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;
  const lastConnectedRef = useRef<boolean | null>(null);

  useEffect(() => {
    const handleConnection = (connected: boolean) => {
      onlineManager.setOnline(connected);
      if (lastConnectedRef.current === null) {
        lastConnectedRef.current = connected;
        if (!connected) {
          toast.warning("You appear to be offline.", { id: "network-status" });
        }
        return;
      }
      if (connected === lastConnectedRef.current) {
        return;
      }
      lastConnectedRef.current = connected;
      if (!connected) {
        toast.warning("Connection lost. Some actions require internet.", {
          id: "network-status",
        });
      } else {
        toast.success("Back online.", { id: "network-status" });
      }
    };

    const onBrowserOffline = () => handleConnection(false);
    const onBrowserOnline = () => handleConnection(true);
    if (typeof window !== "undefined") {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        handleConnection(false);
      }
      window.addEventListener("offline", onBrowserOffline);
      window.addEventListener("online", onBrowserOnline);
    }

    const cleanupLifecycle = initMobileLifecycle({
      navigate: (to) => {
        if (typeof to === "number") navigate(to);
        else navigate(to);
      },
      canGoBack: () => pathnameRef.current !== "/" && window.history.length > 1,
      onNetworkChange: handleConnection,
    });

    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("offline", onBrowserOffline);
        window.removeEventListener("online", onBrowserOnline);
      }
      cleanupLifecycle();
    };
  }, [navigate]);

  useEffect(() => {
    if (!user?.uid) return;
    void registerNativePushNotifications(user.uid, firestore, (path) => navigate(path));
  }, [user?.uid, navigate]);
}
