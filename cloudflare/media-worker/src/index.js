const CORS_HEADERS = {
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "DELETE, OPTIONS, POST, PUT",
  "Access-Control-Max-Age": "86400",
};

function json(value, status = 200, origin = "*") {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Access-Control-Allow-Origin": origin,
      "Content-Type": "application/json",
    },
  });
}

function base64UrlBytes(value) {
  const binary = atob(
    value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4),
  );
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function decodePart(value) {
  return JSON.parse(new TextDecoder().decode(base64UrlBytes(value)));
}

function pemToBytes(pem) {
  return Uint8Array.from(
    atob(pem.replace(/-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s/g, "")),
    (c) => c.charCodeAt(0),
  );
}

let certificateCache;
async function certificates() {
  if (certificateCache && certificateCache.expiresAt > Date.now()) return certificateCache.values;
  const response = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
  );
  const values = await response.json();
  const maxAge = Number(response.headers.get("cache-control")?.match(/max-age=(\d+)/)?.[1] ?? 3600);
  certificateCache = { values, expiresAt: Date.now() + maxAge * 1000 };
  return values;
}

async function authenticate(request, env) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Authentication required.");
  const [encodedHeader, encodedPayload, encodedSignature] = token.split(".");
  if (!encodedHeader || !encodedPayload || !encodedSignature) throw new Error("Invalid token.");
  const header = decodePart(encodedHeader);
  const payload = decodePart(encodedPayload);
  if (
    header.alg !== "RS256" ||
    payload.aud !== env.FIREBASE_PROJECT_ID ||
    payload.iss !== `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}` ||
    typeof payload.sub !== "string" ||
    payload.exp * 1000 <= Date.now()
  )
    throw new Error("Invalid token claims.");
  const certificate = (await certificates())[header.kid];
  if (!certificate) throw new Error("Unknown token key.");
  const key = await crypto.subtle.importKey(
    "spki",
    pemToBytes(certificate),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    { name: "RSASSA-PKCS1-v1_5" },
    key,
    base64UrlBytes(encodedSignature),
    new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`),
  );
  if (!valid) throw new Error("Invalid token signature.");
  return payload;
}

function safePath(value) {
  if (
    typeof value !== "string" ||
    value.length < 3 ||
    value.length > 500 ||
    value.startsWith("/") ||
    value.includes("..") ||
    /[^a-zA-Z0-9._/-]/.test(value)
  )
    throw new Error("Invalid media path.");
  return value;
}

function canAccess(path, user) {
  const [root, ownerId] = path.split("/");
  const role = user.role;
  return (
    (root === "property-images" &&
      (ownerId === user.user_id || ["super_admin", "operations_admin"].includes(role))) ||
    (root === "user-uploads" && ownerId === user.user_id)
  );
}

function contentTypeAllowed(value) {
  return (
    typeof value === "string" && /^(image\/(jpeg|png|webp|avif)|video\/(mp4|webm))$/.test(value)
  );
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("origin") ?? "*";
    if (request.method === "OPTIONS")
      return new Response(null, {
        headers: { ...CORS_HEADERS, "Access-Control-Allow-Origin": origin },
      });
    try {
      const user = await authenticate(request, env);
      const url = new URL(request.url);
      if (request.method === "POST") {
        const input = await request.json();
        const path = safePath(input.suggestedPath);
        if (
          !canAccess(path, user) ||
          !contentTypeAllowed(input.contentType) ||
          !Number.isInteger(input.size) ||
          input.size < 1 ||
          input.size > 10 * 1024 * 1024
        )
          return json({ error: "Upload rejected." }, 400, origin);
        const uploadUrl = new URL(request.url);
        uploadUrl.searchParams.set("path", path);
        uploadUrl.searchParams.set("contentType", input.contentType);
        const publicFile = path.startsWith("property-images/");
        return json(
          {
            uploadUrl: uploadUrl.toString(),
            path,
            url: publicFile
              ? `${env.MEDIA_PUBLIC_BASE_URL.replace(/\/$/, "")}/${path}`
              : `${url.origin}/media?path=${encodeURIComponent(path)}`,
            headers: {
              Authorization: request.headers.get("authorization"),
              "Content-Type": input.contentType,
            },
          },
          200,
          origin,
        );
      }
      if (request.method === "PUT") {
        const path = safePath(url.searchParams.get("path"));
        const contentType = url.searchParams.get("contentType");
        if (!canAccess(path, user) || !contentTypeAllowed(contentType))
          return json({ error: "Upload rejected." }, 400, origin);
        const body = await request.arrayBuffer();
        if (body.byteLength > 10 * 1024 * 1024)
          return json({ error: "File too large." }, 413, origin);
        await env.MEDIA_BUCKET.put(path, body, { httpMetadata: { contentType } });
        return new Response(null, {
          status: 204,
          headers: { ...CORS_HEADERS, "Access-Control-Allow-Origin": origin },
        });
      }
      if (request.method === "DELETE") {
        const { path } = await request.json();
        const safe = safePath(path);
        if (!canAccess(safe, user)) return json({ error: "Delete rejected." }, 403, origin);
        await env.MEDIA_BUCKET.delete(safe);
        return json({ deleted: true }, 200, origin);
      }
      if (request.method === "GET") {
        const path = safePath(url.searchParams.get("path"));
        if (!path.startsWith("user-uploads/") || !canAccess(path, user))
          return json({ error: "Media not found." }, 404, origin);
        const object = await env.MEDIA_BUCKET.get(path);
        if (!object) return json({ error: "Media not found." }, 404, origin);
        return new Response(object.body, {
          headers: {
            ...CORS_HEADERS,
            "Access-Control-Allow-Origin": origin,
            "Cache-Control": "private, max-age=300",
            "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
          },
        });
      }
      return json({ error: "Method not allowed." }, 405, origin);
    } catch (error) {
      return json(
        { error: error instanceof Error ? error.message : "Request rejected." },
        401,
        origin,
      );
    }
  },
};
