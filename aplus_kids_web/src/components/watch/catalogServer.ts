import "server-only";
import { cache } from "react";
import type { CatalogPage, CatalogVideo } from "./youtubeCatalog";
import { fetchPublishedContent } from "@/components/admin/publishedContent";
import { youtubeId } from "./watchModel";
import type { AdminVideo } from "@/components/admin/adminData";
const base = () => (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8081").replace(/\/$/, "");
export async function fetchCatalog(query = "size=20"): Promise<CatalogPage<CatalogVideo> | null> {
  try { const r = await fetch(`${base()}/api/v1/youtube/videos?${query}`, { next: { revalidate: 15 }, signal: AbortSignal.timeout(6000) }); return r.ok ? await r.json() : null; } catch { return null; }
}
export const fetchCatalogVideo = cache(async (id: string): Promise<CatalogVideo | null> => {
  if (!/^[\w-]{11}$/.test(id)) return null;
  try {
    const r = await fetch(`${base()}/api/v1/youtube/videos/${id}`, { next: { revalidate: 15 }, signal: AbortSignal.timeout(6000) });
    if (r.ok) return await r.json();
    // An imported hidden video must never be re-published from legacy CMS content.
    const catalog = await fetchCatalog(); if (!catalog || catalog.catalogConfigured) return null;
    const raw = await fetchPublishedContent(base(), "aplus-published-watch-videos");
    const video = (JSON.parse(raw) as AdminVideo[]).find(v => v.active && youtubeId(v.youtubeUrl) === id);
    if (!video) return null;
    return { id, title: video.title, description: video.description || "", videoUrl: `https://www.youtube.com/watch?v=${id}`, thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, channelId: "", channelName: "A Plus TV", channelThumbnailUrl: "", publishedAt: video.publishedAt || null, durationSeconds: 0, youtubeViews: null, siteViews: null, embeddable: true, madeForKids: null, captionsAvailable: null, availability: "PUBLIC", type: video.type, programmeId: "", programmeName: video.programme || "", featured: false, featuredOrder: 0, published: true, hidden: false, categories: [], metadataCheckedAt: "" };
  } catch { return null; }
});
