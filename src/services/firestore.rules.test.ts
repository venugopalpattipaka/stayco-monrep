import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const emulatorPort = process.env.VITE_FIRESTORE_EMULATOR_PORT ?? "8080";
const defaultHost = `127.0.0.1:${emulatorPort}`;
const isRulesCommand = process.env.npm_lifecycle_event?.includes("rules");
const emulatorHost =
  process.env.FIRESTORE_EMULATOR_HOST ?? (isRulesCommand ? defaultHost : undefined);
const emulatorTest = emulatorHost ? it : it.skip;
let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  if (!emulatorHost) return;
  const [host, port] = emulatorHost.split(":");
  testEnv = await initializeTestEnvironment({
    projectId: "demo-stayo-rules-test",
    firestore: {
      host,
      port: Number(port),
      rules: await readFile("firestore.rules", "utf8"),
    },
  });
});
beforeEach(async () => {
  if (emulatorHost && testEnv) await testEnv.clearFirestore();
});
afterAll(async () => {
  if (emulatorHost && testEnv) await testEnv.cleanup();
});

describe("Firestore access rules", () => {
  emulatorTest("allows owners to save private drafts and submit them later", async () => {
    const owner = testEnv.authenticatedContext("draft-owner", { role: "guest" }).firestore();
    const ref = doc(owner, "ownerApplications", "draft-application");
    await assertSucceeds(
      setDoc(ref, {
        userId: "draft-owner",
        status: "draft",
        propertyProfile: { name: "Half-finished stay" },
      }),
    );
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(
      updateDoc(ref, {
        status: "pending",
        message: "Ready for review",
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(
        doc(
          testEnv.authenticatedContext("other-owner", { role: "guest" }).firestore(),
          "ownerApplications",
          "draft-application",
        ),
        { status: "draft" },
      ),
    );
  });
  emulatorTest("keeps host application coordinates private", async () => {
    const applicant = testEnv.authenticatedContext("map-applicant", { role: "guest" }).firestore();
    const ref = doc(applicant, "ownerApplications", "private-pin");
    await assertSucceeds(
      setDoc(ref, {
        userId: "map-applicant",
        status: "pending",
        propertyProfile: { latitude: 17.98, longitude: 79.6 },
      }),
    );
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(updateDoc(ref, { propertyProfile: { latitude: 18, longitude: 79 } }));
    for (const db of [
      testEnv.unauthenticatedContext().firestore(),
      testEnv.authenticatedContext("different-host", { role: "owner" }).firestore(),
    ]) {
      await assertFails(getDoc(doc(db, "ownerApplications", "private-pin")));
      await assertFails(
        updateDoc(doc(db, "ownerApplications", "private-pin"), {
          propertyProfile: { latitude: 0, longitude: 0 },
        }),
      );
    }
  });
  emulatorTest("restricts public location edits to the owner and validates fields", async () => {
    await testEnv.withSecurityRulesDisabled((context) =>
      setDoc(doc(context.firestore(), "properties", "location-property"), {
        ownerId: "location-owner",
        status: "published",
        approvalStatus: "approved",
      }),
    );
    const ref = doc(
      testEnv.authenticatedContext("location-owner", { role: "owner" }).firestore(),
      "properties",
      "location-property",
    );
    const fields = {
      publicLocation: "Near central park",
      transportDetails: "2 km from the station",
      updatedAt: serverTimestamp(),
    };
    await assertSucceeds(updateDoc(ref, fields));
    await assertFails(updateDoc(ref, { ...fields, status: "draft" }));
    await assertFails(updateDoc(ref, { ...fields, publicLocation: "x".repeat(501) }));
    await assertFails(updateDoc(ref, { ...fields, transportDetails: "x".repeat(1001) }));
    await assertFails(updateDoc(ref, { ...fields, publicLocation: 123 }));
    for (const db of [
      testEnv.unauthenticatedContext().firestore(),
      testEnv.authenticatedContext("other", { role: "owner" }).firestore(),
      testEnv.authenticatedContext("location-owner", { role: "guest" }).firestore(),
    ]) {
      await assertFails(updateDoc(doc(db, "properties", "location-property"), fields));
    }
    await assertSucceeds(
      updateDoc(ref, { publicLocation: "", transportDetails: "", updatedAt: serverTimestamp() }),
    );
  });
  emulatorTest(
    "allows owners to manage published house rules without changing listing controls",
    async () => {
      await testEnv.withSecurityRulesDisabled((context) =>
        setDoc(doc(context.firestore(), "properties", "rules-property"), {
          ownerId: "rules-owner",
          status: "published",
          approvalStatus: "approved",
          houseRules: [],
        }),
      );
      const owner = testEnv.authenticatedContext("rules-owner", { role: "owner" }).firestore();
      const ref = doc(owner, "properties", "rules-property");
      await assertSucceeds(
        updateDoc(ref, { houseRules: ["No smoking"], updatedAt: serverTimestamp() }),
      );
      await assertSucceeds(
        updateDoc(ref, { houseRules: ["Pets allowed"], updatedAt: serverTimestamp() }),
      );
      await assertSucceeds(updateDoc(ref, { houseRules: [], updatedAt: serverTimestamp() }));
      await assertFails(
        updateDoc(ref, { houseRules: [], status: "draft", updatedAt: serverTimestamp() }),
      );
      await assertFails(
        updateDoc(ref, { houseRules: [], ownerId: "other", updatedAt: serverTimestamp() }),
      );
      await assertFails(
        updateDoc(ref, { houseRules: Array(51).fill("Rule"), updatedAt: serverTimestamp() }),
      );
      for (const db of [
        testEnv.unauthenticatedContext().firestore(),
        testEnv.authenticatedContext("other", { role: "owner" }).firestore(),
        testEnv.authenticatedContext("rules-owner", { role: "guest" }).firestore(),
      ]) {
        await assertFails(
          updateDoc(doc(db, "properties", "rules-property"), {
            houseRules: ["Changed"],
            updatedAt: serverTimestamp(),
          }),
        );
      }
    },
  );
  emulatorTest("keeps inventory identities and audit records server-only", async () => {
    for (const collection of [
      "inventoryHolds",
      "inventoryBlocks",
      "inventoryAudit",
      "unitRefunds",
    ]) {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(doc(context.firestore(), collection, "private-record"), { ownerId: "owner" });
      });
      for (const role of ["guest", "owner", "super_admin"]) {
        const db = testEnv.authenticatedContext("owner", { role }).firestore();
        await assertFails(getDoc(doc(db, collection, "private-record")));
        await assertFails(setDoc(doc(db, collection, "private-record"), { status: "released" }));
      }
    }
  });
  emulatorTest(
    "protects the individual feature flag and blocks legacy calendar writes after cutover",
    async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(doc(context.firestore(), "properties", "unit-property"), {
          ownerId: "unit-owner",
          status: "draft",
          individualUnitBookingEnabled: true,
          inventoryVersion: 2,
        });
      });
      const db = testEnv.authenticatedContext("unit-owner", { role: "owner" }).firestore();
      await assertFails(
        updateDoc(doc(db, "properties", "unit-property"), { individualUnitBookingEnabled: false }),
      );
      await assertFails(updateDoc(doc(db, "properties", "unit-property"), { inventoryVersion: 1 }));
      await assertFails(
        setDoc(doc(db, "availabilityDays", "unit-property_date"), {
          propertyId: "unit-property",
          status: "blocked",
        }),
      );
    },
  );
  emulatorTest(
    "limits unit catalogue reads to its owner/staff and forbids all direct writes",
    async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(doc(context.firestore(), "properties", "catalogue-parent"), {
          ownerId: "catalogue-owner",
          status: "draft",
        });
        for (const collection of ["unitTypes", "propertyUnits"])
          await setDoc(doc(context.firestore(), collection, "catalogue-item"), {
            propertyId: "catalogue-parent",
            ownerId: "catalogue-owner",
          });
      });
      for (const collection of ["unitTypes", "propertyUnits"]) {
        const owner = testEnv
          .authenticatedContext("catalogue-owner", { role: "owner" })
          .firestore();
        await assertSucceeds(getDoc(doc(owner, collection, "catalogue-item")));
        await assertFails(
          updateDoc(doc(owner, collection, "catalogue-item"), { propertyId: "other" }),
        );
        await assertFails(
          setDoc(doc(owner, collection, "new"), {
            propertyId: "catalogue-parent",
            ownerId: "catalogue-owner",
          }),
        );
        await assertFails(
          getDoc(
            doc(
              testEnv.authenticatedContext("other-owner", { role: "owner" }).firestore(),
              collection,
              "catalogue-item",
            ),
          ),
        );
        await assertFails(
          getDoc(
            doc(
              testEnv.authenticatedContext("guest", { role: "guest" }).firestore(),
              collection,
              "catalogue-item",
            ),
          ),
        );
        await assertFails(
          getDoc(doc(testEnv.unauthenticatedContext().firestore(), collection, "catalogue-item")),
        );
      }
    },
  );
  emulatorTest("restricts notification reads and prevents forged notifications", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "notifications", "private-notice"), {
        userId: "recipient",
        title: "Confirmed",
        status: "unread",
      });
    });
    const recipient = testEnv.authenticatedContext("recipient", { role: "guest" }).firestore();
    await assertSucceeds(getDoc(doc(recipient, "notifications", "private-notice")));
    await assertSucceeds(
      updateDoc(doc(recipient, "notifications", "private-notice"), { status: "read" }),
    );
    await assertFails(
      updateDoc(doc(recipient, "notifications", "private-notice"), { userId: "other" }),
    );
    await assertFails(setDoc(doc(recipient, "notifications", "forged"), { userId: "recipient" }));
    for (const db of [
      testEnv.unauthenticatedContext().firestore(),
      testEnv.authenticatedContext("other", { role: "guest" }).firestore(),
      testEnv.authenticatedContext("other-owner", { role: "owner" }).firestore(),
    ]) {
      await assertFails(getDoc(doc(db, "notifications", "private-notice")));
    }
  });
  emulatorTest("allows public reads of approved published properties", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) =>
      setDoc(doc(context.firestore(), "properties", "published"), {
        status: "published",
        approvalStatus: "approved",
      }),
    );
    await assertSucceeds(
      getDoc(doc(testEnv.unauthenticatedContext().firestore(), "properties", "published")),
    );
  });
  emulatorTest("denies unauthenticated reads of draft properties", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) =>
      setDoc(doc(context.firestore(), "properties", "draft"), {
        status: "draft",
        approvalStatus: "pending",
      }),
    );
    await assertFails(
      getDoc(doc(testEnv.unauthenticatedContext().firestore(), "properties", "draft")),
    );
  });
  emulatorTest("allows a guest to create only their own guest profile", async () => {
    const guestId = `guest-${randomUUID()}`;
    await assertSucceeds(
      setDoc(doc(testEnv.authenticatedContext(guestId).firestore(), "users", guestId), {
        role: "guest",
        email: "guest@example.com",
      }),
    );
    await assertFails(
      setDoc(doc(testEnv.authenticatedContext(guestId).firestore(), "users", "someone-else"), {
        role: "guest",
        email: "other@example.com",
      }),
    );
  });
  emulatorTest("prevents a user from changing protected profile fields", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) =>
      setDoc(doc(context.firestore(), "users", "guest-2"), {
        displayName: "Guest Two",
        emailVerified: false,
        role: "guest",
        status: "active",
      }),
    );
    const userDocument = doc(
      testEnv.authenticatedContext("guest-2").firestore(),
      "users",
      "guest-2",
    );

    await assertSucceeds(updateDoc(userDocument, { displayName: "Updated Guest" }));
    await assertFails(updateDoc(userDocument, { role: "admin" }));
    await assertFails(updateDoc(userDocument, { status: "suspended" }));
    await assertFails(updateDoc(userDocument, { emailVerified: true }));
  });
  emulatorTest("limits availability reads and reviews to legitimate bookings", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "properties", "availability-public"), {
        ownerId: "availability-owner",
        status: "published",
        approvalStatus: "approved",
      });
      await setDoc(doc(context.firestore(), "properties", "availability-draft"), {
        ownerId: "availability-owner",
        status: "draft",
        approvalStatus: "pending",
      });
      await setDoc(doc(context.firestore(), "availabilityDays", "public-day"), {
        propertyId: "availability-public",
        status: "available",
      });
      await setDoc(doc(context.firestore(), "availabilityDays", "draft-day"), {
        propertyId: "availability-draft",
        status: "available",
      });
      await setDoc(doc(context.firestore(), "bookings", "confirmed-booking"), {
        guestId: "review-guest",
        propertyId: "availability-public",
        status: "confirmed",
        paymentStatus: "paid",
      });
      await setDoc(doc(context.firestore(), "bookings", "completed-booking"), {
        guestId: "review-guest",
        propertyId: "availability-public",
        status: "completed",
        paymentStatus: "paid",
      });
      await setDoc(doc(context.firestore(), "bookings", "cancelled-booking"), {
        guestId: "review-guest",
        propertyId: "availability-public",
        status: "cancelled",
        paymentStatus: "refunded",
      });
      await setDoc(doc(context.firestore(), "bookings", "unpaid-booking"), {
        guestId: "review-guest",
        propertyId: "availability-public",
        status: "payment_pending",
        paymentStatus: "pending",
      });
      await setDoc(doc(context.firestore(), "bookings", "confirmed-unpaid-booking"), {
        guestId: "review-guest",
        propertyId: "availability-public",
        status: "confirmed",
        paymentStatus: "pending",
      });
    });
    await assertSucceeds(
      getDoc(doc(testEnv.unauthenticatedContext().firestore(), "availabilityDays", "public-day")),
    );
    await assertFails(
      getDoc(
        doc(
          testEnv.authenticatedContext("review-guest", { role: "guest" }).firestore(),
          "availabilityDays",
          "draft-day",
        ),
      ),
    );
    const reviewGuestDb = testEnv
      .authenticatedContext("review-guest", { role: "guest" })
      .firestore();
    // Confirmed eligible booking -> allowed once
    await assertSucceeds(
      setDoc(doc(reviewGuestDb, "reviews", "rev_confirmed-booking_review-guest"), {
        authorId: "review-guest",
        propertyId: "availability-public",
        bookingId: "confirmed-booking",
        status: "pending",
        body: "A comfortable and well-managed stay.",
      }),
    );
    // Completed eligible booking -> allowed once
    await assertSucceeds(
      setDoc(doc(reviewGuestDb, "reviews", "rev_completed-booking_review-guest"), {
        authorId: "review-guest",
        propertyId: "availability-public",
        bookingId: "completed-booking",
        status: "pending",
        body: "Wonderful completed stay and smooth checkout.",
      }),
    );
    // Duplicate review overwrite on existing deterministic review ID -> denied (no updates/deletes)
    await assertFails(
      setDoc(doc(reviewGuestDb, "reviews", "rev_completed-booking_review-guest"), {
        authorId: "review-guest",
        propertyId: "availability-public",
        bookingId: "completed-booking",
        status: "pending",
        body: "Duplicate edited review attempt.",
      }),
    );
    // Cancelled booking -> denied
    await assertFails(
      setDoc(doc(reviewGuestDb, "reviews", "rev_cancelled-booking_review-guest"), {
        authorId: "review-guest",
        propertyId: "availability-public",
        bookingId: "cancelled-booking",
        status: "pending",
        body: "Cancelled stay review should fail.",
      }),
    );
    // Unpaid booking (status payment_pending and confirmed+pending paymentStatus) -> denied
    await assertFails(
      setDoc(doc(reviewGuestDb, "reviews", "rev_unpaid-booking_review-guest"), {
        authorId: "review-guest",
        propertyId: "availability-public",
        bookingId: "unpaid-booking",
        status: "pending",
        body: "Unpaid booking review should fail.",
      }),
    );
    await assertFails(
      setDoc(doc(reviewGuestDb, "reviews", "rev_confirmed-unpaid_review-guest"), {
        authorId: "review-guest",
        propertyId: "availability-public",
        bookingId: "confirmed-unpaid-booking",
        status: "pending",
        body: "Unpaid confirmed booking review should fail.",
      }),
    );
    // Pre-approved review status or mismatched propertyId -> denied
    await assertFails(
      setDoc(doc(reviewGuestDb, "reviews", "review-preapproved"), {
        authorId: "review-guest",
        propertyId: "availability-public",
        bookingId: "confirmed-booking",
        status: "approved",
        body: "Self-approved review should fail.",
      }),
    );
    await assertFails(
      setDoc(doc(reviewGuestDb, "reviews", "review-wrong-prop"), {
        authorId: "review-guest",
        propertyId: "other-property",
        bookingId: "confirmed-booking",
        status: "pending",
        body: "Wrong property review should fail.",
      }),
    );
    // Unauthenticated user and another guest's booking -> denied
    await assertFails(
      setDoc(doc(testEnv.unauthenticatedContext().firestore(), "reviews", "review-anon"), {
        authorId: "review-guest",
        propertyId: "availability-public",
        bookingId: "confirmed-booking",
        status: "pending",
        body: "Anonymous review should fail.",
      }),
    );
    await assertFails(
      setDoc(
        doc(
          testEnv.authenticatedContext("review-outsider", { role: "guest" }).firestore(),
          "reviews",
          "review-2",
        ),
        {
          authorId: "review-outsider",
          propertyId: "availability-public",
          bookingId: "confirmed-booking",
          status: "pending",
          body: "Forged review",
        },
      ),
    );
  });

  emulatorTest(
    "restricts mobile push device tokens to the authenticated owner and validates schema",
    async () => {
      const ownerDb = testEnv.authenticatedContext("push-user", { role: "guest" }).firestore();
      const otherDb = testEnv.authenticatedContext("other-user", { role: "guest" }).firestore();
      const anonDb = testEnv.unauthenticatedContext().firestore();
      const tokenRef = doc(ownerDb, "users", "push-user", "devices", "android_primary");

      await assertSucceeds(
        setDoc(
          tokenRef,
          {
            token: "fcm-device-token-1234567890",
            platform: "android",
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        ),
      );
      await assertSucceeds(getDoc(tokenRef));

      await assertFails(getDoc(doc(otherDb, "users", "push-user", "devices", "android_primary")));
      await assertFails(getDoc(doc(anonDb, "users", "push-user", "devices", "android_primary")));
      await assertFails(
        setDoc(doc(otherDb, "users", "push-user", "devices", "android_primary"), {
          token: "fcm-hijack-token-1234567890",
          platform: "android",
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        setDoc(doc(ownerDb, "users", "push-user", "devices", "web_primary"), {
          token: "fcm-device-token-1234567890",
          platform: "web",
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        setDoc(doc(ownerDb, "users", "push-user", "devices", "ios_primary"), {
          token: "apns-device-token-1234567890",
          platform: "ios",
          role: "super_admin",
          updatedAt: serverTimestamp(),
        }),
      );
      await assertSucceeds(
        setDoc(doc(ownerDb, "users", "push-user", "devices", "android_guest"), {
          token: "fcm-guest-token-1234567890",
          platform: "android",
          appRole: "guest",
          updatedAt: serverTimestamp(),
        }),
      );
      await assertSucceeds(
        setDoc(doc(ownerDb, "users", "push-user", "devices", "android_host"), {
          token: "fcm-host-token-1234567890",
          platform: "android",
          appRole: "host",
          updatedAt: serverTimestamp(),
        }),
      );
      await assertSucceeds(
        setDoc(doc(ownerDb, "users", "push-user", "devices", "ios_admin"), {
          token: "apns-admin-token-1234567890",
          platform: "ios",
          appRole: "admin",
          updatedAt: serverTimestamp(),
        }),
      );
      await assertSucceeds(
        setDoc(doc(ownerDb, "users", "push-user", "devices", "ios_support"), {
          token: "apns-support-token-1234567890",
          platform: "ios",
          appRole: "support",
          updatedAt: serverTimestamp(),
        }),
      );
      await assertFails(
        setDoc(doc(ownerDb, "users", "push-user", "devices", "ios_invalid"), {
          token: "apns-invalid-token-1234567890",
          platform: "ios",
          appRole: "unknown_role",
          updatedAt: serverTimestamp(),
        }),
      );
    },
  );

  emulatorTest("restricts bookingMessages to participants and prevents spoofing", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "bookings", "chat-booking-1"), {
        guestId: "chat-guest",
        ownerId: "chat-owner",
        propertyId: "chat-prop",
        status: "confirmed",
      });
    });
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const guestDb = testEnv.authenticatedContext("chat-guest", { role: "guest" }).firestore();
    const outsiderDb = testEnv.authenticatedContext("chat-outsider", { role: "guest" }).firestore();

    await assertSucceeds(
      setDoc(doc(guestDb, "bookingMessages", "msg-1"), {
        bookingId: "chat-booking-1",
        propertyId: "chat-prop",
        senderId: "chat-guest",
        senderRole: "guest",
        recipientId: "chat-owner",
        text: "Hello host!",
      }),
    );
    await assertSucceeds(getDoc(doc(guestDb, "bookingMessages", "msg-1")));
    await assertFails(getDoc(doc(anonDb, "bookingMessages", "msg-1")));
    await assertFails(getDoc(doc(outsiderDb, "bookingMessages", "msg-1")));
    await assertFails(
      setDoc(doc(outsiderDb, "bookingMessages", "msg-2"), {
        bookingId: "chat-booking-1",
        senderId: "chat-outsider",
        senderRole: "admin",
        text: "Forged admin message",
      }),
    );
    await assertFails(
      setDoc(doc(guestDb, "bookingMessages", "msg-3"), {
        bookingId: "chat-booking-1",
        senderId: "chat-owner",
        senderRole: "admin",
        text: "Spoofed senderRole",
      }),
    );
  });

  emulatorTest(
    "blocks owner tampering with commissionPercent, pending reviews privacy, and active checkout holds",
    async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(doc(context.firestore(), "properties", "tamper-prop"), {
          ownerId: "tamper-owner",
          status: "draft",
        });
        await setDoc(doc(context.firestore(), "availabilityDays", "held-checkout-day"), {
          propertyId: "tamper-prop",
          status: "held",
          bookingId: "active-booking-1",
        });
        await setDoc(doc(context.firestore(), "reviews", "pending-rev"), {
          authorId: "rev-author",
          propertyId: "tamper-prop",
          bookingId: "b1",
          status: "pending",
          body: "Nice",
        });
      });

      const ownerDb = testEnv.authenticatedContext("tamper-owner", { role: "owner" }).firestore();
      const outsiderDb = testEnv.authenticatedContext("other-guest", { role: "guest" }).firestore();
      const authorDb = testEnv.authenticatedContext("rev-author", { role: "guest" }).firestore();

      await assertFails(
        updateDoc(doc(ownerDb, "properties", "tamper-prop"), { commissionPercent: 0 }),
      );
      await assertFails(
        updateDoc(doc(ownerDb, "availabilityDays", "held-checkout-day"), { status: "available" }),
      );
      await assertFails(getDoc(doc(outsiderDb, "reviews", "pending-rev")));
      await assertSucceeds(getDoc(doc(authorDb, "reviews", "pending-rev")));
    },
  );

  emulatorTest(
    "supports multi-role custom claims arrays while keeping authHandoffs server-only",
    async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(doc(context.firestore(), "properties", "multi-role-prop"), {
          ownerId: "multi-owner",
          status: "draft",
        });
        await setDoc(doc(context.firestore(), "authHandoffs", "handoff-hash-1"), {
          uid: "multi-owner",
          consumed: false,
        });
      });

      const multiOwnerDb = testEnv
        .authenticatedContext("multi-owner", {
          role: "owner",
          roles: ["owner", "supervisor", "guest"],
        })
        .firestore();
      const superAdminDb = testEnv
        .authenticatedContext("multi-admin", {
          role: "super_admin",
          roles: ["super_admin"],
        })
        .firestore();

      await assertSucceeds(getDoc(doc(multiOwnerDb, "properties", "multi-role-prop")));
      await assertFails(getDoc(doc(multiOwnerDb, "authHandoffs", "handoff-hash-1")));
      await assertFails(getDoc(doc(superAdminDb, "authHandoffs", "handoff-hash-1")));
      await assertFails(
        setDoc(doc(multiOwnerDb, "authHandoffs", "forged"), { uid: "multi-owner" }),
      );
    },
  );
});
