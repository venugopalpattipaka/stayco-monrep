import { getStorage } from "firebase-admin/storage";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { defineSecret } from "firebase-functions/params";

const r2AccountId = defineSecret("R2_ACCOUNT_ID");
const r2AccessKeyId = defineSecret("R2_ACCESS_KEY_ID");
const r2SecretAccessKey = defineSecret("R2_SECRET_ACCESS_KEY");

function firebaseStoragePath(value: string) {
  if (value.startsWith("property-images/") || value.startsWith("stay-type-images/")) return value;
  try {
    const url = new URL(value);
    const marker = "/o/";
    const index = url.pathname.indexOf(marker);
    if (index < 0) return null;
    const path = decodeURIComponent(url.pathname.slice(index + marker.length));
    return path.startsWith("property-images/") || path.startsWith("stay-type-images/") ? path : null;
  } catch {
    return null;
  }
}

function publicUrl(baseUrl: string, path: string) {
  return `${baseUrl}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export async function migrateExistingPublicMedia(db: Firestore, initiatedBy: string) {
  const reportRef = db.collection("mediaMigrationReports").doc();
  const errors: string[] = [];
  const addError = (message: string) => {
    if (errors.length < 200) errors.push(message);
  };
  await reportRef.set({
    status: "running",
    initiatedBy,
    startedAt: FieldValue.serverTimestamp(),
    errors: [],
  });
  const accountId = r2AccountId.value().trim();
  const accessKeyId = r2AccessKeyId.value().trim();
  const secretAccessKey = r2SecretAccessKey.value().trim();
  const bucket = process.env.R2_BUCKET?.trim();
  const configuredBaseUrl = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/$/, "");
  if (!accountId || !bucket || !configuredBaseUrl) {
    await reportRef.set({ status: "failed", errors: ["R2 migration configuration is incomplete."], completedAt: FieldValue.serverTimestamp() }, { merge: true });
    throw new Error("R2 migration configuration is incomplete.");
  }
  const baseUrl = configuredBaseUrl;
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  const sourceBucket = getStorage().bucket();
  const migrated = new Map<string, string>();
  let copied = 0;

  async function migratePath(sourcePath: string) {
    const existing = migrated.get(sourcePath);
    if (existing) return existing;
    const source = sourceBucket.file(sourcePath);
    try {
      const [contents, metadata] = await Promise.all([source.download(), source.getMetadata()]);
      await client.send(new PutObjectCommand({
        Bucket: bucket,
        Key: sourcePath,
        Body: contents[0],
        ContentType: metadata[0].contentType ?? "application/octet-stream",
      }));
      await client.send(new HeadObjectCommand({ Bucket: bucket, Key: sourcePath }));
    } catch (error) {
      addError(`${sourcePath}: ${error instanceof Error ? error.message : "copy or verification failed"}`);
      return null;
    }
    const result = publicUrl(baseUrl, sourcePath);
    migrated.set(sourcePath, result);
    copied += 1;
    return result;
  }

  async function migrateUrl(value: string) {
    if (value.startsWith(`${baseUrl}/`)) return value;
    const sourcePath = firebaseStoragePath(value);
    if (!sourcePath) return value;
    return (await migratePath(sourcePath)) ?? value;
  }

  async function migrateImage(value: unknown): Promise<unknown> {
    if (typeof value === "string") return migrateUrl(value);
    if (!value || typeof value !== "object") return value;
    const image = value as Record<string, unknown>;
    if (typeof image.url !== "string") return value;
    const url = await migrateUrl(image.url);
    return url === image.url ? value : { ...image, url, path: firebaseStoragePath(image.url) ?? image.path };
  }

  async function migrateArray(values: unknown) {
    return Array.isArray(values) ? Promise.all(values.map(migrateImage)) : values;
  }

  const properties = await db.collection("properties").where("status", "==", "published").get();
  const publishedIds = new Set(properties.docs.map((doc) => doc.id));
  const [propertyFiles] = await sourceBucket.getFiles({ prefix: "property-images/" });
  for (const file of propertyFiles) {
    const parts = file.name.split("/");
    if (parts.length === 4 && publishedIds.has(parts[2])) await migratePath(file.name);
  }
  const [stayTypeFiles] = await sourceBucket.getFiles({ prefix: "stay-type-images/" });
  for (const file of stayTypeFiles) await migratePath(file.name);
  let recordsUpdated = 0;
  for (const property of properties.docs) {
    const data = property.data();
    const images = await migrateArray(data.images);
    const gallery = await migrateArray(data.gallery);
    const cover = typeof data.coverImageUrl === "string" ? await migrateUrl(data.coverImageUrl) : data.coverImageUrl;
    const update: Record<string, unknown> = {};
    if (JSON.stringify(images) !== JSON.stringify(data.images)) update.images = images;
    if (data.gallery !== undefined && JSON.stringify(gallery) !== JSON.stringify(data.gallery))
      update.gallery = gallery;
    if (typeof data.coverImageUrl === "string" && cover !== data.coverImageUrl)
      update.coverImageUrl = cover;
    if (Object.keys(update).length > 0) {
      await property.ref.update(update);
      recordsUpdated += 1;
    }
  }
  for (const collectionName of ["unitTypes", "propertyUnits"]) {
    const records = await db.collection(collectionName).get();
    for (const record of records.docs) {
      if (!publishedIds.has(String(record.get("propertyId") ?? ""))) continue;
      const data = record.data();
      const images = await migrateArray(data.images);
      if (JSON.stringify(images) !== JSON.stringify(data.images)) {
        await record.ref.update({ images });
        recordsUpdated += 1;
      }
    }
  }
  const stayTypes = await db.collection("stayTypes").get();
  for (const stayType of stayTypes.docs) {
    const data = stayType.data();
    if (typeof data.image !== "string") continue;
    const image = await migrateUrl(data.image);
    if (image !== data.image) {
      await stayType.ref.update({ image });
      recordsUpdated += 1;
    }
  }
  const result = {
    publishedProperties: properties.size,
    scannedPropertyObjects: propertyFiles.length,
    scannedStayTypeObjects: stayTypeFiles.length,
    copied,
    recordsUpdated,
    originalsDeleted: 0,
    errors,
  };
  await reportRef.set({
    status: errors.length ? "completed_with_errors" : "completed",
    ...result,
    reportId: reportRef.id,
    completedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  return { ...result, reportId: reportRef.id };
}

export async function migratePublicMediaBatch(
  db: Firestore,
  initiatedBy: string,
  options: { reportId?: string; cursor?: number; batchSize?: number },
) {
  const reportRef = options.reportId
    ? db.collection("mediaMigrationReports").doc(options.reportId)
    : db.collection("mediaMigrationReports").doc();
  const previous = (await reportRef.get()).data() ?? {};
  if (!options.reportId) {
    await reportRef.set({
      status: "running",
      initiatedBy,
      startedAt: FieldValue.serverTimestamp(),
      errors: [],
      copied: 0,
      recordsUpdated: 0,
      originalsDeleted: 0,
    });
  }
  const accountId = r2AccountId.value().trim();
  const accessKeyId = r2AccessKeyId.value().trim();
  const secretAccessKey = r2SecretAccessKey.value().trim();
  const bucket = process.env.R2_BUCKET?.trim();
  const baseUrl = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/$/, "");
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !baseUrl) {
    const message = "R2 migration configuration is incomplete.";
    await reportRef.set(
      { status: "failed", errors: [message], completedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    throw new Error(message);
  }
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  const sourceBucket = getStorage().bucket();
  const properties = await db.collection("properties").where("status", "==", "published").get();
  const publishedIds = new Set(properties.docs.map((doc) => doc.id));
  const [propertyFiles] = await sourceBucket.getFiles({ prefix: "property-images/" });
  const [stayTypeFiles] = await sourceBucket.getFiles({ prefix: "stay-type-images/" });
  const candidates = [
    ...propertyFiles.filter((file) => {
      const parts = file.name.split("/");
      return parts.length === 4 && publishedIds.has(parts[2]);
    }).map((file) => file.name),
    ...stayTypeFiles.map((file) => file.name),
  ];
  const cursor = Math.max(0, Number(options.cursor ?? 0));
  const batchSize = Math.min(5, Math.max(1, Number(options.batchSize ?? 5)));
  const current = candidates.slice(cursor, cursor + batchSize);
  const migrated = new Map<string, string>();
  const errors = Array.isArray(previous.errors) ? [...previous.errors] : [];
  let copied = Number(previous.copied ?? 0);
  for (const sourcePath of current) {
    try {
      const source = sourceBucket.file(sourcePath);
      const [contents, metadata] = await Promise.all([source.download(), source.getMetadata()]);
      await client.send(new PutObjectCommand({
        Bucket: bucket,
        Key: sourcePath,
        Body: contents[0],
        ContentType: metadata[0].contentType ?? "application/octet-stream",
      }));
      await client.send(new HeadObjectCommand({ Bucket: bucket, Key: sourcePath }));
      migrated.set(sourcePath, publicUrl(baseUrl, sourcePath));
      copied += 1;
    } catch (error) {
      if (errors.length < 200)
        errors.push(`${sourcePath}: ${error instanceof Error ? error.message : "copy or verification failed"}`);
    }
  }
  const replaceUrl = (value: string) => {
    const sourcePath = firebaseStoragePath(value);
    return sourcePath && migrated.has(sourcePath) ? migrated.get(sourcePath)! : value;
  };
  const replaceImages = (values: unknown) =>
    Array.isArray(values)
      ? values.map((value) => {
          if (typeof value === "string") return replaceUrl(value);
          if (!value || typeof value !== "object") return value;
          const image = value as Record<string, unknown>;
          if (typeof image.url !== "string") return value;
          const url = replaceUrl(image.url);
          const path = firebaseStoragePath(image.url);
          return url === image.url ? value : { ...image, url, ...(path ? { path } : {}) };
        })
      : values;
  let recordsUpdated = Number(previous.recordsUpdated ?? 0);
  for (const property of properties.docs) {
    const data = property.data();
    const images = replaceImages(data.images);
    const gallery = replaceImages(data.gallery);
    const cover = typeof data.coverImageUrl === "string" ? replaceUrl(data.coverImageUrl) : data.coverImageUrl;
    const update: Record<string, unknown> = {};
    if (JSON.stringify(images) !== JSON.stringify(data.images)) update.images = images;
    if (data.gallery !== undefined && JSON.stringify(gallery) !== JSON.stringify(data.gallery)) update.gallery = gallery;
    if (typeof data.coverImageUrl === "string" && cover !== data.coverImageUrl) update.coverImageUrl = cover;
    if (Object.keys(update).length) {
      await property.ref.update(update);
      recordsUpdated += 1;
    }
  }
  for (const collectionName of ["unitTypes", "propertyUnits"]) {
    const records = await db.collection(collectionName).get();
    for (const record of records.docs) {
      if (!publishedIds.has(String(record.get("propertyId") ?? ""))) continue;
      const images = replaceImages(record.get("images"));
      if (JSON.stringify(images) !== JSON.stringify(record.get("images"))) {
        await record.ref.update({ images });
        recordsUpdated += 1;
      }
    }
  }
  const stayTypes = await db.collection("stayTypes").get();
  for (const stayType of stayTypes.docs) {
    const data = stayType.data();
    if (typeof data.image !== "string") continue;
    const image = replaceUrl(data.image);
    if (image !== data.image) {
      await stayType.ref.update({ image });
      recordsUpdated += 1;
    }
  }
  const nextCursor = cursor + current.length;
  const done = nextCursor >= candidates.length;
  const result = {
    reportId: reportRef.id,
    status: done ? (errors.length ? "completed_with_errors" : "completed") : "running",
    publishedProperties: properties.size,
    scannedPropertyObjects: propertyFiles.length,
    scannedStayTypeObjects: stayTypeFiles.length,
    copied,
    recordsUpdated,
    originalsDeleted: 0,
    errors,
    cursor: nextCursor,
    done,
  };
  await reportRef.set({ ...result, completedAt: done ? FieldValue.serverTimestamp() : null }, { merge: true });
  return result;
}
