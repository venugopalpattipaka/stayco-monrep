import type { Firestore } from "firebase-admin/firestore";
import { getMessaging, type Messaging } from "firebase-admin/messaging";
import { info, warn } from "firebase-functions/logger";

export interface PushDispatchResult {
  attempted: number;
  sent: number;
  cleaned: number;
  skippedReason?: string;
}

const INVALID_TOKEN_CODES = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
]);

function readText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Normalizes a web URL or relative path into an in-app route path starting with '/'.
 * Native Capacitor deep-link handlers only navigate to leading-slash relative routes.
 */
export function resolveNotificationTargetUrl(data: Record<string, unknown>): string {
  const rawUrl = readText(data.url);
  if (rawUrl) {
    if (rawUrl.startsWith("/")) {
      return rawUrl;
    }
    try {
      const parsed = new URL(rawUrl);
      const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
      if (path.startsWith("/")) {
        return path;
      }
    } catch {
      // Fall through to structured fallbacks
    }
  }

  const bookingId = readText(data.bookingId);
  if (bookingId) {
    return `/booking/${encodeURIComponent(bookingId)}`;
  }

  const type = readText(data.type) || readText(data.eventType);
  if (type === "trial_reminder" || readText(data.subscriptionId)) {
    return "/host/subscription";
  }
  if (type.startsWith("STAFF_")) {
    return "/host/staff";
  }

  return "/";
}

/**
 * Sends an FCM/APNs push notification to every registered device token under
 * users/{recipientId}/devices/* and prunes invalid/unregistered tokens.
 */
export async function dispatchMobilePushForNotification(
  db: Firestore,
  notificationId: string,
  data: Record<string, unknown>,
  messaging: Messaging = getMessaging(),
): Promise<PushDispatchResult> {
  const recipientId = readText(data.userId) || readText(data.recipientId);
  if (!recipientId) {
    return { attempted: 0, sent: 0, cleaned: 0, skippedReason: "missing_recipient" };
  }

  const title = readText(data.title) || "StayCo";
  const body = readText(data.body) || readText(data.message);
  if (!title && !body) {
    return { attempted: 0, sent: 0, cleaned: 0, skippedReason: "empty_content" };
  }

  const deviceSnap = await db.collection("users").doc(recipientId).collection("devices").get();
  if (deviceSnap.empty) {
    return { attempted: 0, sent: 0, cleaned: 0, skippedReason: "no_registered_devices" };
  }

  const targetUrl = resolveNotificationTargetUrl(data);
  const explicitApp = readText(data.targetApp);
  const inferredTargetApp =
    explicitApp === "host" ||
    explicitApp === "guest" ||
    explicitApp === "admin" ||
    explicitApp === "support"
      ? explicitApp
      : targetUrl.startsWith("/admin/support") || targetUrl.startsWith("/tickets")
        ? "support"
        : targetUrl.startsWith("/admin")
          ? "admin"
          : targetUrl.startsWith("/host") || targetUrl.startsWith("/invitation")
            ? "host"
            : targetUrl.startsWith("/booking") || targetUrl.startsWith("/account")
              ? "guest"
              : null;

  const tokenToRefs = new Map<string, FirebaseFirestore.DocumentReference[]>();
  for (const docSnap of deviceSnap.docs) {
    const docData = docSnap.data();
    const docAppRole = readText(docData?.appRole);
    if (
      inferredTargetApp &&
      (docAppRole === "guest" ||
        docAppRole === "host" ||
        docAppRole === "admin" ||
        docAppRole === "support") &&
      docAppRole !== inferredTargetApp
    ) {
      continue;
    }
    const token = readText(docData?.token);
    if (!token) continue;
    const refs = tokenToRefs.get(token) ?? [];
    refs.push(docSnap.ref);
    tokenToRefs.set(token, refs);
  }

  const tokens = Array.from(tokenToRefs.keys());
  if (tokens.length === 0) {
    return { attempted: 0, sent: 0, cleaned: 0, skippedReason: "no_valid_tokens" };
  }
  const fcmData: Record<string, string> = {
    notificationId,
    url: targetUrl,
  };
  const bookingId = readText(data.bookingId);
  const propertyId = readText(data.propertyId);
  const eventType = readText(data.eventType) || readText(data.type);
  if (bookingId) fcmData.bookingId = bookingId;
  if (propertyId) fcmData.propertyId = propertyId;
  if (eventType) fcmData.eventType = eventType;

  const response = await messaging.sendEachForMulticast({
    tokens,
    notification: {
      title,
      body,
    },
    data: fcmData,
    android: {
      priority: "high",
    },
    apns: {
      payload: {
        aps: {
          sound: "default",
        },
      },
    },
  });

  const staleDeletes: Promise<unknown>[] = [];
  response.responses.forEach((item, index) => {
    if (item.success) return;
    const code = item.error?.code;
    if (code && INVALID_TOKEN_CODES.has(code)) {
      const token = tokens[index];
      for (const ref of tokenToRefs.get(token) ?? []) {
        staleDeletes.push(ref.delete());
      }
    } else if (code) {
      warn("Mobile push delivery partial error", {
        notificationId,
        recipientId,
        code,
        message: item.error?.message,
      });
    }
  });

  if (staleDeletes.length > 0) {
    await Promise.allSettled(staleDeletes);
  }

  info("Processed mobile push notification", {
    notificationId,
    recipientId,
    attempted: tokens.length,
    sent: response.successCount,
    cleaned: staleDeletes.length,
  });

  return {
    attempted: tokens.length,
    sent: response.successCount,
    cleaned: staleDeletes.length,
  };
}
