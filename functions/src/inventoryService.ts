import { getFirestore, FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/https";
import { z } from "zod";
import { dateRangeSchema, documentIdSchema } from "./domain/validation.js";

const inventoryKey = (
  propertyId: string,
  unitTypeId: string,
  unitId: string | null,
  date: string,
) => [propertyId, unitTypeId, unitId ?? "pool", date].join("_");
const allocationKey = (
  bookingId: string,
  unitTypeId: string,
  unitId: string | null,
  date: string,
) => [bookingId, unitTypeId, unitId ?? "pool", date].join("_");
const dates = (checkIn: string, checkOut: string) => {
  const result: string[] = [];
  for (
    let cursor = new Date(`${checkIn}T00:00:00Z`), end = new Date(`${checkOut}T00:00:00Z`);
    cursor < end;
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  )
    result.push(cursor.toISOString().slice(0, 10));
  if (!result.length && checkIn === checkOut) result.push(checkIn);
  return result;
};
const requestSchema = z
  .object({
    propertyId: documentIdSchema,
    unitTypeId: documentIdSchema,
    unitId: documentIdSchema.nullable().optional(),
    quantity: z.number().int().positive().max(100),
    checkIn: z.string(),
    checkOut: z.string(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const parsed = dateRangeSchema.safeParse(value);
    if (!parsed.success)
      ctx.addIssue({ code: "custom", path: ["checkOut"], message: "Invalid date range." });
  });
export type InventoryRequest = z.infer<typeof requestSchema>;
type Actor = { uid: string; role: string };

/** The only v2 writer for holds, allocations, blocks and releases. */
export class InventoryService {
  constructor(
    private readonly db: Firestore,
    private readonly actor: Actor,
    private readonly now: () => number = Date.now,
  ) {
    if (!actor.uid) throw new HttpsError("unauthenticated", "Sign in to continue.");
  }
  private readDoc(
    tx: { get: (ref: FirebaseFirestore.DocumentReference) => Promise<FirebaseFirestore.DocumentSnapshot> },
    ref: FirebaseFirestore.DocumentReference,
    preloaded?: Map<string, FirebaseFirestore.DocumentSnapshot>,
  ): Promise<FirebaseFirestore.DocumentSnapshot> {
    const cached = preloaded?.get(ref.path);
    return cached ? Promise.resolve(cached) : tx.get(ref);
  }
  private async assertPropertyAccess(
    tx: { get: (ref: FirebaseFirestore.DocumentReference) => Promise<FirebaseFirestore.DocumentSnapshot> },
    propertyId: string,
    ownerOnly = false,
    preloaded?: Map<string, FirebaseFirestore.DocumentSnapshot>,
  ) {
    const property = await this.readDoc(tx, this.db.doc(`properties/${propertyId}`), preloaded);
    if (
      !property.exists ||
      (ownerOnly &&
        !["super_admin", "operations_admin"].includes(this.actor.role) &&
        (this.actor.role !== "owner" || property.get("ownerId") !== this.actor.uid))
    )
      throw new HttpsError("permission-denied", "Property access denied.");
    return property;
  }
  private async assertCatalogue(
    tx: { get: (ref: FirebaseFirestore.DocumentReference) => Promise<FirebaseFirestore.DocumentSnapshot> },
    input: InventoryRequest,
    reserving = true,
    preloaded?: Map<string, FirebaseFirestore.DocumentSnapshot>,
  ) {
    const [type, unit] = await Promise.all([
      this.readDoc(tx, this.db.doc(`unitTypes/${input.unitTypeId}`), preloaded),
      input.unitId
        ? this.readDoc(tx, this.db.doc(`propertyUnits/${input.unitId}`), preloaded)
        : Promise.resolve(null),
    ]);
    if (
      !type.exists ||
      type.get("propertyId") !== input.propertyId ||
      (reserving && (type.get("status") !== "active" || type.get("bookingEnabled") !== true))
    )
      throw new HttpsError(
        "failed-precondition",
        "Multi-unit booking is not enabled for this property.",
      );
    if (type.get("inventoryMode") === "quantity" && input.unitId)
      throw new HttpsError("invalid-argument", "Quantity inventory cannot select a unit.");
    if (type.get("inventoryMode") === "individual_units" && (!input.unitId || input.quantity !== 1))
      throw new HttpsError("invalid-argument", "Select one individual unit.");
    if (input.unitId) {
      if (
        !unit ||
        !unit.exists ||
        unit.get("propertyId") !== input.propertyId ||
        unit.get("unitTypeId") !== input.unitTypeId ||
        (reserving && unit.get("status") !== "available")
      )
        throw new HttpsError("failed-precondition", "Unit is unavailable.");
    }
    return type;
  }
  async checkAvailability(
    raw: InventoryRequest,
    reader?: { get: (ref: FirebaseFirestore.DocumentReference) => Promise<FirebaseFirestore.DocumentSnapshot> },
  ) {
    const input = requestSchema.parse(raw);
    const directReader = reader ?? {
      get: (ref: FirebaseFirestore.DocumentReference) => ref.get(),
    };
    return this.checkAvailabilityInTransaction(input, directReader as any);
  }
  async checkAvailabilityInTransaction(
    raw: InventoryRequest,
    tx: { get: (ref: FirebaseFirestore.DocumentReference) => Promise<FirebaseFirestore.DocumentSnapshot> },
  ) {
    const input = requestSchema.parse(raw);
    await this.assertPropertyAccess(tx, input.propertyId);
    const type = await this.assertCatalogue(tx, input);
    const refs = dates(input.checkIn, input.checkOut).map((date) =>
      this.db.doc(
        `unitInventoryDays/${inventoryKey(input.propertyId, input.unitTypeId, input.unitId ?? null, date)}`,
      ),
    );
    const snapshots = await Promise.all(refs.map((ref) => tx.get(ref)));
    const capacity = input.unitId ? 1 : Number(type.get("quantity") ?? 0);
    const availableQuantity = Math.min(
      capacity,
      ...snapshots.map((snap) => {
        const value = snap.data() ?? {};
        return (
          capacity -
          Number(value.bookedQuantity ?? 0) -
          Number(value.heldQuantity ?? 0) -
          Number(value.blockedQuantity ?? 0)
        );
      }),
    );
    return {
      available: availableQuantity >= input.quantity,
      availableQuantity,
      capacity,
      inventoryVersion: 2,
    };
  }
  private transact<T>(
    work: (tx: FirebaseFirestore.Transaction) => Promise<T>,
    tx?: FirebaseFirestore.Transaction,
  ): Promise<T> {
    return tx ? work(tx) : this.db.runTransaction(work);
  }
  async createInventoryHold(
    raw: InventoryRequest & {
      bookingId: string;
      idempotencyKey: string;
      expiresAt: Timestamp;
      renewExpired?: boolean;
    },
    transaction?: FirebaseFirestore.Transaction,
    preloaded?: Map<string, FirebaseFirestore.DocumentSnapshot>,
  ) {
    const input = requestSchema
      .safeExtend({
        bookingId: documentIdSchema,
        idempotencyKey: z.string().min(16).max(128),
        expiresAt: z.instanceof(Timestamp),
        renewExpired: z.boolean().optional(),
      })
      .parse(raw);
    return this.transact(async (tx) => {
      const holdRef = this.db.doc(`inventoryHolds/${input.bookingId}`);
      const nightsList = dates(input.checkIn, input.checkOut);
      const dayRefs = nightsList.map((date) =>
        this.db.doc(
          `unitInventoryDays/${inventoryKey(input.propertyId, input.unitTypeId, input.unitId ?? null, date)}`,
        ),
      );
      const allocRefs = nightsList.map((date) =>
        this.db.doc(
          `inventoryAllocations/${allocationKey(input.bookingId, input.unitTypeId, input.unitId ?? null, date)}`,
        ),
      );
      const [, hold] = await Promise.all([
        this.assertPropertyAccess(tx, input.propertyId, false, preloaded),
        this.readDoc(tx, holdRef, preloaded),
      ]);
      const identity = JSON.stringify([
        input.propertyId,
        input.unitTypeId,
        input.unitId ?? null,
        input.quantity,
        input.checkIn,
        input.checkOut,
      ]);
      if (hold.exists) {
        if (
          hold.get("createdBy") !== this.actor.uid &&
          !["super_admin", "operations_admin"].includes(this.actor.role)
        )
          throw new HttpsError("permission-denied", "Hold access denied.");
        if (
          hold.get("identity") !== identity ||
          hold.get("idempotencyKey") !== input.idempotencyKey
        )
          throw new HttpsError(
            "already-exists",
            "This booking already has a different allocation.",
          );
        const expiry = z.instanceof(Timestamp).parse(hold.get("expiresAt"));
        const status = z.enum(["held", "confirmed", "expired"]).safeParse(hold.get("status"));
        const isExpiredHold =
          status.success &&
          (status.data === "expired" || (status.data === "held" && this.now() >= expiry.toMillis()));
        if (!status.success || (isExpiredHold && !input.renewExpired))
          throw new HttpsError("failed-precondition", "Inventory hold is no longer active.");
        if (!isExpiredHold) {
          return {
            bookingId: input.bookingId,
            status: status.data,
            expiresAt: expiry.toDate().toISOString(),
            inventoryVersion: 2,
          };
        }
        if (input.expiresAt.toMillis() <= this.now())
          throw new HttpsError("invalid-argument", "Hold deadline must be in the future.");
        const [type, daySnaps, allocSnaps] = await Promise.all([
          this.assertCatalogue(tx, input, true, preloaded),
          Promise.all(dayRefs.map((r) => this.readDoc(tx, r, preloaded))),
          Promise.all(allocRefs.map((r) => this.readDoc(tx, r, preloaded))),
        ]);
        const capacity = input.unitId ? 1 : Number(type.get("quantity") ?? 0);
        const needRehold = status.data === "expired";
        if (
          needRehold &&
          daySnaps.some((snap) => {
            const v = snap.data() ?? {};
            return (
              Number(v.bookedQuantity ?? 0) +
                Number(v.heldQuantity ?? 0) +
                Number(v.blockedQuantity ?? 0) +
                input.quantity >
              capacity
            );
          })
        )
          throw new HttpsError("aborted", "Inventory is no longer available.");
        tx.update(holdRef, {
          status: "held",
          expiresAt: input.expiresAt,
          updatedAt: FieldValue.serverTimestamp(),
        });
        for (let i = 0; i < nightsList.length; i += 1) {
          if (needRehold) {
            const v = daySnaps[i].data() ?? {};
            tx.set(
              dayRefs[i],
              {
                heldQuantity: Number(v.heldQuantity ?? 0) + input.quantity,
                updatedAt: FieldValue.serverTimestamp(),
              },
              { merge: true },
            );
          }
          if (allocSnaps[i].exists) {
            tx.update(allocRefs[i], {
              status: "held",
              expiresAt: input.expiresAt,
              updatedAt: FieldValue.serverTimestamp(),
            });
          } else {
            tx.create(allocRefs[i], {
              bookingId: input.bookingId,
              propertyId: input.propertyId,
              unitTypeId: input.unitTypeId,
              unitId: input.unitId ?? null,
              quantity: input.quantity,
              date: nightsList[i],
              status: "held",
              expiresAt: input.expiresAt,
              idempotencyKey: input.idempotencyKey,
              createdAt: FieldValue.serverTimestamp(),
              updatedAt: FieldValue.serverTimestamp(),
            });
          }
        }
        return {
          bookingId: input.bookingId,
          status: "held" as const,
          expiresAt: input.expiresAt.toDate().toISOString(),
          inventoryVersion: 2,
        };
      }
      if (input.expiresAt.toMillis() <= this.now())
        throw new HttpsError("invalid-argument", "Hold deadline must be in the future.");
      const [type, snapshots, allocationSnapshots] = await Promise.all([
        this.assertCatalogue(tx, input, true, preloaded),
        Promise.all(dayRefs.map((ref) => this.readDoc(tx, ref, preloaded))),
        Promise.all(allocRefs.map((ref) => this.readDoc(tx, ref, preloaded))),
      ]);
      const capacity = input.unitId ? 1 : Number(type.get("quantity") ?? 0);
      if (allocationSnapshots.some((snap) => snap.exists))
        throw new HttpsError("already-exists", "Existing allocations require reconciliation.");
      if (
        snapshots.some((snap) => {
          const value = snap.data() ?? {};
          return (
            Number(value.bookedQuantity ?? 0) +
              Number(value.heldQuantity ?? 0) +
              Number(value.blockedQuantity ?? 0) +
              input.quantity >
            capacity
          );
        })
      )
        throw new HttpsError("aborted", "Inventory is no longer available.");
      tx.create(holdRef, {
        ...input,
        unitId: input.unitId ?? null,
        identity,
        status: "held",
        createdBy: this.actor.uid,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      for (const [index, ref] of dayRefs.entries()) {
        const value = snapshots[index].data() ?? {};
        const allocation = allocRefs[index];
        const existing = allocationSnapshots[index];
        if (existing.exists) {
          const existingValue = existing.data() ?? {};
          if (
            existingValue.bookingId === input.bookingId &&
            existingValue.idempotencyKey === input.idempotencyKey &&
            ["held", "confirmed"].includes(String(existingValue.status))
          )
            continue;
          throw new HttpsError(
            "already-exists",
            "This booking request already has a different allocation.",
          );
        }
        tx.set(
          ref,
          {
            propertyId: input.propertyId,
            unitTypeId: input.unitTypeId,
            unitId: input.unitId ?? null,
            date: nightsList[index],
            capacity,
            heldQuantity: Number(value.heldQuantity ?? 0) + input.quantity,
            bookedQuantity: Number(value.bookedQuantity ?? 0),
            blockedQuantity: Number(value.blockedQuantity ?? 0),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
        tx.create(allocation, {
          bookingId: input.bookingId,
          propertyId: input.propertyId,
          unitTypeId: input.unitTypeId,
          unitId: input.unitId ?? null,
          quantity: input.quantity,
          date: nightsList[index],
          status: "held",
          expiresAt: input.expiresAt,
          idempotencyKey: input.idempotencyKey,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      return {
        bookingId: input.bookingId,
        status: "held" as const,
        expiresAt: input.expiresAt.toDate().toISOString(),
        inventoryVersion: 2,
      };
    }, transaction);
  }
  async createInventoryHolds(
    raw: Array<
      InventoryRequest & {
        bookingId: string;
        idempotencyKey: string;
        expiresAt: Timestamp;
        renewExpired?: boolean;
      }
    >,
    transaction?: FirebaseFirestore.Transaction,
    preloaded?: Map<string, FirebaseFirestore.DocumentSnapshot>,
  ) {
    const inputs = raw.map((value) =>
      requestSchema
        .safeExtend({
          bookingId: documentIdSchema,
          idempotencyKey: z.string().min(16).max(128),
          expiresAt: z.instanceof(Timestamp),
          renewExpired: z.boolean().optional(),
        })
        .parse(value),
    );
    return this.transact(async (tx) => {
      if (!inputs.length) throw new HttpsError("invalid-argument", "Select at least one unit.");
      if (inputs.some((input) => input.propertyId !== inputs[0].propertyId))
        throw new HttpsError("invalid-argument", "All selected units must belong to one property.");
      if (inputs.some((input) => input.expiresAt.toMillis() <= this.now()))
        throw new HttpsError("invalid-argument", "Hold deadline must be in the future.");

      const datesByInput = inputs.map((input) => dates(input.checkIn, input.checkOut));
      const holdRefs = inputs.map((input) => this.db.doc(`inventoryHolds/${input.bookingId}`));
      const dayRefs = inputs.map((input, index) =>
        datesByInput[index].map((date) =>
          this.db.doc(`unitInventoryDays/${inventoryKey(input.propertyId, input.unitTypeId, input.unitId ?? null, date)}`),
        ),
      );
      const allocationRefs = inputs.map((input, index) =>
        datesByInput[index].map((date) =>
          this.db.doc(`inventoryAllocations/${allocationKey(input.bookingId, input.unitTypeId, input.unitId ?? null, date)}`),
        ),
      );
      const [, types, holds, daySnapshots, allocationSnapshots] = await Promise.all([
        this.assertPropertyAccess(tx, inputs[0].propertyId, false, preloaded),
        Promise.all(inputs.map((input) => this.assertCatalogue(tx, input, true, preloaded))),
        Promise.all(holdRefs.map((ref) => this.readDoc(tx, ref, preloaded))),
        Promise.all(dayRefs.flat().map((ref) => this.readDoc(tx, ref, preloaded))),
        Promise.all(allocationRefs.flat().map((ref) => this.readDoc(tx, ref, preloaded))),
      ]);
      let dayOffset = 0;
      let allocationOffset = 0;
      const renewalModes = inputs.map((input, index) => {
        const holdSnap = holds[index];
        const capacity = input.unitId ? 1 : Number(types[index].get("quantity") ?? 0);
        let mode: "new" | "extend_held" | "rehold_expired" = "new";
        if (holdSnap.exists) {
          const identity = JSON.stringify([
            input.propertyId,
            input.unitTypeId,
            input.unitId ?? null,
            input.quantity,
            input.checkIn,
            input.checkOut,
          ]);
          const holdStatus = String(holdSnap.get("status") ?? "");
          if (
            !input.renewExpired ||
            holdSnap.get("identity") !== identity ||
            holdSnap.get("idempotencyKey") !== input.idempotencyKey ||
            !["held", "expired"].includes(holdStatus)
          ) {
            throw new HttpsError("already-exists", "Existing allocations require reconciliation.");
          }
          mode = holdStatus === "expired" ? "rehold_expired" : "extend_held";
        } else if (
          datesByInput[index].some(
            (_, dateIndex) => allocationSnapshots[allocationOffset + dateIndex].exists,
          )
        ) {
          throw new HttpsError("already-exists", "Existing allocations require reconciliation.");
        }
        if (mode !== "extend_held") {
          datesByInput[index].forEach((_, dateIndex) => {
            const value = daySnapshots[dayOffset + dateIndex].data() ?? {};
            if (
              Number(value.bookedQuantity ?? 0) +
                Number(value.heldQuantity ?? 0) +
                Number(value.blockedQuantity ?? 0) +
                input.quantity > capacity
            )
              throw new HttpsError("aborted", "One or more selected units are no longer available.");
          });
        }
        dayOffset += datesByInput[index].length;
        allocationOffset += datesByInput[index].length;
        return mode;
      });
      dayOffset = 0;
      allocationOffset = 0;
      for (let inputIndex = 0; inputIndex < inputs.length; inputIndex += 1) {
        const input = inputs[inputIndex];
        const holdRef = holdRefs[inputIndex];
        const mode = renewalModes[inputIndex];
        const identity = JSON.stringify([
          input.propertyId,
          input.unitTypeId,
          input.unitId ?? null,
          input.quantity,
          input.checkIn,
          input.checkOut,
        ]);
        if (mode === "new") {
          tx.create(holdRef, {
            ...input,
            unitId: input.unitId ?? null,
            identity,
            status: "held",
            createdBy: this.actor.uid,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
        } else {
          tx.update(holdRef, {
            status: "held",
            expiresAt: input.expiresAt,
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
        const capacity = input.unitId ? 1 : Number(types[inputIndex].get("quantity") ?? 0);
        datesByInput[inputIndex].forEach((date, dateIndex) => {
          if (mode !== "extend_held") {
            const value = daySnapshots[dayOffset + dateIndex].data() ?? {};
            tx.set(dayRefs[inputIndex][dateIndex], {
              propertyId: input.propertyId,
              unitTypeId: input.unitTypeId,
              unitId: input.unitId ?? null,
              date,
              capacity,
              heldQuantity: Number(value.heldQuantity ?? 0) + input.quantity,
              bookedQuantity: Number(value.bookedQuantity ?? 0),
              blockedQuantity: Number(value.blockedQuantity ?? 0),
              updatedAt: FieldValue.serverTimestamp(),
            }, { merge: true });
          }
          const allocSnap = allocationSnapshots[allocationOffset + dateIndex];
          if (allocSnap.exists) {
            tx.update(allocationRefs[inputIndex][dateIndex], {
              status: "held",
              expiresAt: input.expiresAt,
              updatedAt: FieldValue.serverTimestamp(),
            });
          } else {
            tx.create(allocationRefs[inputIndex][dateIndex], {
              bookingId: input.bookingId,
              propertyId: input.propertyId,
              unitTypeId: input.unitTypeId,
              unitId: input.unitId ?? null,
              quantity: input.quantity,
              date,
              status: "held",
              expiresAt: input.expiresAt,
              idempotencyKey: input.idempotencyKey,
              createdAt: FieldValue.serverTimestamp(),
              updatedAt: FieldValue.serverTimestamp(),
            });
          }
        });
        dayOffset += datesByInput[inputIndex].length;
        allocationOffset += datesByInput[inputIndex].length;
      }
      return inputs.map((input) => ({
        bookingId: input.bookingId,
        status: "held" as const,
        expiresAt: input.expiresAt.toDate().toISOString(),
        inventoryVersion: 2,
      }));
    }, transaction);
  }
  async confirmBookingAllocation(
    bookingId: string,
    input: InventoryRequest,
    tx?: FirebaseFirestore.Transaction,
  ) {
    return this.transition(bookingId, input, "held", "confirmed", tx);
  }
  async releaseInventoryHold(
    bookingId: string,
    input: InventoryRequest,
    tx?: FirebaseFirestore.Transaction,
  ) {
    return this.transition(bookingId, input, "held", "released", tx);
  }
  async cancelBookingAllocation(
    bookingId: string,
    input: InventoryRequest,
    tx?: FirebaseFirestore.Transaction,
  ) {
    return this.transition(bookingId, input, "confirmed", "cancelled", tx);
  }
  async expireInventoryHold(
    bookingId: string,
    input: InventoryRequest,
    tx?: FirebaseFirestore.Transaction,
  ) {
    return this.transition(bookingId, input, "held", "expired", tx);
  }
  private async transition(
    bookingId: string,
    input: InventoryRequest,
    from: string,
    to: string,
    transaction?: FirebaseFirestore.Transaction,
  ) {
    documentIdSchema.parse(bookingId);
    const parsed = requestSchema.parse(input);
    const result = await this.transact(async (tx) => {
      const property = await this.assertPropertyAccess(tx, parsed.propertyId);
      await this.assertCatalogue(tx, parsed, false);
      const holdRef = this.db.doc(`inventoryHolds/${bookingId}`);
      const hold = await tx.get(holdRef);
      if (
        hold.exists &&
        hold.get("identity") !==
          JSON.stringify([
            parsed.propertyId,
            parsed.unitTypeId,
            parsed.unitId ?? null,
            parsed.quantity,
            parsed.checkIn,
            parsed.checkOut,
          ])
      )
        throw new HttpsError("failed-precondition", "Allocation does not match the hold.");
      if (
        property.get("ownerId") !== this.actor.uid &&
        hold.get("createdBy") !== this.actor.uid &&
        !["super_admin", "operations_admin"].includes(this.actor.role)
      )
        throw new HttpsError("permission-denied", "Allocation access denied.");
      const nights = dates(parsed.checkIn, parsed.checkOut);
      const records = await Promise.all(
        nights.map(async (date) => {
          const allocation = this.db.doc(
            `inventoryAllocations/${allocationKey(bookingId, parsed.unitTypeId, parsed.unitId ?? null, date)}`,
          );
          const day = this.db.doc(
            `unitInventoryDays/${inventoryKey(parsed.propertyId, parsed.unitTypeId, parsed.unitId ?? null, date)}`,
          );
          return {
            date,
            allocation,
            allocationSnap: await tx.get(allocation),
            day,
            daySnap: await tx.get(day),
          };
        }),
      );
      const now = this.now();
      const states = records.map(({ allocationSnap: snap }) => {
        if (!snap.exists) throw new HttpsError("not-found", "Inventory allocation not found.");
        if (
          snap.get("bookingId") !== bookingId ||
          snap.get("propertyId") !== parsed.propertyId ||
          snap.get("unitTypeId") !== parsed.unitTypeId ||
          (snap.get("unitId") ?? null) !== (parsed.unitId ?? null) ||
          snap.get("quantity") !== parsed.quantity
        )
          throw new HttpsError("failed-precondition", "Allocation identity mismatch.");
        return {
          status: z
            .enum(["held", "confirmed", "released", "expired", "cancelled"])
            .parse(snap.get("status")),
          deadline: z.instanceof(Timestamp).parse(snap.get("expiresAt")).toMillis(),
        };
      });
      const state = states[0];
      if (
        !state ||
        states.some((other) => other.status !== state.status || other.deadline !== state.deadline)
      )
        throw new HttpsError("failed-precondition", "Inconsistent allocation state.");
      if (to === "confirmed" && state.status === "expired")
        return { bookingId, status: "expired", inventoryVersion: 2, late: true };
      if (
        state.status === to ||
        (to === "expired" && (state.status !== "held" || now < state.deadline))
      )
        return { bookingId, status: state.status, inventoryVersion: 2, late: false };
      if (state.status !== from)
        throw new HttpsError("failed-precondition", "Allocation state changed; refresh and retry.");
      const late = to === "confirmed" && now >= state.deadline;
      const target = late ? "expired" : to;
      for (const record of records) {
        const { date, allocation, allocationSnap: snap, day, daySnap } = record;
        if (!snap.exists) throw new HttpsError("not-found", "Inventory allocation not found.");
        const value = snap.data() ?? {};
        const current = daySnap.data() ?? {};
        const field = from === "held" ? "heldQuantity" : "bookedQuantity";
        const next = Number(current[field] ?? 0) - parsed.quantity;
        if (!Number.isSafeInteger(next) || next < 0)
          throw new HttpsError("failed-precondition", "Inventory counter mismatch.");
        const patch: Record<string, unknown> = {
          [field]: next,
          updatedAt: FieldValue.serverTimestamp(),
        };
        if (target === "confirmed")
          patch.bookedQuantity = Number(current.bookedQuantity ?? 0) + parsed.quantity;
        tx.set(day, patch, { merge: true });
        tx.update(allocation, { status: target, updatedAt: FieldValue.serverTimestamp() });
      }
      if (hold.exists)
        tx.update(holdRef, { status: target, updatedAt: FieldValue.serverTimestamp() });
      return { bookingId, status: target, inventoryVersion: 2, late };
    }, transaction);
    // Throw after commit so rejecting late confirmation does not undo inventory release.
    if (result.late && !transaction)
      throw new HttpsError("failed-precondition", "Inventory hold expired.", {
        reason: "hold-expired",
      });
    return result;
  }
  private async blockCommand(
    input: Omit<InventoryRequest, "quantity"> & {
      quantity?: number;
      blockId: string;
      reason?: string;
    },
    unblock: boolean,
  ) {
    const auditRef = this.db.collection("inventoryAudit").doc();
    const audit = {
      actorId: this.actor.uid,
      action: unblock ? "unblock" : "block",
      blockId: input.blockId,
      createdAt: FieldValue.serverTimestamp(),
    };
    try {
      const parsed = requestSchema
        .safeExtend({
          blockId: documentIdSchema,
          reason: z.string().trim().min(1).max(500).optional(),
        })
        .parse({ ...input, quantity: input.quantity === undefined ? 1 : input.quantity });
      if (!unblock && !parsed.reason)
        throw new HttpsError("invalid-argument", "Block reason is required.");
      return await this.db.runTransaction(async (tx) => {
        const property = await this.assertPropertyAccess(tx, parsed.propertyId, true);
        const blockRef = this.db.doc(`inventoryBlocks/${parsed.blockId}`);
        const block = await tx.get(blockRef);
        const identity = JSON.stringify([
          parsed.propertyId,
          parsed.unitTypeId,
          parsed.unitId ?? null,
          parsed.checkIn,
          parsed.checkOut,
        ]);
        let quantity = parsed.quantity;
        if (block.exists) {
          if (
            block.get("identity") !== identity ||
            (input.quantity !== undefined && block.get("quantity") !== parsed.quantity)
          )
            throw new HttpsError("failed-precondition", "Block identity mismatch.");
          if (
            block.get("ownerId") !== this.actor.uid &&
            !["super_admin", "operations_admin"].includes(this.actor.role)
          )
            throw new HttpsError("permission-denied", "Block access denied.");
          quantity = z.number().int().positive().parse(block.get("quantity"));
          if (
            (unblock && block.get("status") === "released") ||
            (!unblock && block.get("status") === "blocked" && block.get("reason") === parsed.reason)
          ) {
            tx.create(auditRef, { ...audit, outcome: "success", repeated: true });
            return {
              blockId: parsed.blockId,
              status: unblock ? "available" : "blocked",
              inventoryVersion: 2,
            };
          }
          if (!unblock || block.get("status") !== "blocked")
            throw new HttpsError("failed-precondition", "Block state changed.");
        } else if (unblock) throw new HttpsError("not-found", "Inventory block not found.");
        const type = await this.assertCatalogue(tx, { ...parsed, quantity });
        const capacity = parsed.unitId
          ? 1
          : z.number().int().positive().parse(type.get("quantity"));
        const records = await Promise.all(
          dates(parsed.checkIn, parsed.checkOut).map(async (date) => {
            const ref = this.db.doc(
              `unitInventoryDays/${inventoryKey(parsed.propertyId, parsed.unitTypeId, parsed.unitId ?? null, date)}`,
            );
            const value = (await tx.get(ref)).data() ?? {};
            const blocked =
              z
                .number()
                .int()
                .nonnegative()
                .parse(value.blockedQuantity ?? 0) + (unblock ? -quantity : quantity);
            if (blocked < 0)
              throw new HttpsError("failed-precondition", "Blocked inventory counter mismatch.");
            if (
              !unblock &&
              blocked + Number(value.heldQuantity ?? 0) + Number(value.bookedQuantity ?? 0) >
                capacity
            )
              throw new HttpsError("aborted", "Inventory is no longer available.");
            return { ref, blocked, date };
          }),
        );
        for (const { ref, blocked, date } of records)
          tx.set(
            ref,
            {
              propertyId: parsed.propertyId,
              unitTypeId: parsed.unitTypeId,
              unitId: parsed.unitId ?? null,
              date,
              capacity,
              blockedQuantity: blocked,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true },
          );
        if (unblock)
          tx.update(blockRef, {
            status: "released",
            updatedBy: this.actor.uid,
            updatedAt: FieldValue.serverTimestamp(),
          });
        else
          tx.create(blockRef, {
            ...parsed,
            unitId: parsed.unitId ?? null,
            quantity,
            identity,
            status: "blocked",
            ownerId: property.get("ownerId"),
            createdBy: this.actor.uid,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
        tx.create(auditRef, { ...audit, outcome: "success", repeated: false });
        return {
          blockId: parsed.blockId,
          status: unblock ? "available" : "blocked",
          inventoryVersion: 2,
        };
      });
    } catch (error) {
      // Rejected transactions cannot persist their own audit record.
      await auditRef.set({
        ...audit,
        outcome: "rejected",
        code: error instanceof HttpsError ? error.code : "invalid-or-internal",
      });
      throw error;
    }
  }
  async blockInventoryDates(
    input: Omit<InventoryRequest, "quantity"> & {
      quantity?: number;
      blockId: string;
      reason: string;
    },
  ) {
    return this.blockCommand(input, false);
  }
  async unblockInventoryDates(
    input: Omit<InventoryRequest, "quantity"> & { quantity?: number; blockId: string },
  ) {
    return this.blockCommand(input, true);
  }
}

export const inventoryCommand = onCall({ region: "asia-south1" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to continue.");
  const actor = { uid: request.auth.uid, role: String(request.auth.token.role ?? "") };
  if (!["owner", "super_admin", "operations_admin"].includes(actor.role))
    throw new HttpsError("permission-denied", "Inventory access denied.");
  const { action, ...data } = requestSchema
    .safeExtend({ action: z.literal("availability") })
    .parse(request.data);
  return new InventoryService(getFirestore(), actor).checkAvailability(data);
});

/** Owner-only calendar blocks for individual units. */
export const ownerAvailabilityBlock = onCall({ region: "asia-south1" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to continue.");
  const input = z
    .object({
      action: z.enum(["block", "unblock"]),
      propertyId: documentIdSchema,
      unitId: documentIdSchema.optional(),
      unitIds: z.array(documentIdSchema).min(1).max(100).optional(),
      checkIn: z.string(),
      checkOut: z.string(),
      blockId: documentIdSchema,
      reason: z.string().trim().min(1).max(500).optional(),
      bookingDetailsName: z.string().trim().max(120).optional(),
      bookingPurpose: z.string().trim().max(300).optional(),
    })
    .strict()
    .parse(request.data);
  const db = getFirestore();
  const property = await db.doc(`properties/${input.propertyId}`).get();
  if (!property.exists || property.get("ownerId") !== request.auth.uid)
    throw new HttpsError("permission-denied", "Property access denied.");
  const unitIds = input.unitIds ?? (input.unitId ? [input.unitId] : []);
  if (!unitIds.length) throw new HttpsError("invalid-argument", "Select a unit or the entire property.");
  const service = new InventoryService(db, { uid: request.auth.uid, role: "owner" });
  const results = [];
  for (const unitId of unitIds) {
    const unit = await db.doc(`propertyUnits/${unitId}`).get();
    if (!unit.exists || unit.get("propertyId") !== input.propertyId)
      throw new HttpsError("permission-denied", "Unit access denied.");
    const base = {
      propertyId: input.propertyId,
      unitTypeId: String(unit.get("unitTypeId")),
      unitId,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      blockId: `${input.blockId}-${unitId}`,
    };
    const result = input.action === "block"
      ? await service.blockInventoryDates({ ...base, reason: input.reason ?? "Owner reservation" })
      : await service.unblockInventoryDates(base);
    await db.doc(`availabilityDays/${input.propertyId}_${unitId}_${input.checkIn}`).set({
      propertyId: input.propertyId,
      unitId,
      date: input.checkIn,
      status: input.action === "block" ? "held" : "available",
      bookingId: null,
      blockReason: input.action === "block" ? "owner" : null,
      price: null,
      minimumStay: null,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    results.push(result);
  }
  return results[results.length - 1];
});
