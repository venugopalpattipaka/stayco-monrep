import { PushNotifications } from "@capacitor/push-notifications";
import { deleteDoc, doc, serverTimestamp, setDoc } from "firebase/firestore";
import type { Firestore } from "firebase/firestore";
import { toast } from "sonner";
import { getCurrentAppKey } from "@/lib/domainConfig";
import { getPlatform, isNativePlatform } from "./runtime";

let initializedForUser: string | null = null;
const REGISTERED_TOKEN_KEY = "stayco_push_token";

function getMobilePushAppRole(): "guest" | "host" {
  return getCurrentAppKey() === "host" ? "host" : "guest";
}

function getDeviceDocId(): string {
  return `${getPlatform()}_${getMobilePushAppRole()}`;
}

/**
 * Registers the native device for FCM/APNs push notifications when signed in.
 * Does nothing on web browsers. Stores device token under users/{uid}/devices/{platform}_{appRole}
 * so StayCo Guest and StayCo Host keep independent push tokens on the same device.
 */
export async function registerNativePushNotifications(
  userId: string,
  firestore: Firestore | null,
  onNotificationTap?: (path: string) => void,
): Promise<void> {
  if (!isNativePlatform() || !userId) return;
  if (initializedForUser === userId) return;

  try {
    let permissions = await PushNotifications.checkPermissions();
    if (permissions.receive === "prompt") {
      permissions = await PushNotifications.requestPermissions();
    }
    if (permissions.receive !== "granted") {
      return;
    }

    initializedForUser = userId;

    await PushNotifications.removeAllListeners();

    await PushNotifications.addListener("registration", async (token) => {
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(REGISTERED_TOKEN_KEY, token.value);
        }
        if (firestore) {
          const platform = getPlatform();
          const appRole = getMobilePushAppRole();
          await setDoc(
            doc(firestore, "users", userId, "devices", getDeviceDocId()),
            {
              token: token.value,
              platform,
              appRole,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        }
      } catch {
        // Non-fatal: in-app NotificationCenter remains active
      }
    });

    await PushNotifications.addListener("registrationError", () => {
      initializedForUser = null;
    });

    await PushNotifications.addListener("pushNotificationReceived", (notification) => {
      const title = notification.title || "StayCo notification";
      const body = notification.body || "";
      toast.info(body ? `${title}: ${body}` : title);
    });

    await PushNotifications.addListener("pushNotificationActionPerformed", (notification) => {
      const data = notification.notification?.data as Record<string, unknown> | undefined;
      const targetUrl = typeof data?.url === "string" ? data.url : undefined;
      if (
        targetUrl &&
        targetUrl.startsWith("/") &&
        !targetUrl.startsWith("//") &&
        onNotificationTap
      ) {
        onNotificationTap(targetUrl);
      }
    });

    await PushNotifications.register();
  } catch {
    initializedForUser = null;
  }
}

export async function unregisterNativePushNotifications(
  userId?: string | null,
  firestore?: Firestore | null,
): Promise<void> {
  if (!isNativePlatform()) return;
  const uidToClean = userId || initializedForUser;
  initializedForUser = null;
  if (uidToClean && firestore) {
    await deleteDoc(doc(firestore, "users", uidToClean, "devices", getDeviceDocId())).catch(
      () => undefined,
    );
  }
  await PushNotifications.removeAllListeners().catch(() => undefined);
}
