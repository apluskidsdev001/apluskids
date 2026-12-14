import { extractSafeYouTubeId } from "@/utils/safeUrl";

export function getYouTubeId(url: string) {
  return extractSafeYouTubeId(url) ?? "";
}

export function getYouTubeThumbnail(url: string) {
  const videoId = getYouTubeId(url);
  return videoId ? `https://img.youtube.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg` : "";
}

export function getYouTubeEmbedUrl(url: string) {
  const videoId = getYouTubeId(url);
  return videoId ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0` : "";
}
