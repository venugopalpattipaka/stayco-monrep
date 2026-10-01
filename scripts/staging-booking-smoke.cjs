// Staging-only API smoke checks. Credentials remain in memory. No provider payment simulation.
const fs = require("node:fs");
const crypto = require("node:crypto");
const { createRequire } = require("node:module");
const root = createRequire("C:/Temp/stayo-phase3-verify/package.json");
const backend = createRequire("C:/Temp/stayo-phase3-verify/functions/package.json");
const cli = root("firebase-tools/lib/auth");
const { initializeApp, deleteApp } = backend("firebase-admin/app");
const { getAuth } = backend("firebase-admin/auth");
const adminDependencies = createRequire(backend.resolve("firebase-admin/firestore"));
const { Timestamp } = adminDependencies("@google-cloud/firestore");
const project = "stayo-staging";
const run = `smoke-${crypto.randomUUID()}`;
const propertyId = run;
const report = {
  project,
  run,
  propertyId,
  startedAt: new Date().toISOString(),
  users: [],
  units: [],
  bookings: [],
  checks: [],
  cleanup: [],
};
const save = () =>
  fs.writeFileSync(
    "docs/STAGING_BOOKING_SMOKE_RESULTS.json",
    JSON.stringify(report, null, 2) + "\n",
  );
const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};
async function main() {
  assert(
    process.argv.includes("--run-stayo-staging"),
    "Explicit staging authorization flag required",
  );
  assert(
    !process.env.FIRESTORE_EMULATOR_HOST && !process.env.FIREBASE_AUTH_EMULATOR_HOST,
    "Live smoke refuses emulator overrides",
  );
  const account = cli.getProjectDefaultAccount(process.cwd());
  const token = await cli.getAccessToken(account.tokens.refresh_token, [
    "https://www.googleapis.com/auth/cloud-platform",
  ]);
  const oauth = { Authorization: `Bearer ${token.access_token}` };
  async function metadata(url) {
    const r = await fetch(url, { headers: oauth, signal: AbortSignal.timeout(30000) });
    assert(r.ok, `Metadata HTTP ${r.status}`);
    return r.json();
  }
  report.phase = "staging metadata verified";
  save();
  const apps = await metadata(
    `https://firebase.googleapis.com/v1beta1/projects/${project}/webApps`,
  );
  const a = apps.apps.find((x) => x.name.startsWith(`projects/${project}/webApps/`));
  assert(a, "Staging web app missing");
  const config = await metadata(`https://firebase.googleapis.com/v1beta1/${a.name}/config`);
  assert(
    config.projectId === project && config.storageBucket === "stayo-staging.firebasestorage.app",
    "Staging config mismatch",
  );
  report.phase = "staging web configuration verified";
  save();
  const app = initializeApp(
    {
      projectId: project,
      credential: {
        getAccessToken: async () => ({ access_token: token.access_token, expires_in: 3600 }),
      },
    },
    run,
  );
  const auth = getAuth(app);
  // Use the explicit staging REST target; no ambient ADC or SDK credential inference.
  const dbBase = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
  const encode = (v) =>
    v instanceof Timestamp
      ? { timestampValue: v.toDate().toISOString() }
      : v === null
        ? { nullValue: null }
        : Array.isArray(v)
          ? { arrayValue: { values: v.map(encode) } }
          : typeof v === "object"
            ? {
                mapValue: {
                  fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)])),
                },
              }
            : typeof v === "boolean"
              ? { booleanValue: v }
              : typeof v === "number"
                ? Number.isInteger(v)
                  ? { integerValue: String(v) }
                  : { doubleValue: v }
                : { stringValue: v };
  const decode = (v) =>
    "timestampValue" in v
      ? Timestamp.fromDate(new Date(v.timestampValue))
      : "mapValue" in v
        ? Object.fromEntries(
            Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, decode(x)]),
          )
        : "arrayValue" in v
          ? (v.arrayValue.values || []).map(decode)
          : "integerValue" in v
            ? Number(v.integerValue)
            : "doubleValue" in v
              ? v.doubleValue
              : "booleanValue" in v
                ? v.booleanValue
                : "nullValue" in v
                  ? null
                  : v.stringValue;
  const snapshot = (d) => {
    const value = d
      ? Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, decode(v)]))
      : undefined;
    return { exists: !!d, id: d?.name.split("/").pop(), data: () => value, get: (k) => value?.[k] };
  };
  async function dbRequest(suffix, method = "GET", body) {
    const r = await fetch(`${dbBase}${suffix}`, {
      method,
      headers: { ...oauth, "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(30000),
    });
    if (r.status === 404 && method === "GET") return null;
    assert(r.ok, `Staging Firestore ${method} HTTP ${r.status}`);
    return r.status === 204 ? {} : r.json();
  }
  const db = {
    doc: (p) => ({
      get: async () => snapshot(await dbRequest(`/${p}`)),
      update: async (fields) =>
        dbRequest(
          `/${p}?currentDocument.exists=true&${Object.keys(fields)
            .map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
            .join("&")}`,
          "PATCH",
          { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, encode(v)])) },
        ),
      delete: async () => dbRequest(`/${p}`, "DELETE"),
    }),
    collection: (name) => ({
      where: (field, op, value) => {
        assert(op === "==", "Unsupported smoke query");
        let max;
        const query = {
          limit: (n) => {
            max = n;
            return query;
          },
          get: async () => {
            const rows = await dbRequest(":runQuery", "POST", {
              structuredQuery: {
                from: [{ collectionId: name }],
                where: {
                  fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: encode(value) },
                },
                ...(max ? { limit: max } : {}),
              },
            });
            const docs = rows.filter((r) => r.document).map((r) => snapshot(r.document));
            return { docs, empty: docs.length === 0 };
          },
        };
        return query;
      },
    }),
    terminate: async () => {},
  };
  const users = [
    { role: "guest", email: "staging-guest@example.invalid" },
    { role: "owner", email: "staging-host@example.invalid" },
    { role: "super_admin", email: "staging-admin@example.invalid" },
  ].map((u) => ({
    ...u,
    uid: `${run}-${u.role}`,
    password: crypto.randomBytes(32).toString("base64url"),
  }));
  const created = [];
  const unitIds = [];
  let typeId;
  let propertyCreated = false;
  async function signIn(u) {
    const r = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(config.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: u.email, password: u.password, returnSecureToken: true }),
        signal: AbortSignal.timeout(30000),
      },
    );
    assert(r.ok, `Synthetic sign-in HTTP ${r.status}`);
    const data = await r.json();
    const v = await auth.verifyIdToken(data.idToken);
    assert(v.aud === project && v.uid === u.uid && v.role === u.role, "Session target mismatch");
    return data.idToken;
  }
  async function call(name, user, data) {
    const r = await fetch(`https://asia-south1-${project}.cloudfunctions.net/${name}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${user.token}` },
      body: JSON.stringify({ data }),
      signal: AbortSignal.timeout(60000),
    });
    const body = await r.json();
    if (body.error) return { error: body.error.status, http: r.status };
    assert(r.ok, "Callable transport failed");
    return body.result;
  }
  function check(name, pass, details = {}) {
    report.checks.push({ name, pass, ...details });
    save();
    console.log(`${pass ? "PASS" : "FAIL"} ${name}`);
    assert(pass, `Smoke check failed: ${name}`);
  }
  const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
  async function readAs(collection, id, user) {
    return fetch(`${base}/${collection}/${id}`, {
      headers: { Authorization: `Bearer ${user.token}` },
      signal: AbortSignal.timeout(30000),
    });
  }
  const command = (user, action, input) => call("individualBooking", user, { action, input });
  try {
    report.phase = "temporary identity preflight";
    save();
    for (const u of users) {
      let found = false;
      try {
        await auth.getUserByEmail(u.email);
        found = true;
      } catch (e) {
        if (e.code !== "auth/user-not-found")
          throw Error(`Identity lookup failed (${e.code ?? "unknown"})`);
      }
      assert(!found, "Synthetic account already exists; refusing replacement");
    }
    const previousProperties = await db
      .collection("properties")
      .where("name", "==", "StayCo Staging Booking Test Property")
      .limit(1)
      .get();
    assert(previousProperties.empty, "Previous synthetic property exists; reconciliation required");
    check("No previous synthetic accounts or named test property", true);
    if (process.argv.includes("--preflight-only")) {
      report.phase = "read-only preflight passed";
      save();
      return;
    }
    for (const u of users) {
      created.push(u);
      report.users.push({ uid: u.uid, role: u.role });
      save();
      await auth.createUser({ uid: u.uid, email: u.email, password: u.password });
      await auth.setCustomUserClaims(u.uid, { role: u.role });
      u.token = await signIn(u);
    }
    const [guest, host, admin] = users;
    const secondGuestSession = { ...guest, token: await signIn(guest) };
    const fields = {
      ownerId: { stringValue: host.uid },
      name: { stringValue: "StayCo Staging Booking Test Property" },
      status: { stringValue: "draft" },
      approvalStatus: { stringValue: "pending" },
    };
    const draft = await fetch(`${base}/properties?documentId=${propertyId}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${host.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ fields }),
      signal: AbortSignal.timeout(30000),
    });
    propertyCreated = draft.ok;
    check("Host creates synthetic property through Firestore rules", draft.ok, {
      http: draft.status,
    });
    const type = await call("manageUnitCatalogue", host, {
      action: "createUnitType",
      input: {
        propertyId,
        name: "Synthetic cottages",
        description: "Staging-only individual cottages.",
        inventoryMode: "individual_units",
        maxGuests: 4,
        baseGuests: 2,
        extraGuestCapacity: 2,
        pricePerNight: 100,
        extraGuestPrice: 10,
        cleaningFee: 0,
        securityDeposit: 0,
        beds: [{ type: "double", count: 1 }],
        amenities: [],
        images: [],
        status: "active",
      },
    });
    assert(type.id, "Unit type creation failed");
    typeId = type.id;
    report.unitTypeId = typeId;
    save();
    for (const name of ["Unit A", "Unit B"]) {
      const u = await call("manageUnitCatalogue", host, {
        action: "createIndividualUnit",
        input: {
          propertyId,
          unitTypeId: typeId,
          name,
          maxGuests: 4,
          images: [],
          status: "available",
        },
      });
      assert(u.id, "Unit creation failed");
      unitIds.push(u.id);
      report.units.push({ id: u.id, name });
      save();
    }
    // Explicitly authorized one-fixture approval/feature enablement, not a booking mutation.
    await db.doc(`properties/${propertyId}`).update({
      name: "StayCo Staging Booking Test Property",
      description: "Synthetic staging-only test property. Not a real accommodation.",
      category: "Farmstay",
      city: "Staging",
      state: "Test",
      country: "India",
      address: "Synthetic staging fixture",
      postcode: "000000",
      status: "published",
      approvalStatus: "approved",
      individualUnitBookingEnabled: true,
      bookingEnabled: true,
      inventoryMode: "individual_units",
      basePrice: 100,
      guests: 4,
      includedGuests: 2,
      bedrooms: 2,
      beds: 2,
      bathrooms: 2,
      amenities: [],
      houseRules: ["Synthetic test only"],
      images: [],
      checkIn: "14:00",
      checkOut: "11:00",
      cancellationPolicy: "flexible",
      minimumStay: 1,
      bookingMode: "instant",
      serviceFeePercent: 0,
      taxPercent: 0,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      syntheticRunId: run,
    });
    await db
      .doc(`unitTypes/${typeId}`)
      .update({ bookingEnabled: true, updatedAt: Timestamp.now() });
    const checkIn = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      checkOut = new Date(Date.now() + 32 * 86400000).toISOString().slice(0, 10);
    report.dates = { checkIn, checkOut };
    save();
    console.log(`FIXTURE_READY ${propertyId}`);
    const selection = {
      propertyId,
      unitTypeId: typeId,
      unitId: unitIds[0],
      checkIn,
      checkOut,
      guests: 2,
    };
    check(
      "Guest can read published test property",
      (await readAs("properties", propertyId, guest)).status === 200,
    );
    const list = await command(guest, "list", { propertyId, checkIn, checkOut, guests: 2 });
    check(
      "Guest sees Unit A and Unit B",
      list.units?.length === 2 && list.units.every((u) => unitIds.includes(u.unitId)),
      { returnedCount: list.units?.length ?? null, error: list.error ?? null },
    );
    const availability = await command(guest, "availability", selection);
    check(
      "Valid dates and server-side price accepted",
      availability.available === true && availability.totalAmount === 200,
    );
    const invalid = await command(guest, "availability", { ...selection, checkOut: checkIn });
    check("Invalid equal date range rejected", invalid.error === "INVALID_ARGUMENT");
    const capacity = await command(guest, "availability", { ...selection, guests: 5 });
    check("Guest capacity enforced", capacity.error === "INVALID_ARGUMENT");
    const pooled = await command(guest, "availability", { ...selection, quantity: 2 });
    check("Quantity request not exposed by guest API", pooled.error === "INVALID_ARGUMENT");
    const createInput = {
      ...selection,
      idempotencyKey: crypto.randomUUID(),
      acceptedTerms: true,
      acceptedCancellation: true,
      guestDetails: {
        fullName: "Synthetic Staging Guest",
        email: guest.email,
        phone: "0000000000",
      },
    };
    const rivalInput = { ...createInput, idempotencyKey: crypto.randomUUID() };
    // Record deterministic IDs before requests, so ambiguous responses remain reconcilable.
    const expectedIds = [createInput, rivalInput].map(
      (i) =>
        `iu_${crypto.createHash("sha256").update(`${guest.uid}:${i.idempotencyKey}`).digest("hex").slice(0, 32)}`,
    );
    report.bookings = expectedIds;
    save();
    const results = await Promise.all([
      command(guest, "create", createInput),
      command(secondGuestSession, "create", rivalInput),
    ]);
    const wins = results.filter((r) => r.bookingId);
    check("Concurrent guest sessions produce exactly one hold", wins.length === 1, {
      successes: wins.length,
      errors: results.filter((r) => r.error).map((r) => r.error),
    });
    const winner = wins[0].bookingId;
    const winnerInput = winner === expectedIds[0] ? createInput : rivalInput;
    const b = (await db.doc(`bookings/${winner}`).get()).data();
    const ttl = b.holdExpiresAt.toMillis() - b.createdAt.toMillis();
    check("Server-created hold is 15 minutes", ttl > 14.8 * 60000 && ttl <= 15 * 60000, {
      ttlMilliseconds: ttl,
    });
    check(
      "Unpaid booking not confirmed",
      b.status === "payment_pending" && b.paymentStatus === "pending" && !b.razorpayPaymentId,
    );
    const duplicate = await command(guest, "create", winnerInput);
    check("Duplicate booking hold is idempotent", duplicate.bookingId === winner);
    const blocked = await command(host, "availability", selection);
    check("Held unit unavailable to another authenticated user", blocked.available === false);
    const other = await command(guest, "availability", { ...selection, unitId: unitIds[1] });
    check("Different unit remains available", other.available === true);
    check("Host reads own booking", (await readAs("bookings", winner, host)).status === 200);
    check(
      "Admin reads synthetic booking",
      (await readAs("bookings", winner, admin)).status === 200,
    );
    const cancelled = await command(guest, "cancel", { bookingId: winner });
    check(
      "Unpaid cancellation releases hold",
      cancelled.status === "cancelled" && cancelled.refundAmount === 0,
    );
    const repeat = await command(guest, "cancel", { bookingId: winner });
    check("Duplicate unpaid cancellation is harmless", repeat.status === "cancelled");
    check(
      "Cancelled unit is available again",
      (await command(guest, "availability", selection)).available === true,
    );
    report.phase = "pre-payment API checks complete";
    save();
  } catch (e) {
    report.failure = e.message;
    save();
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    // Do not delete financial history or force-edit inventory. Cancel through the API first.
    let safe = true;
    for (const id of report.bookings) {
      try {
        const s = await db.doc(`bookings/${id}`).get();
        if (!s.exists) continue;
        assert(
          !s.get("razorpayPaymentId") && !s.get("razorpayOrderId"),
          "Provider booking retained for reconciliation",
        );
        if (["payment_pending", "payment_processing"].includes(s.get("status")))
          await command(users[0], "cancel", { bookingId: id });
        const after = await db.doc(`bookings/${id}`).get();
        assert(
          ["cancelled", "expired"].includes(after.get("status")),
          "Booking cleanup not terminal",
        );
        report.cleanup.push({ bookingId: id, status: "terminal-unpaid-evidence-retained" });
      } catch {
        safe = false;
        report.cleanup.push({ bookingId: id, status: "FAILED-retained" });
      }
      save();
    }
    if (propertyCreated) {
      await db
        .doc(`properties/${propertyId}`)
        .update({ individualUnitBookingEnabled: false, bookingEnabled: false });
      report.cleanup.push({ propertyId, status: "feature-disabled" });
    }
    if (safe && propertyCreated) {
      const days = await db
        .collection("unitInventoryDays")
        .where("propertyId", "==", propertyId)
        .get();
      safe = days.docs.every((d) => !d.get("heldQuantity") && !d.get("bookedQuantity"));
      report.cleanup.push({
        kind: "inventory",
        status: safe ? "no-reservations" : "FAILED-retained",
      });
      if (safe) {
        for (const id of unitIds) {
          await db.doc(`propertyUnits/${id}`).delete();
          assert(!(await db.doc(`propertyUnits/${id}`).get()).exists, "Unit cleanup failed");
        }
        if (typeId) await db.doc(`unitTypes/${typeId}`).delete();
        await db.doc(`properties/${propertyId}`).delete();
        assert(!(await db.doc(`properties/${propertyId}`).get()).exists, "Property cleanup failed");
        report.cleanup.push({ kind: "catalogue", status: "deleted" });
      }
    }
    if (safe) {
      for (const u of created) {
        try {
          const found = await auth.getUser(u.uid);
          assert(found.email === u.email, "Cleanup identity mismatch");
          await auth.deleteUser(u.uid);
          try {
            await auth.getUser(u.uid);
            throw Error("User remains");
          } catch (e) {
            assert(e.code === "auth/user-not-found", "User delete verification failed");
          }
          report.cleanup.push({ uid: u.uid, status: "deleted-and-verified" });
        } catch {
          report.cleanup.push({ uid: u.uid, status: "FAILED" });
          process.exitCode = 1;
        }
        save();
      }
    }
    report.finishedAt = new Date().toISOString();
    save();
    await db.terminate();
    await deleteApp(app);
  }
}
main().catch((e) => {
  report.failure =
    report.failure ||
    `Smoke harness stopped (${e.code ?? e.name ?? "unknown"}); sensitive error details withheld`;
  save();
  console.error(report.failure);
  process.exitCode = 1;
});
