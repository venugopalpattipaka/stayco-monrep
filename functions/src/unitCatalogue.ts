import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp, type Firestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/https";
import { z } from "zod";
import type { UnitType, PropertyUnit } from "./domain/contracts.js";
import {
  documentIdSchema,
  dateRangeSchema,
  individualUnitCreationSchema,
  unitTypeCreationSchema,
} from "./domain/validation.js";

type Actor = { uid: string };
type TypeInput = z.infer<typeof unitTypeCreationSchema>;
type UnitInput = z.infer<typeof individualUnitCreationSchema>;
type Collection = "unitTypes" | "propertyUnits";

/** Internal server repository. Actor must be verified by the callable boundary. */
export class UnitCatalogue {
  constructor(
    private readonly db: Firestore,
    private readonly actor: Actor,
  ) {
    if (!actor.uid) throw new HttpsError("unauthenticated", "Sign in to manage units.");
  }
  private assertOwner(property: FirebaseFirestore.DocumentSnapshot) {
    if (!property.exists) throw new HttpsError("not-found", "Property not found.");
    if (property.get("ownerId") !== this.actor.uid)
      throw new HttpsError("permission-denied", "Property ownership required.");
  }
  async validatePropertyOwnership(propertyId: string) {
    documentIdSchema.parse(propertyId);
    this.assertOwner(await this.db.doc(`properties/${propertyId}`).get());
  }
  private async write(
    collection: Collection,
    input: unknown,
    id?: string,
    expectedVersion?: number,
    deactivate = false,
  ) {
    if (id) documentIdSchema.parse(id);
    const ref = id ? this.db.collection(collection).doc(id) : this.db.collection(collection).doc();
    const audit = this.db.collection("auditLogs").doc();
    return this.db.runTransaction(async (tx) => {
      const old = id ? await tx.get(ref) : undefined;
      if (id && !old?.exists) throw new HttpsError("not-found", "Catalogue record not found.");
      const previous = old?.data();
      if (previous && (previous.version !== expectedVersion || previous.schemaVersion !== 2))
        throw new HttpsError(
          "failed-precondition",
          "Refresh the record, or migrate the legacy unit first.",
        );
      const fields = Object.keys(
        collection === "unitTypes"
          ? unitTypeCreationSchema.shape
          : individualUnitCreationSchema.shape,
      );
      const candidate = deactivate
        ? {
            ...Object.fromEntries(
              Object.entries(previous ?? {}).filter(([key]) => fields.includes(key)),
            ),
            status: "inactive",
          }
        : input;
      // Full validated updates merge with stored data, preserving unknown historical fields.
      const value =
        collection === "unitTypes"
          ? unitTypeCreationSchema.parse(candidate)
          : individualUnitCreationSchema.parse(candidate);
      if (
        previous &&
        (previous.propertyId !== value.propertyId ||
          (collection === "propertyUnits" &&
            previous.unitTypeId !== (value as UnitInput).unitTypeId) ||
          (collection === "unitTypes" &&
            previous.inventoryMode !== (value as TypeInput).inventoryMode))
      ) {
        throw new HttpsError(
          "failed-precondition",
          "Catalogue parent and inventory mode are immutable.",
        );
      }
      const property = await tx.get(this.db.doc(`properties/${value.propertyId}`));
      this.assertOwner(property);
      if (property.get("inventoryVersion") === 2 || property.get("migrationLock"))
        throw new HttpsError(
          "failed-precondition",
          "Live inventory changes require the allocation engine.",
        );
      if (collection === "propertyUnits") {
        const unit = value as UnitInput;
        const parent = await tx.get(this.db.doc(`unitTypes/${unit.unitTypeId}`));
        if (
          !parent.exists ||
          parent.get("propertyId") !== unit.propertyId ||
          parent.get("ownerId") !== this.actor.uid ||
          parent.get("inventoryMode") !== "individual_units"
        )
          throw new HttpsError("failed-precondition", "Invalid unit type relationship.");
        if (unit.maxGuests > parent.get("maxGuests"))
          throw new HttpsError("invalid-argument", "Unit capacity exceeds its type.");
        if (unit.status === "available" && parent.get("status") !== "active")
          throw new HttpsError("failed-precondition", "Unit type is inactive.");
      } else if (previous && (value as TypeInput).maxGuests < previous.maxGuests) {
        // Until allocation-aware edits exist, reductions cannot invalidate existing child units.
        throw new HttpsError(
          "failed-precondition",
          "Capacity reductions require allocation-aware validation.",
        );
      }
      const now = Timestamp.now();
      const record = {
        ...value,
        ownerId: this.actor.uid,
        schemaVersion: 2,
        bookingEnabled: false as const,
        version: (previous?.version ?? 0) + 1,
        createdAt: previous?.createdAt ?? now,
        createdBy: previous?.createdBy ?? this.actor.uid,
        updatedAt: now,
        updatedBy: this.actor.uid,
      };
      // merge retains unknown historical fields. No delete operation exists.
      tx.set(ref, record, { merge: true });
      tx.create(audit, {
        actorId: this.actor.uid,
        action: `${collection}.${deactivate ? "deactivate" : id ? "update" : "create"}`,
        targetType: collection,
        targetId: ref.id,
        propertyId: value.propertyId,
        previousVersion: previous?.version ?? null,
        version: record.version,
        status: "active",
        createdAt: now,
        updatedAt: now,
      });
      return { ...record, id: ref.id };
    });
  }
  createUnitType(input: TypeInput) {
    return this.write("unitTypes", unitTypeCreationSchema.parse(input)) as Promise<UnitType>;
  }
  updateUnitType(id: string, input: TypeInput, version: number) {
    return this.write(
      "unitTypes",
      unitTypeCreationSchema.parse(input),
      id,
      version,
    ) as Promise<UnitType>;
  }
  deactivateUnitType(id: string, version: number) {
    return this.write("unitTypes", {}, id, version, true) as Promise<UnitType>;
  }
  createIndividualUnit(input: UnitInput) {
    return this.write(
      "propertyUnits",
      individualUnitCreationSchema.parse(input),
    ) as Promise<PropertyUnit>;
  }
  updateIndividualUnit(id: string, input: UnitInput, version: number) {
    return this.write(
      "propertyUnits",
      individualUnitCreationSchema.parse(input),
      id,
      version,
    ) as Promise<PropertyUnit>;
  }
  deactivateIndividualUnit(id: string, version: number) {
    return this.write("propertyUnits", {}, id, version, true) as Promise<PropertyUnit>;
  }
  async listUnitTypes(propertyId: string): Promise<UnitType[]> {
    await this.validatePropertyOwnership(propertyId);
    const result = await this.db
      .collection("unitTypes")
      .where("propertyId", "==", propertyId)
      .get();
    return result.docs
      .filter((doc) => doc.get("ownerId") === this.actor.uid)
      .map((doc) => ({ ...doc.data(), id: doc.id }) as UnitType);
  }
  async listIndividualUnits(propertyId: string, unitTypeId: string): Promise<PropertyUnit[]> {
    await this.validatePropertyOwnership(propertyId);
    documentIdSchema.parse(unitTypeId);
    const parent = await this.db.doc(`unitTypes/${unitTypeId}`).get();
    if (
      !parent.exists ||
      parent.get("propertyId") !== propertyId ||
      parent.get("ownerId") !== this.actor.uid
    )
      throw new HttpsError("permission-denied", "Invalid unit type relationship.");
    const result = await this.db
      .collection("propertyUnits")
      .where("unitTypeId", "==", unitTypeId)
      .get();
    return result.docs
      .filter(
        (doc) => doc.get("propertyId") === propertyId && doc.get("ownerId") === this.actor.uid,
      )
      .map((doc) => ({ ...doc.data(), id: doc.id }) as PropertyUnit);
  }
  async getAvailableUnits(
    propertyId: string,
    unitTypeId: string,
    dates: { checkIn: string; checkOut: string },
  ) {
    dateRangeSchema.parse(dates);
    const units = await this.listIndividualUnits(propertyId, unitTypeId);
    return {
      status: "allocation_engine_required" as const,
      bookable: false as const,
      availableQuantity: null,
      units: [] as PropertyUnit[],
      catalogueCandidates: units.filter((unit) => unit.status === "available"),
    };
  }
}

const command = z
  .object({
    action: z.enum([
      "createUnitType",
      "updateUnitType",
      "deactivateUnitType",
      "createIndividualUnit",
      "updateIndividualUnit",
      "deactivateIndividualUnit",
      "listUnitTypes",
      "listIndividualUnits",
      "getAvailableUnits",
    ]),
    id: documentIdSchema.optional(),
    version: z.number().int().positive().optional(),
    propertyId: documentIdSchema.optional(),
    unitTypeId: documentIdSchema.optional(),
    input: z.unknown().optional(),
    dates: dateRangeSchema.optional(),
  })
  .strict();
export const manageUnitCatalogue = onCall({ region: "asia-south1" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to manage units.");
  try {
    const user = await getAuth().getUser(request.auth.uid);
    const roles = Array.from(
      new Set([
        ...(Array.isArray(user.customClaims?.roles) ? user.customClaims.roles : []),
        ...(user.customClaims?.role ? [user.customClaims.role] : []),
      ]),
    );
    if (
      user.disabled ||
      !roles.includes("owner") ||
      !request.auth.token.auth_time ||
      request.auth.token.auth_time * 1000 < Date.parse(user.tokensValidAfterTime ?? "1970-01-01")
    )
      throw new HttpsError("permission-denied", "An active owner session is required.");
    const value = command.parse(request.data);
    const service = new UnitCatalogue(getFirestore(), { uid: user.uid });
    const id = () => documentIdSchema.parse(value.id);
    const version = () => z.number().int().positive().parse(value.version);
    const result = await (async () => {
      switch (value.action) {
        case "createUnitType":
          return await service.createUnitType(unitTypeCreationSchema.parse(value.input));
        case "updateUnitType":
          return await service.updateUnitType(
            id(),
            unitTypeCreationSchema.parse(value.input),
            version(),
          );
        case "deactivateUnitType":
          return await service.deactivateUnitType(id(), version());
        case "createIndividualUnit":
          return await service.createIndividualUnit(
            individualUnitCreationSchema.parse(value.input),
          );
        case "updateIndividualUnit":
          return await service.updateIndividualUnit(
            id(),
            individualUnitCreationSchema.parse(value.input),
            version(),
          );
        case "deactivateIndividualUnit":
          return await service.deactivateIndividualUnit(id(), version());
        case "listUnitTypes":
          return await service.listUnitTypes(documentIdSchema.parse(value.propertyId));
        case "listIndividualUnits":
          return await service.listIndividualUnits(
            documentIdSchema.parse(value.propertyId),
            documentIdSchema.parse(value.unitTypeId),
          );
        case "getAvailableUnits":
          return await service.getAvailableUnits(
            documentIdSchema.parse(value.propertyId),
            documentIdSchema.parse(value.unitTypeId),
            dateRangeSchema.parse(value.dates),
          );
      }
    })();
    return catalogueTransport(result);
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    if (error instanceof z.ZodError)
      throw new HttpsError("invalid-argument", "Invalid catalogue request.", error.flatten());
    throw new HttpsError(
      "internal",
      "Catalogue request could not be completed. Retry safely after refreshing the record.",
    );
  }
});

/** Callable transport uses documented ISO UTC timestamps, never SDK object internals. */
export function catalogueTransport(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(catalogueTransport);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, catalogueTransport(item)]),
    );
  return value;
}
