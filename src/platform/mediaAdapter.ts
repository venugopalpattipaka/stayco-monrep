import { Browser } from "@capacitor/browser";
import { Camera, MediaTypeSelection } from "@capacitor/camera";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { isNativePlatform } from "./runtime";

/**
 * Shares a link or text via native iOS/Android share sheet on mobile,
 * or navigator.share / clipboard copy on web browsers.
 * Returns "shared" | "copied" | "aborted".
 */
export async function shareLinkOrCopy(options: {
  title: string;
  text?: string;
  url: string;
}): Promise<"shared" | "copied" | "aborted"> {
  if (isNativePlatform()) {
    try {
      await Share.share({
        title: options.title,
        text: options.text,
        url: options.url,
        dialogTitle: options.title,
      });
      return "shared";
    } catch (error) {
      const msg = error instanceof Error ? error.message.toLowerCase() : "";
      if (msg.includes("cancel") || msg.includes("abort")) {
        return "aborted";
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(options.url);
        return "copied";
      }
      throw error;
    }
  }

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title: options.title, text: options.text, url: options.url });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return "aborted";
      }
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard) {
    await navigator.clipboard.writeText(options.url);
    return "copied";
  }

  throw new Error("Sharing is unavailable in this environment.");
}

/**
 * Saves or shares text-based exports (CSV reports, iCal .ics files).
 * On browsers, triggers standard Blob download.
 * On Capacitor native, writes to temporary Cache storage and opens the OS Share sheet.
 */
export async function exportTextFile(options: {
  fileName: string;
  content: string;
  mimeType: string;
  title?: string;
}): Promise<void> {
  if (isNativePlatform()) {
    const safeName = options.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const result = await Filesystem.writeFile({
      path: safeName,
      data: options.content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    await Share.share({
      title: options.title ?? safeName,
      files: [result.uri],
      dialogTitle: options.title ?? "Export file",
    });
    return;
  }

  const blob = new Blob([options.content], { type: options.mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", options.fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Triggers browser print dialog on web, or opens native Share summary on mobile
 * where WebView window.print() is unsupported.
 */
export async function printOrShareSummary(options: {
  title: string;
  text: string;
  url?: string;
}): Promise<"printed" | "shared"> {
  if (isNativePlatform()) {
    await Share.share({
      title: options.title,
      text: options.text,
      url: options.url,
      dialogTitle: options.title,
    });
    return "shared";
  }

  if (typeof window !== "undefined" && typeof window.print === "function") {
    window.print();
  }
  return "printed";
}

/**
 * Opens external URLs using Chrome Custom Tabs / SFSafariViewController on native,
 * preserving the main Capacitor WebView state.
 */
export async function openExternalUrl(url: string): Promise<void> {
  if (isNativePlatform()) {
    await Browser.open({ url });
    return;
  }
  if (typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

async function webPathToFile(
  webPath: string,
  fileName: string,
  fallbackMime = "image/jpeg",
): Promise<File> {
  const response = await fetch(webPath);
  const blob = await response.blob();
  const type = blob.type || fallbackMime;
  return new File([blob], fileName, { type, lastModified: Date.now() });
}

/**
 * Captures or selects property photos via native Camera / Photo Library on Android & iOS.
 * Returns standard Web File instances compatible with imageUploadService.ts.
 */
export async function pickNativePhotos(source: "camera" | "gallery", limit = 10): Promise<File[]> {
  if (!isNativePlatform()) return [];

  const permStatus = await Camera.checkPermissions();
  const needed = source === "camera" ? ["camera" as const] : ["photos" as const];
  const needsPrompt =
    (source === "camera" && permStatus.camera !== "granted") ||
    (source === "gallery" && permStatus.photos !== "granted" && permStatus.photos !== "limited");

  if (needsPrompt) {
    const requested = await Camera.requestPermissions({ permissions: needed });
    const ok =
      source === "camera"
        ? requested.camera === "granted"
        : requested.photos === "granted" || requested.photos === "limited";
    if (!ok) {
      throw new Error(
        source === "camera"
          ? "Camera permission was denied. Enable it in device settings."
          : "Photo library permission was denied. Enable it in device settings.",
      );
    }
  }

  if (source === "camera") {
    const media = await Camera.takePhoto({
      quality: 90,
      correctOrientation: true,
      targetWidth: 1920,
      targetHeight: 1080,
      saveToGallery: false,
    });
    if (!media.webPath) return [];
    return [await webPathToFile(media.webPath, `stayco-camera-${Date.now()}.jpg`)];
  }

  const gallery = await Camera.chooseFromGallery({
    mediaType: MediaTypeSelection.Photo,
    allowMultipleSelection: limit > 1,
    limit: Math.max(1, limit),
    quality: 90,
    correctOrientation: true,
    targetWidth: 1920,
    targetHeight: 1080,
  });

  const files: File[] = [];
  for (let i = 0; i < gallery.results.length; i += 1) {
    const item = gallery.results[i];
    if (item.webPath) {
      files.push(await webPathToFile(item.webPath, `stayco-photo-${Date.now()}-${i + 1}.jpg`));
    }
  }
  return files;
}
