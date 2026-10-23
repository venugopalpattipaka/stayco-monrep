import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/https";
import { z } from "zod";

const citySchema = z.object({
  key: z.string().regex(/^[a-z0-9-]{2,40}$/),
  name: z.string().trim().min(2).max(80),
  enabled: z.boolean(),
  order: z.number().int().min(0).max(999),
});
const defaults = [
  { key: "rajasthan", name: "Rajasthan", enabled: true, order: 0 },
  { key: "telangana", name: "Telangana", enabled: true, order: 1 },
  { key: "goa", name: "Goa", enabled: true, order: 2 },
  { key: "kerala", name: "Kerala", enabled: true, order: 3 },
];

async function configuredCities() {
  const value = (await getFirestore().doc("settings/serviceCities").get()).data()?.cities;
  const parsed = z.array(citySchema).safeParse(value);
  return parsed.success ? parsed.data.sort((a, b) => a.order - b.order) : defaults;
}

async function canManageCities(uid: string, role: string) {
  if (role === "super_admin") return true;
  const permissions = (await getFirestore().doc(`roleDefinitions/${role}`).get()).data()?.permissions;
  return Array.isArray(permissions) && permissions.includes("settings.manage");
}

export const serviceCities = onCall({ region: "asia-south1" }, async (request) => {
  const input = z
    .discriminatedUnion("action", [
      z.object({ action: z.literal("public") }),
      z.object({ action: z.literal("list") }),
      z.object({ action: z.literal("set"), key: z.string(), enabled: z.boolean() }),
    ])
    .safeParse(request.data);
  if (!input.success) throw new HttpsError("invalid-argument", "Invalid service city action.");

  if (input.data.action === "public") {
    return { cities: (await configuredCities()).filter((city) => city.enabled) };
  }

  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in as an administrator.");
  const user = await getAuth().getUser(request.auth.uid);
  const role = String(user.customClaims?.role ?? "");
  if (!(await canManageCities(user.uid, role)))
    throw new HttpsError("permission-denied", "Settings permission is required.");

  const command = input.data;
  const cities = await configuredCities();
  if (command.action === "list") return { cities };
  const index = cities.findIndex((city) => city.key === command.key);
  if (index < 0) throw new HttpsError("not-found", "Service city not found.");
  cities[index] = { ...cities[index], enabled: command.enabled };
  await getFirestore().doc("settings/serviceCities").set(
    { cities, updatedBy: user.uid, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  return { cities };
});
