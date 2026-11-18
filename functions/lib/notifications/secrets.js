"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.allNotificationSecrets = exports.msg91AuthKey = exports.twilioFromNumber = exports.twilioAuthToken = exports.twilioAccountSid = exports.brevoApiKey = exports.aisensyApiKey = void 0;
const params_1 = require("firebase-functions/params");
exports.aisensyApiKey = (0, params_1.defineSecret)("AISENSY_API_KEY");
exports.brevoApiKey = (0, params_1.defineSecret)("BREVO_API_KEY");
exports.twilioAccountSid = (0, params_1.defineSecret)("TWILIO_ACCOUNT_SID");
exports.twilioAuthToken = (0, params_1.defineSecret)("TWILIO_AUTH_TOKEN");
exports.twilioFromNumber = (0, params_1.defineSecret)("TWILIO_FROM_NUMBER");
exports.msg91AuthKey = (0, params_1.defineSecret)("MSG91_AUTH_KEY");
exports.allNotificationSecrets = [
    exports.aisensyApiKey,
    exports.brevoApiKey,
    exports.twilioAccountSid,
    exports.twilioAuthToken,
    exports.twilioFromNumber,
    exports.msg91AuthKey,
];
