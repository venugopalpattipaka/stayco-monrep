"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.allNotificationSecrets = exports.brevoApiKey = exports.aisensyApiKey = void 0;
const params_1 = require("firebase-functions/params");
exports.aisensyApiKey = (0, params_1.defineSecret)("AISENSY_API_KEY");
exports.brevoApiKey = (0, params_1.defineSecret)("BREVO_API_KEY");
// Only bind secrets that are provisioned in Secret Manager
exports.allNotificationSecrets = [
    exports.aisensyApiKey,
    exports.brevoApiKey,
];
