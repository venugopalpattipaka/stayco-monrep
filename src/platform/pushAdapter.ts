import { PushNotifications } from "@capacitor/push-notifications";
import { deleteDoc, doc, serverTimestamp, setDoc } from "firebase/firestore";
import type { Firestore } from "firebase/firestore";
import { toast } from "sonner";
import { getPlatform, isNativePlatform } from "./runtime";

let initializedForUser: string | null = null;
const REGISTERED_TOKEN_KEY = "stayco_push_token";

/**
 * Registers the native device for FCM/APNs push notifications when signed in.
 * Does nothing on web browsers. Stores device token under users/{uid}/devices/{platform}.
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
          await setDoc(
            doc(firestore, "users", userId, "devices", `${platform}_primary`),
            {
              token: token.value,
              platform,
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
      if (targetUrl && targetUrl.startsWith("/") && onNotificationTap) {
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
    const platform = getPlatform();
    await deleteDoc(doc(firestore, "users", uidToClean, "devices", `${platform}_primary`)).catch(
      () => undefined,
    );
  }
  await PushNotifications.removeAllListeners().catch(() => undefined);
}
