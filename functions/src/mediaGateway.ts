import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { defineSecret } from "firebase-functions/params";
import { onRequest } from "firebase-functions/https";
import { allowedAppOrigins } from "./environmentSafety.js";

let s3SdkPromise: Promise<{
  clientS3: typeof import("@aws-sdk/client-s3");
  presigner: typeof import("@aws-sdk/s3-request-presigner");
}> | null = null;

function loadS3Sdk() {
  if (!s3SdkPromise) {
    s3SdkPromise = Promise.all([
      import("@aws-sdk/client-s3"),
      import("@aws-sdk/s3-request-presigner"),
    ]).then(([clientS3, presigner]) => ({ clientS3, presigner }));
  }
  return s3SdkPromise;
}

const r2AccountId = defineSecret("R2_ACCOUNT_ID");
const r2AccessKeyId = defineSecret("R2_ACCESS_KEY_ID");
const r2SecretAccessKey = defineSecret("R2_SECRET_ACCESS_KEY");

const defaultOrigins = [
  "https://stayo-staging.web.app",
  "https://stayco.app",
  "https://www.stayco.app",
  "http://localhost:5173",
  "http://localhost:8443",
  "https://localhost",
  "http://localhost",
  "capacitor://localhost",
];

function allowedOrigins() {
  const configured = (process.env.MEDIA_ALLOWED_ORIGINS ?? defaultOrigins.join(","))
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
  let dynamicAppOrigins: string[] = [];
  try {
    dynamicAppOrigins = [...allowedAppOrigins()];
  } catch {
    dynamicAppOrigins = [];
  }
  return new Set([...configured, ...dynamicAppOrigins]);
}

type ResponseLike = {
  setHeader(name: string, value: string): void;
};

type RequestLike = {
  get(name: string): string | undefined;
};

function setCors(response: ResponseLike, origin: unknown) {
  const requestOrigin = typeof origin === "string" ? origin.replace(/\/$/, "") : "";
  if (allowedOrigins().has(requestOrigin)) {
    response.setHeader("Access-Control-Allow-Origin", requestOrigin);
    response.setHeader("Vary", "Origin");
  }
  response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Cache-Control");
  response.setHeader("Access-Control-Allow-Methods", "DELETE, OPTIONS, POST");
}

function publicBaseUrl() {
  const value = process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/$/, "");
  if (!value || !/^https:\/\//.test(value))
    throw new Error("R2_PUBLIC_BASE_URL is not configured.");
  return value;
}

function r2Client(S3ClientCtor: typeof import("@aws-sdk/client-s3").S3Client) {
  const accountId = r2AccountId.value().trim();
  if (!accountId) throw new Error("R2_ACCOUNT_ID is not configured.");
  return new S3ClientCtor({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: r2AccessKeyId.value().trim(),
      secretAccessKey: r2SecretAccessKey.value().trim(),
    },
  });
}

function bucketName() {
  const bucket = process.env.R2_BUCKET?.trim();
  if (!bucket) throw new Error("R2_BUCKET is not configured.");
  return bucket;
}

function bearerToken(request: RequestLike) {
  const header = request.get("authorization") ?? "";
  return /^Bearer\s+\S+$/i.test(header) ? header.replace(/^Bearer\s+/i, "") : "";
}

function roles(claims: Record<string, unknown>) {
  const values = Array.isArray(claims.roles) ? claims.roles : [claims.role];
  return values.filter((value): value is string => typeof value === "string");
}

function isStaff(claims: Record<string, unknown>) {
  return roles(claims).some(
    (role) =>
      role === "super_admin" ||
      role === "operations_admin" ||
      role === "property_reviewer" ||
      role === "content_manager",
  );
}

function pathSegments(path: unknown) {
  if (typeof path !== "string" || path.length < 1 || path.length > 500) return null;
  const segments = path.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) return null;
  if (!segments.every((segment) => /^[a-zA-Z0-9._-]+$/.test(segment))) return null;
  return segments;
}

async function canManagePublicPropertyPath(
  path: string[],
  uid: string,
  claims: Record<string, unknown>,
) {
  if (path.length !== 4 || path[0] !== "property-images") return false;
  const property = await getFirestore().collection("properties").doc(path[2]).get();
  if (!property.exists) return false;
  const data = property.data() ?? {};
  if (isStaff(claims)) return true;
  if (data.status !== "published" || data.approvalStatus !== "approved") return false;
  if (typeof data.ownerId !== "string" || data.ownerId !== path[1]) return false;
  return path[1] === uid && data.ownerId === uid;
}

function publicObjectUrl(path: string) {
  return `${publicBaseUrl()}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export const mediaUpload = onRequest(
  {
    region: "asia-south1",
    minInstances: 0,
    secrets: [r2AccountId, r2AccessKeyId, r2SecretAccessKey],
    timeoutSeconds: 60,
  },
  async (request, response) => {
    setCors(response, request.get("origin"));
    if (request.method === "OPTIONS") {
      response.status(204).send("");
      return;
    }
    if (request.method !== "POST" && request.method !== "DELETE") {
      response.status(405).json({ error: "Method not allowed." });
      return;
    }

    const token = bearerToken(request);
    if (!token) {
      response.status(401).json({ error: "Authentication is required." });
      return;
    }
    let decoded;
    try {
      decoded = await getAuth().verifyIdToken(token);
    } catch {
      response.status(401).json({ error: "The authentication token is invalid or expired." });
      return;
    }

    const path = pathSegments(request.body?.path ?? request.body?.suggestedPath);
    if (
      !path ||
      !(await canManagePublicPropertyPath(path, decoded.uid, decoded as Record<string, unknown>))
    ) {
      response.status(403).json({ error: "This account cannot manage that media path." });
      return;
    }

    try {
      const { clientS3, presigner } = await loadS3Sdk();
      const client = r2Client(clientS3.S3Client);
      const key = path.join("/");
      if (request.method === "DELETE") {
        await client.send(new clientS3.DeleteObjectCommand({ Bucket: bucketName(), Key: key }));
        response.status(204).send("");
        return;
      }

      const contentType = request.body?.contentType;
      const size = Number(request.body?.size);
      if (!/^(image\/(jpeg|png|webp))$/i.test(String(contentType))) {
        response.status(400).json({ error: "Only JPEG, PNG, and WebP uploads are supported." });
        return;
      }
      if (!Number.isSafeInteger(size) || size < 1 || size > 10 * 1024 * 1024) {
        response.status(400).json({ error: "Images must be smaller than 10 MB." });
        return;
      }
      const cacheControlHeader = "public, max-age=31536000, immutable";
      const uploadUrl = await presigner.getSignedUrl(
        client,
        new clientS3.PutObjectCommand({
          Bucket: bucketName(),
          Key: key,
          ContentType: contentType,
          ContentLength: size,
          CacheControl: cacheControlHeader,
        }),
        { expiresIn: 600 },
      );
      response.json({
        uploadUrl,
        path: key,
        url: publicObjectUrl(key),
        headers: {
          "Content-Type": contentType,
          "Cache-Control": cacheControlHeader,
        },
      });
    } catch (error) {
      console.error("R2 media gateway failed", error);
      response.status(500).json({ error: "The media service is not configured correctly." });
    }
  },
);
