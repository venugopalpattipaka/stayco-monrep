import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const host = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
if (host && host !== "127.0.0.1:19199")
  throw new Error("Storage tests require the isolated loopback emulator.");
// Unsigned identity tokens are accepted only by this loopback demo emulator.
async function privateReadStatus(uid?: string) {
  const headers: Record<string, string> = {};
  if (uid) {
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    headers.Authorization = `Bearer ${encode({ alg: "none", typ: "JWT" })}.${encode({
      iss: "https://securetoken.google.com/demo-stayo-storage-test",
      aud: "demo-stayo-storage-test",
      sub: uid,
      user_id: uid,
      iat: now,
      exp: now + 3600,
      auth_time: now,
      firebase: { sign_in_provider: "custom", identities: {} },
    })}.`;
  }
  const response = await fetch(
    "http://127.0.0.1:19199/v0/b/demo-stayo-storage-test/o/user-uploads%2Fguest-a%2Fprivate.png",
    { headers },
  );
  await response.arrayBuffer();
  return response.status;
}
describe.skipIf(!host)("Storage access rules", () => {
  let env: RulesTestEnvironment;
  const bytes = new Uint8Array([1, 2, 3]);
  const image = { contentType: "image/png" };
  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: "demo-stayo-storage-test",
      storage: { host: "127.0.0.1", port: 19199, rules: readFileSync("storage.rules", "utf8") },
    });
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.storage().ref("property-images/owner-a/property-a/public.png").put(bytes, image);
      await ctx.storage().ref("user-uploads/guest-a/private.png").put(bytes, image);
      await ctx.storage().ref("unmatched/private.png").put(bytes, image);
    });
  }, 30000);
  afterAll(async () => {
    if (env) await env.cleanup();
  });
  it("denies unmatched paths even to simulated administrators", async () => {
    for (const ctx of [
      env.unauthenticatedContext(),
      env.authenticatedContext("admin", { role: "super_admin" }),
    ]) {
      const file = ctx.storage().ref("unmatched/private.png");
      await assertFails(file.getMetadata());
      await assertFails(file.put(bytes, image));
      await assertFails(file.delete());
    }
  });
  it("allows public property image reads but denies anonymous writes and deletes", async () => {
    const file = env
      .unauthenticatedContext()
      .storage()
      .ref("property-images/owner-a/property-a/public.png");
    await assertSucceeds(file.getMetadata());
    await assertFails(file.put(bytes, image));
    await assertFails(file.delete());
  });
  it("allows an owner to create, update and delete their image", async () => {
    const file = env
      .authenticatedContext("owner-a", { role: "owner" })
      .storage()
      .ref("property-images/owner-a/property-a/own.png");
    await assertSucceeds(file.put(bytes, image));
    await assertSucceeds(file.put(bytes, image));
    await assertSucceeds(file.delete());
  });
  it("denies cross-owner and guest property image writes", async () => {
    for (const ctx of [
      env.authenticatedContext("owner-b", { role: "owner" }),
      env.authenticatedContext("owner-a", { role: "guest" }),
    ]) {
      await assertFails(
        ctx.storage().ref("property-images/owner-a/property-a/forbidden.png").put(bytes, image),
      );
    }
  });
  it("permits reviewers to manage property images", async () => {
    const file = env
      .authenticatedContext("reviewer", { role: "property_reviewer" })
      .storage()
      .ref("property-images/owner-a/property-a/review.png");
    await assertSucceeds(file.put(bytes, image));
    await assertSucceeds(file.delete());
  });
  it("rejects non-image property uploads and the 10 MiB boundary", async () => {
    const file = env
      .authenticatedContext("owner-a", { role: "owner" })
      .storage()
      .ref("property-images/owner-a/property-a/invalid.png");
    await assertFails(file.put(bytes, { contentType: "text/plain" }));
    await assertFails(file.put(new Uint8Array(10 * 1024 * 1024), image));
  });
  it("permits private uploads only to the matching user below 5 MiB", async () => {
    const path = "user-uploads/guest-a/private.png";
    await assertSucceeds(env.authenticatedContext("guest-a").storage().ref(path).put(bytes, image));
    await assertFails(env.authenticatedContext("guest-b").storage().ref(path).put(bytes, image));
    await assertFails(env.unauthenticatedContext().storage().ref(path).getMetadata());
    await assertFails(
      env
        .authenticatedContext("guest-a")
        .storage()
        .ref(path)
        .put(new Uint8Array(5 * 1024 * 1024), image),
    );
  });
  it("allows the matching user to read their private upload", async () => {
    await assertSucceeds(
      env
        .authenticatedContext("guest-a")
        .storage()
        .ref("user-uploads/guest-a/private.png")
        .getMetadata(),
    );
    expect(await privateReadStatus("guest-a")).toBe(200);
  });
  it("denies private reads to anonymous and other authenticated users", async () => {
    for (const ctx of [
      env.unauthenticatedContext(),
      env.authenticatedContext("guest-b"),
      env.authenticatedContext("admin", { role: "super_admin" }),
    ]) {
      const error = await assertFails(
        ctx.storage().ref("user-uploads/guest-a/private.png").getMetadata(),
      );
      expect(error.code).toBe("storage/unauthorized");
    }
    expect(await privateReadStatus()).toBe(403);
    expect(await privateReadStatus("guest-b")).toBe(403);
  });
  it("keeps private deletion denied and enforces size limits on updates", async () => {
    const file = env
      .authenticatedContext("guest-a")
      .storage()
      .ref("user-uploads/guest-a/private.png");
    await assertSucceeds(file.put(bytes, image));
    await assertFails(file.put(new Uint8Array(5 * 1024 * 1024 + 1), image));
    await assertSucceeds(file.getMetadata());
    await assertFails(file.delete());
  });
});
