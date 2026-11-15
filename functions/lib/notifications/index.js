"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deliverNotificationOutboxJob = void 0;
const scheduler_1 = require("firebase-functions/scheduler");
const firestore_1 = require("firebase-admin/firestore");
const secrets_js_1 = require("./secrets.js");
const notificationService_js_1 = require("./notificationService.js");
const region = "asia-south1";
__exportStar(require("./types.js"), exports);
__exportStar(require("./secrets.js"), exports);
__exportStar(require("./templates.js"), exports);
__exportStar(require("./emailProvider.js"), exports);
__exportStar(require("./whatsappProvider.js"), exports);
__exportStar(require("./smsProvider.js"), exports);
__exportStar(require("./notificationService.js"), exports);
/** Scheduled worker to process pending notification outbox items and retries */
exports.deliverNotificationOutboxJob = (0, scheduler_1.onSchedule)({
    schedule: "every 5 minutes",
    region,
    secrets: secrets_js_1.allNotificationSecrets,
    timeoutSeconds: 300,
    maxInstances: 1,
}, async () => {
    const db = (0, firestore_1.getFirestore)();
    await (0, notificationService_js_1.deliverAllPendingNotifications)(db);
});
