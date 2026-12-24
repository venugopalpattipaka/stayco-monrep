import { firebaseAuth, firebaseStorage } from "@/lib/firebase";
import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from "firebase/storage";
import type { OwnerPropertyImage } from "@/types/firestore";

const maximumBytes = 10 * 1024 * 1024;
const immutableImageCacheControl = "public, max-age=31536000, immutable";
const mediaUploadUrl = String(import.meta.env.VITE_MEDIA_UPLOAD_URL ?? "").replace(/\/$/, "");
const mediaBaseUrl = String(import.meta.env.VITE_MEDIA_BASE_URL ?? "").replace(/\/$/, "");

type MediaUploadResponse = {
  uploadUrl: string;
  path: string;
  url?: string;
  headers?: Record<string, string>;
};

function safeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "-");
}

async function mediaToken() {
  const token = await firebaseAuth?.currentUser?.getIdToken(true);
  if (!token) throw new Error("Sign in again before uploading media.");
  return token;
}

async function requestMediaUpload(
  suggestedPath: string,
  file: File,
  visibility: "public" | "private",
) {
  const response = await fetch(mediaUploadUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${await mediaToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      suggestedPath,
      fileName: file.name,
      contentType: file.type,
      size: file.size,
      visibility,
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      detail || `The media upload service could not authorize this file (HTTP ${response.status}).`,
    );
  }
  const result = (await response.json()) as Partial<MediaUploadResponse>;
  if (!result.uploadUrl || !result.path)
    throw new Error("The media upload service returned an invalid response.");
  return result as MediaUploadResponse;
}

function uploadWithProgress(
  uploadUrl: string,
  file: File,
  headers: Record<string, string> | undefined,
  onProgress: (value: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", uploadUrl);
    Object.entries(headers ?? {}).forEach(([key, value]) => request.setRequestHeader(key, value));
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new Error("Media upload failed."));
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new Error(`Cloudflare R2 upload failed with status ${request.status}.`));
    request.send(file);
  });
}

async function uploadToMediaGateway(
  path: string,
  file: File,
  visibility: "public" | "private",
  onProgress: (value: number) => void,
): Promise<OwnerPropertyImage> {
  const result = await requestMediaUpload(path, file, visibility);
  await uploadWithProgress(result.uploadUrl, file, result.headers, onProgress);
  return {
    id: path.split("/").at(-1)?.split("-")[0] ?? crypto.randomUUID(),
    path: result.path,
    url: result.url ?? `${mediaBaseUrl}/${result.path}`,
    name: file.name,
    isCover: false,
  };
}
export function validatePropertyImage(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type.toLowerCase()))
    return "Choose a JPG, PNG or WebP image.";
  if (file.size > maximumBytes) return "Images must be smaller than 10 MB.";
  return null;
}

/**
 * Automatically compress photos client-side to optimized WebP format before uploading.
 * Resizes photos exceeding 1440x1080 and reduces bandwidth & storage by 70-85%.
 */
export async function compressImageClientSide(
  file: File,
  maxWidth = 1440,
  maxHeight = 1080,
  quality = 0.8,
): Promise<File> {
  if (typeof window === "undefined" || typeof document === "undefined") return file;
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") return file;
  if (file.type === "image/webp" && file.size < 600 * 1024) return file;

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width <= 0 || height <= 0) {
        resolve(file);
        return;
      }
      if (width > maxWidth || height > maxHeight) {
        if (width / height > maxWidth / maxHeight) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        } else {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
          } else {
            const baseName = file.name.replace(/\.[^.]+$/, "");
            const webpFile = new File([blob], `${baseName}.webp`, {
              type: "image/webp",
              lastModified: Date.now(),
            });
            resolve(webpFile);
          }
        },
        "image/webp",
        quality,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export async function uploadPublicPropertyImage(
  path: string,
  file: File,
  onProgress: (value: number) => void,
): Promise<OwnerPropertyImage> {
  const validation = validatePropertyImage(file);
  if (validation) throw new Error(validation);
  const targetFile = await compressImageClientSide(file);
  if (mediaUploadUrl) return uploadToMediaGateway(path, targetFile, "public", onProgress);
  if (!firebaseStorage) throw new Error("Firebase Storage is not configured.");
  const storageRef = ref(firebaseStorage, path);
  const task = uploadBytesResumable(storageRef, targetFile, {
    contentType: targetFile.type,
    cacheControl: immutableImageCacheControl,
  });
  return new Promise<OwnerPropertyImage>((resolve, reject) =>
    task.on(
      "state_changed",
      (snapshot) => onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)),
      reject,
      async () =>
        resolve({
          id: path.split("/").at(-1)?.split("-")[0] ?? crypto.randomUUID(),
          path,
          url: await getDownloadURL(task.snapshot.ref),
          name: targetFile.name,
          isCover: false,
        }),
    ),
  );
}

export async function uploadPendingPropertyImage(
  ownerId: string,
  propertyId: string,
  file: File,
  onProgress: (value: number) => void,
): Promise<OwnerPropertyImage> {
  const validation = validatePropertyImage(file);
  if (validation) return Promise.reject(new Error(validation));
  if (!firebaseStorage) return Promise.reject(new Error("Firebase Storage is not configured."));
  const targetFile = await compressImageClientSide(file);
  const id = crypto.randomUUID();
  const path = `user-uploads/${ownerId}/property-${propertyId}-${id}-${safeFileName(targetFile.name)}`;
  const storageRef = ref(firebaseStorage, path);
  const task = uploadBytesResumable(storageRef, targetFile, {
    contentType: targetFile.type,
    cacheControl: immutableImageCacheControl,
  });
  return new Promise<OwnerPropertyImage>((resolve, reject) =>
    task.on(
      "state_changed",
      (snapshot) => onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)),
      reject,
      async () =>
        resolve({
          id,
          path,
          url: await getDownloadURL(task.snapshot.ref),
          name: targetFile.name,
          isCover: false,
        }),
    ),
  );
}

export function uploadPropertyImage(
  ownerId: string,
  propertyId: string,
  file: File,
  onProgress: (value: number) => void,
): Promise<OwnerPropertyImage> {
  const id = crypto.randomUUID();
  const path = `property-images/${ownerId}/${propertyId}/${id}-${safeFileName(file.name)}`;
  return uploadPublicPropertyImage(path, file, onProgress);
}

export async function uploadOwnerApplicationImage(
  userId: string,
  applicationId: string,
  file: File,
  onProgress: (value: number) => void,
): Promise<OwnerPropertyImage> {
  if (!firebaseStorage) throw new Error("Firebase Storage is not configured.");
  const validation = validatePropertyImage(file);
  if (validation) throw new Error(validation);
  const targetFile = await compressImageClientSide(file);
  const id = crypto.randomUUID();
  const path = `user-uploads/${userId}/owner-application-${applicationId}-${id}-${safeFileName(targetFile.name)}`;
  const task = uploadBytesResumable(ref(firebaseStorage, path), targetFile, {
    contentType: targetFile.type,
    cacheControl: immutableImageCacheControl,
  });
  return new Promise<OwnerPropertyImage>((resolve, reject) =>
    task.on(
      "state_changed",
      (snapshot) => onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)),
      reject,
      async () =>
        resolve({
          id,
          path,
          url: await getDownloadURL(task.snapshot.ref),
          name: targetFile.name,
          isCover: false,
        }),
    ),
  );
}

export async function deletePropertyImage(path: string) {
  if (mediaUploadUrl && path.startsWith("property-images/")) {
    const response = await fetch(mediaUploadUrl, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${await mediaToken()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ path }),
    });
    if (!response.ok) throw new Error("The media service could not delete this file.");
    return;
  }
  if (!firebaseStorage) throw new Error("Firebase Storage is not configured.");
  await deleteObject(ref(firebaseStorage, path));
}
