"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  apiFetch,
  getStoredCurrentUser,
  optionalAuthFetch,
  resolveApiBaseUrl,
  type AuthenticatedUser,
} from "@/utils/auth";
import { youtubeWatchUrl } from "@/utils/safeUrl";
import type {
  CatalogVideo,
  CatalogPage,
  CatalogPlaylistDetail,
  WatchEngagement,
} from "./youtubeCatalog";
import { durationLabel, playbackPath } from "./youtubeCatalog";
import { formatViews } from "./watchModel";
import YouTubeThumbnail from "./YouTubeThumbnail";
import { useWatchViews } from "./useWatchViews";
import { useWatchTheme, WatchThemeToggle } from "./WatchTheme";
import WatchComments from "./WatchComments";
import { WatchAuthModal, WatchEmailVerifyModal } from "./WatchAuthModal";
import {
  BookmarkIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  PlayIcon,
  ShareIcon,
  TheaterIcon,
  ThumbUpIcon,
  UserIcon,
} from "./WatchIcons";
import styles from "./Watch.module.css";

const Player = dynamic(() => import("./YouTubePlayer"), {
  ssr: false,
  loading: () => (
    <p className={styles.playerLoading} role="status">
      Opening video...
    </p>
  ),
});

const AUTO_SKIP_STORAGE_KEY = "aplus-watch-auto-skipped";
const MAX_CONSECUTIVE_SKIPS = 4;

function readSkippedIds(): string[] {
  try {
    const raw = window.sessionStorage.getItem(AUTO_SKIP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeSkippedIds(ids: string[]) {
  try {
    if (ids.length === 0) window.sessionStorage.removeItem(AUTO_SKIP_STORAGE_KEY);
    else window.sessionStorage.setItem(AUTO_SKIP_STORAGE_KEY, JSON.stringify(ids.slice(-8)));
  } catch {
    // ignore storage failures
  }
}

export default function PlaybackPage({ video }: { video: CatalogVideo }) {
  const router = useRouter();
  const { theme, toggleTheme } = useWatchTheme();
  const [play, setPlay] = useState(false);
  const [playerError, setPlayerError] = useState(false);
  const [autoSkipCancelled, setAutoSkipCancelled] = useState(false);
  const [theater, setTheater] = useState(false);
  const [related, setRelated] = useState<CatalogVideo[]>([]);
  const [playlistDetail, setPlaylistDetail] = useState<CatalogPlaylistDetail | null>(null);
  const [playlistId, setPlaylistId] = useState("");
  const [message, setMessage] = useState("");
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [engagement, setEngagement] = useState<WatchEngagement>({
    likeCount: video.siteLikes ?? 0,
    commentCount: video.siteComments ?? 0,
    viewerLiked: false,
    viewerSaved: false,
  });
  const [authModal, setAuthModal] = useState<{ open: boolean; reason: string; after?: () => void }>({
    open: false,
    reason: "",
  });
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const upNextRef = useRef<HTMLDivElement>(null);

  const { counts, recordStart } = useWatchViews(video.madeForKids === false ? [video.id] : []);

  useEffect(() => {
    const syncUser = () => {
      setUser(typeof getStoredCurrentUser === "function" ? getStoredCurrentUser() : null);
    };
    const timer = window.setTimeout(() => {
      syncUser();
      const params = new URLSearchParams(window.location.search);
      const list = params.get("list") || "";
      setPlaylistId(list);
      if (window.location.hash === "#video-description") {
        const details = document.getElementById("video-description") as HTMLDetailsElement | null;
        if (details) details.open = true;
      }
    }, 0);
    window.addEventListener("aplus-auth-changed", syncUser);
    window.addEventListener("aplus:user-updated", syncUser);
    window.addEventListener("aplus-auth-cleared", syncUser);
    window.addEventListener("storage", syncUser);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("aplus-auth-changed", syncUser);
      window.removeEventListener("aplus:user-updated", syncUser);
      window.removeEventListener("aplus-auth-cleared", syncUser);
      window.removeEventListener("storage", syncUser);
    };
  }, []);

  // Load Up Next videos (prefer same category if available, keep Shorts separated from regular videos)
  useEffect(() => {
    const controller = new AbortController();
    const firstCat = video.categories?.[0]?.id || "";
    const params = new URLSearchParams({
      size: "14",
      channel: video.channelId,
      type: video.type === "Short" ? "Short" : "Regular",
      ...(firstCat ? { category: firstCat } : {}),
    });
    void fetch(`${resolveApiBaseUrl()}/api/v1/youtube/videos?${params}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setRelated((d as CatalogPage<CatalogVideo>).items.filter((v) => v.id !== video.id));
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [video.id, video.channelId, video.categories, video.type]);

  // Load Playlist Queue if ?list=<playlistId>
  useEffect(() => {
    if (!playlistId) {
      const t = window.setTimeout(() => setPlaylistDetail(null), 0);
      return () => window.clearTimeout(t);
    }
    const controller = new AbortController();
    void fetch(
      `${resolveApiBaseUrl()}/api/v1/youtube/playlists/${encodeURIComponent(playlistId)}?size=50`,
      { signal: controller.signal },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && !controller.signal.aborted) setPlaylistDetail(d as CatalogPlaylistDetail);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [playlistId]);

  // Load live engagement state (like count, viewer liked/saved)
  useEffect(() => {
    const controller = new AbortController();
    void optionalAuthFetch(
      `/api/v1/watch/videos/${encodeURIComponent(video.id)}/engagement`,
      { signal: controller.signal },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && !controller.signal.aborted) setEngagement(d as WatchEngagement);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [video.id, user?.publicId]);

  function openAuthPrompt(reason: string, after?: () => void) {
    setAuthModal({ open: true, reason, after });
  }

  async function toggleLike() {
    if (!user) {
      openAuthPrompt(
        "Sign in or join quickly with your mobile number to like videos.",
        () => void toggleLikeAfterAuth(),
      );
      return;
    }
    await toggleLikeAfterAuth();
  }

  async function toggleLikeAfterAuth() {
    try {
      const res = await apiFetch(`/api/v1/watch/videos/${encodeURIComponent(video.id)}/like`, {
        method: "POST",
      });
      if (res.ok) {
        const result = (await res.json()) as { active: boolean; count: number };
        setEngagement((prev) => ({ ...prev, viewerLiked: result.active, likeCount: result.count }));
      }
    } catch {
      // ignore
    }
  }

  async function toggleSave() {
    if (!user) {
      openAuthPrompt(
        "Sign in or join quickly with your mobile number to save videos to Watch Later.",
        () => void toggleSaveAfterAuth(),
      );
      return;
    }
    await toggleSaveAfterAuth();
  }

  async function toggleSaveAfterAuth() {
    try {
      const res = await apiFetch(`/api/v1/watch/videos/${encodeURIComponent(video.id)}/save`, {
        method: "POST",
      });
      if (res.ok) {
        const result = (await res.json()) as { active: boolean };
        setEngagement((prev) => ({ ...prev, viewerSaved: result.active }));
        setMessage(result.active ? "Saved to Watch Later." : "Removed from Watch Later.");
        window.setTimeout(() => setMessage(""), 3000);
      }
    } catch {
      // ignore
    }
  }

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: video.title, url: window.location.href });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        setMessage("Link copied.");
        window.setTimeout(() => setMessage(""), 3000);
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setMessage("Copy the page address to share this video.");
      }
    }
  }

  const siteViews = counts[video.id] ?? video.siteViews;
  const currentPlIndex = playlistDetail
    ? playlistDetail.items.findIndex((item) => item.id === video.id)
    : -1;
  const nextInPlaylist =
    playlistDetail && currentPlIndex >= 0 && currentPlIndex + 1 < playlistDetail.items.length
      ? playlistDetail.items[currentPlIndex + 1]
      : null;
  const prevInPlaylist =
    playlistDetail && currentPlIndex > 0 ? playlistDetail.items[currentPlIndex - 1] : null;

  const isUnavailable = !video.embeddable || playerError;
  const nextAutoCandidate = (() => {
    if (playlistDetail && currentPlIndex >= 0) {
      const ahead = playlistDetail.items
        .slice(currentPlIndex + 1)
        .find((item) => item.id !== video.id && item.embeddable !== false);
      if (ahead) return { video: ahead, listId: playlistDetail.playlist.id };
    }
    const nextRelated = related.find((item) => item.id !== video.id && item.embeddable !== false);
    return nextRelated ? { video: nextRelated, listId: undefined } : null;
  })();

  // Reset consecutive skip history once a playable video loads cleanly
  useEffect(() => {
    if (!isUnavailable) {
      writeSkippedIds([]);
    }
  }, [isUnavailable, video.id]);

  // Auto-advance to the next playable video if the current video is unavailable
  useEffect(() => {
    if (!isUnavailable || autoSkipCancelled || !nextAutoCandidate) return;
    const skipped = readSkippedIds();
    if (skipped.length >= MAX_CONSECUTIVE_SKIPS || skipped.includes(nextAutoCandidate.video.id)) {
      return;
    }
    const timer = window.setTimeout(() => {
      writeSkippedIds([...skipped, video.id]);
      const navigate = router.replace ?? router.push;
      navigate(playbackPath(nextAutoCandidate.video.id, nextAutoCandidate.listId));
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [isUnavailable, autoSkipCancelled, nextAutoCandidate, router, video.id]);

  function scrollUpNext(direction: -1 | 1) {
    const strip = upNextRef.current;
    if (!strip) return;
    const step = Math.max(280, Math.round(strip.clientWidth * 0.78));
    strip.scrollBy({ left: direction * step, behavior: "smooth" });
  }

  return (
    <main className={styles.page} data-watch-theme={theme}>
      <div className={styles.shell}>
        <div className={styles.playbackTopBar}>
          <Link className={styles.textLink} href="/watch">
            ← Back to video library
          </Link>
          <div className={styles.playbackTopActions}>
            <button
              type="button"
              className={`${styles.themeToggleBtn} ${styles.playbackTheaterBtn}`}
              onClick={() => setTheater((t) => !t)}
              aria-pressed={theater}
            >
              <TheaterIcon size={16} />
              <span>{theater ? "Standard view" : "Theater mode"}</span>
            </button>
            <WatchThemeToggle
              theme={theme}
              onToggle={toggleTheme}
              className={styles.themeToggleBtn}
            />
            {user ? (
              <div className={styles.watchUserBar}>
                <Link href="/profile" className={styles.watchUserPill}>
                  <span className={styles.watchUserAvatar}>
                    {(user.accountHolderName || "AP").slice(0, 2).toUpperCase()}
                  </span>
                  <span className={styles.watchUserName}>
                    {(user.accountHolderName || "Viewer").split(" ")[0]}
                  </span>
                </Link>
                {!user.email && (
                  <button
                    type="button"
                    className={styles.addEmailChip}
                    onClick={() => setEmailModalOpen(true)}
                  >
                    + Add email
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                className={styles.watchSignInBtn}
                onClick={() =>
                  openAuthPrompt(
                    "Join quickly with your mobile number or sign in to like, save, and comment.",
                  )
                }
              >
                <UserIcon size={16} />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>

        <div
          className={
            playlistDetail && !theater
              ? styles.playbackLayout
              : theater
                ? styles.playbackLayoutTheater
                : styles.playbackLayoutCentered
          }
        >
          <article className={styles.playbackMain}>
            <div className={video.type === "Short" ? styles.shortPlaybackBox : styles.videoStageBox}>
              {video.embeddable ? (
                play ? (
                  <Player
                    videoId={video.id}
                    title={video.title}
                    fillContainer={video.type === "Short"}
                    loopShort={video.type === "Short"}
                    hideErrorFallback={Boolean(nextAutoCandidate && !autoSkipCancelled)}
                    onError={() => setPlayerError(true)}
                    onStart={
                      video.madeForKids === false
                        ? (id) => {
                            void recordStart(id);
                          }
                        : undefined
                    }
                  />
                ) : (
                  <button
                    type="button"
                    className={styles.infoPoster}
                    onClick={() => {
                      setPlayerError(false);
                      setPlay(true);
                    }}
                    aria-label={`Play ${video.title}`}
                  >
                    <YouTubeThumbnail
                      videoId={video.id}
                      title=""
                      large
                      priority
                      className={styles.thumbnailImage}
                    />
                    <span className={styles.posterPlay}>
                      <PlayIcon size={20} />
                      <span>Play video</span>
                    </span>
                  </button>
                )
              ) : (
                <div className={styles.playerLoading}>
                  <p>This video cannot be embedded on this website.</p>
                  {nextAutoCandidate && !autoSkipCancelled ? (
                    <p style={{ fontSize: 13, opacity: 0.85 }}>
                      Loading next video: {nextAutoCandidate.video.title}...
                    </p>
                  ) : null}
                  <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 12 }}>
                    <a
                      className={styles.textLink}
                      href={youtubeWatchUrl(video.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>Watch on YouTube</span>
                      <ExternalLinkIcon size={14} />
                    </a>
                    {nextAutoCandidate && !autoSkipCancelled && (
                      <button
                        type="button"
                        className={styles.btnGhostSm}
                        onClick={() => setAutoSkipCancelled(true)}
                      >
                        Stay here
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {playerError && nextAutoCandidate && !autoSkipCancelled && (
              <div role="status" className={styles.emailNudge} style={{ marginTop: 12, marginBottom: 0 }}>
                <span>Video unavailable — loading next video: <strong>{nextAutoCandidate.video.title}</strong>...</span>
                <button
                  type="button"
                  className={styles.btnGhostSm}
                  onClick={() => setAutoSkipCancelled(true)}
                >
                  Stay here
                </button>
              </div>
            )}

            {!play && video.embeddable && (
              <p className={styles.viewNote}>
                Press Play to connect to YouTube. YouTube’s privacy terms apply to playback.
              </p>
            )}

            <div className={styles.playbackHeading}>
              <div>
                <p className={styles.modalEyebrow}>
                  {video.programmeName || video.type}
                  {video.categories?.length ? ` · ${video.categories.map((c) => c.name).join(", ")}` : ""}
                </p>
                <h1>{video.title}</h1>
              </div>
            </div>

            {/* YouTube Channel & Engagement Action Bar */}
            <div className={styles.ytActionRow}>
              <div className={styles.ytChannelMeta}>
                <span className={styles.ytChannelAvatar} aria-hidden="true">
                  {(video.channelName || "AP").slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <strong>{video.channelName}</strong>
                  <p className={styles.cardMeta}>
                    {video.publishedAt &&
                      new Date(video.publishedAt).toLocaleDateString("en-GB", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                        timeZone: "Asia/Colombo",
                      })}
                    {typeof video.youtubeViews === "number" &&
                      ` · ${formatViews(video.youtubeViews)} YouTube views`}
                    {video.madeForKids === false &&
                      typeof siteViews === "number" &&
                      ` · ${formatViews(siteViews)} site views`}
                  </p>
                </div>
              </div>

              <div className={styles.ytActionButtons}>
                <button
                  type="button"
                  className={engagement.viewerLiked ? styles.ytPillActive : styles.ytPill}
                  onClick={() => void toggleLike()}
                  aria-pressed={engagement.viewerLiked}
                >
                  <ThumbUpIcon size={17} filled={engagement.viewerLiked} />
                  <span>{engagement.likeCount.toLocaleString()}</span>
                </button>
                <button
                  type="button"
                  className={engagement.viewerSaved ? styles.ytPillActive : styles.ytPill}
                  onClick={() => void toggleSave()}
                  aria-pressed={engagement.viewerSaved}
                >
                  <BookmarkIcon size={17} filled={engagement.viewerSaved} />
                  <span>{engagement.viewerSaved ? "Saved" : "Watch Later"}</span>
                </button>
                <button type="button" className={styles.ytPill} onClick={() => void share()}>
                  <ShareIcon size={17} />
                  <span>Share</span>
                </button>
                <a
                  className={styles.ytPill}
                  href={youtubeWatchUrl(video.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLinkIcon size={15} />
                  <span>Watch on YouTube</span>
                </a>
              </div>
            </div>

            {message && (
              <p role="status" className={styles.authNotice}>
                {message}
              </p>
            )}

            {/* Expandable YouTube-style Description Card */}
            <details className={styles.descriptionCard} id="video-description">
              <summary>Full description</summary>
              <p>{video.description || "No description provided."}</p>
            </details>

            {/* Full YouTube-style Comment Bar & Threaded Comments */}
            <WatchComments
              videoId={video.id}
              initialTotal={engagement.commentCount}
              onRequireAuth={openAuthPrompt}
              onOpenEmailVerify={() => setEmailModalOpen(true)}
              onTotalChange={(next) =>
                setEngagement((prev) =>
                  prev.commentCount === next ? prev : { ...prev, commentCount: next },
                )
              }
            />
          </article>

          {/* Right Sidebar: Playlist Queue (shown when watching from a playlist) */}
          {playlistDetail && (
            <aside className={styles.upNextSidebar}>
              <div className={styles.playlistQueueBox} aria-label="Playlist queue">
                <div className={styles.playlistQueueHeader}>
                  <div>
                    <p className={styles.playlistQueueEyebrow}>PLAYLIST</p>
                    <h2>{playlistDetail.playlist.title}</h2>
                    <small>
                      {currentPlIndex >= 0 ? `${currentPlIndex + 1} / ` : ""}
                      {playlistDetail.total} videos
                    </small>
                  </div>
                  <div className={styles.playlistQueueNav}>
                    {prevInPlaylist && (
                      <Link
                        href={playbackPath(prevInPlaylist.id, playlistDetail.playlist.id)}
                        className={styles.queueStepBtn}
                        aria-label="Previous video in playlist"
                      >
                        <ChevronLeftIcon size={16} />
                      </Link>
                    )}
                    {nextInPlaylist && (
                      <Link
                        href={playbackPath(nextInPlaylist.id, playlistDetail.playlist.id)}
                        className={styles.queueStepBtn}
                        aria-label="Next video in playlist"
                      >
                        <ChevronRightIcon size={16} />
                      </Link>
                    )}
                  </div>
                </div>
                <div className={styles.playlistQueueList}>
                  {playlistDetail.items.map((item, idx) => (
                    <Link
                      key={item.id}
                      href={playbackPath(item.id, playlistDetail.playlist.id)}
                      className={
                        item.id === video.id
                          ? styles.playlistQueueItemActive
                          : styles.playlistQueueItem
                      }
                    >
                      <span className={styles.queueIndex}>{idx + 1}</span>
                      <span className={styles.queueThumb}>
                        <YouTubeThumbnail
                          videoId={item.id}
                          title=""
                          sizes="160px"
                          className={styles.thumbnailImage}
                        />
                        {durationLabel(item.durationSeconds) && (
                          <span className={styles.duration}>
                            {durationLabel(item.durationSeconds)}
                          </span>
                        )}
                      </span>
                      <span className={styles.queueInfo}>
                        <strong>{item.title}</strong>
                        <small>{item.channelName}</small>
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </aside>
          )}
        </div>

        {/* Horizontal Up Next Shelf with Info-Page Hover-Reveal Detail Cards */}
        <section className={styles.upNextSection} aria-label="Up Next videos">
          <div className={styles.sectionHeader}>
            <div>
              <h2>Up Next</h2>
              <p className={styles.introduction}>
                Hover over a card to preview details, or click to watch right away.
              </p>
            </div>
            {related.length > 2 && (
              <div className={styles.upNextArrows}>
                <button
                  type="button"
                  className={styles.upNextArrowBtn}
                  onClick={() => scrollUpNext(-1)}
                  aria-label="Scroll Up Next left"
                >
                  <ChevronLeftIcon size={18} />
                </button>
                <button
                  type="button"
                  className={styles.upNextArrowBtn}
                  onClick={() => scrollUpNext(1)}
                  aria-label="Scroll Up Next right"
                >
                  <ChevronRightIcon size={18} />
                </button>
              </div>
            )}
          </div>

          {related.length > 0 ? (
            <div ref={upNextRef} className={styles.upNextStrip}>
              {related.slice(0, 12).map((v) => {
                const badge = v.categories?.[0]?.name || v.programmeName || v.type;
                const snippet = (v.description || "").replace(/\s+/g, " ").trim();
                const dateLabel = v.publishedAt
                  ? new Date(v.publishedAt).toLocaleDateString("en-GB", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                      timeZone: "Asia/Colombo",
                    })
                  : "";
                return (
                  <div key={v.id} className={styles.upNextCardSlot}>
                    <Link href={playbackPath(v.id)} className={styles.upNextCard}>
                      <span className={styles.upNextCardThumb}>
                        <YouTubeThumbnail
                          videoId={v.id}
                          title=""
                          sizes="(max-width: 680px) 260px, 320px"
                          className={styles.upNextCardImg}
                        />
                        <span className={styles.upNextCardOverlay} aria-hidden="true" />
                        {badge && <span className={styles.upNextCategoryPill}>{badge}</span>}
                        {durationLabel(v.durationSeconds) && (
                          <span className={styles.duration}>
                            {durationLabel(v.durationSeconds)}
                          </span>
                        )}
                        <span className={styles.upNextPlayPill} aria-hidden="true">
                          <PlayIcon size={12} />
                          <span>Watch</span>
                        </span>
                      </span>

                      <span className={styles.upNextCardBody}>
                        <strong className={styles.upNextCardTitle}>{v.title}</strong>
                        <span className={styles.upNextCardSub}>
                          {v.channelName}
                          {typeof v.youtubeViews === "number" ? ` · ${formatViews(v.youtubeViews)} views` : ""}
                        </span>

                        {/* Info-page style smooth hover-reveal details drawer */}
                        <span className={styles.upNextDetailsReveal}>
                          <span className={styles.upNextDetailsInner}>
                            {snippet ? (
                              <span className={styles.upNextCardDesc}>{snippet}</span>
                            ) : (
                              <span className={styles.upNextCardDesc}>
                                Watch {v.programmeName || "this video"} on A Plus Kids TV.
                              </span>
                            )}
                            <span className={styles.upNextCardFooter}>
                              <span>{dateLabel || v.type}</span>
                              <span className={styles.upNextWatchCta}>Play video →</span>
                            </span>
                          </span>
                        </span>
                      </span>
                    </Link>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className={styles.introduction}>
              Explore more programmes in the video library.
            </p>
          )}
        </section>
      </div>

      <WatchAuthModal
        open={authModal.open}
        reason={authModal.reason}
        onClose={() => setAuthModal({ open: false, reason: "" })}
        onAuthenticated={(loggedUser) => {
          setUser(loggedUser);
          authModal.after?.();
        }}
      />

      <WatchEmailVerifyModal
        open={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        onVerified={(verifiedEmail) => {
          setUser((prev) => (prev ? { ...prev, email: verifiedEmail } : prev));
        }}
      />
    </main>
  );
}
