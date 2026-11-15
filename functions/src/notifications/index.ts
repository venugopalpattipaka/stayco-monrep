import { onSchedule } from "firebase-functions/scheduler";
import { getFirestore } from "firebase-admin/firestore";
import { allNotificationSecrets } from "./secrets.js";
import { deliverAllPendingNotifications } from "./notificationService.js";

const region = "asia-south1";

export * from "./types.js";
export * from "./secrets.js";
export * from "./templates.js";
export * from "./emailProvider.js";
export * from "./whatsappProvider.js";
export * from "./smsProvider.js";
export * from "./notificationService.js";

/** Scheduled worker to process pending notification outbox items and retries */
export const deliverNotificationOutboxJob = onSchedule(
  {
    schedule: "every 5 minutes",
    region,
    secrets: allNotificationSecrets,
    timeoutSeconds: 300,
    maxInstances: 1,
  },
  async () => {
    const db = getFirestore();
    await deliverAllPendingNotifications(db);
  },
);

