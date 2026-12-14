import { sitePath } from "@/utils/sitePath";

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID_RE = /^\d{4,15}$/;
const DRIVE_ID_RE = /^[A-Za-z0-9_-]{10,100}$/;

function isSafeRelativePath(value: string): boolean {
  return (
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.startsWith("/\\") &&
    !value.includes("\\") &&
    !CONTROL_CHARS.test(value)
  );
}

export function safeHref(
  raw: string | undefined | null,
  fallback = "#",
  options: { allowContact?: boolean } = {},
): string {
  const value = (raw ?? "").trim();
  if (!value || CONTROL_CHARS.test(value)) return fallback;
  if (value.startsWith("#")) return value;
  if (isSafeRelativePath(value)) return sitePath(value);

  try {
    const parsed = new URL(value);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol === "http:" || protocol === "https:") return parsed.toString();
    if (options.allowContact && (protocol === "mailto:" || protocol === "tel:")) return value;
  } catch {
    return fallback;
  }
  return fallback;
}

export function safeReturnPath(
  raw: string | undefined | null,
  fallback = sitePath("/profile/"),
): string {
  const value = (raw ?? "").trim();
  if (!value || !isSafeRelativePath(value)) return fallback;
  try {
    const parsed = new URL(value, "https://apluskids.local");
    if (parsed.origin !== "https://apluskids.local") return fallback;
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function safeMediaUrl(
  raw: string | undefined | null,
  options: { allowBlob?: boolean } = {},
): string {
  const value = (raw ?? "").trim();
  if (!value || CONTROL_CHARS.test(value)) return "";
  if (isSafeRelativePath(value)) return sitePath(value);
  if (options.allowBlob && value.startsWith("blob:")) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.toString();
  } catch {
    return "";
  }
  return "";
}

export function extractSafeYouTubeId(raw: string | undefined | null): string | null {
  const value = (raw ?? "").trim();
  if (!value || CONTROL_CHARS.test(value)) return null;
  if (YOUTUBE_ID_RE.test(value)) return value;

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase();
    const parts = parsed.pathname.split("/").filter(Boolean);

    if (host === "youtu.be" && parts[0] && YOUTUBE_ID_RE.test(parts[0])) {
      return parts[0];
    }
    if (
      host === "youtube.com" ||
      host === "www.youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtube-nocookie.com" ||
      host === "www.youtube-nocookie.com"
    ) {
      const watchId = parsed.searchParams.get("v");
      if (watchId && YOUTUBE_ID_RE.test(watchId)) return watchId;
      if (
        (parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live" || parts[0] === "v") &&
        parts[1] &&
        YOUTUBE_ID_RE.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function youtubeWatchUrl(videoId: string): string {
  const id = extractSafeYouTubeId(videoId);
  return id ? `https://www.youtube.com/watch?v=${encodeURIComponent(id)}` : "https://www.youtube.com/";
}

export function safeEmbedVideoUrl(raw: string | undefined | null): string | null {
  const value = (raw ?? "").trim();
  if (!value || CONTROL_CHARS.test(value)) return null;

  const ytId = extractSafeYouTubeId(value);
  if (ytId) {
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?rel=0&modestbranding=1`;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase();
    const parts = parsed.pathname.split("/").filter(Boolean);

    if (host === "vimeo.com" || host === "www.vimeo.com") {
      const candidate = parts[parts.length - 1];
      if (candidate && VIMEO_ID_RE.test(candidate)) {
        return `https://player.vimeo.com/video/${candidate}`;
      }
    }
    if (host === "player.vimeo.com" && parts[0] === "video" && parts[1] && VIMEO_ID_RE.test(parts[1])) {
      return `https://player.vimeo.com/video/${parts[1]}`;
    }
    if (host === "drive.google.com") {
      if (parts[0] === "file" && parts[1] === "d" && parts[2] && DRIVE_ID_RE.test(parts[2])) {
        return `https://drive.google.com/file/d/${parts[2]}/preview`;
      }
      const id = parsed.searchParams.get("id");
      if (id && DRIVE_ID_RE.test(id)) {
        return `https://drive.google.com/file/d/${id}/preview`;
      }
    }
  } catch {
    return null;
  }
  return null;
}
