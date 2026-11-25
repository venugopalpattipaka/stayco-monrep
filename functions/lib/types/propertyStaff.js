"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_SUPERVISOR_PERMISSIONS = void 0;
exports.DEFAULT_SUPERVISOR_PERMISSIONS = [
    "bookings.read",
    "bookings.request_create",
    "bookings.request_modify",
    "bookings.request_confirm",
    "bookings.request_cancel",
    "guests.read",
    "guests.manage",
    "guests.checkin",
    "guests.checkout",
    "payments.read_booking_status",
    "payments.collect_authorized",
    "refunds.request",
];
