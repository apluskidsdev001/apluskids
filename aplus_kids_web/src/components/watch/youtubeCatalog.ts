export type CatalogCategory = { id: string; name: string };
export type CatalogVideo = {
  id: string;
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  channelId: string;
  channelName: string;
  channelThumbnailUrl: string;
  publishedAt?: string | null;
  durationSeconds: number;
  youtubeViews?: number | null;
  siteViews?: number | null;
  embeddable: boolean;
  madeForKids?: boolean | null;
  captionsAvailable?: boolean | null;
  availability: string;
  type: "Program" | "Trailer" | "Short";
  programmeId?: string | null;
  programmeName?: string | null;
  featured: boolean;
  featuredOrder: number;
  published: boolean;
  hidden: boolean;
  categories: CatalogCategory[];
  metadataCheckedAt?: string | null;
  customTitle?: string | null;
  customDescription?: string | null;
  siteLikes?: number;
  siteComments?: number;
};
export type CatalogPage<T> = {
  items: T[];
  total: number;
  page: number;
  size: number;
  totalPages: number;
  catalogConfigured: boolean;
  suggestions?: T[];
  suggestionReason?: string;
};
export type CatalogPlaylist = {
  id: string;
  channelId: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  videoCount: number;
};
export type CatalogPlaylistDetail = {
  playlist: CatalogPlaylist;
  items: CatalogVideo[];
  total: number;
  page: number;
  size: number;
  totalPages: number;
};
export type CatalogShortsPage = {
  items: CatalogVideo[];
  nextCursor: string | null;
  hasMore: boolean;
  total: number;
};
export type CatalogOptions = {
  categories: CatalogCategory[];
  channels: CatalogCategory[];
  playlists: CatalogPlaylist[];
};
export type WatchEngagement = {
  likeCount: number;
  commentCount: number;
  viewerLiked: boolean;
  viewerSaved: boolean;
};
export type WatchComment = {
  id: string;
  videoId: string;
  parentId: string | null;
  authorName: string;
  authorInitials: string;
  authorBadge: string | null;
  body: string;
  likeCount: number;
  replyCount: number;
  pinned: boolean;
  edited: boolean;
  isOwner: boolean;
  likedByViewer: boolean;
  createdAt: string;
};
export type WatchCommentPage = {
  items: WatchComment[];
  nextCursor: string | null;
  hasMore: boolean;
  totalCount: number;
};
export function durationLabel(seconds: number) {
  if (!seconds) return "";
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h ? h + ":" + String(m).padStart(2, "0") : m}:${String(s % 60).padStart(2, "0")}`;
}
export const playbackPath = (id: string, listId?: string) => {
  const base = `/watch/${encodeURIComponent(id)}/`;
  return listId ? `${base}?list=${encodeURIComponent(listId)}` : base;
};
