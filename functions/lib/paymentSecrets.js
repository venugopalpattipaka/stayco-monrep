"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.webhookSecrets = exports.paymentSecrets = void 0;
const params_1 = require("firebase-functions/params");
exports.paymentSecrets = [
    (0, params_1.defineSecret)("RAZORPAY_KEY_ID"),
    (0, params_1.defineSecret)("RAZORPAY_KEY_SECRET"),
];
exports.webhookSecrets = [...exports.paymentSecrets, (0, params_1.defineSecret)("RAZORPAY_WEBHOOK_SECRET")];
