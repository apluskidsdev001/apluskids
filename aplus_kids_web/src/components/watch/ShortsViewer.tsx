"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  apiFetch,
  getStoredCurrentUser,
  optionalAuthFetch,
  type AuthenticatedUser,
} from "@/utils/auth";
import { youtubeWatchUrl } from "@/utils/safeUrl";
import type { CatalogVideo, WatchEngagement } from "./youtubeCatalog";
import { playbackPath } from "./youtubeCatalog";
import { formatViews } from "./watchModel";
import YouTubeThumbnail from "./YouTubeThumbnail";
import WatchComments from "./WatchComments";
import {
  BookmarkIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CloseIcon,
  CommentIcon,
  ExpandVideoIcon,
  ExternalLinkIcon,
  PauseIcon,
  PlayIcon,
  ShareIcon,
  ShortsIcon,
  ThumbUpIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from "./WatchIcons";
import styles from "./Watch.module.css";

const Player = dynamic(() => import("./YouTubePlayer"), {
  ssr: false,
  loading: () => null,
});

const SLIDE_ANIMATION_MS = 320;
const SNAP_BACK_MS = 240;

function formatCompactCount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return value.toLocaleString();
}

function formatShortTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function isShortPlayable(short: CatalogVideo | undefined, failedIds: Record<string, true>): boolean {
  return Boolean(short && short.embeddable !== false && !failedIds[short.id]);
}

function findPlayableIndex(
  list: CatalogVideo[],
  fromIndex: number,
  direction: 1 | -1,
  failedIds: Record<string, true>,
): number {
  for (let i = fromIndex + direction; i >= 0 && i < list.length; i += direction) {
    if (isShortPlayable(list[i], failedIds)) {
      return i;
    }
  }
  return -1;
}

function resolveInitialPlayableIndex(list: CatalogVideo[], startIndex: number): number {
  if (list.length === 0) return 0;
  const clamped = Math.max(0, Math.min(startIndex, list.length - 1));
  if (list[clamped]?.embeddable !== false) return clamped;
  const forward = findPlayableIndex(list, clamped, 1, {});
  if (forward >= 0) return forward;
  const backward = findPlayableIndex(list, clamped, -1, {});
  return backward >= 0 ? backward : clamped;
}

function ShortPreviewSlide({
  short,
  viewerInitials,
  positionClass,
}: {
  short: CatalogVideo;
  viewerInitials: string;
  positionClass: string;
}) {
  const channelInitials = (short.channelName || "AP").slice(0, 2).toUpperCase();
  const commentCount = short.siteComments ?? 0;
  const backdropThumb = `https://i.ytimg.com/vi/${encodeURIComponent(short.id)}/hqdefault.jpg`;

  return (
    <div className={`${styles.shortsSlide} ${positionClass}`} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={backdropThumb} alt="" className={styles.shortsAmbientBg} />
      <div className={styles.shortsPlayerBox}>
        <YouTubeThumbnail
          videoId={short.id}
          title=""
          priority
          sizes="(max-width: 1023px) 100vw, 430px"
          className={styles.shortsSlidePoster}
        />
        <span className={styles.shortsSlidePosterShade} />
      </div>
      <div className={styles.shortsFooter}>
        <div className={styles.shortsCreatorRow}>
          <span className={styles.shortsCreatorAvatar}>{channelInitials}</span>
          <div className={styles.shortsCreatorMeta}>
            <strong>{short.channelName || "A Plus Kids TV"}</strong>
            {typeof short.youtubeViews === "number" && <span>{formatViews(short.youtubeViews)} views</span>}
          </div>
        </div>
        <h3 className={styles.shortsTitle}>{short.title}</h3>
        <div className={styles.shortsBottomCommentBar}>
          <span className={styles.shortsBarAvatar}>
            {viewerInitials || <CommentIcon size={14} />}
          </span>
          <span className={styles.shortsBarPlaceholder}>
            {commentCount > 0
              ? `Add a comment... (${commentCount.toLocaleString()})`
              : "Add a comment..."}
          </span>
          <span className={styles.shortsBarCount}>
            <CommentIcon size={14} />
            {formatCompactCount(commentCount)}
          </span>
        </div>
      </div>
    </div>
  );
}

type SlideAnimation = {
  targetIndex: number;
  direction: 1 | -1;
  snappingBack?: boolean;
};

export default function ShortsViewer({
  shorts,
  startIndex,
  hasMore,
  onLoadMore,
  onClose,
  onRequireAuth,
  onOpenEmailVerify,
}: {
  shorts: CatalogVideo[];
  startIndex: number;
  hasMore: boolean;
  onLoadMore: () => void;
  onClose: () => void;
  onRequireAuth: (reason: string, afterLogin?: () => void) => void;
  onOpenEmailVerify: () => void;
}) {
  const [index, setIndex] = useState(() => resolveInitialPlayableIndex(shorts, startIndex));
  const [failedIds, setFailedIds] = useState<Record<string, true>>({});
  const [skipNotice, setSkipNotice] = useState("");
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [engagement, setEngagement] = useState<WatchEngagement | null>(null);
  const [shareNote, setShareNote] = useState("");
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [scrubRatio, setScrubRatio] = useState<number | null>(null);
  const [seekRequest, setSeekRequest] = useState<{ seconds: number; seq: number } | null>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [slideAnim, setSlideAnim] = useState<SlideAnimation | null>(null);
  const [playPulse, setPlayPulse] = useState<"play" | "pause" | null>(null);

  const overlayRef = useRef<HTMLDivElement>(null);
  const scrubTrackRef = useRef<HTMLDivElement>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  useEffect(() => {
    onLoadMoreRef.current = onLoadMore;
  }, [onLoadMore]);

  const wheelLockUntil = useRef<number>(0);
  const lastLiveSeekAt = useRef<number>(0);
  const seekSeq = useRef<number>(0);
  const scrubPointerId = useRef<number | null>(null);
  const pulseTimer = useRef<number | null>(null);
  const slideTimer = useRef<number | null>(null);
  const skipNoticeTimer = useRef<number | null>(null);
  const autoSkipTimer = useRef<number | null>(null);
  const lastDirectionRef = useRef<1 | -1>(1);
  const slideAnimRef = useRef<SlideAnimation | null>(null);
  const dragState = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    lastY: number;
    lastTime: number;
    velocityY: number;
    allowTap: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    velocityY: 0,
    allowTap: false,
  });

  useEffect(() => {
    slideAnimRef.current = slideAnim;
  }, [slideAnim]);

  const safeIndex = Math.max(0, Math.min(index, Math.max(0, shorts.length - 1)));
  const active = shorts[safeIndex];
  const prevIndex = findPlayableIndex(shorts, safeIndex, -1, failedIds);
  const nextIndex = findPlayableIndex(shorts, safeIndex, 1, failedIds);
  const prevShort = prevIndex >= 0 ? shorts[prevIndex] : null;
  const nextShort = nextIndex >= 0 ? shorts[nextIndex] : null;
  const activeUnavailable = Boolean(active && !isShortPlayable(active, failedIds));
  const effectiveDuration = duration > 0 ? duration : Math.max(0, active?.durationSeconds ?? 0);

  const showSkipNotice = useCallback((message: string) => {
    setSkipNotice(message);
    if (skipNoticeTimer.current !== null) window.clearTimeout(skipNoticeTimer.current);
    skipNoticeTimer.current = window.setTimeout(() => setSkipNotice(""), 2000);
  }, []);

  const flashPulse = useCallback((kind: "play" | "pause") => {
    setPlayPulse(kind);
    if (pulseTimer.current !== null) window.clearTimeout(pulseTimer.current);
    pulseTimer.current = window.setTimeout(() => setPlayPulse(null), 550);
  }, []);

  const togglePlayPause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      flashPulse(next ? "pause" : "play");
      return next;
    });
  }, [flashPulse]);

  const seekToSeconds = useCallback((seconds: number) => {
    const clamped = Math.max(0, effectiveDuration > 0 ? Math.min(effectiveDuration, seconds) : seconds);
    seekSeq.current += 1;
    setCurrentTime(clamped);
    setSeekRequest({ seconds: clamped, seq: seekSeq.current });
  }, [effectiveDuration]);

  const handlePlayerProgress = useCallback((cur: number, dur: number) => {
    setDuration(dur);
    if (scrubPointerId.current === null) {
      setCurrentTime(cur);
    }
  }, []);

  const commitSlideTo = useCallback((targetIndex: number) => {
    setPaused(false);
    setCurrentTime(0);
    setDuration(0);
    setScrubRatio(null);
    setSeekRequest(null);
    setEngagement(null);
    setDragOffset(0);
    setSlideAnim(null);
    slideAnimRef.current = null;
    setIndex(targetIndex);
  }, []);

  const animateSlideTo = useCallback(
    (targetIndex: number, direction: 1 | -1) => {
      if (targetIndex < 0 || targetIndex >= shorts.length) return;
      lastDirectionRef.current = direction;
      if (slideTimer.current !== null) {
        window.clearTimeout(slideTimer.current);
        slideTimer.current = null;
      }
      const nextAnim: SlideAnimation = { targetIndex, direction };
      slideAnimRef.current = nextAnim;
      setSlideAnim(nextAnim);
      slideTimer.current = window.setTimeout(() => {
        slideTimer.current = null;
        commitSlideTo(targetIndex);
      }, SLIDE_ANIMATION_MS);
    },
    [commitSlideTo, shorts.length],
  );

  const snapBack = useCallback(() => {
    if (slideTimer.current !== null) {
      window.clearTimeout(slideTimer.current);
      slideTimer.current = null;
    }
    const anim: SlideAnimation = { targetIndex: safeIndex, direction: 1, snappingBack: true };
    slideAnimRef.current = anim;
    setDragOffset(0);
    setSlideAnim(anim);
    slideTimer.current = window.setTimeout(() => {
      slideTimer.current = null;
      slideAnimRef.current = null;
      setSlideAnim(null);
    }, SNAP_BACK_MS);
  }, [safeIndex]);

  const goPrev = useCallback(() => {
    const inFlight = slideAnimRef.current;
    if (inFlight && !inFlight.snappingBack) return;
    if (prevIndex < 0) return;
    animateSlideTo(prevIndex, -1);
  }, [animateSlideTo, prevIndex]);

  const goNext = useCallback(() => {
    const inFlight = slideAnimRef.current;
    if (inFlight && !inFlight.snappingBack) return;
    if (nextIndex < 0) {
      if (hasMore) onLoadMoreRef.current();
      return;
    }
    animateSlideTo(nextIndex, 1);
  }, [animateSlideTo, hasMore, nextIndex]);

  // Automatically skip unavailable / broken Shorts to the next playable Short
  const handleActiveUnavailable = useCallback(
    (failedId: string) => {
      setFailedIds((prev) => {
        if (prev[failedId]) return prev;
        return { ...prev, [failedId]: true };
      });
      showSkipNotice("Video unavailable — loading next...");
      if (hasMore && safeIndex >= shorts.length - 3) {
        onLoadMoreRef.current();
      }
    },
    [hasMore, safeIndex, shorts.length, showSkipNotice],
  );

  // Whenever the active Short is marked unavailable (either non-embeddable or player error),
  // smoothly scroll to the next playable Short (or load more if needed).
  useEffect(() => {
    if (!active || !activeUnavailable) return;
    if (slideAnimRef.current && !slideAnimRef.current.snappingBack) return;

    const preferredDir = lastDirectionRef.current;
    const primary = findPlayableIndex(shorts, safeIndex, preferredDir, failedIds);
    const fallbackDir: 1 | -1 = preferredDir === 1 ? -1 : 1;
    const fallback = primary >= 0 ? primary : findPlayableIndex(shorts, safeIndex, fallbackDir, failedIds);
    const targetDir: 1 | -1 = primary >= 0 ? preferredDir : fallbackDir;

    if (fallback >= 0) {
      if (autoSkipTimer.current !== null) window.clearTimeout(autoSkipTimer.current);
      autoSkipTimer.current = window.setTimeout(() => {
        autoSkipTimer.current = null;
        animateSlideTo(fallback, targetDir);
      }, 360);
      return () => {
        if (autoSkipTimer.current !== null) {
          window.clearTimeout(autoSkipTimer.current);
          autoSkipTimer.current = null;
        }
      };
    }

    if (hasMore) {
      const loadTimer = window.setTimeout(() => onLoadMoreRef.current(), 0);
      return () => window.clearTimeout(loadTimer);
    }
  }, [active, activeUnavailable, animateSlideTo, failedIds, hasMore, safeIndex, shorts]);

  // Bulletproof scroll lock on BOTH html & body so background page never scrolls
  useEffect(() => {
    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;
    const prevBodyWidth = body.style.width;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.setAttribute("data-shorts-open", "true");
    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";

    return () => {
      if (pulseTimer.current !== null) window.clearTimeout(pulseTimer.current);
      if (slideTimer.current !== null) window.clearTimeout(slideTimer.current);
      if (skipNoticeTimer.current !== null) window.clearTimeout(skipNoticeTimer.current);
      if (autoSkipTimer.current !== null) window.clearTimeout(autoSkipTimer.current);
      html.removeAttribute("data-shorts-open");
      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
      body.style.width = prevBodyWidth;
      window.scrollTo(0, scrollY);
    };
  }, []);

  // Non-passive wheel & touchmove interception anywhere over Shorts (except inside the comments sheet)
  useEffect(() => {
    const el = overlayRef.current;
    if (!el) return;

    const isInsideScrollableDrawer = (target: EventTarget | null) =>
      target instanceof Element && Boolean(target.closest("[data-shorts-scroll-allow='true']"));

    const onWheel = (e: WheelEvent) => {
      if (isInsideScrollableDrawer(e.target)) return;
      e.preventDefault();
      if (commentsOpen) return;
      const now = Date.now();
      if (now < wheelLockUntil.current) return;
      if (e.deltaY > 24) {
        wheelLockUntil.current = now + SLIDE_ANIMATION_MS + 90;
        goNext();
      } else if (e.deltaY < -24) {
        wheelLockUntil.current = now + SLIDE_ANIMATION_MS + 90;
        goPrev();
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (isInsideScrollableDrawer(e.target)) return;
      e.preventDefault();
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchmove", onTouchMove);
    };
  }, [commentsOpen, goNext, goPrev]);

  useEffect(() => {
    const sync = () =>
      setUser(typeof getStoredCurrentUser === "function" ? getStoredCurrentUser() : null);
    const t = window.setTimeout(sync, 0);
    window.addEventListener("aplus-auth-changed", sync);
    window.addEventListener("aplus:user-updated", sync);
    window.addEventListener("aplus-auth-cleared", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("aplus-auth-changed", sync);
      window.removeEventListener("aplus:user-updated", sync);
      window.removeEventListener("aplus-auth-cleared", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (hasMore && safeIndex >= shorts.length - 3) {
      onLoadMoreRef.current();
    }
  }, [hasMore, safeIndex, shorts.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "Escape") {
        if (commentsOpen) setCommentsOpen(false);
        else onClose();
      } else if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowLeft" && !commentsOpen && effectiveDuration > 0) {
        e.preventDefault();
        seekToSeconds(currentTime - 5);
      } else if (e.key === "ArrowRight" && !commentsOpen && effectiveDuration > 0) {
        e.preventDefault();
        seekToSeconds(currentTime + 5);
      } else if (e.key === " " && !commentsOpen) {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === "m" || e.key === "M") {
        setMuted((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, onClose, commentsOpen, togglePlayPause, effectiveDuration, currentTime, seekToSeconds]);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const resetTimer = window.setTimeout(() => setEngagement(null), 0);
    void optionalAuthFetch(
      `/api/v1/watch/videos/${encodeURIComponent(active.id)}/engagement`,
      { signal: controller.signal },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && !controller.signal.aborted) setEngagement(data as WatchEngagement);
      })
      .catch(() => {});
    return () => {
      window.clearTimeout(resetTimer);
      controller.abort();
    };
  }, [active, user?.publicId]);

  if (!active) return null;

  function beginDrag(e: React.PointerEvent<HTMLElement>, allowTap: boolean) {
    if (commentsOpen) return;
    if (slideAnimRef.current && !slideAnimRef.current.snappingBack) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!allowTap && e.target instanceof Element && e.target.closest("button, a, input, textarea")) {
      return;
    }
    if (slideAnimRef.current?.snappingBack) {
      if (slideTimer.current !== null) window.clearTimeout(slideTimer.current);
      slideTimer.current = null;
      slideAnimRef.current = null;
      setSlideAnim(null);
    }
    const now = performance.now();
    dragState.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastY: e.clientY,
      lastTime: now,
      velocityY: 0,
      allowTap,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
  }

  function moveDrag(e: React.PointerEvent<HTMLElement>) {
    const state = dragState.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    const now = performance.now();
    const dt = Math.max(1, now - state.lastTime);
    state.velocityY = (e.clientY - state.lastY) / dt;
    state.lastY = e.clientY;
    state.lastTime = now;

    const rawDelta = e.clientY - state.startY;
    // Track 1:1 over adjacent videos; apply gentle rubber-band resistance only at feed boundaries
    const atTopBoundary = rawDelta > 0 && !prevShort;
    const atBottomBoundary = rawDelta < 0 && !nextShort;
    const visualDelta =
      atTopBoundary || atBottomBoundary
        ? Math.sign(rawDelta) * Math.min(96, Math.abs(rawDelta) * 0.28)
        : rawDelta;
    setDragOffset(visualDelta);
  }

  function endDrag(e: React.PointerEvent<HTMLElement>) {
    const state = dragState.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    dragState.current.active = false;
    dragState.current.pointerId = null;
    const deltaY = e.clientY - state.startY;
    const deltaX = e.clientX - state.startX;
    const velocityY = state.velocityY;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const wantsNext = deltaY <= -68 || (velocityY < -0.45 && deltaY < -24);
    const wantsPrev = deltaY >= 68 || (velocityY > 0.45 && deltaY > 24);

    if (wantsNext && nextIndex >= 0) {
      animateSlideTo(nextIndex, 1);
    } else if (wantsPrev && prevIndex >= 0) {
      animateSlideTo(prevIndex, -1);
    } else if (state.allowTap && Math.abs(deltaY) < 10 && Math.abs(deltaX) < 10) {
      setDragOffset(0);
      togglePlayPause();
    } else {
      if (wantsNext && nextIndex < 0 && hasMore) {
        onLoadMoreRef.current();
      }
      snapBack();
    }
  }

  function cancelDrag() {
    if (!dragState.current.active) return;
    dragState.current.active = false;
    dragState.current.pointerId = null;
    snapBack();
  }

  function ratioFromClientX(clientX: number): number {
    const rect = scrubTrackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }

  function beginScrub(e: React.PointerEvent<HTMLDivElement>) {
    if (effectiveDuration <= 0) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.stopPropagation();
    scrubPointerId.current = e.pointerId;
    const ratio = ratioFromClientX(e.clientX);
    setScrubRatio(ratio);
    seekToSeconds(ratio * effectiveDuration);
    lastLiveSeekAt.current = Date.now();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
  }

  function moveScrub(e: React.PointerEvent<HTMLDivElement>) {
    if (scrubPointerId.current !== e.pointerId || effectiveDuration <= 0) return;
    e.stopPropagation();
    const ratio = ratioFromClientX(e.clientX);
    setScrubRatio(ratio);
    const now = Date.now();
    if (now - lastLiveSeekAt.current >= 120) {
      lastLiveSeekAt.current = now;
      seekToSeconds(ratio * effectiveDuration);
    }
  }

  function endScrub(e: React.PointerEvent<HTMLDivElement>) {
    if (scrubPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    scrubPointerId.current = null;
    const ratio = ratioFromClientX(e.clientX);
    if (effectiveDuration > 0) {
      seekToSeconds(ratio * effectiveDuration);
    }
    setScrubRatio(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  function cancelScrub() {
    scrubPointerId.current = null;
    setScrubRatio(null);
  }

  const displayRatio =
    scrubRatio !== null
      ? scrubRatio
      : effectiveDuration > 0
        ? Math.max(0, Math.min(1, currentTime / effectiveDuration))
        : 0;
  const displaySeconds =
    scrubRatio !== null ? scrubRatio * effectiveDuration : currentTime;

  async function performToggleLike(target: CatalogVideo) {
    try {
      const res = await apiFetch(`/api/v1/watch/videos/${encodeURIComponent(target.id)}/like`, {
        method: "POST",
      });
      if (res.ok) {
        const data = (await res.json()) as { active: boolean; count: number };
        setEngagement((prev) => ({
          likeCount: data.count,
          commentCount: prev?.commentCount ?? target.siteComments ?? 0,
          viewerLiked: data.active,
          viewerSaved: prev?.viewerSaved ?? false,
        }));
      }
    } catch {
      // ignore network error
    }
  }

  async function toggleLike() {
    if (!user) {
      const target = active;
      onRequireAuth("Sign in or join quickly with your mobile number to like this Short.", () => {
        void performToggleLike(target);
      });
      return;
    }
    await performToggleLike(active);
  }

  async function performToggleSave(target: CatalogVideo) {
    try {
      const res = await apiFetch(`/api/v1/watch/videos/${encodeURIComponent(target.id)}/save`, {
        method: "POST",
      });
      if (res.ok) {
        const data = (await res.json()) as { active: boolean };
        setEngagement((prev) => ({
          likeCount: prev?.likeCount ?? target.siteLikes ?? 0,
          commentCount: prev?.commentCount ?? target.siteComments ?? 0,
          viewerLiked: prev?.viewerLiked ?? false,
          viewerSaved: data.active,
        }));
      }
    } catch {
      // ignore network error
    }
  }

  async function toggleSave() {
    if (!user) {
      const target = active;
      onRequireAuth("Sign in or join quickly with your mobile number to save videos.", () => {
        void performToggleSave(target);
      });
      return;
    }
    await performToggleSave(active);
  }

  async function share() {
    const url = `${window.location.origin}${playbackPath(active.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: active.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        setShareNote("Link copied");
        window.setTimeout(() => setShareNote(""), 2200);
      }
    } catch {
      // cancelled
    }
  }

  const likeCount = engagement?.likeCount ?? active.siteLikes ?? 0;
  const commentCount = engagement?.commentCount ?? active.siteComments ?? 0;
  const channelInitials = (active.channelName || "AP").slice(0, 2).toUpperCase();
  const viewerInitials = user?.accountHolderName
    ? user.accountHolderName
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || "")
        .join("")
    : "";
  const backdropThumb = `https://i.ytimg.com/vi/${encodeURIComponent(active.id)}/hqdefault.jpg`;

  const trackStyle: React.CSSProperties = slideAnim
    ? slideAnim.snappingBack
      ? {
          transform: "translate3d(0, 0, 0)",
          transition: `transform ${SNAP_BACK_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        }
      : {
          transform: `translate3d(0, ${slideAnim.direction === 1 ? "-100%" : "100%"}, 0)`,
          transition: `transform ${SLIDE_ANIMATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        }
    : dragOffset !== 0
      ? {
          transform: `translate3d(0, ${Math.round(dragOffset)}px, 0)`,
          transition: "none",
        }
      : {
          transform: "translate3d(0, 0, 0)",
          transition: "none",
        };

  return (
    <div
      ref={overlayRef}
      className={styles.shortsOverlay}
      role="dialog"
      aria-modal="true"
      aria-label="A+ Kids TV Shorts Player"
    >
      {/* Floating minimal top bar */}
      <div className={styles.shortsTopBar}>
        <div className={styles.shortsTopLeft}>
          <button
            type="button"
            className={styles.shortsCloseBtn}
            onClick={onClose}
            aria-label="Back to Watch"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
            <span className={styles.shortsCloseLabel}>Back to Watch</span>
          </button>
          <span className={styles.shortsBadge}>
            <ShortsIcon size={17} className={styles.shortsOverlayIcon} />
            <strong>Shorts</strong>
            <span className={styles.shortsCounter}>
              {safeIndex + 1} / {shorts.length}
              {hasMore ? "+" : ""}
            </span>
          </span>
        </div>
        <div className={styles.shortsTopRight}>
          <button
            type="button"
            className={styles.shortsMuteBtn}
            onClick={() => setMuted((v) => !v)}
            aria-label={muted ? "Unmute video" : "Mute video"}
            aria-pressed={muted}
          >
            {muted ? <VolumeOffIcon size={17} /> : <VolumeOnIcon size={17} />}
          </button>
          <button
            type="button"
            className={styles.shortsCloseBtn}
            onClick={onClose}
            aria-label="Close Shorts player"
          >
            <CloseIcon size={18} />
            <span className={styles.shortsCloseLabel}>Close</span>
          </button>
        </div>
      </div>

      {/* Main vertical feed stage */}
      <div
        className={styles.shortsStage}
        onClick={(e) => {
          if (e.target === e.currentTarget && !commentsOpen) onClose();
        }}
      >
        <div className={styles.shortsReelUnit}>
          {/* 9:16 Vertical Phone Frame with 3-slide vertical scrolling track */}
          <div className={styles.shortsPhoneFrame}>
            {skipNotice && (
              <div className={styles.shortsSkipToast} role="status" aria-live="polite">
                {skipNotice}
              </div>
            )}

            <div className={styles.shortsReelTrack} style={trackStyle}>
              {/* Previous Short positioned directly above (-100%) */}
              {prevShort && (
                <ShortPreviewSlide
                  short={prevShort}
                  viewerInitials={viewerInitials}
                  positionClass={styles.shortsSlidePrev}
                />
              )}

              {/* Current Active Short (0%) */}
              <div className={`${styles.shortsSlide} ${styles.shortsSlideCurrent}`}>
                {/* Ambient color-matched blur backdrop behind the player */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={backdropThumb}
                  alt=""
                  aria-hidden="true"
                  className={styles.shortsAmbientBg}
                />

                <div className={styles.shortsPlayerBox}>
                  {/* Seamless vertical video poster underneath iframe so scrolling never flashes black */}
                  <YouTubeThumbnail
                    videoId={active.id}
                    title=""
                    priority
                    sizes="(max-width: 1023px) 100vw, 430px"
                    className={styles.shortsSlidePoster}
                  />
                  <span className={styles.shortsSlidePosterShade} aria-hidden="true" />

                  {!activeUnavailable ? (
                    <>
                      <div className={styles.shortsIframeWrap}>
                        <Player
                          key={active.id}
                          videoId={active.id}
                          title={active.title}
                          fillContainer
                          loopShort
                          shortMode
                          hideErrorFallback
                          paused={paused}
                          muted={muted}
                          seekRequest={seekRequest}
                          onProgress={handlePlayerProgress}
                          onError={() => handleActiveUnavailable(active.id)}
                        />
                      </div>
                      {/* Full-video transparent gesture layer so swipe/drag/wheel/tap works ANYWHERE */}
                      <div
                        className={styles.shortsGestureLayer}
                        onPointerDown={(e) => beginDrag(e, true)}
                        onPointerMove={moveDrag}
                        onPointerUp={endDrag}
                        onPointerCancel={cancelDrag}
                        role="button"
                        tabIndex={0}
                        aria-label={paused ? "Resume Short playback" : "Pause Short playback"}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            togglePlayPause();
                          }
                        }}
                      >
                        {(paused || playPulse !== null) && (
                          <span
                            className={
                              paused ? styles.shortsCenterBadgeVisible : styles.shortsCenterBadgePulse
                            }
                            aria-hidden="true"
                          >
                            {paused || playPulse === "pause" ? (
                              <PlayIcon size={28} />
                            ) : (
                              <PauseIcon size={26} />
                            )}
                          </span>
                        )}
                      </div>
                      {/* Interactive draggable / tappable duration scrub bar */}
                      <div
                        ref={scrubTrackRef}
                        className={
                          scrubRatio !== null
                            ? styles.shortsScrubHitAreaActive
                            : styles.shortsScrubHitArea
                        }
                        role="slider"
                        tabIndex={0}
                        aria-label="Seek video position"
                        aria-valuemin={0}
                        aria-valuemax={Math.round(effectiveDuration)}
                        aria-valuenow={Math.round(displaySeconds)}
                        aria-valuetext={`${formatShortTime(displaySeconds)} of ${formatShortTime(effectiveDuration)}`}
                        onPointerDown={beginScrub}
                        onPointerMove={moveScrub}
                        onPointerUp={endScrub}
                        onPointerCancel={cancelScrub}
                        onKeyDown={(e) => {
                          if (e.key === "ArrowLeft") {
                            e.preventDefault();
                            e.stopPropagation();
                            seekToSeconds(currentTime - 5);
                          } else if (e.key === "ArrowRight") {
                            e.preventDefault();
                            e.stopPropagation();
                            seekToSeconds(currentTime + 5);
                          }
                        }}
                      >
                        {scrubRatio !== null && effectiveDuration > 0 && (
                          <div className={styles.shortsScrubTimePill} aria-hidden="true">
                            <strong>{formatShortTime(displaySeconds)}</strong>
                            <span>/ {formatShortTime(effectiveDuration)}</span>
                          </div>
                        )}
                        <div className={styles.shortsProgressTrack} aria-hidden="true">
                          <div
                            className={styles.shortsProgressFill}
                            style={{ transform: `scaleX(${displayRatio})` }}
                          />
                          <span
                            className={styles.shortsProgressThumb}
                            style={{ left: `${displayRatio * 100}%` }}
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div
                      className={styles.shortPlayerLoading}
                      onPointerDown={(e) => beginDrag(e, false)}
                      onPointerMove={moveDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={cancelDrag}
                    >
                      <p>
                        {nextIndex >= 0 || prevIndex >= 0 || hasMore
                          ? "Video unavailable — loading next Short..."
                          : "This Short cannot play here right now."}
                      </p>
                      <a
                        href={youtubeWatchUrl(active.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.btnPrimary}
                      >
                        Open on YouTube <ExternalLinkIcon size={14} />
                      </a>
                    </div>
                  )}
                </div>

                {/* Social-media bottom info & interactive comment bar (also swipeable!) */}
                <div
                  className={styles.shortsFooter}
                  onPointerDown={(e) => beginDrag(e, false)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={cancelDrag}
                >
                  <div className={styles.shortsCreatorRow}>
                    <span className={styles.shortsCreatorAvatar} aria-hidden="true">
                      {channelInitials}
                    </span>
                    <div className={styles.shortsCreatorMeta}>
                      <strong>{active.channelName || "A Plus Kids TV"}</strong>
                      {typeof active.youtubeViews === "number" && (
                        <span>{formatViews(active.youtubeViews)} views</span>
                      )}
                    </div>
                    {shareNote && <span className={styles.shortsToast}>{shareNote}</span>}
                  </div>

                  <h3 className={styles.shortsTitle}>{active.title}</h3>

                  {/* Bottom comment bar like Instagram Reels / YouTube Shorts */}
                  <button
                    type="button"
                    className={styles.shortsBottomCommentBar}
                    onClick={() => setCommentsOpen(true)}
                    aria-label={`Open comments (${commentCount})`}
                  >
                    <span className={styles.shortsBarAvatar} aria-hidden="true">
                      {viewerInitials || <CommentIcon size={14} />}
                    </span>
                    <span className={styles.shortsBarPlaceholder}>
                      {commentCount > 0
                        ? `Add a comment... (${commentCount.toLocaleString()})`
                        : "Add a comment..."}
                    </span>
                    <span className={styles.shortsBarCount}>
                      <CommentIcon size={14} />
                      {formatCompactCount(commentCount)}
                    </span>
                  </button>
                </div>
              </div>

              {/* Next Short positioned directly below (+100%) */}
              {nextShort && (
                <ShortPreviewSlide
                  short={nextShort}
                  viewerInitials={viewerInitials}
                  positionClass={styles.shortsSlideNext}
                />
              )}
            </div>
          </div>

          {/* Sleek circular action buttons (overlaid inside bottom-right on mobile, bottom-right beside card on desktop) */}
          <div className={styles.shortsRail} role="toolbar" aria-label="Short actions">
            <div className={styles.shortsActionItem}>
              <button
                type="button"
                className={
                  engagement?.viewerLiked ? styles.shortsCircleBtnActive : styles.shortsCircleBtn
                }
                onClick={() => void toggleLike()}
                aria-label="Like this Short"
                aria-pressed={Boolean(engagement?.viewerLiked)}
              >
                <ThumbUpIcon size={21} filled={Boolean(engagement?.viewerLiked)} />
              </button>
              <span className={styles.shortsActionLabel}>{formatCompactCount(likeCount)}</span>
            </div>

            <div className={styles.shortsActionItem}>
              <button
                type="button"
                className={commentsOpen ? styles.shortsCircleBtnActive : styles.shortsCircleBtn}
                onClick={() => setCommentsOpen((v) => !v)}
                aria-label="Open comments"
                aria-expanded={commentsOpen}
              >
                <CommentIcon size={21} filled={commentsOpen} />
              </button>
              <span className={styles.shortsActionLabel}>{formatCompactCount(commentCount)}</span>
            </div>

            <div className={styles.shortsActionItem}>
              <button
                type="button"
                className={
                  engagement?.viewerSaved ? styles.shortsCircleBtnActive : styles.shortsCircleBtn
                }
                onClick={() => void toggleSave()}
                aria-label="Save to Watch Later"
                aria-pressed={Boolean(engagement?.viewerSaved)}
              >
                <BookmarkIcon size={20} filled={Boolean(engagement?.viewerSaved)} />
              </button>
              <span className={styles.shortsActionLabel}>
                {engagement?.viewerSaved ? "Saved" : "Save"}
              </span>
            </div>

            <div className={styles.shortsActionItem}>
              <button
                type="button"
                className={styles.shortsCircleBtn}
                onClick={() => void share()}
                aria-label="Share Short"
              >
                <ShareIcon size={20} />
              </button>
              <span className={styles.shortsActionLabel}>Share</span>
            </div>

            <div className={styles.shortsActionItem}>
              <Link
                href={playbackPath(active.id)}
                className={styles.shortsCircleBtn}
                onClick={onClose}
                aria-label="Open full video page"
              >
                <ExpandVideoIcon size={19} />
              </Link>
              <span className={styles.shortsActionLabel}>Watch</span>
            </div>
          </div>
        </div>

        {/* Comments Drawer: Bottom-sheet on mobile, sleek side panel on desktop */}
        {commentsOpen && (
          <>
            <div
              className={styles.shortsSheetBackdrop}
              aria-hidden="true"
              onClick={() => setCommentsOpen(false)}
            />
            <aside
              className={styles.shortsCommentsDrawer}
              data-shorts-scroll-allow="true"
              aria-label="Short comments"
            >
              <div className={styles.shortsSheetHandle} aria-hidden="true" />
              <div className={styles.shortsDrawerHead}>
                <strong>
                  Comments <span>{commentCount.toLocaleString()}</span>
                </strong>
                <button
                  type="button"
                  className={styles.shortsDrawerClose}
                  onClick={() => setCommentsOpen(false)}
                  aria-label="Close comments"
                >
                  <CloseIcon size={18} />
                </button>
              </div>
              <div className={styles.shortsDrawerBody}>
                <WatchComments
                  videoId={active.id}
                  initialTotal={commentCount}
                  compact
                  onRequireAuth={onRequireAuth}
                  onOpenEmailVerify={onOpenEmailVerify}
                  onTotalChange={(next) =>
                    setEngagement((prev) => {
                      if (prev && prev.commentCount === next) return prev;
                      return {
                        likeCount: prev?.likeCount ?? likeCount,
                        commentCount: next,
                        viewerLiked: prev?.viewerLiked ?? false,
                        viewerSaved: prev?.viewerSaved ?? false,
                      };
                    })
                  }
                />
              </div>
            </aside>
          </>
        )}

        {/* Desktop floating Up / Down navigation arrows on right edge */}
        <div className={styles.shortsNavCol}>
          <button
            type="button"
            className={styles.shortsStepBtn}
            onClick={goPrev}
            disabled={prevIndex < 0}
            aria-label="Previous Short"
          >
            <ChevronUpIcon size={22} />
          </button>
          <button
            type="button"
            className={styles.shortsStepBtn}
            onClick={goNext}
            disabled={nextIndex < 0 && !hasMore}
            aria-label="Next Short"
          >
            <ChevronDownIcon size={22} />
          </button>
        </div>
      </div>
    </div>
  );
}
