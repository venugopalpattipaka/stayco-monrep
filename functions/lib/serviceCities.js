"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.serviceCities = void 0;
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/https");
const zod_1 = require("zod");
const citySchema = zod_1.z.object({
    key: zod_1.z.string().regex(/^[a-z0-9-]{2,40}$/),
    name: zod_1.z.string().trim().min(2).max(80),
    enabled: zod_1.z.boolean(),
    order: zod_1.z.number().int().min(0).max(999),
});
const defaults = [
    { key: "rajasthan", name: "Rajasthan", enabled: true, order: 0 },
    { key: "telangana", name: "Telangana", enabled: true, order: 1 },
    { key: "goa", name: "Goa", enabled: true, order: 2 },
    { key: "kerala", name: "Kerala", enabled: true, order: 3 },
];
async function configuredCities() {
    const value = (await (0, firestore_1.getFirestore)().doc("settings/serviceCities").get()).data()?.cities;
    const parsed = zod_1.z.array(citySchema).safeParse(value);
    return parsed.success ? parsed.data.sort((a, b) => a.order - b.order) : defaults;
}
async function canManageCities(uid, role) {
    if (role === "super_admin")
        return true;
    const permissions = (await (0, firestore_1.getFirestore)().doc(`roleDefinitions/${role}`).get()).data()?.permissions;
    return Array.isArray(permissions) && permissions.includes("settings.manage");
}
exports.serviceCities = (0, https_1.onCall)({ region: "asia-south1", memory: "512MiB" }, async (request) => {
    const input = zod_1.z
        .discriminatedUnion("action", [
        zod_1.z.object({ action: zod_1.z.literal("public") }),
        zod_1.z.object({ action: zod_1.z.literal("list") }),
        zod_1.z.object({ action: zod_1.z.literal("set"), key: zod_1.z.string(), enabled: zod_1.z.boolean() }),
        zod_1.z.object({ action: zod_1.z.literal("add"), key: zod_1.z.string(), name: zod_1.z.string().trim().min(2).max(80) }),
        zod_1.z.object({ action: zod_1.z.literal("properties"), key: zod_1.z.string() }),
    ])
        .safeParse(request.data);
    if (!input.success)
        throw new https_1.HttpsError("invalid-argument", "Invalid service city action.");
    if (input.data.action === "public") {
        return { cities: (await configuredCities()).filter((city) => city.enabled) };
    }
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in as an administrator.");
    const user = await (0, auth_1.getAuth)().getUser(request.auth.uid);
    const role = String(user.customClaims?.role ?? "");
    if (!(await canManageCities(user.uid, role)))
        throw new https_1.HttpsError("permission-denied", "Settings permission is required.");
    const command = input.data;
    const cities = await configuredCities();
    if (command.action === "list")
        return { cities };
    if (command.action === "properties") {
        const city = cities.find((item) => item.key === command.key);
        if (!city)
            throw new https_1.HttpsError("not-found", "Service city not found.");
        const snapshot = await (0, firestore_1.getFirestore)().collection("properties").limit(500).get();
        const target = city.name.toLowerCase();
        const properties = snapshot.docs
            .map((doc) => ({ id: doc.id, ...doc.data() }))
            .filter((property) => String(property.city ?? property.location ?? "").toLowerCase().includes(target))
            .map((property) => ({
            id: property.id,
            name: property.name ?? property.title ?? "Untitled property",
            city: property.city ?? city.name,
            state: property.state ?? "",
            status: property.verificationStatus ?? property.status ?? "unverified",
            published: property.published === true,
        }));
        return { cities, properties };
    }
    if (command.action === "add") {
        if (cities.some((city) => city.key === command.key))
            throw new https_1.HttpsError("already-exists", "That city already exists.");
        const next = [...cities, { key: command.key, name: command.name, enabled: false, order: cities.length }];
        await (0, firestore_1.getFirestore)().doc("settings/serviceCities").set({ cities: next, updatedBy: user.uid, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        return { cities: next };
    }
    const index = cities.findIndex((city) => city.key === command.key);
    if (index < 0)
        throw new https_1.HttpsError("not-found", "Service city not found.");
    cities[index] = { ...cities[index], enabled: command.enabled };
    await (0, firestore_1.getFirestore)().doc("settings/serviceCities").set({ cities, updatedBy: user.uid, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
    return { cities };
});
