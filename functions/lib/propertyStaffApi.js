"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSupervisorBookings = exports.getSupervisorAssignedProperties = exports.recordSupervisorCheckOut = exports.recordSupervisorCheckIn = exports.reviewBookingApprovalRequest = exports.getOwnerApprovalRequests = exports.submitBookingApprovalRequest = exports.getOwnerStaffMembers = exports.updatePropertyStaffPermissions = exports.updatePropertyStaffStatus = exports.acceptPropertyStaffInvitation = exports.getStaffInvitationDetails = exports.invitePropertyStaff = void 0;
const node_crypto_1 = require("node:crypto");
const firestore_1 = require("firebase-admin/firestore");
const auth_1 = require("firebase-admin/auth");
const https_1 = require("firebase-functions/https");
const zod_1 = require("zod");
const propertyStaff_js_1 = require("./types/propertyStaff.js");
const secrets_js_1 = require("./notifications/secrets.js");
const environmentSafety_js_1 = require("./environmentSafety.js");
const sessionHandoff_js_1 = require("./auth/sessionHandoff.js");
const REGION = "asia-south1";
function hashToken(token) {
    return (0, node_crypto_1.createHash)("sha256").update(token).digest("hex");
}
async function sendSupervisorInvitationEmail(email, supervisorName, propertyTitle, inviteUrl) {
    let apiKey = "";
    try {
        apiKey = secrets_js_1.brevoApiKey.value() || process.env.BREVO_API_KEY || "";
    }
    catch {
        apiKey = process.env.BREVO_API_KEY || "";
    }
    if (!apiKey) {
        console.warn("[StaffInvite] BREVO_API_KEY is not configured, skipping email delivery.");
        return false;
    }
    const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>StayCo Supervisor Invitation</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px;">
  <div style="max-width: 580px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
    <div style="background-color: #1b2e4b; padding: 28px 24px; text-align: center;">
      <h1 style="color: #ffffff; font-size: 22px; margin: 0; font-weight: 800; letter-spacing: -0.5px;">StayCo Operations</h1>
      <p style="color: #94a3b8; font-size: 13px; margin: 6px 0 0 0;">Property Staff Delegation</p>
    </div>
    <div style="padding: 28px 24px;">
      <p style="color: #1e293b; font-size: 15px; margin: 0 0 16px 0;">Hello <strong>${supervisorName}</strong>,</p>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 16px 0;">
        You have been invited as a <strong>Property Supervisor</strong> for <strong>${propertyTitle}</strong> on StayCo.
      </p>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; margin: 0 0 24px 0;">
        You will be able to manage daily guest arrivals, verify check-in & check-out, and submit booking updates directly from your operations portal.
      </p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${inviteUrl}" style="background-color: #1b2e4b; color: #ffffff; padding: 14px 28px; border-radius: 12px; font-weight: 700; font-size: 14px; text-decoration: none; display: inline-block;">
          Accept Invitation & Open Portal
        </a>
      </div>
      <p style="color: #94a3b8; font-size: 12px; line-height: 1.5; margin: 24px 0 0 0; text-align: center;">
        If the button above does not work, copy and paste this link in your browser:<br/>
        <a href="${inviteUrl}" style="color: #2563eb; word-break: break-all;">${inviteUrl}</a>
      </p>
    </div>
    <div style="border-top: 1px solid #f1f5f9; padding: 16px 24px; text-align: center; background-color: #f8fafc;">
      <p style="color: #94a3b8; font-size: 11px; margin: 0;">StayCo Infra Solutions &middot; Automated Notification</p>
    </div>
  </div>
</body>
</html>
  `.trim();
    try {
        const res = await fetch("https://api.brevo.com/v3/smtp/email", {
            method: "POST",
            signal: AbortSignal.timeout(15000),
            headers: {
                "api-key": apiKey,
                "Content-Type": "application/json",
                Accept: "application/json",
            },
            body: JSON.stringify({
                sender: { name: "StayCo", email: "bookings@staycationinfra.com" },
                replyTo: { name: "StayCo Support", email: "support@staycationinfra.com" },
                to: [{ email, name: supervisorName }],
                subject: `Staff Access Invitation: Manage operations for ${propertyTitle} on StayCo`,
                htmlContent,
                tags: ["stayco-staff-invitation"],
            }),
        });
        return res.ok;
    }
    catch (err) {
        console.warn("[StaffInvite] Brevo delivery failed:", err);
        return false;
    }
}
async function sendSupervisorInvitationWhatsApp(phone, supervisorName, propertyTitle, inviteUrl) {
    let aisensyKey = "";
    try {
        aisensyKey = secrets_js_1.aisensyApiKey.value() || process.env.AISENSY_API_KEY || "";
    }
    catch {
        aisensyKey = process.env.AISENSY_API_KEY || "";
    }
    if (!aisensyKey) {
        console.warn("[StaffInvite] AISENSY_API_KEY not configured, skipping WhatsApp.");
        return false;
    }
    const cleanPhone = phone.replace(/\D/g, "");
    const destination = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const campaignName = process.env.AISENSY_STAFF_INVITATION ||
        process.env.AISENSY_SUPPORT_UPDATE ||
        "SUPPORT_UPDATE";
    // AiSensy SUPPORT_UPDATE template expects 4 parameters:
    // 1: Name, 2: Context/Subject, 3: Details, 4: Action URL
    const templateParams = campaignName === "SUPPORT_UPDATE"
        ? [
            supervisorName || "Supervisor",
            "Property Staff Access",
            `Supervisor Role for ${propertyTitle}`,
            inviteUrl,
        ]
        : [supervisorName || "Supervisor", propertyTitle, inviteUrl];
    const payload = {
        apiKey: aisensyKey,
        campaignName,
        destination,
        userName: supervisorName || "Property Supervisor",
        templateParams,
        tags: ["stayco", "staff-invitation"],
    };
    try {
        const res = await fetch("https://backend.aisensy.com/campaign/t1/api/v2", {
            method: "POST",
            signal: AbortSignal.timeout(15000),
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify(payload),
        });
        const result = (await res.json().catch(() => null));
        const isSuccess = Boolean(res.ok &&
            (result?.success === "true" ||
                result?.success === true ||
                result?.submitted_message_id ||
                result?.messageId));
        if (!isSuccess) {
            console.warn("[StaffInvite] AiSensy WhatsApp dispatch failed:", res.status, result);
        }
        else {
            console.log("[StaffInvite] AiSensy WhatsApp delivered successfully:", result?.submitted_message_id || result?.messageId);
        }
        return isSuccess;
    }
    catch (err) {
        console.warn("[StaffInvite] AiSensy WhatsApp delivery failed:", err);
        return false;
    }
}
function indiaToday() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}
async function verifyPropertyOwnership(propertyId, callerUid) {
    const db = (0, firestore_1.getFirestore)();
    const user = await (0, auth_1.getAuth)().getUser(callerUid);
    const role = String(user.customClaims?.role ?? "guest");
    const isPlatformAdmin = ["super_admin", "operations_admin"].includes(role);
    const propDoc = await db.doc(`properties/${propertyId}`).get();
    if (!propDoc.exists) {
        throw new https_1.HttpsError("not-found", "Property not found.");
    }
    const propData = propDoc.data() ?? {};
    const ownerId = String(propData.ownerId ?? "");
    const propertyTitle = String(propData.title ?? "Property");
    if (!isPlatformAdmin && ownerId !== callerUid) {
        throw new https_1.HttpsError("permission-denied", "You are not the authorized owner of this property.");
    }
    return { ownerId, propertyTitle, isPlatformAdmin };
}
async function verifySupervisorPermission(propertyId, callerUid, requiredPermission) {
    const db = (0, firestore_1.getFirestore)();
    const assignmentId = `${propertyId}_${callerUid}`;
    const staffDoc = await db.doc(`propertyStaff/${assignmentId}`).get();
    if (!staffDoc.exists) {
        throw new https_1.HttpsError("permission-denied", "You do not have staff access to this property.");
    }
    const staffData = staffDoc.data();
    if (staffData.status !== "active") {
        throw new https_1.HttpsError("permission-denied", `Your staff access is currently ${staffData.status}.`);
    }
    if (requiredPermission && !staffData.permissions?.includes(requiredPermission)) {
        throw new https_1.HttpsError("permission-denied", `You do not have the required permission (${requiredPermission}) for this action.`);
    }
    return staffData;
}
async function logStaffAudit(propertyId, actorUid, actorRole, action, targetType, targetId, before, after, metadata) {
    const db = (0, firestore_1.getFirestore)();
    await db.collection("staffAuditLogs").add({
        propertyId,
        actorUid,
        actorRole,
        action,
        targetType,
        targetId,
        before: before ?? null,
        after: after ?? null,
        metadata: metadata ?? {},
        timestamp: firestore_1.FieldValue.serverTimestamp(),
    });
}
// -------------------------------------------------------------------------
// 1. invitePropertyStaff
// -------------------------------------------------------------------------
exports.invitePropertyStaff = (0, https_1.onCall)({ region: REGION, secrets: [secrets_js_1.brevoApiKey, secrets_js_1.aisensyApiKey] }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Please sign in to invite staff.");
    const schema = zod_1.z.object({
        propertyId: zod_1.z.string().min(1),
        name: zod_1.z.string().nullable().optional(),
        phone: zod_1.z.string().regex(/^\+?[1-9]\d{7,14}$/, "Valid mobile number required"),
        email: zod_1.z.string().email().nullable().optional().or(zod_1.z.literal("")),
        permissions: zod_1.z.array(zod_1.z.string()).nullable().optional(),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success) {
        throw new https_1.HttpsError("invalid-argument", parsed.error.issues[0]?.message ?? "Invalid input");
    }
    const { propertyId, name, phone, email, permissions } = parsed.data;
    const staffName = name?.trim() || phone;
    const staffPermissions = (permissions && permissions.length > 0
        ? permissions
        : propertyStaff_js_1.DEFAULT_SUPERVISOR_PERMISSIONS);
    const { propertyTitle } = await verifyPropertyOwnership(propertyId, request.auth.uid);
    const db = (0, firestore_1.getFirestore)();
    // Check rate limit / pending invites for the same contact
    const existingPending = await db
        .collection("staffInvitations")
        .where("propertyId", "==", propertyId)
        .where("inviteePhone", "==", phone)
        .where("status", "==", "pending")
        .get();
    if (!existingPending.empty) {
        throw new https_1.HttpsError("already-exists", "An active invitation is already pending for this phone number.");
    }
    // Generate secure single-use token (32 bytes hex)
    const rawToken = (0, node_crypto_1.randomBytes)(32).toString("hex");
    const tokenHash = hashToken(rawToken);
    const expiresAtDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days validity
    const invRef = db.collection("staffInvitations").doc();
    const invitationData = {
        id: invRef.id,
        propertyId,
        propertyName: propertyTitle,
        invitedBy: request.auth.uid,
        inviteeName: staffName,
        inviteePhone: phone,
        inviteeEmail: email || undefined,
        role: "PROPERTY_SUPERVISOR",
        permissions: staffPermissions,
        tokenHash,
        status: "pending",
        expiresAt: expiresAtDate.toISOString(),
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    };
    await invRef.set(invitationData);
    const appBaseUrl = (() => {
        try {
            return (0, environmentSafety_js_1.appSite)("host");
        }
        catch {
            return process.env.APP_BASE_URL || "https://stayo-staging.web.app";
        }
    })();
    const inviteUrl = `${appBaseUrl}/invitation/accept?id=${invRef.id}&token=${rawToken}`;
    // Deliver Email if provided
    let emailDelivered = false;
    if (email && email.trim()) {
        emailDelivered = await sendSupervisorInvitationEmail(email.trim(), staffName, propertyTitle, inviteUrl);
    }
    // Deliver WhatsApp
    let whatsappDelivered = false;
    if (phone) {
        whatsappDelivered = await sendSupervisorInvitationWhatsApp(phone, staffName, propertyTitle, inviteUrl);
    }
    await logStaffAudit(propertyId, request.auth.uid, "OWNER", "INVITE_STAFF", "INVITATION", invRef.id, null, {
        inviteeName: staffName,
        inviteePhone: phone,
        inviteeEmail: email || null,
        role: "PROPERTY_SUPERVISOR",
        permissions: staffPermissions,
        emailDelivered,
        whatsappDelivered,
    });
    return {
        invitationId: invRef.id,
        rawToken,
        inviteUrl,
        expiresAt: expiresAtDate.toISOString(),
        propertyName: propertyTitle,
        emailDelivered,
        whatsappDelivered,
    };
});
// -------------------------------------------------------------------------
// 2. getStaffInvitationDetails
// -------------------------------------------------------------------------
exports.getStaffInvitationDetails = (0, https_1.onCall)({ region: REGION }, async (request) => {
    const schema = zod_1.z.object({
        invitationId: zod_1.z.string().min(1),
        token: zod_1.z.string().min(1),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success) {
        throw new https_1.HttpsError("invalid-argument", "Valid invitationId and token required.");
    }
    const { invitationId, token } = parsed.data;
    const db = (0, firestore_1.getFirestore)();
    const invDoc = await db.doc(`staffInvitations/${invitationId}`).get();
    if (!invDoc.exists) {
        throw new https_1.HttpsError("not-found", "Invitation not found.");
    }
    const inv = invDoc.data();
    const expectedHash = hashToken(token);
    if (inv.tokenHash !== expectedHash) {
        throw new https_1.HttpsError("permission-denied", "Invalid invitation token.");
    }
    if (inv.status !== "pending") {
        throw new https_1.HttpsError("failed-precondition", `This invitation is already ${inv.status}.`);
    }
    const expiresTime = new Date(inv.expiresAt).getTime();
    if (Date.now() > expiresTime) {
        await invDoc.ref.update({ status: "expired", updatedAt: firestore_1.FieldValue.serverTimestamp() });
        throw new https_1.HttpsError("deadline-exceeded", "This invitation has expired.");
    }
    // Mask phone for privacy (e.g. +91 98****3210)
    const phone = inv.inviteePhone;
    const maskedPhone = phone.length > 6
        ? `${phone.slice(0, 4)}****${phone.slice(-3)}`
        : phone;
    return {
        invitationId: inv.id,
        propertyId: inv.propertyId,
        propertyName: inv.propertyName,
        inviteeName: inv.inviteeName,
        maskedPhone,
        role: inv.role,
        permissions: inv.permissions,
        expiresAt: inv.expiresAt,
    };
});
// -------------------------------------------------------------------------
// 3. acceptPropertyStaffInvitation
// -------------------------------------------------------------------------
exports.acceptPropertyStaffInvitation = (0, https_1.onCall)({ region: REGION }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in to accept the staff invitation.");
    const schema = zod_1.z.object({
        invitationId: zod_1.z.string().min(1),
        token: zod_1.z.string().min(1),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Invalid arguments.");
    const { invitationId, token } = parsed.data;
    const db = (0, firestore_1.getFirestore)();
    const callerUid = request.auth.uid;
    const callerUser = await (0, auth_1.getAuth)().getUser(callerUid);
    const invRef = db.doc(`staffInvitations/${invitationId}`);
    const result = await db.runTransaction(async (tx) => {
        const invSnap = await tx.get(invRef);
        if (!invSnap.exists)
            throw new https_1.HttpsError("not-found", "Invitation not found.");
        const inv = invSnap.data();
        if (inv.tokenHash !== hashToken(token)) {
            throw new https_1.HttpsError("permission-denied", "Invalid invitation token.");
        }
        if (inv.status !== "pending") {
            throw new https_1.HttpsError("failed-precondition", `Invitation has already been ${inv.status}.`);
        }
        if (Date.now() > new Date(inv.expiresAt).getTime()) {
            tx.update(invRef, { status: "expired", updatedAt: firestore_1.FieldValue.serverTimestamp() });
            throw new https_1.HttpsError("deadline-exceeded", "Invitation has expired.");
        }
        // Safe user identity binding (Scenario 1 & Security Req 9):
        const callerPhone = callerUser.phoneNumber || "";
        const callerEmail = callerUser.email?.toLowerCase().trim() || "";
        const cleanInvPhone = (inv.inviteePhone || "").replace(/\D/g, "");
        const cleanCallerPhone = callerPhone.replace(/\D/g, "");
        const phoneMatches = Boolean(cleanInvPhone && cleanCallerPhone && cleanCallerPhone.slice(-10) === cleanInvPhone.slice(-10));
        const emailMatches = Boolean(inv.inviteeEmail &&
            callerEmail &&
            inv.inviteeEmail.toLowerCase().trim() === callerEmail &&
            (callerUser.emailVerified ||
                callerUser.providerData.some((p) => p.providerId === "google.com")));
        if (!phoneMatches && !emailMatches) {
            throw new https_1.HttpsError("permission-denied", "This invitation was sent to a different phone number or email. Please sign in with the invited phone or email to accept.");
        }
        const assignmentId = `${inv.propertyId}_${callerUid}`;
        const staffRef = db.doc(`propertyStaff/${assignmentId}`);
        const staffData = {
            id: assignmentId,
            propertyId: inv.propertyId,
            propertyName: inv.propertyName,
            userId: callerUid,
            staffName: callerUser.displayName || inv.inviteeName,
            staffPhone: callerUser.phoneNumber || inv.inviteePhone,
            staffEmail: callerUser.email || inv.inviteeEmail,
            role: inv.role,
            permissions: inv.permissions,
            status: "active",
            invitedBy: inv.invitedBy,
            invitedAt: inv.createdAt,
            acceptedAt: firestore_1.FieldValue.serverTimestamp(),
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        };
        tx.set(staffRef, staffData, { merge: true });
        tx.update(invRef, {
            status: "accepted",
            acceptedAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        // Update user record with supervisor role
        const userRef = db.doc(`users/${callerUid}`);
        tx.set(userRef, {
            uid: callerUid,
            email: callerUser.email || inv.inviteeEmail || null,
            phoneNumber: callerUser.phoneNumber || inv.inviteePhone || null,
            displayName: callerUser.displayName || inv.inviteeName,
            role: "supervisor",
            roles: firestore_1.FieldValue.arrayUnion("supervisor"),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
        // Notify owner
        const notifRef = db.collection("notifications").doc();
        tx.set(notifRef, {
            userId: inv.invitedBy,
            title: "Staff Invitation Accepted",
            message: `${inv.inviteeName} has accepted the invitation as Property Supervisor for ${inv.propertyName || "your property"}.`,
            type: "STAFF_INVITATION_ACCEPTED",
            status: "unread",
            propertyId: inv.propertyId,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        return {
            success: true,
            propertyId: inv.propertyId,
            propertyName: inv.propertyName,
            assignmentId,
        };
    });
    try {
        await (0, sessionHandoff_js_1.syncUserClaims)(callerUid, { addRoles: ["supervisor", "guest"] });
    }
    catch (claimErr) {
        console.warn("[acceptPropertyStaffInvitation] Failed to update claims:", claimErr);
    }
    return result;
});
// -------------------------------------------------------------------------
// 4. updatePropertyStaffStatus (Activate, Deactivate, Revoke, Delete)
// -------------------------------------------------------------------------
exports.updatePropertyStaffStatus = (0, https_1.onCall)({ region: REGION }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in required.");
    const schema = zod_1.z.object({
        propertyId: zod_1.z.string().min(1),
        userId: zod_1.z.string().min(1),
        status: zod_1.z.enum(["active", "suspended", "deactivated", "revoked", "deleted"]),
        reason: zod_1.z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Invalid status update payload.");
    const { propertyId, userId, status, reason } = parsed.data;
    await verifyPropertyOwnership(propertyId, request.auth.uid);
    const db = (0, firestore_1.getFirestore)();
    const assignmentId = `${propertyId}_${userId}`;
    const staffRef = db.doc(`propertyStaff/${assignmentId}`);
    const snap = await staffRef.get();
    // If active assignment not found, check if this is a pending invitation (e.g. revoked before acceptance)
    if (!snap.exists) {
        const invRef = db.doc(`staffInvitations/${userId}`);
        const invSnap = await invRef.get();
        if (invSnap.exists && invSnap.data()?.propertyId === propertyId) {
            if (status === "deleted") {
                await invRef.delete();
            }
            else {
                await invRef.update({
                    status: status === "deactivated" ? "revoked" : status,
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
            }
            await logStaffAudit(propertyId, request.auth.uid, "OWNER", `UPDATE_INVITATION_STATUS_${status.toUpperCase()}`, "INVITATION", userId, { status: invSnap.data()?.status }, { status, reason: reason ?? null });
            return { success: true, invitationId: userId, status };
        }
        throw new https_1.HttpsError("not-found", "Staff assignment or invitation not found.");
    }
    const prev = snap.data();
    if (status === "deleted") {
        await staffRef.delete();
    }
    else {
        await staffRef.update({
            status,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    // Deactivation and Revocation (Scenario 2 & 3): Check remaining active assignments
    if (["deactivated", "revoked", "deleted", "suspended"].includes(status)) {
        const otherActive = await db
            .collection("propertyStaff")
            .where("userId", "==", userId)
            .where("status", "==", "active")
            .limit(1)
            .get();
        if (otherActive.empty) {
            try {
                const userRef = db.doc(`users/${userId}`);
                const userSnap = await userRef.get();
                if (userSnap.exists) {
                    const uData = userSnap.data() || {};
                    const currentRoles = (Array.isArray(uData.roles) ? uData.roles : []).filter((r) => r !== "supervisor");
                    const newRole = uData.role === "supervisor"
                        ? currentRoles.includes("owner")
                            ? "owner"
                            : "guest"
                        : uData.role;
                    await userRef.update({
                        role: newRole,
                        roles: currentRoles,
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                }
                const authUser = await (0, auth_1.getAuth)().getUser(userId).catch(() => null);
                if (authUser) {
                    await (0, sessionHandoff_js_1.syncUserClaims)(userId, { removeRoles: ["supervisor"] });
                }
            }
            catch (cleanupErr) {
                console.warn("[updatePropertyStaffStatus] User role cleanup warning:", cleanupErr);
            }
        }
    }
    await logStaffAudit(propertyId, request.auth.uid, "OWNER", `UPDATE_STAFF_STATUS_${status.toUpperCase()}`, "STAFF", assignmentId, { status: prev.status }, { status, reason: reason ?? null });
    return { success: true, assignmentId, status };
});
// -------------------------------------------------------------------------
// 4b. updatePropertyStaffPermissions (Modify access)
// -------------------------------------------------------------------------
exports.updatePropertyStaffPermissions = (0, https_1.onCall)({ region: REGION }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in required.");
    const schema = zod_1.z.object({
        propertyId: zod_1.z.string().min(1),
        userId: zod_1.z.string().min(1),
        permissions: zod_1.z.array(zod_1.z.string()).min(1),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Invalid permissions payload.");
    const { propertyId, userId, permissions } = parsed.data;
    await verifyPropertyOwnership(propertyId, request.auth.uid);
    const db = (0, firestore_1.getFirestore)();
    const assignmentId = `${propertyId}_${userId}`;
    const staffRef = db.doc(`propertyStaff/${assignmentId}`);
    const snap = await staffRef.get();
    if (!snap.exists) {
        throw new https_1.HttpsError("not-found", "Staff assignment not found.");
    }
    const prev = snap.data();
    await staffRef.update({
        permissions,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await logStaffAudit(propertyId, request.auth.uid, "OWNER", "UPDATE_STAFF_PERMISSIONS", "STAFF", assignmentId, { permissions: prev.permissions }, { permissions });
    return { success: true, assignmentId, permissions };
});
// -------------------------------------------------------------------------
// 4c. getOwnerStaffMembers (All staff for all properties owned by host)
// -------------------------------------------------------------------------
exports.getOwnerStaffMembers = (0, https_1.onCall)({ region: REGION }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in required.");
    const db = (0, firestore_1.getFirestore)();
    const propSnaps = await db
        .collection("properties")
        .where("ownerId", "==", request.auth.uid)
        .get();
    const propertyIds = propSnaps.docs.map((d) => d.id);
    const propertyMap = new Map();
    for (const doc of propSnaps.docs) {
        propertyMap.set(doc.id, doc.data().title || "Untitled Property");
    }
    const propertiesList = propSnaps.docs.map((d) => ({
        id: d.id,
        title: d.data().title || "Untitled Property",
    }));
    if (propertyIds.length === 0) {
        return { staff: [], properties: [] };
    }
    const staff = [];
    const chunkSize = 30;
    for (let i = 0; i < propertyIds.length; i += chunkSize) {
        const chunk = propertyIds.slice(i, i + chunkSize);
        const [snaps, invSnaps] = await Promise.all([
            db.collection("propertyStaff").where("propertyId", "in", chunk).get(),
            db.collection("staffInvitations").where("propertyId", "in", chunk).where("status", "==", "pending").get(),
        ]);
        for (const d of snaps.docs) {
            const data = d.data();
            if (data.status !== "deleted") {
                staff.push({
                    ...data,
                    id: d.id,
                    propertyName: data.propertyName || propertyMap.get(data.propertyId) || "Property",
                });
            }
        }
        for (const d of invSnaps.docs) {
            const data = d.data();
            staff.push({
                id: d.id,
                propertyId: data.propertyId,
                propertyName: data.propertyName || propertyMap.get(data.propertyId) || "Property",
                userId: d.id,
                staffName: data.inviteeName || data.inviteePhone,
                staffPhone: data.inviteePhone,
                staffEmail: data.inviteeEmail,
                role: data.role,
                permissions: data.permissions,
                status: "pending",
                invitedAt: data.createdAt,
            });
        }
    }
    return { staff, properties: propertiesList };
});
// -------------------------------------------------------------------------
// 5. submitBookingApprovalRequest
// -------------------------------------------------------------------------
exports.submitBookingApprovalRequest = (0, https_1.onCall)({ region: REGION }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in required.");
    const schema = zod_1.z.object({
        propertyId: zod_1.z.string().min(1, "Property ID is required"),
        bookingId: zod_1.z.string().nullable().optional(),
        bookingReference: zod_1.z.string().nullable().optional(),
        action: zod_1.z.enum(["CREATE_BOOKING", "MODIFY_BOOKING", "CONFIRM_BOOKING", "CANCEL_BOOKING"]),
        proposedChanges: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()).optional().default({}),
        reason: zod_1.z.string().min(1, "Reason is required").max(500),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success) {
        throw new https_1.HttpsError("invalid-argument", parsed.error.issues[0]?.message ?? "Invalid arguments");
    }
    const { propertyId, action, proposedChanges, reason } = parsed.data;
    const bookingId = parsed.data.bookingId?.trim() || undefined;
    const bookingReference = parsed.data.bookingReference?.trim() || undefined;
    // Determine required supervisor permission
    const permMap = {
        CREATE_BOOKING: "bookings.request_create",
        MODIFY_BOOKING: "bookings.request_modify",
        CONFIRM_BOOKING: "bookings.request_confirm",
        CANCEL_BOOKING: "bookings.request_cancel",
    };
    const staff = await verifySupervisorPermission(propertyId, request.auth.uid, permMap[action]);
    const db = (0, firestore_1.getFirestore)();
    let bookingVersion;
    // Deduplicate active PENDING requests to prevent double-submissions (Scenario 4 & 5)
    if (bookingId) {
        const existingReq = await db
            .collection("bookingApprovalRequests")
            .where("propertyId", "==", propertyId)
            .where("bookingId", "==", bookingId)
            .where("action", "==", action)
            .where("status", "==", "PENDING")
            .limit(1)
            .get();
        if (!existingReq.empty) {
            throw new https_1.HttpsError("already-exists", "A pending approval request already exists for this booking action. Please wait for the owner to review.");
        }
    }
    else if (action === "CREATE_BOOKING") {
        const existingCreate = await db
            .collection("bookingApprovalRequests")
            .where("propertyId", "==", propertyId)
            .where("requestedBy", "==", request.auth.uid)
            .where("action", "==", "CREATE_BOOKING")
            .where("status", "==", "PENDING")
            .limit(10)
            .get();
        const p = (proposedChanges || {});
        for (const d of existingCreate.docs) {
            const ep = d.data().proposedChanges || {};
            if (ep.checkIn === p.checkIn && ep.checkOut === p.checkOut) {
                throw new https_1.HttpsError("already-exists", "A pending booking creation request for these exact dates already exists.");
            }
        }
    }
    // If modifying or cancelling, verify booking belongs to property
    if (bookingId) {
        const bookingSnap = await db.doc(`bookings/${bookingId}`).get();
        if (!bookingSnap.exists) {
            throw new https_1.HttpsError("not-found", "Booking not found.");
        }
        const bData = bookingSnap.data() ?? {};
        if (bData.propertyId !== propertyId) {
            throw new https_1.HttpsError("permission-denied", "Booking does not belong to this assigned property.");
        }
        bookingVersion = typeof bData.version === "number" ? bData.version : 1;
    }
    const reqRef = db.collection("bookingApprovalRequests").doc();
    const callerUser = await (0, auth_1.getAuth)().getUser(request.auth.uid);
    // Fetch property to get ownerId
    const propSnap = await db.doc(`properties/${propertyId}`).get();
    const ownerId = propSnap.data()?.ownerId || null;
    const reqData = {
        id: reqRef.id,
        propertyId,
        ownerId,
        propertyName: staff.propertyName ?? "Assigned Property",
        bookingId: bookingId || null,
        bookingReference: bookingReference || null,
        requestedBy: request.auth.uid,
        requestedByName: callerUser.displayName || staff.staffName || "Property Supervisor",
        action,
        proposedChanges: proposedChanges,
        bookingVersion: bookingVersion ?? null,
        reason,
        status: "PENDING",
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    };
    await reqRef.set(reqData);
    // Notify Owner
    if (ownerId) {
        await db.collection("notifications").add({
            userId: ownerId,
            title: `Supervisor Approval Request: ${action.replace("_", " ")}`,
            message: `${reqData.requestedByName} has submitted a request for ${action.replace("_", " ").toLowerCase()}. Reason: ${reason}`,
            type: "BOOKING_APPROVAL_REQUESTED",
            status: "unread",
            propertyId,
            requestId: reqRef.id,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    await logStaffAudit(propertyId, request.auth.uid, "PROPERTY_SUPERVISOR", `REQUEST_${action}`, "APPROVAL_REQUEST", reqRef.id, null, { action, reason, bookingId: bookingId || null });
    return { requestId: reqRef.id, status: "PENDING" };
});
// -------------------------------------------------------------------------
// 5b. getOwnerApprovalRequests (Fetch approval requests for Host's properties)
// -------------------------------------------------------------------------
exports.getOwnerApprovalRequests = (0, https_1.onCall)({ region: REGION }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in required.");
    const db = (0, firestore_1.getFirestore)();
    const callerUid = request.auth.uid;
    const user = await (0, auth_1.getAuth)().getUser(callerUid);
    const role = String(user.customClaims?.role ?? "guest");
    const isPlatformAdmin = ["super_admin", "operations_admin"].includes(role);
    if (isPlatformAdmin) {
        const snap = await db
            .collection("bookingApprovalRequests")
            .orderBy("createdAt", "desc")
            .limit(100)
            .get();
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    // Find all properties owned by this Host
    const propSnaps = await db
        .collection("properties")
        .where("ownerId", "==", callerUid)
        .get();
    const propertyIds = propSnaps.docs.map((d) => d.id);
    if (!propertyIds.length) {
        // If caller owns no properties, check if they are a supervisor with submitted requests
        const supervisorReqs = await db
            .collection("bookingApprovalRequests")
            .where("requestedBy", "==", callerUid)
            .limit(50)
            .get();
        const sResults = supervisorReqs.docs.map((d) => ({ id: d.id, ...d.data() }));
        sResults.sort((a, b) => {
            const timeA = a.createdAt?._seconds ?? (a.createdAt?.toDate ? a.createdAt.toDate().getTime() / 1000 : 0);
            const timeB = b.createdAt?._seconds ?? (b.createdAt?.toDate ? b.createdAt.toDate().getTime() / 1000 : 0);
            return timeB - timeA;
        });
        return sResults;
    }
    // Query approval requests for these properties in batches of up to 30
    const results = [];
    for (let i = 0; i < propertyIds.length; i += 30) {
        const batch = propertyIds.slice(i, i + 30);
        const reqSnap = await db
            .collection("bookingApprovalRequests")
            .where("propertyId", "in", batch)
            .get();
        for (const d of reqSnap.docs) {
            results.push({ id: d.id, ...d.data() });
        }
    }
    // Sort descending by createdAt
    results.sort((a, b) => {
        const timeA = a.createdAt?._seconds ?? (a.createdAt?.toDate ? a.createdAt.toDate().getTime() / 1000 : 0);
        const timeB = b.createdAt?._seconds ?? (b.createdAt?.toDate ? b.createdAt.toDate().getTime() / 1000 : 0);
        return timeB - timeA;
    });
    return results;
});
// -------------------------------------------------------------------------
// 6. reviewBookingApprovalRequest (Owner APPROVE or REJECT)
// -------------------------------------------------------------------------
exports.reviewBookingApprovalRequest = (0, https_1.onCall)({ region: REGION }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in required.");
    const schema = zod_1.z.object({
        requestId: zod_1.z.string().min(1),
        decision: zod_1.z.enum(["APPROVE", "REJECT"]),
        reviewReason: zod_1.z.string().nullable().optional(),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Invalid review decision.");
    const { requestId, decision, reviewReason } = parsed.data;
    const db = (0, firestore_1.getFirestore)();
    const reqRef = db.doc(`bookingApprovalRequests/${requestId}`);
    const reqSnap = await reqRef.get();
    if (!reqSnap.exists) {
        throw new https_1.HttpsError("not-found", "Approval request not found.");
    }
    const reqData = reqSnap.data() ?? {};
    const propertyId = String(reqData.propertyId ?? "");
    // Verify caller is owner of the property
    const { propertyTitle } = await verifyPropertyOwnership(propertyId, request.auth.uid);
    // Critical rule 3: Supervisor cannot approve their own request!
    if (reqData.requestedBy === request.auth.uid) {
        throw new https_1.HttpsError("permission-denied", "You cannot approve your own request.");
    }
    // Critical rule 11 & 12: Prevent double execution
    if (reqData.status !== "PENDING") {
        throw new https_1.HttpsError("failed-precondition", `This approval request is already ${reqData.status}. Double execution is prevented.`);
    }
    const reviewer = await (0, auth_1.getAuth)().getUser(request.auth.uid);
    const reviewerName = reviewer.displayName || "Property Owner";
    if (decision === "REJECT") {
        await reqRef.update({
            status: "REJECTED",
            reviewedBy: request.auth.uid,
            reviewedByName: reviewerName,
            reviewedAt: firestore_1.FieldValue.serverTimestamp(),
            reviewReason: reviewReason || "Rejected by property owner.",
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        // Notify supervisor
        await db.collection("notifications").add({
            userId: reqData.requestedBy,
            title: "Booking Request Rejected",
            message: `Your request (${reqData.action}) for ${propertyTitle} was rejected by the owner. Reason: ${reviewReason || "None provided"}`,
            type: "BOOKING_REJECTED",
            status: "unread",
            propertyId,
            requestId,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        await logStaffAudit(propertyId, request.auth.uid, "OWNER", "REJECT_APPROVAL_REQUEST", "APPROVAL_REQUEST", requestId, { status: "PENDING" }, { status: "REJECTED", reviewReason: reviewReason || null });
        return { success: true, status: "REJECTED" };
    }
    // Handle APPROVE: Revalidate and atomically execute
    await reqRef.update({
        status: "EXECUTING",
        reviewedBy: request.auth.uid,
        reviewedByName: reviewerName,
        reviewedAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    try {
        let executionResult = { success: true };
        if (reqData.action === "CREATE_BOOKING") {
            const p = reqData.proposedChanges ?? {};
            const checkIn = String(p.checkIn ?? "");
            const checkOut = String(p.checkOut ?? "");
            const guestDetails = p.guestDetails || { fullName: "Guest", email: "", phone: "" };
            const totalAmount = Number(p.totalAmount ?? 0);
            // Re-validate date collision against existing confirmed bookings (Scenario 4)
            if (checkIn && checkOut) {
                const conflictingSnap = await db
                    .collection("bookings")
                    .where("propertyId", "==", propertyId)
                    .where("status", "in", ["confirmed", "payment_pending"])
                    .get();
                for (const doc of conflictingSnap.docs) {
                    const b = doc.data();
                    if (b.checkIn < checkOut && b.checkOut > checkIn) {
                        throw new https_1.HttpsError("failed-precondition", `Requested dates (${checkIn} to ${checkOut}) conflict with confirmed booking ${doc.id}.`);
                    }
                }
            }
            // Create new booking record in payment_pending / approved state
            const newBookingRef = db.collection("bookings").doc();
            const bookingRecord = {
                id: newBookingRef.id,
                bookingReference: `STAY-${Date.now().toString().slice(-6)}`,
                propertyId,
                ownerId: request.auth.uid,
                checkIn,
                checkOut,
                guestDetails,
                totalAmount,
                currency: "INR",
                status: "payment_pending",
                paymentStatus: "pending",
                bookingMode: "instant",
                version: 1,
                initiatedByStaff: reqData.requestedBy,
                approvedByOwner: request.auth.uid,
                approvalRequestId: requestId,
                createdAt: firestore_1.FieldValue.serverTimestamp(),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            };
            await newBookingRef.set(bookingRecord);
            // Sync calendar availabilityDays for each night of the booking
            try {
                const cur = new Date(`${checkIn}T00:00:00Z`);
                const end = new Date(`${checkOut}T00:00:00Z`);
                while (cur < end) {
                    const dStr = cur.toISOString().slice(0, 10);
                    await db.collection("availabilityDays").doc(`${propertyId}_${dStr}`).set({
                        propertyId,
                        date: dStr,
                        status: "booked",
                        bookingId: newBookingRef.id,
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    }, { merge: true });
                    cur.setUTCDate(cur.getUTCDate() + 1);
                }
            }
            catch (availErr) {
                console.warn("[reviewBookingApprovalRequest] Failed to update availabilityDays:", availErr);
            }
            executionResult = { success: true, bookingId: newBookingRef.id };
        }
        else if (reqData.action === "CANCEL_BOOKING") {
            if (!reqData.bookingId)
                throw new Error("No bookingId provided for cancellation.");
            const bRef = db.doc(`bookings/${reqData.bookingId}`);
            const bSnap = await bRef.get();
            if (!bSnap.exists)
                throw new https_1.HttpsError("not-found", "Booking not found.");
            if (bSnap.data()?.status === "cancelled") {
                throw new https_1.HttpsError("failed-precondition", "This booking is already cancelled.");
            }
            await bRef.update({
                status: "cancelled",
                cancelledAt: firestore_1.FieldValue.serverTimestamp(),
                cancellationReason: `Supervisor requested & Owner approved: ${reqData.reason}`,
                version: firestore_1.FieldValue.increment(1),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            });
            // Free calendar availabilityDays
            try {
                const bData = bSnap.data() || {};
                if (bData.checkIn && bData.checkOut) {
                    const cur = new Date(`${bData.checkIn}T00:00:00Z`);
                    const end = new Date(`${bData.checkOut}T00:00:00Z`);
                    while (cur < end) {
                        const dStr = cur.toISOString().slice(0, 10);
                        await db.collection("availabilityDays").doc(`${propertyId}_${dStr}`).set({
                            propertyId,
                            date: dStr,
                            status: "available",
                            bookingId: null,
                            updatedAt: firestore_1.FieldValue.serverTimestamp(),
                        }, { merge: true });
                        cur.setUTCDate(cur.getUTCDate() + 1);
                    }
                }
            }
            catch (availErr) {
                console.warn("[reviewBookingApprovalRequest] Failed to release availabilityDays:", availErr);
            }
            executionResult = { success: true, bookingId: reqData.bookingId };
        }
        else if (reqData.action === "MODIFY_BOOKING") {
            if (!reqData.bookingId)
                throw new Error("No bookingId provided for modification.");
            const bRef = db.doc(`bookings/${reqData.bookingId}`);
            const bSnap = await bRef.get();
            if (!bSnap.exists)
                throw new https_1.HttpsError("not-found", "Booking not found.");
            const currentBooking = bSnap.data() ?? {};
            if (currentBooking.status === "cancelled") {
                throw new https_1.HttpsError("failed-precondition", "Cannot modify a cancelled booking.");
            }
            // Optimistic Locking: version validation (Scenario 5)
            if (typeof reqData.bookingVersion === "number" &&
                typeof currentBooking.version === "number" &&
                currentBooking.version !== reqData.bookingVersion) {
                throw new https_1.HttpsError("aborted", "The booking was modified after this request was submitted. Please review the updated booking before approving.");
            }
            const changes = reqData.proposedChanges ?? {};
            const newCheckIn = changes.checkIn || currentBooking.checkIn;
            const newCheckOut = changes.checkOut || currentBooking.checkOut;
            // Re-validate date collision if dates are modified
            if (changes.checkIn || changes.checkOut) {
                const conflictingSnap = await db
                    .collection("bookings")
                    .where("propertyId", "==", propertyId)
                    .where("status", "in", ["confirmed", "payment_pending"])
                    .get();
                for (const doc of conflictingSnap.docs) {
                    if (doc.id === reqData.bookingId)
                        continue;
                    const b = doc.data();
                    if (b.checkIn < newCheckOut && b.checkOut > newCheckIn) {
                        throw new https_1.HttpsError("failed-precondition", `Modified dates (${newCheckIn} to ${newCheckOut}) conflict with booking ${doc.id}.`);
                    }
                }
            }
            const updatePayload = {
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
                version: firestore_1.FieldValue.increment(1),
            };
            if (changes.checkIn)
                updatePayload.checkIn = changes.checkIn;
            if (changes.checkOut)
                updatePayload.checkOut = changes.checkOut;
            if (changes.guestDetails)
                updatePayload.guestDetails = changes.guestDetails;
            await bRef.update(updatePayload);
            executionResult = { success: true, bookingId: reqData.bookingId };
        }
        else if (reqData.action === "CONFIRM_BOOKING") {
            if (!reqData.bookingId)
                throw new Error("No bookingId provided for confirmation.");
            const bRef = db.doc(`bookings/${reqData.bookingId}`);
            const bSnap = await bRef.get();
            if (!bSnap.exists)
                throw new https_1.HttpsError("not-found", "Booking not found.");
            const bookingData = bSnap.data() ?? {};
            if (bookingData.status === "cancelled") {
                throw new https_1.HttpsError("failed-precondition", "Cannot confirm a cancelled booking.");
            }
            if (bookingData.bookingMode !== "request" && bookingData.paymentStatus !== "paid") {
                throw new https_1.HttpsError("failed-precondition", "Cannot confirm an unpaid instant booking without completed payment.");
            }
            await bRef.update({
                status: "confirmed",
                confirmedAt: firestore_1.FieldValue.serverTimestamp(),
                version: firestore_1.FieldValue.increment(1),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            });
            executionResult = { success: true, bookingId: reqData.bookingId };
        }
        await reqRef.update({
            status: "EXECUTED",
            executionResult: { ...executionResult, executedAt: new Date().toISOString() },
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        // Notify supervisor
        await db.collection("notifications").add({
            userId: reqData.requestedBy,
            title: "Booking Request Approved & Executed",
            message: `Your request (${reqData.action}) for ${propertyTitle} has been approved and executed.`,
            type: "BOOKING_APPROVED",
            status: "unread",
            propertyId,
            requestId,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        await logStaffAudit(propertyId, request.auth.uid, "OWNER", `APPROVE_AND_EXECUTE_${reqData.action}`, "APPROVAL_REQUEST", requestId, { status: "PENDING" }, { status: "EXECUTED", executionResult });
        return { success: true, status: "EXECUTED", executionResult };
    }
    catch (err) {
        await reqRef.update({
            status: "FAILED",
            executionResult: { success: false, error: err.message },
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        throw new https_1.HttpsError("internal", `Execution failed: ${err.message}`);
    }
});
// -------------------------------------------------------------------------
// 7. recordSupervisorCheckIn
// -------------------------------------------------------------------------
exports.recordSupervisorCheckIn = (0, https_1.onCall)({ region: REGION }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in required.");
    const schema = zod_1.z.object({
        bookingId: zod_1.z.string().min(1),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Valid bookingId required.");
    const { bookingId } = parsed.data;
    const db = (0, firestore_1.getFirestore)();
    const bookingRef = db.doc(`bookings/${bookingId}`);
    const snap = await bookingRef.get();
    if (!snap.exists)
        throw new https_1.HttpsError("not-found", "Booking not found.");
    const booking = snap.data() ?? {};
    const propertyId = String(booking.propertyId ?? "");
    // Verify supervisor permissions
    await verifySupervisorPermission(propertyId, request.auth.uid, "guests.checkin");
    if (booking.status !== "confirmed") {
        throw new https_1.HttpsError("failed-precondition", "Only confirmed bookings can be checked in.");
    }
    if (booking.checkedOut) {
        throw new https_1.HttpsError("failed-precondition", "Guest has already checked out.");
    }
    const today = indiaToday();
    if (booking.checkIn && booking.checkIn > today) {
        throw new https_1.HttpsError("failed-precondition", "Check-in cannot be recorded before the arrival date.");
    }
    // Idempotent: If already checked in, return success without re-writing checkedInAt (Scenario 7)
    if (booking.checkedIn) {
        return { success: true, bookingId, checkedIn: true, alreadyCheckedIn: true };
    }
    await bookingRef.update({
        checkedIn: true,
        checkedInAt: firestore_1.FieldValue.serverTimestamp(),
        checkedInByStaff: request.auth.uid,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await logStaffAudit(propertyId, request.auth.uid, "PROPERTY_SUPERVISOR", "CHECK_IN_GUEST", "GUEST", bookingId, { checkedIn: booking.checkedIn || false }, { checkedIn: true });
    return { success: true, bookingId, checkedIn: true };
});
// -------------------------------------------------------------------------
// 8. recordSupervisorCheckOut
// -------------------------------------------------------------------------
exports.recordSupervisorCheckOut = (0, https_1.onCall)({ region: REGION }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in required.");
    const schema = zod_1.z.object({
        bookingId: zod_1.z.string().min(1),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Valid bookingId required.");
    const { bookingId } = parsed.data;
    const db = (0, firestore_1.getFirestore)();
    const bookingRef = db.doc(`bookings/${bookingId}`);
    const snap = await bookingRef.get();
    if (!snap.exists)
        throw new https_1.HttpsError("not-found", "Booking not found.");
    const booking = snap.data() ?? {};
    const propertyId = String(booking.propertyId ?? "");
    await verifySupervisorPermission(propertyId, request.auth.uid, "guests.checkout");
    if (booking.status !== "confirmed") {
        throw new https_1.HttpsError("failed-precondition", "Only confirmed bookings can be checked out.");
    }
    if (!booking.checkedIn) {
        throw new https_1.HttpsError("failed-precondition", "Guest must be checked in before checkout can be recorded.");
    }
    // Idempotent: If already checked out, return success without re-writing checkedOutAt (Scenario 8)
    if (booking.checkedOut) {
        return { success: true, bookingId, checkedOut: true, alreadyCheckedOut: true };
    }
    await bookingRef.update({
        checkedOut: true,
        checkedOutAt: firestore_1.FieldValue.serverTimestamp(),
        checkedOutByStaff: request.auth.uid,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await logStaffAudit(propertyId, request.auth.uid, "PROPERTY_SUPERVISOR", "CHECK_OUT_GUEST", "GUEST", bookingId, { checkedOut: booking.checkedOut || false }, { checkedOut: true });
    return { success: true, bookingId, checkedOut: true };
});
// -------------------------------------------------------------------------
// 9. Query APIs: getSupervisorAssignedProperties & getSupervisorBookings
// -------------------------------------------------------------------------
function mapSupervisorBookingDoc(doc) {
    const b = doc.data() ?? {};
    return {
        id: doc.id,
        bookingReference: b.bookingReference || doc.id,
        propertyId: b.propertyId,
        unitId: b.unitId ?? null,
        unitName: b.unitName ?? null,
        unitSelections: Array.isArray(b.unitSelections) ? b.unitSelections : null,
        status: b.status,
        checkIn: b.checkIn,
        checkOut: b.checkOut,
        guestDetails: {
            fullName: b.guestDetails?.fullName || "Guest",
            phone: b.guestDetails?.phone || "",
            email: b.guestDetails?.email || "",
        },
        checkedIn: b.checkedIn || false,
        checkedOut: b.checkedOut || false,
        totalAmount: b.totalAmount,
        paymentStatus: b.paymentStatus,
        createdAt: b.createdAt?.toDate ? b.createdAt.toDate().toISOString() : b.createdAt,
    };
}
exports.getSupervisorAssignedProperties = (0, https_1.onCall)({ region: REGION, memory: "512MiB" }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in required.");
    const optionsSchema = zod_1.z
        .object({
        includeDashboardData: zod_1.z.boolean().optional(),
    })
        .optional();
    const parsedOptions = optionsSchema.safeParse(request.data);
    const includeDashboardData = parsedOptions.success
        ? Boolean(parsedOptions.data?.includeDashboardData)
        : false;
    const db = (0, firestore_1.getFirestore)();
    const callerUid = request.auth.uid;
    const tokenRoles = Array.isArray(request.auth.token.roles)
        ? request.auth.token.roles
        : [request.auth.token.role];
    // Security: Only return explicitly assigned and active propertyStaff records (no unverified silent claiming)
    const staffSnaps = await db
        .collection("propertyStaff")
        .where("userId", "==", callerUid)
        .where("status", "==", "active")
        .get();
    const assignments = [];
    const propertyIds = [];
    for (const doc of staffSnaps.docs) {
        const data = doc.data();
        assignments.push(data);
        propertyIds.push(data.propertyId);
    }
    let callerUser = null;
    const loadCallerUser = async () => {
        if (!callerUser) {
            callerUser = await (0, auth_1.getAuth)().getUser(callerUid);
        }
        return callerUser;
    };
    // Safe identity auto-binding for verified users with pending invitations:
    if (assignments.length === 0) {
        const resolvedUser = await loadCallerUser();
        const callerPhone = resolvedUser.phoneNumber || "";
        const callerEmail = resolvedUser.email?.toLowerCase().trim() || "";
        const cleanCallerPhone = callerPhone.replace(/\D/g, "");
        const isCallerEmailVerified = Boolean(resolvedUser.emailVerified ||
            resolvedUser.providerData.some((p) => p.providerId === "google.com"));
        let matchedInvites = [];
        if (callerEmail && isCallerEmailVerified) {
            const emailInvites = await db
                .collection("staffInvitations")
                .where("inviteeEmail", "==", callerEmail)
                .where("status", "==", "pending")
                .get();
            matchedInvites = emailInvites.docs;
        }
        if (!matchedInvites.length && cleanCallerPhone.length >= 10) {
            const phoneInvites = await db
                .collection("staffInvitations")
                .where("status", "==", "pending")
                .get();
            matchedInvites = phoneInvites.docs.filter((d) => {
                const inv = d.data();
                const cleanInvPhone = (inv.inviteePhone || "").replace(/\D/g, "");
                return Boolean(cleanInvPhone && cleanInvPhone.slice(-10) === cleanCallerPhone.slice(-10));
            });
        }
        for (const invSnap of matchedInvites) {
            const inv = invSnap.data();
            if (Date.now() <= new Date(inv.expiresAt).getTime()) {
                const assignmentId = `${inv.propertyId}_${callerUid}`;
                const staffRef = db.doc(`propertyStaff/${assignmentId}`);
                const staffData = {
                    id: assignmentId,
                    propertyId: inv.propertyId,
                    propertyName: inv.propertyName,
                    userId: callerUid,
                    staffName: resolvedUser.displayName || inv.inviteeName,
                    staffPhone: resolvedUser.phoneNumber || inv.inviteePhone,
                    staffEmail: resolvedUser.email || inv.inviteeEmail,
                    role: inv.role,
                    permissions: inv.permissions,
                    status: "active",
                    invitedBy: inv.invitedBy,
                    invitedAt: inv.createdAt,
                    acceptedAt: firestore_1.FieldValue.serverTimestamp(),
                    createdAt: firestore_1.FieldValue.serverTimestamp(),
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                };
                await staffRef.set(staffData, { merge: true });
                await invSnap.ref.update({
                    status: "accepted",
                    acceptedAt: firestore_1.FieldValue.serverTimestamp(),
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
                assignments.push(staffData);
                propertyIds.push(inv.propertyId);
            }
        }
    }
    if (!propertyIds.length) {
        return { properties: [], assignments: [] };
    }
    // Fetch property details using batch db.getAll and only run self-heal when supervisor claim is missing
    const uniquePropertyIds = Array.from(new Set(propertyIds));
    const needsRoleSelfHeal = !tokenRoles.includes("supervisor");
    const propRefs = uniquePropertyIds.map((id) => db.doc(`properties/${id}`));
    const selfHealPromise = needsRoleSelfHeal
        ? (async () => {
            try {
                const [resolvedUser, userSnap] = await Promise.all([
                    loadCallerUser(),
                    db.collection("users").doc(callerUid).get(),
                ]);
                const userDocRef = db.collection("users").doc(callerUid);
                if (userSnap.exists) {
                    const uData = userSnap.data() || {};
                    const currentRole = uData.role;
                    const currentRoles = Array.isArray(uData.roles) ? uData.roles : [];
                    if (!currentRoles.includes("supervisor")) {
                        await userDocRef.set({
                            role: currentRole === "owner" ? "owner" : "supervisor",
                            roles: firestore_1.FieldValue.arrayUnion("supervisor"),
                            updatedAt: firestore_1.FieldValue.serverTimestamp(),
                        }, { merge: true });
                    }
                }
                else {
                    await userDocRef.set({
                        uid: callerUid,
                        email: resolvedUser.email || null,
                        phoneNumber: resolvedUser.phoneNumber || null,
                        displayName: resolvedUser.displayName || "Supervisor",
                        role: "supervisor",
                        roles: ["supervisor"],
                        createdAt: firestore_1.FieldValue.serverTimestamp(),
                        updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                }
                const existingClaims = resolvedUser.customClaims || {};
                const existingRoles = Array.isArray(existingClaims.roles)
                    ? existingClaims.roles
                    : [];
                if (!existingRoles.includes("supervisor")) {
                    await (0, sessionHandoff_js_1.syncUserClaims)(callerUid, { addRoles: ["supervisor", "guest"] });
                }
            }
            catch (e) {
                console.warn("[getSupervisorAssignedProperties] Role self-heal notice:", e);
            }
        })()
        : Promise.resolve();
    const permittedBookingPropertyIds = Array.from(new Set(assignments
        .filter((a) => a.status === "active" &&
        Array.isArray(a.permissions) &&
        a.permissions.includes("bookings.read"))
        .map((a) => a.propertyId)));
    const bookingsPromise = includeDashboardData && permittedBookingPropertyIds.length > 0
        ? Promise.all(permittedBookingPropertyIds.map(async (pid) => {
            const bSnaps = await db
                .collection("bookings")
                .where("propertyId", "==", pid)
                .orderBy("createdAt", "desc")
                .limit(100)
                .get()
                .catch(() => null);
            return bSnaps ? bSnaps.docs.map(mapSupervisorBookingDoc) : [];
        })).then((lists) => lists.flat())
        : Promise.resolve(undefined);
    const approvalsPromise = includeDashboardData && uniquePropertyIds.length > 0
        ? Promise.all(uniquePropertyIds.slice(0, 10).map(async (pid) => {
            const aSnaps = await db
                .collection("bookingApprovalRequests")
                .where("propertyId", "==", pid)
                .orderBy("createdAt", "desc")
                .limit(50)
                .get()
                .catch(() => null);
            return aSnaps
                ? aSnaps.docs.map((d) => ({
                    id: d.id,
                    ...d.data(),
                }))
                : [];
        })).then((lists) => lists.flat())
        : Promise.resolve(undefined);
    const [propDocs, , dashboardBookings, dashboardApprovals] = await Promise.all([
        db.getAll(...propRefs),
        selfHealPromise,
        bookingsPromise,
        approvalsPromise,
    ]);
    const properties = propDocs
        .filter((d) => d.exists)
        .map((d) => {
        const p = d.data() ?? {};
        return {
            id: d.id,
            title: p.title || "StayCo Property",
            location: p.location || p.publicLocation || "",
            images: Array.isArray(p.images) ? p.images.slice(0, 3) : [],
            units: p.units || [],
            guests: p.guests,
            bedrooms: p.bedrooms,
            bathrooms: p.bathrooms,
        };
    });
    return {
        properties,
        assignments,
        ...(dashboardBookings !== undefined ? { bookings: dashboardBookings } : {}),
        ...(dashboardApprovals !== undefined ? { approvalRequests: dashboardApprovals } : {}),
    };
});
exports.getSupervisorBookings = (0, https_1.onCall)({ region: REGION, memory: "512MiB" }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in required.");
    const schema = zod_1.z.object({
        propertyId: zod_1.z.string().min(1),
    });
    const parsed = schema.safeParse(request.data);
    if (!parsed.success)
        throw new https_1.HttpsError("invalid-argument", "Valid propertyId required.");
    const { propertyId } = parsed.data;
    await verifySupervisorPermission(propertyId, request.auth.uid, "bookings.read");
    const db = (0, firestore_1.getFirestore)();
    const snaps = await db
        .collection("bookings")
        .where("propertyId", "==", propertyId)
        .orderBy("createdAt", "desc")
        .limit(100)
        .get();
    // Return operational details only - STRICTLY EXCLUDE host bank/payout/financial settlement data
    const bookings = snaps.docs.map(mapSupervisorBookingDoc);
    return { bookings };
});
