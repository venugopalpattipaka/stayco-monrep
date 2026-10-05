"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.migrateExistingPublicMedia = migrateExistingPublicMedia;
const storage_1 = require("firebase-admin/storage");
const firestore_1 = require("firebase-admin/firestore");
const client_s3_1 = require("@aws-sdk/client-s3");
const params_1 = require("firebase-functions/params");
const r2AccountId = (0, params_1.defineSecret)("R2_ACCOUNT_ID");
const r2AccessKeyId = (0, params_1.defineSecret)("R2_ACCESS_KEY_ID");
const r2SecretAccessKey = (0, params_1.defineSecret)("R2_SECRET_ACCESS_KEY");
function firebaseStoragePath(value) {
    if (value.startsWith("property-images/") || value.startsWith("stay-type-images/"))
        return value;
    try {
        const url = new URL(value);
        const marker = "/o/";
        const index = url.pathname.indexOf(marker);
        if (index < 0)
            return null;
        const path = decodeURIComponent(url.pathname.slice(index + marker.length));
        return path.startsWith("property-images/") || path.startsWith("stay-type-images/") ? path : null;
    }
    catch {
        return null;
    }
}
function publicUrl(baseUrl, path) {
    return `${baseUrl}/${path.split("/").map(encodeURIComponent).join("/")}`;
}
async function migrateExistingPublicMedia(db, initiatedBy) {
    const reportRef = db.collection("mediaMigrationReports").doc();
    const errors = [];
    const addError = (message) => {
        if (errors.length < 200)
            errors.push(message);
    };
    await reportRef.set({
        status: "running",
        initiatedBy,
        startedAt: firestore_1.FieldValue.serverTimestamp(),
        errors: [],
    });
    const accountId = r2AccountId.value().trim();
    const bucket = process.env.R2_BUCKET?.trim();
    const configuredBaseUrl = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/$/, "");
    if (!accountId || !bucket || !configuredBaseUrl) {
        await reportRef.set({ status: "failed", errors: ["R2 migration configuration is incomplete."], completedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        throw new Error("R2 migration configuration is incomplete.");
    }
    const baseUrl = configuredBaseUrl;
    const client = new client_s3_1.S3Client({
        region: "auto",
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: r2AccessKeyId.value().trim(), secretAccessKey: r2SecretAccessKey.value().trim() },
    });
    const sourceBucket = (0, storage_1.getStorage)().bucket();
    const migrated = new Map();
    let copied = 0;
    async function migratePath(sourcePath) {
        const existing = migrated.get(sourcePath);
        if (existing)
            return existing;
        const source = sourceBucket.file(sourcePath);
        try {
            const [contents, metadata] = await Promise.all([source.download(), source.getMetadata()]);
            await client.send(new client_s3_1.PutObjectCommand({
                Bucket: bucket,
                Key: sourcePath,
                Body: contents[0],
                ContentType: metadata[0].contentType ?? "application/octet-stream",
            }));
            await client.send(new client_s3_1.HeadObjectCommand({ Bucket: bucket, Key: sourcePath }));
        }
        catch (error) {
            addError(`${sourcePath}: ${error instanceof Error ? error.message : "copy or verification failed"}`);
            return null;
        }
        const result = publicUrl(baseUrl, sourcePath);
        migrated.set(sourcePath, result);
        copied += 1;
        return result;
    }
    async function migrateUrl(value) {
        if (value.startsWith(`${baseUrl}/`))
            return value;
        const sourcePath = firebaseStoragePath(value);
        if (!sourcePath)
            return value;
        return (await migratePath(sourcePath)) ?? value;
    }
    async function migrateImage(value) {
        if (typeof value === "string")
            return migrateUrl(value);
        if (!value || typeof value !== "object")
            return value;
        const image = value;
        if (typeof image.url !== "string")
            return value;
        const url = await migrateUrl(image.url);
        return url === image.url ? value : { ...image, url, path: firebaseStoragePath(image.url) ?? image.path };
    }
    async function migrateArray(values) {
        return Array.isArray(values) ? Promise.all(values.map(migrateImage)) : values;
    }
    const properties = await db.collection("properties").where("status", "==", "published").get();
    const publishedIds = new Set(properties.docs.map((doc) => doc.id));
    const [propertyFiles] = await sourceBucket.getFiles({ prefix: "property-images/" });
    for (const file of propertyFiles) {
        const parts = file.name.split("/");
        if (parts.length === 4 && publishedIds.has(parts[2]))
            await migratePath(file.name);
    }
    const [stayTypeFiles] = await sourceBucket.getFiles({ prefix: "stay-type-images/" });
    for (const file of stayTypeFiles)
        await migratePath(file.name);
    let recordsUpdated = 0;
    for (const property of properties.docs) {
        const data = property.data();
        const images = await migrateArray(data.images);
        const gallery = await migrateArray(data.gallery);
        const cover = typeof data.coverImageUrl === "string" ? await migrateUrl(data.coverImageUrl) : data.coverImageUrl;
        const update = {};
        if (JSON.stringify(images) !== JSON.stringify(data.images))
            update.images = images;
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
            if (!publishedIds.has(String(record.get("propertyId") ?? "")))
                continue;
            const data = record.data();
            const images = await migrateArray(data.images);
            if (JSON.stringify(images) !== JSON.stringify(data.images)) {
                await record.ref.update({ images });
                recordsUpdated += 1;
            }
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
        completedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
    return { ...result, reportId: reportRef.id };
}
