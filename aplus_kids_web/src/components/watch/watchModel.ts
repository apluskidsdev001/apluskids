import type { AdminCategory, AdminVideo, ScheduleDayName, ScheduleEntry, WeeklySchedule } from "@/components/admin/adminData";

export const watchTabs = ["Discover", "Programmes", "Learning", "Entertainment", "Shorts", "Trailers"] as const;
export type WatchTab = (typeof watchTabs)[number];
export type WatchSort = "latest" | "oldest" | "views" | "featured" | "popular" | "title";
export type WatchLayout = {
  showFeatured: boolean;
  showPopular: boolean;
  showToday: boolean;
  showViews: boolean;
  featuredLabel: string;
  popularTitle: string;
  allVideosTitle: string;
  channelLabel: string;
  defaultSort: WatchSort;
  featuredVideoIds: string[];
  popularVideoIds: string[];
  learningCategoryIds: string[];
  entertainmentCategoryIds: string[];
};
export type WatchCopy = {
  pageTitle: string; pageDescription: string; programsTitle: string;
  trailersTitle: string; categoriesTitle: string; layout?: Partial<WatchLayout>;
};
export const defaultWatchCopy: WatchCopy = {
  pageTitle: "Explore A Plus TV",
  pageDescription: "Stories, learning and little moments of joy for the whole family.",
  programsTitle: "Programmes", trailersTitle: "Trailers", categoriesTitle: "Categories",
};
export const defaultWatchLayout: WatchLayout = {
  showFeatured: true, showPopular: true, showToday: true, showViews: true,
  featuredLabel: "Featured programme", popularTitle: "Popular on A Plus", allVideosTitle: "All Videos",
  channelLabel: "Dialog TV · Channel 48", defaultSort: "latest",
  featuredVideoIds: [], popularVideoIds: [], learningCategoryIds: [], entertainmentCategoryIds: [],
};

export function normalizeWatchLayout(value?: Partial<WatchLayout> | null): WatchLayout {
  const next = { ...defaultWatchLayout };
  if (!value || typeof value !== "object") return next;
  for (const key of ["showFeatured", "showPopular", "showToday", "showViews"] as const) {
    if (typeof value[key] === "boolean") next[key] = value[key];
  }
  for (const key of ["featuredLabel", "popularTitle", "allVideosTitle", "channelLabel"] as const) {
    if (typeof value[key] === "string") next[key] = value[key].slice(0, 180);
  }
  for (const key of ["featuredVideoIds", "popularVideoIds", "learningCategoryIds", "entertainmentCategoryIds"] as const) {
    if (Array.isArray(value[key])) next[key] = [...new Set(value[key].filter(id => typeof id === "string"))].slice(0, 100);
  }
  if (["latest", "oldest", "views", "featured", "popular", "title"].includes(value.defaultSort ?? "")) next.defaultSort = value.defaultSort!;
  return next;
}

/** Accept only actual YouTube hosts and an exact video ID, never arbitrary URLs. */
export function youtubeId(input: string): string {
  try {
    const text = input.trim();
    const url = new URL(/^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\//i.test(text) ? `https://${text}` : text);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || (url.port && !["80", "443"].includes(url.port))) return "";
    const host = url.hostname.toLowerCase();
    const parts = url.pathname.split("/").filter(Boolean);
    let id = "";
    if (["youtu.be", "www.youtu.be"].includes(host) && parts.length === 1) id = parts[0];
    else if (["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "www.youtube-nocookie.com", "youtube-nocookie.com"].includes(host)) {
      if ((url.pathname === "/watch" || url.pathname === "/") && !host.includes("nocookie")) id = url.searchParams.get("v") ?? "";
      else if (parts.length === 2 && ["shorts", "embed", "live"].includes(parts[0])) id = parts[1];
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : "";
  } catch { return ""; }
}
export const youtubeWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const youtubeThumbnail = (id: string, large = false) => `https://i.ytimg.com/vi/${id}/${large ? "maxresdefault" : "hqdefault"}.jpg`;
export const isValidDuration = (value: string) => !value || /^(?:\d{1,3}:[0-5]\d|\d{1,2}:[0-5]\d:[0-5]\d)$/.test(value);

export function visibleYouTubeVideos(videos: AdminVideo[]): AdminVideo[] {
  return videos.filter(video => video.active && Boolean(youtubeId(video.youtubeUrl)));
}
export function selectVideos(videos: AdminVideo[], ids: string[], fallback = 4): AdminVideo[] {
  if (ids.length) return ids.flatMap(id => videos.find(video => video.id === id) ?? []).slice(0, fallback);
  return videos.filter(video => video.type === "Program").concat(videos.filter(video => video.type !== "Program")).slice(0, fallback);
}
export function filterVideos(videos: AdminVideo[], tab: WatchTab, query: string, category: string, categories: AdminCategory[], layout: WatchLayout) {
  const text = query.trim().toLocaleLowerCase();
  const mapped = tab === "Learning" ? layout.learningCategoryIds : layout.entertainmentCategoryIds;
  const names = categories.filter(item => mapped.includes(item.id)).map(item => item.name);
  return videos.filter(video => {
    if (category !== "All" && video.category !== category) return false;
    if (text && ![video.title, video.programme, video.category, video.description].filter(Boolean).join(" ").toLocaleLowerCase().includes(text)) return false;
    if (tab === "Programmes" && video.type !== "Program") return false;
    if (tab === "Shorts" && video.type !== "Short") return false;
    if (tab === "Trailers" && video.type !== "Trailer") return false;
    if (["Learning", "Entertainment"].includes(tab)) {
      const match = names.length ? names.includes(video.category) : tab === "Learning"
        ? /educat|learn|study|school/i.test(video.category)
        : /entertain|stor|song|music|rhym|fun|creativ/i.test(video.category);
      if (!match) return false;
    }
    return true;
  });
}
export function sortVideos(videos: AdminVideo[], sort: WatchSort, counts: Record<string, number>) {
  return videos.map((video, index) => ({ video, index })).sort((a, b) => {
    if (sort === "title") return a.video.title.localeCompare(b.video.title) || a.index - b.index;
    if (sort === "popular") return (counts[youtubeId(b.video.youtubeUrl)] ?? 0) - (counts[youtubeId(a.video.youtubeUrl)] ?? 0) || a.index - b.index;
    const difference = (Date.parse(b.video.publishedAt ?? "") || 0) - (Date.parse(a.video.publishedAt ?? "") || 0);
    return (sort === "oldest" ? -difference : difference) || a.index - b.index;
  }).map(item => item.video);
}
export function relativeDate(value: string | undefined, now: Date): string {
  if (!value) return "";
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "";
  const days = Math.floor((now.getTime() - timestamp) / 86_400_000);
  if (days < 0) return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "Asia/Colombo" }).format(new Date(timestamp));
  if (days === 0) return "Today";
  if (days === 1) return "1 day ago";
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)} ${days < 14 ? "week" : "weeks"} ago`;
  return `${Math.floor(days / 30)} ${days < 60 ? "month" : "months"} ago`;
}
export function formatViews(count: number) {
  return new Intl.NumberFormat("en", { notation: count >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(count);
}
export function timeMinutes(value: string): number {
  const match = value.trim().match(/^(\d{1,2})[.:]([0-5]\d)$/);
  return match && Number(match[1]) < 24 ? Number(match[1]) * 60 + Number(match[2]) : Number.POSITIVE_INFINITY;
}
export function todaySchedule(schedule: WeeklySchedule, now: Date) {
  const day = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Colombo", weekday: "long" }).format(now) as ScheduleDayName;
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Colombo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  const minute = timeMinutes(clock);
  const rows = [...(schedule[day] ?? [])].filter(row => Number.isFinite(timeMinutes(row.time))).sort((a, b) => timeMinutes(a.time) - timeMinutes(b.time));
  const current = rows.filter(row => timeMinutes(row.time) <= minute).at(-1);
  const next = rows.find(row => timeMinutes(row.time) > minute);
  return { day, current, next };
}
export function scheduleVideo(entry: ScheduleEntry | undefined, videos: AdminVideo[]) {
  if (!entry) return undefined;
  const id = youtubeId(entry.youtubeUrl ?? "");
  return videos.find(video => id ? youtubeId(video.youtubeUrl) === id : (video.programme || video.title).trim().toLocaleLowerCase() === entry.title.trim().toLocaleLowerCase());
}

/** One start per play; pause/buffering/resume continue the same play. Ended -> playing is a replay. */
export function playbackStartTracker(onStart: () => void) {
  let counted = false;
  return (state: number) => {
    if (state === 0) counted = false;
    if (state === 1 && !counted) { counted = true; onStart(); }
  };
}
