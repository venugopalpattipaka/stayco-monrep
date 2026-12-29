import { createHash } from "node:crypto";
import { FieldValue, Timestamp, type Firestore, type DocumentData } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/https";
import { z } from "zod";
import { dateRangeSchema, documentIdSchema } from "./domain/validation.js";
import { InventoryService, type InventoryRequest } from "./inventoryService.js";
import { notifyIndividualConfirmation } from "./notifications.js";
import {
  enqueueBookingNotifications,
  enqueueBookingCancellationNotifications,
} from "./notifications/index.js";
import { warn } from "firebase-functions/logger";
import { createCheckInCode } from "./checkIn.js";
import { normalizeCouponCode } from "./coupons.js";
import { calculateSelectedAddOns, selectedAddOnsSchema } from "./domain/addOns.js";
import {
  DEFAULT_PLATFORM_COMMISSION_PERCENT,
  calculateCommissionSplit,
  resolveCommissionPercent,
} from "./domain/commission.js";
import { GST_LOWER_SLAB_PERCENT, resolveGstSlabPercent } from "./domain/gst.js";

const stamp = () => FieldValue.serverTimestamp();
const money = z.number().finite().nonnegative().max(10000000);
const administrator = (role: string) => ["super_admin", "operations_admin"].includes(role);
export type BookingActor = { uid: string; role: string };
export type CreateWithPaymentTimings = {
  holdTxMs: number;
  razorpayOrderMs: number;
  orderPersistMs: number;
  reusedOrder: boolean;
  fallbackStartPayment: boolean;
  multiUnit: boolean;
};
export interface UnitPaymentGateway {
  createOrder(
    bookingId: string,
    amount: number,
  ): Promise<{ id: string; amount: number; currency: string }>;
  findOrderByReceipt?(
    bookingId: string,
  ): Promise<{ id: string; amount: number; currency: string } | null>;
  fetchPayment(
    id: string,
  ): Promise<{ id: string; order_id: string; status: string; amount: number; currency: string }>;
  refund(
    paymentId: string,
    amount: number,
    receipt: string,
  ): Promise<{ id: string; status: string }>;
  fetchRefund(paymentId: string, refundId: string): Promise<{ id: string; status: string }>;
}
export const individualSelectionSchema = z
  .object({
    propertyId: documentIdSchema,
    unitTypeId: z.string().trim().min(1).max(128),
    unitId: z.string().trim().min(1).max(128),
    checkIn: z.string(),
    checkOut: z.string(),
    guests: z.number().int().min(1).max(100),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!dateRangeSchema.safeParse(value).success)
      ctx.addIssue({ code: "custom", message: "Invalid dates." });
    if ((Date.parse(value.checkOut) - Date.parse(value.checkIn)) / 86400000 > 90)
      ctx.addIssue({ code: "custom", message: "Maximum stay is 90 nights." });
  });
export const individualCreateSchema = individualSelectionSchema.safeExtend({
  idempotencyKey: z.string().uuid(),
  acceptedTerms: z.literal(true),
  acceptedCancellation: z.literal(true),
  couponCode: z.string().trim().max(32).optional(),
  selectedAddOns: selectedAddOnsSchema.optional(),
  specialRequests: z.string().trim().max(2000).optional(),
  estimatedArrivalTime: z.string().trim().max(64).optional(),
  guestDetails: z
    .object({
      fullName: z.string().trim().min(2).max(160),
      email: z.email(),
      phone: z.string().trim().min(8).max(20),
    })
    .strict(),
});
const multiCreateSchema = z
  .object({
    propertyId: documentIdSchema,
    checkIn: z.string(),
    checkOut: z.string(),
    guests: z.number().int().min(1).max(100),
    unitSelections: z
      .array(
        z
          .object({
            unitTypeId: z.string().trim().min(1).max(128),
            unitId: z.string().trim().min(1).max(128),
          })
          .strict(),
      )
      .min(1)
      .max(100),
    idempotencyKey: z.string().uuid(),
    acceptedTerms: z.literal(true),
    acceptedCancellation: z.literal(true),
    couponCode: z.string().trim().max(32).optional(),
    selectedAddOns: selectedAddOnsSchema.optional(),
    specialRequests: z.string().trim().max(2000).optional(),
    estimatedArrivalTime: z.string().trim().max(64).optional(),
    guestDetails: z
      .object({
        fullName: z.string().trim().min(2).max(160),
        email: z.email(),
        phone: z.string().trim().min(8).max(20),
      })
      .strict(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!dateRangeSchema.safeParse(value).success)
      ctx.addIssue({ code: "custom", message: "Invalid dates." });
  });
function isHoldExpiredError(error: unknown): boolean {
  if (!(error instanceof HttpsError) || error.code !== "failed-precondition") return false;
  const details = error.details as { reason?: unknown } | undefined;
  return details?.reason === "hold-expired" || error.message === "Inventory hold expired.";
}

type Selection = z.infer<typeof individualSelectionSchema>;
function allocation(value: DocumentData): InventoryRequest {
  return {
    propertyId: documentIdSchema.parse(value.propertyId),
    unitTypeId: documentIdSchema.parse(value.unitTypeId),
    unitId: documentIdSchema.parse(value.unitId),
    quantity: 1,
    checkIn: z.string().parse(value.checkIn),
    checkOut: z.string().parse(value.checkOut),
  };
}
function nights(input: { checkIn: string; checkOut: string }) {
  const count = (Date.parse(input.checkOut) - Date.parse(input.checkIn)) / 86400000;
  if (count === 0) return [input.checkIn];
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.parse(input.checkIn) + i * 86400000).toISOString().slice(0, 10),
  );
}
function policy(property: DocumentData, sameDayCheckout = false) {
  const name = z
    .enum(["flexible", "moderate", "strict"])
    .parse(String(property.cancellationPolicy).toLowerCase());
  const tiers =
    name === "flexible"
      ? [
          [48, 100],
          [0, 50],
        ]
      : name === "moderate"
        ? [
            [168, 100],
            [72, 50],
          ]
        : [
            [336, 100],
            [168, 50],
          ];
  const checkInTime = z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .parse(property.checkIn);
  return {
    name,
    version: "individual-mvp-1",
    tiers: tiers.map(([hoursBeforeCheckIn, refundPercent]) => ({
      hoursBeforeCheckIn,
      refundPercent,
    })),
    checkInTime,
    checkOutTime: sameDayCheckout ? "23:59" : String(property.checkOut ?? "11:00"),
    timezone: "Asia/Kolkata",
  };
}

/** Only the individual-unit MVP is exposed here. All allocation writes remain in InventoryService. */
export class IndividualBookingService {
  private inventory: InventoryService;
  constructor(
    private db: Firestore,
    private actor: BookingActor,
    private gateway: UnitPaymentGateway,
    private now: () => number = Date.now,
  ) {
    if (!actor.uid) throw new HttpsError("unauthenticated", "Sign in to continue.");
    this.inventory = new InventoryService(db, actor, now);
  }
  private access(booking: DocumentData) {
    if (booking.inventoryVersion !== 2 || !booking.unitId)
      throw new HttpsError("failed-precondition", "Not an individual-unit booking.");
    if (
      booking.guestId !== this.actor.uid &&
      booking.ownerId !== this.actor.uid &&
      !administrator(this.actor.role)
    )
      throw new HttpsError("permission-denied", "Booking access denied.");
  }
  private async quote(
    tx: {
      get: FirebaseFirestore.Transaction["get"];
      set: FirebaseFirestore.Transaction["set"];
    },
    input: Selection & {
      couponCode?: string;
      selectedAddOns?: z.infer<typeof selectedAddOnsSchema>;
    },
    preloaded?: {
      propertyDoc?: FirebaseFirestore.DocumentSnapshot;
      typeDoc?: FirebaseFirestore.DocumentSnapshot;
      unitDoc?: FirebaseFirestore.DocumentSnapshot;
      docs?: Map<string, FirebaseFirestore.DocumentSnapshot>;
    },
  ) {
    const readTxDoc = (ref: FirebaseFirestore.DocumentReference) => {
      const cached = preloaded?.docs?.get(ref.path);
      return cached ? Promise.resolve(cached) : tx.get(ref);
    };
    const [propertyDocInit, typeDocInit, unitDocInit] = await Promise.all([
      preloaded?.propertyDoc
        ? Promise.resolve(preloaded.propertyDoc)
        : readTxDoc(this.db.doc(`properties/${input.propertyId}`)),
      preloaded?.typeDoc
        ? Promise.resolve(preloaded.typeDoc)
        : readTxDoc(this.db.doc(`unitTypes/${input.unitTypeId}`)),
      preloaded?.unitDoc
        ? Promise.resolve(preloaded.unitDoc)
        : readTxDoc(this.db.doc(`propertyUnits/${input.unitId}`)),
    ]);
    let propertyDoc = propertyDocInit;
    let typeDoc = typeDocInit;
    let unitDoc = unitDocInit;
    let actualPropertyId = input.propertyId;
    if (!propertyDoc.exists) {
      const slugQuery = await tx.get(
        this.db
          .collection("properties")
          .where("slug", "==", input.propertyId)
          .where("status", "==", "published")
          .where("approvalStatus", "==", "approved")
          .limit(1),
      );
      if (!slugQuery.empty) {
        propertyDoc = slugQuery.docs[0];
        actualPropertyId = propertyDoc.id;
      }
    }
    const property = propertyDoc.data();
    if (property?.subscriptionRestrictionActive === true) {
      throw new HttpsError(
        "failed-precondition",
        "This property is currently unavailable for new bookings due to an expired subscription.",
      );
    }
    if (
      !property ||
      (property.individualUnitBookingEnabled !== true && property.inventoryVersion !== 2) ||
      property.status !== "published" ||
      property.approvalStatus !== "approved"
    )
      throw new HttpsError("failed-precondition", "Individual booking is not enabled.");

    let type = typeDoc.data();
    let unit = unitDoc.data();

    // Fallback: If unit or type was not found directly, try querying propertyUnits for this property
    if (!unit || !type) {
      const propertyUnitsQuery = await tx.get(
        this.db
          .collection("propertyUnits")
          .where("propertyId", "in", [input.propertyId, actualPropertyId])
          .limit(50),
      );
      let matchedUnit = propertyUnitsQuery.docs.find(
        (doc) =>
          doc.id === input.unitId ||
          doc.get("unitTypeId") === input.unitTypeId ||
          doc.get("name") === input.unitId ||
          doc.get("unitName") === input.unitId ||
          doc.get("name") === input.unitTypeId ||
          doc.get("unitName") === input.unitTypeId,
      );
      if (!matchedUnit) {
        matchedUnit =
          propertyUnitsQuery.docs.find(
            (doc) =>
              doc.get("status") === "available" &&
              Number(doc.get("maxGuests") ?? 0) >= input.guests,
          ) || propertyUnitsQuery.docs.find((doc) => doc.get("status") === "available");
      }
      if (matchedUnit) {
        unitDoc = matchedUnit;
        unit = unitDoc.data();
        const resolvedTypeId = String(unit?.unitTypeId ?? input.unitTypeId);
        typeDoc = await tx.get(this.db.doc(`unitTypes/${resolvedTypeId}`));
        type = typeDoc.data();
        input.unitId = unitDoc.id;
        input.unitTypeId = resolvedTypeId;
      }
    }

    // Auto-provision or recover from property.units if documents were not initialized
    if (!unit || !type) {
      const submittedUnits = Array.isArray(property.units) ? property.units : [];
      const matchedSubmitted =
        submittedUnits.find(
          (u: any) =>
            u.name === input.unitId ||
            u.name === input.unitTypeId ||
            `setup_${createHash("sha256")
              .update(`${actualPropertyId}:${submittedUnits.indexOf(u)}`)
              .digest("hex")
              .slice(0, 32)}` === input.unitId,
        ) ||
        submittedUnits.find((u: any) => Number(u.maxGuests ?? 0) >= input.guests) ||
        submittedUnits[0];

      if (matchedSubmitted) {
        const typeId = `setup_${createHash("sha256")
          .update(`${actualPropertyId}:${submittedUnits.indexOf(matchedSubmitted)}`)
          .digest("hex")
          .slice(0, 32)}`;
        const now = stamp();
        if (!type) {
          const typeData = {
            id: typeId,
            propertyId: actualPropertyId,
            ownerId: property.ownerId,
            name: matchedSubmitted.name,
            description: "",
            inventoryMode: "individual_units",
            maxGuests: Number(matchedSubmitted.maxGuests ?? 2),
            baseGuests: Number(matchedSubmitted.maxGuests ?? 2),
            extraGuestCapacity: 0,
            quantity: Math.max(1, Number(matchedSubmitted.quantity ?? 1)),
            pricePerNight: money.parse(
              matchedSubmitted.pricePerNight ?? property.pricePerNight ?? 0,
            ),
            cleaningFee: Number(property.cleaningFee ?? 0),
            extraGuestPrice: 0,
            securityDeposit: 0,
            beds: [],
            amenities: [],
            images: Array.isArray(matchedSubmitted.images) ? matchedSubmitted.images : [],
            status: "active",
            bookingEnabled: true,
            schemaVersion: 2,
            createdAt: now,
            updatedAt: now,
            createdBy: this.actor.uid,
          };
          tx.set(this.db.doc(`unitTypes/${typeId}`), typeData, { merge: true });
          type = typeData;
          typeDoc = { id: typeId, data: () => typeData, exists: true } as any;
        }
        if (!unit) {
          const unitData = {
            ...matchedSubmitted,
            id: typeId,
            propertyId: actualPropertyId,
            ownerId: property.ownerId,
            unitTypeId: typeId,
            status: "available",
            images: Array.isArray(matchedSubmitted.images) ? matchedSubmitted.images : [],
            schemaVersion: 2,
            createdAt: now,
            updatedAt: now,
            createdBy: this.actor.uid,
          };
          tx.set(this.db.doc(`propertyUnits/${typeId}`), unitData, { merge: true });
          unit = unitData;
          unitDoc = { id: typeId, data: () => unitData, exists: true } as any;
        }
        input.unitId = unitDoc.id || typeId;
        input.unitTypeId = typeDoc.id || typeId;
      }
    }

    // If unit exists but unitType doc is missing, auto-create the unitType doc
    if (unit && !type) {
      const typeId = String(unit.unitTypeId || unitDoc.id);
      const now = stamp();
      const typeData = {
        id: typeId,
        propertyId: actualPropertyId,
        ownerId: property.ownerId,
        name: unit.name || "Unit",
        description: "",
        inventoryMode: "individual_units",
        maxGuests: Number(unit.maxGuests ?? 2),
        baseGuests: Number(unit.maxGuests ?? 2),
        extraGuestCapacity: 0,
        quantity: Math.max(1, Number(unit.quantity ?? 1)),
        pricePerNight: money.parse(
          unit.priceOverride ?? unit.pricePerNight ?? property.pricePerNight ?? 0,
        ),
        cleaningFee: Number(property.cleaningFee ?? 0),
        extraGuestPrice: 0,
        securityDeposit: 0,
        beds: [],
        amenities: [],
        images: Array.isArray(unit.images) ? unit.images : [],
        status: "active",
        bookingEnabled: true,
        schemaVersion: 2,
        createdAt: now,
        updatedAt: now,
        createdBy: this.actor.uid,
      };
      tx.set(this.db.doc(`unitTypes/${typeId}`), typeData, { merge: true });
      type = typeData;
      typeDoc = { id: typeId, data: () => typeData, exists: true } as any;
      input.unitTypeId = typeId;
    }

    if (type) {
      if (!type.inventoryMode) type.inventoryMode = "individual_units";
      if (type.bookingEnabled === undefined) type.bookingEnabled = true;
      if (!type.status) type.status = "active";
    }
    if (unit) {
      if (!unit.status) unit.status = "available";
    }

    if (
      !type ||
      type.inventoryMode !== "individual_units" ||
      (type.propertyId !== input.propertyId && type.propertyId !== actualPropertyId) ||
      type.status === "inactive" ||
      type.bookingEnabled === false ||
      !unit ||
      (unit.propertyId !== input.propertyId && unit.propertyId !== actualPropertyId) ||
      unit.status !== "available"
    )
      throw new HttpsError("failed-precondition", "Select an available individual unit.");
    const dates = nights(input);
    const today = new Date(this.now() + 19800000).toISOString().slice(0, 10);
    const unitMaxGuests = Math.max(1, Number(unit.maxGuests ?? type.maxGuests) || 1);
    if (
      input.checkIn < today ||
      (input.checkIn !== input.checkOut && dates.length < Number(property.minimumStay ?? 1)) ||
      input.guests > unitMaxGuests
    )
      throw new HttpsError(
        "invalid-argument",
        "Dates or guest capacity are not valid for this unit.",
      );
    const couponCode =
      "couponCode" in input && input.couponCode ? normalizeCouponCode(input.couponCode) : "";
    const [legacy, couponSnap] = await Promise.all([
      Promise.all(
        dates.flatMap((date) => [
          readTxDoc(this.db.doc(`availabilityDays/${input.propertyId}_${date}`)),
          readTxDoc(this.db.doc(`availabilityDays/${input.propertyId}_${input.unitId}_${date}`)),
        ]),
      ),
      couponCode ? readTxDoc(this.db.doc(`coupons/${couponCode}`)) : Promise.resolve(null),
    ]);
    if (legacy.some((day) => day.exists && day.get("status") !== "available"))
      throw new HttpsError("failed-precondition", "Property dates are unavailable.");
    const baseNightlyRate = money.parse(unit.priceOverride ?? type.pricePerNight);
    const weekendPercent = Math.max(0, Math.min(100, Number(property.weekendPremium ?? 0)));
    const baseNightlyRates = dates.map((date) => {
      const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
      return weekday === 0 || weekday === 6
        ? Math.round(baseNightlyRate * (1 + weekendPercent / 100))
        : baseNightlyRate;
    });
    const baseAccommodation = baseNightlyRates.reduce((total, rate) => total + rate, 0);
    const cleaningFee = money.parse(type.cleaningFee ?? 0);
    if (Number(type.securityDeposit ?? 0) !== 0)
      throw new HttpsError(
        "failed-precondition",
        "Deposit-based units are not supported by the MVP.",
      );
    const baseGuests = Math.max(1, Number(type.baseGuests) || 1);
    const extraGuestFee =
      Math.max(0, input.guests - baseGuests) *
      money.parse(type.extraGuestPrice ?? 0) *
      dates.length;
    const serviceFee = 0;
    const nightlyRates = baseNightlyRates;
    const accommodation = nightlyRates.reduce((total, rate) => total + rate, 0);
    const nightlyRate = Math.round(accommodation / dates.length);
    const addOnResult = calculateSelectedAddOns(
      property.addOns,
      "selectedAddOns" in input ? (input.selectedAddOns as any) : undefined,
      { nights: dates.length, guests: input.guests },
    );
    const nightsCount = Math.max(1, dates.length);
    const taxPercent = resolveGstSlabPercent((accommodation + extraGuestFee) / nightsCount);
    const taxes = Math.round(
      ((accommodation + extraGuestFee + addOnResult.addOnsTotal) * taxPercent) / 100,
    );
    const subtotal = accommodation + extraGuestFee + cleaningFee + addOnResult.addOnsTotal + taxes;
    let couponPercent = 0;
    let discount = 0;
    if (couponCode) {
      const coupon = couponSnap?.data();
      if (
        !coupon?.active ||
        !(coupon.expiresAt instanceof Timestamp) ||
        coupon.expiresAt.toMillis() <= this.now()
      )
        throw new HttpsError("failed-precondition", "This coupon is invalid or expired.");
      if (
        coupon.scope === "host" &&
        (coupon.ownerId !== property.ownerId || coupon.propertyId !== actualPropertyId)
      )
        throw new HttpsError("failed-precondition", "This coupon is not valid for this property.");
      couponPercent = z.number().int().min(1).max(100).parse(coupon.discountPercent);
      discount = Math.floor((subtotal * couponPercent) / 100);
    }
    const total = subtotal - discount;
    if (!Number.isSafeInteger(Math.round(total * 100)) || total <= 0)
      throw new HttpsError("failed-precondition", "Unit price is not configured.");
    return {
      propertyId: actualPropertyId,
      propertyInventoryVersion: Number(property.inventoryVersion ?? 0),
      ownerId: documentIdSchema.parse(property.ownerId),
      propertyContact: {
        phone: String(
          property.contactPhone ||
            property.phone ||
            property.hostPhone ||
            (property.host as Record<string, unknown> | undefined)?.phone ||
            property.mobile ||
            property.mobileNumber ||
            "",
        ).trim(),
        email: String(
          property.contactEmail ||
            property.email ||
            property.hostEmail ||
            (property.host as Record<string, unknown> | undefined)?.email ||
            "",
        ).trim(),
      },
      unitName: z.string().parse(unit.name),
      nightlyRate,
      total,
      propertyAddOns: property.addOns,
      taxPercent,
      couponPercent,
      cancellationPolicySnapshot: policy(property, input.checkIn === input.checkOut),
      breakdown: {
        accommodation,
        cleaningFee,
        extraGuestFee,
        serviceFee,
        addOnsTotal: addOnResult.addOnsTotal,
        selectedAddOns: addOnResult.lines,
        taxPercent,
        taxes,
        discount,
        nights: dates.length,
        ...(couponCode ? { couponCode } : {}),
      },
    };
  }
  async availability(
    raw: unknown,
    preloadedDocs?: Map<string, FirebaseFirestore.DocumentSnapshot>,
  ) {
    const input = individualSelectionSchema.parse(raw);
    const directReader = {
      get: ((target: FirebaseFirestore.DocumentReference) => {
        const cached = preloadedDocs?.get(target.path);
        if (cached) return Promise.resolve(cached);
        return target.get();
      }) as FirebaseFirestore.Transaction["get"],
      set: ((target: any, data: any, opts?: any) =>
        target.set(data, opts)) as FirebaseFirestore.Transaction["set"],
    };
    const quote = await this.quote(directReader, input);
    const availability = await this.inventory.checkAvailability(
      allocation(input),
      directReader as any,
    );
    return {
      unitId: input.unitId,
      unitTypeId: input.unitTypeId,
      propertyId: input.propertyId,
      ...availability,
      totalAmount: quote.total,
      unitName: quote.unitName,
      cancellationPolicy: quote.cancellationPolicySnapshot,
      quote: quote.breakdown,
    };
  }
  async availabilityResolution(inputs: Selection[]) {
    if (!inputs.length)
      return {
        flags: [] as boolean[],
        documents: new Map<string, FirebaseFirestore.DocumentSnapshot>(),
      };
    const parsed = inputs.map((input) => individualSelectionSchema.parse(input));
    const refs = new Map<string, FirebaseFirestore.DocumentReference>();
    const addRef = (path: string) => {
      if (!refs.has(path)) refs.set(path, this.db.doc(path));
    };

    for (const input of parsed) {
      addRef(`properties/${input.propertyId}`);
      addRef(`unitTypes/${input.unitTypeId}`);
      addRef(`propertyUnits/${input.unitId}`);
      for (const date of nights(input)) {
        addRef(`availabilityDays/${input.propertyId}_${date}`);
        addRef(`availabilityDays/${input.propertyId}_${input.unitId}_${date}`);
        addRef(`unitInventoryDays/${input.propertyId}_${input.unitTypeId}_${input.unitId}_${date}`);
      }
    }

    const snapshots = await this.db.getAll(...refs.values());
    const documents = new Map(snapshots.map((snapshot) => [snapshot.ref.path, snapshot]));
    const flags = parsed.map((input) => {
      const property = documents.get(`properties/${input.propertyId}`)?.data();
      const type = documents.get(`unitTypes/${input.unitTypeId}`)?.data();
      const unit = documents.get(`propertyUnits/${input.unitId}`)?.data();
      if (
        !property ||
        property.status !== "published" ||
        property.approvalStatus !== "approved" ||
        (property.individualUnitBookingEnabled !== true && property.inventoryVersion !== 2) ||
        !type ||
        (type.propertyId !== input.propertyId &&
          (unit ? type.propertyId !== unit.propertyId : false)) ||
        type.status === "inactive" ||
        type.bookingEnabled === false ||
        !unit ||
        (unit.propertyId !== input.propertyId &&
          (type ? unit.propertyId !== type.propertyId : false)) ||
        unit.status !== "available" ||
        input.guests > Number(unit.maxGuests ?? type.maxGuests ?? 0)
      )
        return false;

      return nights(input).every((date) => {
        const legacy = documents.get(`availabilityDays/${input.propertyId}_${date}`);
        if (legacy?.exists && legacy.get("status") !== "available") return false;
        const unitLegacy = documents.get(
          `availabilityDays/${input.propertyId}_${input.unitId}_${date}`,
        );
        if (unitLegacy?.exists && unitLegacy.get("status") !== "available") return false;
        const inventory = documents.get(
          `unitInventoryDays/${input.propertyId}_${input.unitTypeId}_${input.unitId}_${date}`,
        );
        const value = inventory?.data() ?? {};
        return (
          Number(value.bookedQuantity ?? 0) +
            Number(value.heldQuantity ?? 0) +
            Number(value.blockedQuantity ?? 0) <
          1
        );
      });
    });
    return { flags, documents };
  }
  async availabilityFlags(inputs: Selection[]) {
    const { flags } = await this.availabilityResolution(inputs);
    return flags;
  }
  async availabilityBatch(
    inputs: Selection[],
    preloadedDocs?: Map<string, FirebaseFirestore.DocumentSnapshot>,
  ) {
    if (!inputs.length) return [];
    const results: (Awaited<ReturnType<IndividualBookingService["availability"]>> | null)[] = [];
    const batchSize = 32;
    for (let index = 0; index < inputs.length; index += batchSize) {
      const batch = await Promise.all(
        inputs
          .slice(index, index + batchSize)
          .map((input) => this.availability(input, preloadedDocs).catch(() => null)),
      );
      results.push(...batch);
    }
    return results;
  }
  async create(raw: unknown, options?: { preclaimOrder?: boolean }) {
    const multi = multiCreateSchema.safeParse(raw);
    if (multi.success) return this.createMultiple(multi.data, options);
    const input = individualCreateSchema.parse(raw);
    const bookingId = `iu_${createHash("sha256").update(`${this.actor.uid}:${input.idempotencyKey}`).digest("hex").slice(0, 32)}`;
    const ref = this.db.doc(`bookings/${bookingId}`);
    const fingerprint = JSON.stringify(input);
    const preclaim = Boolean(options?.preclaimOrder);
    let freshClaimAmountPaise: number | null = null;
    let existingReadyOrder: { orderId: string; amount: number } | undefined;
    const stayDates = nights(input);
    const normalizedCoupon = input.couponCode ? normalizeCouponCode(input.couponCode) : "";
    await this.db.runTransaction(async (tx) => {
      const batchRefs = new Map<string, FirebaseFirestore.DocumentReference>();
      const addBatchRef = (docRef: FirebaseFirestore.DocumentReference) => {
        if (!batchRefs.has(docRef.path)) batchRefs.set(docRef.path, docRef);
      };
      const propertyRef = this.db.doc(`properties/${input.propertyId}`);
      const typeRef = this.db.doc(`unitTypes/${input.unitTypeId}`);
      const unitRef = this.db.doc(`propertyUnits/${input.unitId}`);
      addBatchRef(ref);
      addBatchRef(propertyRef);
      addBatchRef(typeRef);
      addBatchRef(unitRef);
      addBatchRef(this.db.doc(`inventoryHolds/${bookingId}`));
      if (normalizedCoupon) addBatchRef(this.db.doc(`coupons/${normalizedCoupon}`));
      for (const date of stayDates) {
        addBatchRef(this.db.doc(`availabilityDays/${input.propertyId}_${date}`));
        addBatchRef(this.db.doc(`availabilityDays/${input.propertyId}_${input.unitId}_${date}`));
        addBatchRef(
          this.db.doc(
            `unitInventoryDays/${input.propertyId}_${input.unitTypeId}_${input.unitId}_${date}`,
          ),
        );
        addBatchRef(
          this.db.doc(
            `inventoryAllocations/${bookingId}_${input.unitTypeId}_${input.unitId}_${date}`,
          ),
        );
      }
      const batchSnaps = await Promise.all([...batchRefs.values()].map((docRef) => tx.get(docRef)));
      const txDocs = new Map<string, FirebaseFirestore.DocumentSnapshot>(
        batchSnaps.map((snap) => [snap.ref.path, snap]),
      );
      const existing = txDocs.get(ref.path)!;
      const propertyDoc = txDocs.get(propertyRef.path)!;
      const typeDoc = txDocs.get(typeRef.path)!;
      const unitDoc = txDocs.get(unitRef.path)!;
      if (existing.exists) {
        if (
          existing.get("guestId") !== this.actor.uid ||
          existing.get("requestFingerprint") !== fingerprint
        )
          throw new HttpsError(
            "already-exists",
            "Booking request differs from its original submission.",
          );

        const holdExpiresAt = existing.get("holdExpiresAt");
        const existingStatus = String(existing.get("status") ?? "");
        const isExpired =
          !["payment_pending", "payment_processing"].includes(existingStatus) ||
          (holdExpiresAt instanceof Timestamp && holdExpiresAt.toMillis() <= this.now());

        if (isExpired && !existing.get("razorpayPaymentId")) {
          // The previous hold on this booking attempt expired before payment completed.
          // Re-verify availability and renew the 15-minute hold so the guest can pay.
          const resolvedPropId = String(existing.get("propertyId") || input.propertyId);
          const expiresAt = Timestamp.fromMillis(this.now() + 15 * 60000);
          await this.inventory.createInventoryHold(
            {
              ...allocation({ ...input, propertyId: resolvedPropId }),
              bookingId,
              idempotencyKey: input.idempotencyKey,
              expiresAt,
              renewExpired: true,
            },
            tx,
            txDocs,
          );
          tx.update(ref, {
            status: "payment_pending",
            holdExpiresAt: expiresAt,
            ...(preclaim ? { orderState: "creating" } : { orderState: FieldValue.delete() }),
            razorpayOrderId: FieldValue.delete(),
            updatedAt: stamp(),
          });
          tx.set(
            this.db.doc(`bookingHolds/${bookingId}`),
            {
              ...allocation({ ...input, propertyId: resolvedPropId }),
              inventoryVersion: 2,
              bookingId,
              guestId: this.actor.uid,
              status: "held",
              expiresAt,
              createdAt: stamp(),
              updatedAt: stamp(),
            },
            { merge: true },
          );
          if (preclaim) {
            freshClaimAmountPaise = Math.round(Number(existing.get("totalAmount") ?? 0) * 100);
          }
          return;
        }

        if (preclaim && !isExpired && existing.get("razorpayOrderId")) {
          existingReadyOrder = {
            orderId: String(existing.get("razorpayOrderId")),
            amount: Math.round(Number(existing.get("totalAmount") ?? 0) * 100),
          };
        }
        return;
      }
      const quote = await this.quote(tx, input, { propertyDoc, typeDoc, unitDoc, docs: txDocs });
      const resolvedPropertyId = quote.propertyId;
      let snapshotPhone = quote.propertyContact.phone;
      let snapshotEmail = quote.propertyContact.email;
      if ((!snapshotPhone || !snapshotEmail) && quote.ownerId) {
        const ownerSnap = await tx.get(this.db.doc(`users/${quote.ownerId}`));
        const ownerData = ownerSnap.data() ?? {};
        if (!snapshotPhone) {
          snapshotPhone = String(
            ownerData.mobileNumber ||
              ownerData.phoneNumber ||
              ownerData.alternateMobileNumber ||
              ownerData.phone ||
              ownerData.contactPhone ||
              "",
          ).trim();
        }
        if (!snapshotEmail) {
          snapshotEmail = String(ownerData.email || "").trim();
        }
      }
      const expiresAt = Timestamp.fromMillis(this.now() + 15 * 60000);
      await this.inventory.createInventoryHold(
        {
          ...allocation({ ...input, propertyId: resolvedPropertyId }),
          bookingId,
          idempotencyKey: input.idempotencyKey,
          expiresAt,
        },
        tx,
        txDocs,
      );
      // Retain the cutover marker even when the feature is later disabled: never reopen legacy stock.
      // Skip redundant write when already marked v2 to avoid hot-document contention across concurrent unit bookings.
      if (quote.propertyInventoryVersion !== 2) {
        tx.update(this.db.doc(`properties/${resolvedPropertyId}`), {
          inventoryVersion: 2,
          updatedAt: stamp(),
        });
      }
      tx.create(ref, {
        ...input,
        propertyId: resolvedPropertyId,
        guestCount: input.guests,
        guestId: this.actor.uid,
        ownerId: quote.ownerId,
        ...(snapshotPhone ? { propertyPhone: snapshotPhone } : {}),
        ...(snapshotEmail ? { propertyEmail: snapshotEmail } : {}),
        unitName: quote.unitName,
        inventoryVersion: 2,
        quantity: 1,
        bookingMode: "instant",
        requestFingerprint: fingerprint,
        totalAmount: quote.total,
        quote: quote.breakdown,
        ...(quote.breakdown.selectedAddOns.length
          ? {
              selectedAddOns: quote.breakdown.selectedAddOns,
              addOnsTotal: quote.breakdown.addOnsTotal,
            }
          : {}),
        currency: "INR",
        status: "payment_pending",
        paymentStatus: "pending",
        ...(preclaim ? { orderState: "creating" } : {}),
        cancellationPolicySnapshot: quote.cancellationPolicySnapshot,
        checkOutTime: quote.cancellationPolicySnapshot.checkOutTime,
        holdExpiresAt: expiresAt,
        createdAt: stamp(),
        updatedAt: stamp(),
      });
      tx.create(this.db.doc(`bookingHolds/${bookingId}`), {
        ...allocation(input),
        inventoryVersion: 2,
        bookingId,
        guestId: this.actor.uid,
        status: "held",
        expiresAt,
        createdAt: stamp(),
        updatedAt: stamp(),
      });
      if (preclaim) {
        freshClaimAmountPaise = Math.round(quote.total * 100);
      }
    });
    return {
      bookingId,
      mode: "instant" as const,
      ...(freshClaimAmountPaise ? { freshClaimAmountPaise } : {}),
      ...(existingReadyOrder ? { existingReadyOrder } : {}),
    };
  }
  private async createMultiple(
    input: z.infer<typeof multiCreateSchema>,
    options?: { preclaimOrder?: boolean },
  ) {
    const bookingId = `iu_${createHash("sha256").update(`${this.actor.uid}:${input.idempotencyKey}`).digest("hex").slice(0, 32)}`;
    const ref = this.db.doc(`bookings/${bookingId}`);
    const fingerprint = JSON.stringify(input);
    const preclaim = Boolean(options?.preclaimOrder);
    let freshClaimAmountPaise: number | null = null;
    let existingReadyOrder: { orderId: string; amount: number } | undefined;
    const stayDates = nights(input);
    const normalizedCoupon = input.couponCode ? normalizeCouponCode(input.couponCode) : "";
    const allocationBookingIds = input.unitSelections.map((_, index) => `${bookingId}_${index}`);
    await this.db.runTransaction(async (tx) => {
      const batchRefs = new Map<string, FirebaseFirestore.DocumentReference>();
      const addBatchRef = (docRef: FirebaseFirestore.DocumentReference) => {
        if (!batchRefs.has(docRef.path)) batchRefs.set(docRef.path, docRef);
      };
      addBatchRef(ref);
      addBatchRef(this.db.doc(`properties/${input.propertyId}`));
      if (normalizedCoupon) addBatchRef(this.db.doc(`coupons/${normalizedCoupon}`));
      for (const date of stayDates) {
        addBatchRef(this.db.doc(`availabilityDays/${input.propertyId}_${date}`));
      }
      input.unitSelections.forEach((selection, index) => {
        addBatchRef(this.db.doc(`unitTypes/${selection.unitTypeId}`));
        addBatchRef(this.db.doc(`propertyUnits/${selection.unitId}`));
        addBatchRef(this.db.doc(`inventoryHolds/${allocationBookingIds[index]}`));
        for (const date of stayDates) {
          addBatchRef(
            this.db.doc(`availabilityDays/${input.propertyId}_${selection.unitId}_${date}`),
          );
          addBatchRef(
            this.db.doc(
              `unitInventoryDays/${input.propertyId}_${selection.unitTypeId}_${selection.unitId}_${date}`,
            ),
          );
          addBatchRef(
            this.db.doc(
              `inventoryAllocations/${allocationBookingIds[index]}_${selection.unitTypeId}_${selection.unitId}_${date}`,
            ),
          );
        }
      });
      const batchSnaps = await Promise.all([...batchRefs.values()].map((docRef) => tx.get(docRef)));
      const txDocs = new Map<string, FirebaseFirestore.DocumentSnapshot>(
        batchSnaps.map((snap) => [snap.ref.path, snap]),
      );
      const existing = txDocs.get(ref.path)!;
      if (existing.exists) {
        if (
          existing.get("guestId") !== this.actor.uid ||
          existing.get("requestFingerprint") !== fingerprint
        )
          throw new HttpsError(
            "already-exists",
            "Booking request differs from its original submission.",
          );

        const holdExpiresAt = existing.get("holdExpiresAt");
        const isExpired =
          !["payment_pending", "payment_processing"].includes(String(existing.get("status"))) ||
          (holdExpiresAt instanceof Timestamp && holdExpiresAt.toMillis() <= this.now());

        if (isExpired && !existing.get("razorpayPaymentId")) {
          const resolvedPropId = String(existing.get("propertyId") || input.propertyId);
          const expiresAt = Timestamp.fromMillis(this.now() + 15 * 60000);
          await this.inventory.createInventoryHolds(
            input.unitSelections.map((selection, index) => ({
              propertyId: resolvedPropId,
              checkIn: input.checkIn,
              checkOut: input.checkOut,
              quantity: 1,
              ...selection,
              bookingId: allocationBookingIds[index],
              idempotencyKey: `${input.idempotencyKey}-${index}`,
              expiresAt,
              renewExpired: true,
            })),
            tx,
            txDocs,
          );
          tx.update(ref, {
            status: "payment_pending",
            holdExpiresAt: expiresAt,
            ...(preclaim ? { orderState: "creating" } : { orderState: FieldValue.delete() }),
            razorpayOrderId: FieldValue.delete(),
            updatedAt: stamp(),
          });
          const first = input.unitSelections[0];
          tx.set(
            this.db.doc(`bookingHolds/${bookingId}`),
            {
              bookingId,
              guestId: this.actor.uid,
              propertyId: resolvedPropId,
              unitId: first.unitId,
              unitTypeId: first.unitTypeId,
              unitSelections: input.unitSelections,
              allocationBookingIds,
              checkIn: input.checkIn,
              checkOut: input.checkOut,
              status: "held",
              inventoryVersion: 2,
              expiresAt,
              createdAt: stamp(),
              updatedAt: stamp(),
            },
            { merge: true },
          );
          if (preclaim) {
            freshClaimAmountPaise = Math.round(Number(existing.get("totalAmount") ?? 0) * 100);
          }
          return;
        }

        if (preclaim && !isExpired && existing.get("razorpayOrderId")) {
          existingReadyOrder = {
            orderId: String(existing.get("razorpayOrderId")),
            amount: Math.round(Number(existing.get("totalAmount") ?? 0) * 100),
          };
        }
        return;
      }
      const expiresAt = Timestamp.fromMillis(this.now() + 15 * 60000);
      const quotes = await Promise.all(
        input.unitSelections.map((selection) =>
          this.quote(tx, { ...input, ...selection, selectedAddOns: undefined }, { docs: txDocs }),
        ),
      );
      const resolvedPropertyId = quotes[0].propertyId;
      let snapshotPhone = quotes[0]?.propertyContact.phone ?? "";
      let snapshotEmail = quotes[0]?.propertyContact.email ?? "";
      if ((!snapshotPhone || !snapshotEmail) && quotes[0]?.ownerId) {
        const ownerSnap = await tx.get(this.db.doc(`users/${quotes[0].ownerId}`));
        const ownerData = ownerSnap.data() ?? {};
        if (!snapshotPhone) {
          snapshotPhone = String(
            ownerData.mobileNumber ||
              ownerData.phoneNumber ||
              ownerData.alternateMobileNumber ||
              ownerData.phone ||
              ownerData.contactPhone ||
              "",
          ).trim();
        }
        if (!snapshotEmail) {
          snapshotEmail = String(ownerData.email || "").trim();
        }
      }
      const addOnResult = calculateSelectedAddOns(quotes[0]?.propertyAddOns, input.selectedAddOns, {
        nights: stayDates.length,
        guests: input.guests,
      });
      const addOnsTaxPercent = Math.max(
        GST_LOWER_SLAB_PERCENT,
        ...quotes.map((quote) => quote.taxPercent || GST_LOWER_SLAB_PERCENT),
      );
      const addOnsTax = Math.round((addOnResult.addOnsTotal * addOnsTaxPercent) / 100);
      const addOnsDiscount = quotes[0]?.couponPercent
        ? Math.floor(((addOnResult.addOnsTotal + addOnsTax) * quotes[0].couponPercent) / 100)
        : 0;
      const addOnsNetTotal = addOnResult.addOnsTotal + addOnsTax - addOnsDiscount;
      await this.inventory.createInventoryHolds(
        input.unitSelections.map((selection, index) => ({
          propertyId: resolvedPropertyId,
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          quantity: 1,
          ...selection,
          bookingId: allocationBookingIds[index],
          idempotencyKey: `${input.idempotencyKey}-${index}`,
          expiresAt,
        })),
        tx,
        txDocs,
      );
      if (quotes[0].propertyInventoryVersion !== 2) {
        tx.update(this.db.doc(`properties/${resolvedPropertyId}`), {
          inventoryVersion: 2,
          updatedAt: stamp(),
        });
      }
      const first = input.unitSelections[0];
      const finalMultiTotal =
        quotes.reduce((total, quote) => total + quote.total, 0) + addOnsNetTotal;
      tx.create(ref, {
        ...input,
        propertyId: resolvedPropertyId,
        unitId: first.unitId,
        unitTypeId: first.unitTypeId,
        unitSelections: input.unitSelections,
        allocationBookingIds,
        guestCount: input.guests,
        guestId: this.actor.uid,
        ownerId: quotes[0].ownerId,
        ...(snapshotPhone ? { propertyPhone: snapshotPhone } : {}),
        ...(snapshotEmail ? { propertyEmail: snapshotEmail } : {}),
        unitName: quotes.map((quote) => quote.unitName).join(", "),
        inventoryVersion: 2,
        quantity: input.unitSelections.length,
        bookingMode: "instant",
        requestFingerprint: fingerprint,
        totalAmount: finalMultiTotal,
        quote: quotes.map((quote) => quote.breakdown),
        ...(addOnResult.lines.length
          ? {
              selectedAddOns: addOnResult.lines,
              addOnsTotal: addOnResult.addOnsTotal,
            }
          : {}),
        currency: "INR",
        status: "payment_pending",
        paymentStatus: "pending",
        ...(preclaim ? { orderState: "creating" } : {}),
        cancellationPolicySnapshot: quotes[0].cancellationPolicySnapshot,
        checkOutTime: quotes[0].cancellationPolicySnapshot.checkOutTime,
        holdExpiresAt: expiresAt,
        createdAt: stamp(),
        updatedAt: stamp(),
      });
      tx.create(this.db.doc(`bookingHolds/${bookingId}`), {
        bookingId,
        guestId: this.actor.uid,
        propertyId: input.propertyId,
        unitId: first.unitId,
        unitTypeId: first.unitTypeId,
        unitSelections: input.unitSelections,
        allocationBookingIds,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        status: "held",
        inventoryVersion: 2,
        expiresAt,
        createdAt: stamp(),
        updatedAt: stamp(),
      });
      if (preclaim) {
        freshClaimAmountPaise = Math.round(finalMultiTotal * 100);
      }
    });
    return {
      bookingId,
      mode: "instant" as const,
      ...(freshClaimAmountPaise ? { freshClaimAmountPaise } : {}),
      ...(existingReadyOrder ? { existingReadyOrder } : {}),
    };
  }
  /**
   * Fast single-pass hold creation + Razorpay order preparation.
   * Atomically claims orderState="creating" inside Transaction #1 so fresh instant bookings skip
   * Transaction #2 and persist the created Razorpay order with a single batch commit.
   */
  async createWithPayment(
    raw: unknown,
    onTimings?: (timings: CreateWithPaymentTimings) => void,
  ) {
    const isMulti =
      typeof raw === "object" &&
      raw !== null &&
      "unitSelections" in raw &&
      Array.isArray((raw as { unitSelections?: unknown }).unitSelections);
    const holdTxStartedAt = this.now();
    const created: {
      bookingId: string;
      mode: "instant";
      freshClaimAmountPaise?: number;
      existingReadyOrder?: { orderId: string; amount: number };
    } = await this.create(raw, { preclaimOrder: true });
    const holdTxMs = this.now() - holdTxStartedAt;
    if (created.existingReadyOrder) {
      onTimings?.({
        holdTxMs,
        razorpayOrderMs: 0,
        orderPersistMs: 0,
        reusedOrder: true,
        fallbackStartPayment: false,
        multiUnit: isMulti,
      });
      return {
        bookingId: created.bookingId,
        mode: created.mode,
        orderId: created.existingReadyOrder.orderId,
        amount: created.existingReadyOrder.amount,
        currency: "INR",
      };
    }

    const amountPaise = created.freshClaimAmountPaise;
    if (!amountPaise || amountPaise <= 0) {
      const fallbackStartedAt = this.now();
      const payment = await this.startPayment(created.bookingId);
      onTimings?.({
        holdTxMs,
        razorpayOrderMs: this.now() - fallbackStartedAt,
        orderPersistMs: 0,
        reusedOrder: false,
        fallbackStartPayment: true,
        multiUnit: isMulti,
      });
      return { ...created, ...payment };
    }

    const ref = this.db.doc(`bookings/${created.bookingId}`);
    const rzpStartedAt = this.now();
    let order: { id: string; amount: number; currency: string };
    try {
      order = await this.gateway.createOrder(created.bookingId, amountPaise);
    } catch (err) {
      if (this.gateway.findOrderByReceipt) {
        const recovered = await this.gateway
          .findOrderByReceipt(created.bookingId)
          .catch(() => null);
        if (recovered) {
          order = recovered;
        } else {
          await ref.update({ orderState: null, updatedAt: stamp() }).catch(() => {});
          throw err;
        }
      } else {
        await ref.update({ orderState: null, updatedAt: stamp() }).catch(() => {});
        throw err;
      }
    }
    const razorpayOrderMs = this.now() - rzpStartedAt;

    if (order.amount !== amountPaise || order.currency !== "INR") {
      throw new HttpsError("internal", "Payment order requires reconciliation.");
    }

    const persistStartedAt = this.now();
    const batch = this.db.batch();
    batch.update(ref, {
      razorpayOrderId: order.id,
      orderState: "ready",
      status: "payment_processing",
      updatedAt: stamp(),
    });
    batch.set(this.db.doc(`payments/${created.bookingId}`), {
      bookingId: created.bookingId,
      guestId: this.actor.uid,
      inventoryVersion: 2,
      status: "pending",
      amount: order.amount,
      currency: "INR",
      razorpayOrderId: order.id,
      createdAt: stamp(),
      updatedAt: stamp(),
    });
    await batch.commit();
    const orderPersistMs = this.now() - persistStartedAt;

    onTimings?.({
      holdTxMs,
      razorpayOrderMs,
      orderPersistMs,
      reusedOrder: false,
      fallbackStartPayment: false,
      multiUnit: isMulti,
    });

    return {
      bookingId: created.bookingId,
      mode: "instant" as const,
      orderId: order.id,
      amount: order.amount,
      currency: "INR",
    };
  }
  async startPayment(bookingId: string) {
    documentIdSchema.parse(bookingId);
    const ref = this.db.doc(`bookings/${bookingId}`);
    const claim = await this.db.runTransaction(async (tx) => {
      const booking = (await tx.get(ref)).data() ?? {};
      this.access(booking);
      if (booking.guestId !== this.actor.uid)
        throw new HttpsError("permission-denied", "Only the booking guest can pay.");
      if (
        !["payment_pending", "payment_processing"].includes(booking.status) ||
        z.instanceof(Timestamp).parse(booking.holdExpiresAt).toMillis() <= this.now()
      )
        throw new HttpsError("failed-precondition", "The payment window is closed.");
      if (booking.razorpayOrderId)
        return {
          mode: "existing" as const,
          orderId: String(booking.razorpayOrderId),
          amount: Math.round(booking.totalAmount * 100),
        };
      if (booking.orderState) {
        if (!this.gateway.findOrderByReceipt) {
          throw new HttpsError(
            "unavailable",
            "Payment preparation requires reconciliation. Do not create another order.",
          );
        }
        return {
          mode: "reconcile" as const,
          orderId: "",
          amount: Math.round(booking.totalAmount * 100),
        };
      }
      tx.update(ref, { orderState: "creating", updatedAt: stamp() });
      return {
        mode: "create" as const,
        orderId: "",
        amount: Math.round(booking.totalAmount * 100),
      };
    });
    if (claim.mode === "existing")
      return { bookingId, orderId: claim.orderId, amount: claim.amount, currency: "INR" };

    const saveReadyOrder = async (order: { id: string; amount: number; currency: string }) => {
      if (order.amount !== claim.amount || order.currency !== "INR")
        throw new HttpsError("internal", "Payment order requires reconciliation.");
      await this.db.runTransaction(async (tx) => {
        const booking = (await tx.get(ref)).data() ?? {};
        tx.update(ref, {
          razorpayOrderId: order.id,
          orderState: "ready",
          ...(booking.status === "payment_pending" ? { status: "payment_processing" } : {}),
          updatedAt: stamp(),
        });
        tx.set(this.db.doc(`payments/${bookingId}`), {
          bookingId,
          guestId: booking.guestId,
          inventoryVersion: 2,
          status: "pending",
          amount: order.amount,
          currency: "INR",
          razorpayOrderId: order.id,
          createdAt: stamp(),
          updatedAt: stamp(),
        });
      });
      return { bookingId, orderId: order.id, amount: order.amount, currency: "INR" };
    };

    if (claim.mode === "reconcile") {
      let recovered: { id: string; amount: number; currency: string } | null = null;
      try {
        recovered = await this.gateway.findOrderByReceipt!(bookingId);
      } catch {
        throw new HttpsError(
          "unavailable",
          "Payment preparation requires reconciliation. Do not create another order.",
        );
      }
      if (recovered) return saveReadyOrder(recovered);
    }

    // Never repeat an ambiguous provider POST unless receipt lookup confirmed no order exists.
    let order: { id: string; amount: number; currency: string };
    try {
      order = await this.gateway.createOrder(bookingId, claim.amount);
    } catch (err) {
      if (this.gateway.findOrderByReceipt) {
        const recovered = await this.gateway.findOrderByReceipt(bookingId).catch(() => null);
        if (recovered) return saveReadyOrder(recovered);
        await ref.update({ orderState: null, updatedAt: stamp() }).catch(() => {});
      }
      throw err;
    }
    return saveReadyOrder(order);
  }
  private async confirmAllocationSafely(bookingId: string, request: InventoryRequest) {
    try {
      return await this.inventory.confirmBookingAllocation(bookingId, request);
    } catch (error) {
      if (isHoldExpiredError(error)) {
        return { bookingId, status: "expired" as const, inventoryVersion: 2, late: true };
      }
      throw error;
    }
  }
  async confirm(bookingId: string, orderId: string, paymentId: string) {
    documentIdSchema.parse(bookingId);
    const payment = await this.gateway.fetchPayment(paymentId);
    if (
      payment.id !== paymentId ||
      payment.order_id !== orderId ||
      payment.status !== "captured" ||
      payment.currency !== "INR"
    )
      throw new HttpsError("failed-precondition", "Payment capture could not be verified.");
    let multiUnitSettledOutcome: boolean | null = null;
    const outcome = await this.db.runTransaction(async (tx) => {
      const ref = this.db.doc(`bookings/${bookingId}`);
      const booking = (await tx.get(ref)).data() ?? {};
      this.access(booking);
      if (
        booking.razorpayOrderId !== orderId ||
        payment.amount !== Math.round(booking.totalAmount * 100)
      )
        throw new HttpsError("permission-denied", "Payment does not match this booking.");
      if (booking.razorpayPaymentId) {
        if (booking.razorpayPaymentId !== paymentId)
          throw new HttpsError(
            "failed-precondition",
            "Additional payment requires reconciliation.",
          );
        return { bookingId, status: String(booking.status) };
      }
      let confirmed = false;
      if (["payment_pending", "payment_processing"].includes(booking.status)) {
        const selections = Array.isArray(booking.unitSelections)
          ? booking.unitSelections
          : [allocation(booking)];
        const allocationBookingIds = Array.isArray(booking.allocationBookingIds)
          ? booking.allocationBookingIds
          : [bookingId];
        if (selections.length === 1 && allocationBookingIds.length === 1) {
          // Single-unit confirmations run in the same Firestore transaction as booking state
          // updates so late captures atomically settle inventory expiry and refund_pending together.
          const single = await this.inventory.confirmBookingAllocation(
            String(allocationBookingIds[0]),
            { ...allocation(booking), ...selections[0] },
            tx,
          );
          confirmed = single.status === "confirmed";
        } else if (multiUnitSettledOutcome !== null) {
          confirmed = multiUnitSettledOutcome;
        } else {
          // Multi-unit allocations must transition in independent transactions to avoid Firestore
          // read-after-write errors across iterations; hold-expired converts safely to refund_pending.
          const results = [];
          for (let index = 0; index < selections.length; index += 1) {
            results.push(
              await this.confirmAllocationSafely(String(allocationBookingIds[index]), {
                ...allocation(booking),
                ...selections[index],
              }),
            );
          }
          confirmed =
            results.length > 0 && results.every((result) => result.status === "confirmed");
          if (!confirmed) {
            for (let index = 0; index < results.length; index += 1) {
              if (results[index]?.status === "confirmed") {
                await this.inventory
                  .cancelBookingAllocation(String(allocationBookingIds[index]), {
                    ...allocation(booking),
                    ...selections[index],
                  })
                  .catch(() => undefined);
              }
            }
          }
          multiUnitSettledOutcome = confirmed;
        }
      } else if (!["expired", "cancelled"].includes(booking.status))
        throw new HttpsError("failed-precondition", "Booking cannot accept a payment.");
      const status = confirmed ? "confirmed" : "refund_pending";
      const amountRupees =
        Number(booking.totalAmount) || Math.round((Number(payment.amount) || 0) / 100);
      const split = calculateCommissionSplit(
        amountRupees,
        resolveCommissionPercent(
          booking.commissionPercent,
          null,
          DEFAULT_PLATFORM_COMMISSION_PERCENT,
        ),
      );
      tx.update(ref, {
        status,
        paymentStatus: "paid",
        razorpayPaymentId: paymentId,
        ...(confirmed
          ? {
              commissionPercent: split.commissionPercent,
              commissionAmount: split.commissionAmount,
              hostNetAmount: split.hostNetAmount,
              confirmedAt: stamp(),
            }
          : {}),
        updatedAt: stamp(),
      });
      if (confirmed) createCheckInCode(tx, bookingId, String(booking.guestId), this.db);
      tx.set(
        this.db.doc(`bookingHolds/${bookingId}`),
        {
          bookingId,
          status: confirmed ? "confirmed" : "expired",
          updatedAt: stamp(),
        },
        { merge: true },
      );
      if (Array.isArray(booking.allocationBookingIds))
        booking.allocationBookingIds.forEach((allocationId: string) =>
          tx.set(
            this.db.doc(`inventoryHolds/${allocationId}`),
            {
              status: confirmed ? "confirmed" : "expired",
              updatedAt: stamp(),
            },
            { merge: true },
          ),
        );
      tx.set(
        this.db.doc(`payments/${bookingId}`),
        {
          status: "paid",
          razorpayPaymentId: paymentId,
          amountRupees,
          ...(confirmed
            ? {
                commissionPercent: split.commissionPercent,
                commissionAmount: split.commissionAmount,
                hostNetAmount: split.hostNetAmount,
              }
            : {}),
          updatedAt: stamp(),
        },
        { merge: true },
      );
      if (!confirmed) this.queueRefund(tx, bookingId, booking, paymentId, payment.amount);
      this.event(tx, bookingId, booking, status);
      return { bookingId, status };
    });
    if (outcome.status === "confirmed") {
      try {
        await notifyIndividualConfirmation(this.db, bookingId);
      } catch {
        warn("Recoverable confirmation notification write failure; booking trigger will retry", {
          bookingId,
        });
      }
      try {
        await enqueueBookingNotifications(this.db, bookingId, `direct_${bookingId}_${Date.now()}`);
      } catch (err) {
        warn("Recoverable booking notification outbox enqueue failure", {
          bookingId,
          error: String(err),
        });
      }
    }
    return outcome;
  }
  private event(
    tx: FirebaseFirestore.Transaction,
    id: string,
    booking: DocumentData,
    status: string,
  ) {
    tx.set(this.db.doc(`bookingEvents/${id}_${status}`), {
      bookingId: id,
      guestId: booking.guestId,
      propertyId: booking.propertyId,
      toStatus: status,
      eventType: `individual_${status}`,
      actorId: this.actor.uid,
      createdAt: stamp(),
      updatedAt: stamp(),
    });
  }
  private queueRefund(
    tx: FirebaseFirestore.Transaction,
    id: string,
    booking: DocumentData,
    paymentId: string,
    amount: number,
  ) {
    tx.create(this.db.doc(`unitRefunds/${id}`), {
      bookingId: id,
      guestId: booking.guestId,
      paymentId,
      amount,
      status: "pending",
      createdAt: stamp(),
      updatedAt: stamp(),
    });
  }
  async expire(bookingId: string) {
    documentIdSchema.parse(bookingId);
    const ref = this.db.doc(`bookings/${bookingId}`);
    const initialSnap = await ref.get();
    const initialBooking = initialSnap.data() ?? {};
    this.access(initialBooking);
    if (!["payment_pending", "payment_processing"].includes(initialBooking.status)) return;
    const selections = Array.isArray(initialBooking.unitSelections)
      ? initialBooking.unitSelections
      : [allocation(initialBooking)];
    const allocationBookingIds = Array.isArray(initialBooking.allocationBookingIds)
      ? initialBooking.allocationBookingIds
      : [bookingId];
    const expirationResults = [];
    for (let index = 0; index < selections.length; index += 1) {
      expirationResults.push(
        await this.inventory.expireInventoryHold(String(allocationBookingIds[index]), {
          ...allocation(initialBooking),
          ...selections[index],
        }),
      );
    }
    if (expirationResults.some((result) => result.status !== "expired")) return;
    return this.db.runTransaction(async (tx) => {
      const booking = (await tx.get(ref)).data() ?? {};
      this.access(booking);
      if (!["payment_pending", "payment_processing"].includes(booking.status)) return;
      tx.update(ref, { status: "expired", updatedAt: stamp() });
      tx.update(this.db.doc(`bookingHolds/${bookingId}`), {
        status: "expired",
        updatedAt: stamp(),
      });
      this.event(tx, bookingId, booking, "expired");
    });
  }
  async cancel(bookingId: string, preview = false) {
    documentIdSchema.parse(bookingId);
    const result = await this.db.runTransaction(async (tx) => {
      const ref = this.db.doc(`bookings/${bookingId}`);
      const booking = (await tx.get(ref)).data() ?? {};
      this.access(booking);
      if (["cancelled", "refund_pending", "refunded"].includes(booking.status))
        return { status: booking.status, refundAmount: booking.refundAmount ?? 0 };
      if (!["confirmed", "payment_pending", "payment_processing"].includes(booking.status))
        throw new HttpsError("failed-precondition", "Booking cannot be cancelled.");
      let refundAmount = 0;
      if (booking.status === "confirmed") {
        const snapshot = z
          .object({
            tiers: z.array(
              z.object({
                hoursBeforeCheckIn: z.number(),
                refundPercent: z.number().min(0).max(100),
              }),
            ),
            checkInTime: z.string(),
          })
          .parse(booking.cancellationPolicySnapshot);
        const hours =
          (Date.parse(`${booking.checkIn}T${snapshot.checkInTime}:00+05:30`) - this.now()) /
          3600000;
        const percent =
          booking.guestId !== this.actor.uid
            ? 100
            : hours <= 0
              ? 0
              : (snapshot.tiers.find((tier) => hours >= tier.hoursBeforeCheckIn)?.refundPercent ??
                0);
        refundAmount = Math.round((booking.totalAmount * 100 * percent) / 100);
      }
      if (preview) return { status: booking.status, refundAmount };
      const selections = Array.isArray(booking.unitSelections)
        ? booking.unitSelections
        : [allocation(booking)];
      const allocationBookingIds = Array.isArray(booking.allocationBookingIds)
        ? booking.allocationBookingIds
        : [bookingId];
      if (selections.length === 1 && allocationBookingIds.length === 1) {
        if (booking.status === "confirmed")
          await this.inventory.cancelBookingAllocation(
            String(allocationBookingIds[0]),
            { ...allocation(booking), ...selections[0] },
            tx,
          );
        else
          await this.inventory.releaseInventoryHold(
            String(allocationBookingIds[0]),
            { ...allocation(booking), ...selections[0] },
            tx,
          );
      } else {
        for (let index = 0; index < selections.length; index += 1) {
          if (booking.status === "confirmed")
            await this.inventory.cancelBookingAllocation(String(allocationBookingIds[index]), {
              ...allocation(booking),
              ...selections[index],
            });
          else
            await this.inventory.releaseInventoryHold(String(allocationBookingIds[index]), {
              ...allocation(booking),
              ...selections[index],
            });
        }
      }
      const status = refundAmount > 0 ? "refund_pending" : "cancelled";
      tx.update(ref, {
        status,
        refundAmount,
        cancelledAt: stamp(),
        cancelledBy: this.actor.uid,
        updatedAt: stamp(),
      });
      tx.update(this.db.doc(`bookingHolds/${bookingId}`), {
        status: "released",
        updatedAt: stamp(),
      });
      if (Array.isArray(booking.allocationBookingIds)) {
        booking.allocationBookingIds.forEach((allocationId: string) =>
          tx.set(
            this.db.doc(`inventoryHolds/${allocationId}`),
            { status: "released", updatedAt: stamp() },
            { merge: true },
          ),
        );
      }
      if (refundAmount > 0)
        this.queueRefund(
          tx,
          bookingId,
          booking,
          z.string().parse(booking.razorpayPaymentId),
          refundAmount,
        );
      this.event(tx, bookingId, booking, status);
      return { status, refundAmount };
    });

    if (!preview && (result.status === "cancelled" || result.status === "refund_pending")) {
      void enqueueBookingCancellationNotifications(
        this.db,
        bookingId,
        `direct_cancel_${bookingId}_${Date.now()}`,
      ).catch((err) => {
        warn("Async direct cancellation notification error", { bookingId, error: String(err) });
      });
    }

    return result;
  }
  async processRefund(bookingId: string) {
    if (!administrator(this.actor.role))
      throw new HttpsError("permission-denied", "Refund worker requires administrator access.");
    const ref = this.db.doc(`unitRefunds/${documentIdSchema.parse(bookingId)}`);
    const claim = await this.db.runTransaction(async (tx) => {
      const value = (await tx.get(ref)).data();
      if (!value || value.status === "processed") return null;
      const refund = z
        .object({
          paymentId: z.string(),
          amount: z.number().int().positive(),
          status: z.string(),
          refundId: z.string().optional(),
        })
        .parse(value);
      if (refund.status !== "pending") return { ...refund, submit: false };
      tx.update(ref, { status: "submitting", updatedAt: stamp() });
      return { ...refund, submit: true };
    });
    if (!claim) return;
    const paymentId = z.string().parse(claim.paymentId);
    let result: { id: string; status: string } | null = null;
    try {
      result = claim.submit
        ? await this.gateway.refund(
            paymentId,
            z.number().int().positive().parse(claim.amount),
            bookingId,
          )
        : claim.refundId
          ? await this.gateway.fetchRefund(paymentId, z.string().parse(claim.refundId))
          : null;
    } catch (err) {
      await ref
        .update({
          requiresReconciliation: true,
          lastError: err instanceof Error ? err.message : String(err),
          updatedAt: stamp(),
        })
        .catch(() => undefined);
      throw err;
    }
    if (!result) return; // Ambiguous POST: never resubmit; requires provider reconciliation.
    await this.db.runTransaction(async (tx) => {
      const bookingRef = this.db.doc(`bookings/${bookingId}`);
      const booking = (await tx.get(bookingRef)).data() ?? {};
      const current = (await tx.get(ref)).data() ?? {};
      if (current.status === "processed") return;
      tx.update(ref, {
        refundId: result.id,
        status: result.status === "processed" ? "processed" : "submitted",
        providerStatus: result.status,
        updatedAt: stamp(),
      });
      if (result.status === "processed") {
        const paymentStatus =
          claim.amount === Math.round(booking.totalAmount * 100)
            ? "refunded"
            : "partially_refunded";
        tx.update(bookingRef, { status: "refunded", paymentStatus, updatedAt: stamp() });
        tx.update(this.db.doc(`payments/${bookingId}`), {
          status: paymentStatus,
          refundId: result.id,
          updatedAt: stamp(),
        });
      }
    });
  }
}
