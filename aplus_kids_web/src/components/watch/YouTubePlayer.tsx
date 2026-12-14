"use client";
import { useEffect, useRef, useState } from "react";
import { playbackStartTracker, youtubeWatchUrl } from "./watchModel";

type Player = {
  destroy: () => void;
  playVideo: () => void;
  pauseVideo?: () => void;
  mute?: () => void;
  unMute?: () => void;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  getIframe?: () => HTMLIFrameElement | null;
};
type YouTubeAPI = {
  Player: new (
    element: HTMLElement,
    options: {
      host: string;
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, string | number>;
      events: {
        onReady: (event: { target: Player }) => void;
        onStateChange?: (event: { data: number }) => void;
        onError: (event?: { data?: number }) => void;
      };
    },
  ) => Player;
};
declare global {
  interface Window {
    YT?: YouTubeAPI;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YOUTUBE_API_SCRIPT = "https://www.youtube.com/iframe_api";
let apiPromise: Promise<YouTubeAPI> | undefined;

function loadYouTubeAPI(): Promise<YouTubeAPI> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise<YouTubeAPI>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    const timeout = window.setTimeout(() => reject(new Error("YouTube did not respond")), 15000);
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout);
      previous?.();
      if (window.YT?.Player) resolve(window.YT);
      else reject(new Error("YouTube player unavailable"));
    };
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${YOUTUBE_API_SCRIPT}"]`);
    if (existing) {
      existing.addEventListener("error", () => {
        window.clearTimeout(timeout);
        reject(new Error("YouTube could not load"));
      }, { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = YOUTUBE_API_SCRIPT;
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error("YouTube could not load"));
    };
    document.head.appendChild(script);
  }).catch((error) => {
    apiPromise = undefined;
    throw error;
  });
  return apiPromise;
}

export default function YouTubePlayer({
  videoId,
  title,
  onStart,
  fillContainer = false,
  loopShort = false,
  shortMode = false,
  paused = false,
  muted = false,
  seekRequest = null,
  onPlaybackState,
  onProgress,
  onError,
  hideErrorFallback = false,
}: {
  videoId: string;
  title: string;
  onStart?: (id: string) => void;
  fillContainer?: boolean;
  loopShort?: boolean;
  shortMode?: boolean;
  paused?: boolean;
  muted?: boolean;
  seekRequest?: { seconds: number; seq: number } | null;
  onPlaybackState?: (state: "playing" | "paused" | "buffering") => void;
  onProgress?: (currentSeconds: number, durationSeconds: number) => void;
  onError?: (code?: number) => void;
  hideErrorFallback?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const playerRef = useRef<Player | null>(null);
  const callback = useRef(onStart);
  const stateCallback = useRef(onPlaybackState);
  const progressCallback = useRef(onProgress);
  const errorCallback = useRef(onError);
  const pausedRef = useRef(paused);
  const mutedRef = useRef(muted);
  const [status, setStatus] = useState<{ videoId: string; ready: boolean; error: boolean }>({ videoId, ready: false, error: false });
  const trackStarts = Boolean(onStart);
  const watchState = Boolean(onPlaybackState || shortMode);
  const ready = status.videoId === videoId && status.ready;
  const error = status.videoId === videoId && status.error;

  useEffect(() => { callback.current = onStart; }, [onStart]);
  useEffect(() => { stateCallback.current = onPlaybackState; }, [onPlaybackState]);
  useEffect(() => { progressCallback.current = onProgress; }, [onProgress]);
  useEffect(() => { errorCallback.current = onError; }, [onError]);
  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { mutedRef.current = muted; }, [muted]);

  useEffect(() => {
    let cancelled = false;
    let player: Player | undefined;
    const track = playbackStartTracker(() => callback.current?.(videoId));
    void loadYouTubeAPI()
      .then((api) => {
        if (cancelled || !container.current) return;
        const mount = document.createElement("div");
        container.current.replaceChildren(mount);
        player = new api.Player(mount, {
          host: "https://www.youtube-nocookie.com",
          videoId,
          width: "100%",
          height: "100%",
          playerVars: {
            autoplay: 1,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
            ...(loopShort || shortMode ? { loop: 1, playlist: videoId } : {}),
            ...(shortMode ? { controls: 0, fs: 0, disablekb: 1, modestbranding: 1, iv_load_policy: 3 } : {}),
          },
          events: {
            onReady: (event) => {
              if (!cancelled) {
                playerRef.current = event.target;
                const iframe = event.target.getIframe?.() ?? container.current?.querySelector("iframe");
                if (iframe) iframe.title = title;
                if (mutedRef.current) event.target.mute?.();
                else event.target.unMute?.();
                setStatus({ videoId, ready: true, error: false });
                if (pausedRef.current) event.target.pauseVideo?.();
                else event.target.playVideo();
              }
            },
            ...(trackStarts || watchState
              ? {
                  onStateChange: (event: { data: number }) => {
                    if (cancelled) return;
                    if (trackStarts) track(event.data);
                    if (event.data === 1) stateCallback.current?.("playing");
                    else if (event.data === 2 || event.data === -1) stateCallback.current?.("paused");
                    else if (event.data === 3) stateCallback.current?.("buffering");
                  },
                }
              : {}),
            onError: (event?: { data?: number }) => {
              if (!cancelled) {
                setStatus({ videoId, ready: false, error: true });
                errorCallback.current?.(event?.data);
              }
            },
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setStatus({ videoId, ready: false, error: true });
          errorCallback.current?.(-1);
        }
      });
    return () => {
      cancelled = true;
      playerRef.current = null;
      player?.destroy();
    };
  }, [videoId, title, trackStarts, watchState, loopShort, shortMode]);

  // Synchronize imperative pause / play state cleanly without recreating the iframe
  useEffect(() => {
    if (!ready || !playerRef.current) return;
    try {
      if (paused) playerRef.current.pauseVideo?.();
      else playerRef.current.playVideo();
    } catch {
      // ignore player transitional state errors
    }
  }, [paused, ready]);

  // Synchronize mute / unmute state cleanly without recreating the iframe
  useEffect(() => {
    if (!ready || !playerRef.current) return;
    try {
      if (muted) playerRef.current.mute?.();
      else playerRef.current.unMute?.();
    } catch {
      // ignore player transitional state errors
    }
  }, [muted, ready]);

  // Execute imperative seek commands cleanly without recreating the iframe
  const seekSeconds = seekRequest?.seconds;
  const seekSeq = seekRequest?.seq;
  useEffect(() => {
    if (!ready || !playerRef.current || seekSeconds === undefined || seekSeq === undefined) return;
    try {
      playerRef.current.seekTo?.(Math.max(0, seekSeconds), true);
    } catch {
      // ignore player transitional state errors
    }
  }, [seekSeconds, seekSeq, ready]);

  // Lightweight playback progress reporter for Shorts interactive scrub bar
  useEffect(() => {
    if (!ready || !shortMode || !progressCallback.current) return;
    const poll = () => {
      try {
        const p = playerRef.current;
        const dur = p?.getDuration?.() ?? 0;
        const cur = p?.getCurrentTime?.() ?? 0;
        if (dur > 0) progressCallback.current?.(Math.max(0, Math.min(dur, cur)), dur);
      } catch {
        // ignore
      }
    };
    poll();
    if (paused) return;
    const id = window.setInterval(poll, 200);
    return () => window.clearInterval(id);
  }, [ready, shortMode, paused]);

  // Auto-rotate landscape on real mobile devices when entering fullscreen for 16:9 videos
  useEffect(() => {
    if (shortMode || fillContainer) return;
    const onFsChange = () => {
      const fsEl = document.fullscreenElement;
      const iframe = container.current?.querySelector("iframe");
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
        unlock?: () => void;
      };
      if (!orientation) return;
      if (fsEl && iframe && (fsEl === iframe || fsEl.contains(iframe))) {
        orientation.lock?.("landscape")?.catch(() => {});
      } else {
        try {
          orientation.unlock?.();
        } catch {
          // ignore unsupported desktop browsers
        }
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, [shortMode, fillContainer]);

  return (
    <>
      <div
        style={
          fillContainer
            ? { position: "relative", width: "100%", height: "100%", background: "transparent" }
            : { position: "relative", width: "100%", aspectRatio: "16 / 9", background: "#081225" }
        }
      >
        <div
          ref={container}
          style={
            shortMode
              ? {
                  position: "absolute",
                  inset: 0,
                  opacity: ready ? 1 : 0,
                  transition: "opacity 220ms ease",
                }
              : { position: "absolute", inset: 0 }
          }
        />
        {!ready && !error && !shortMode && (
          <p role="status" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "white", pointerEvents: "none" }}>
            Opening video...
          </p>
        )}
      </div>
      {error && !hideErrorFallback && (
        <div role="status" style={{ display: "grid", justifyItems: "center", gap: 12, padding: 24, color: "#334155", background: "#f1f5f9", textAlign: "center" }}>
          <p>This video cannot play here right now.</p>
          <a href={youtubeWatchUrl(videoId)} target="_blank" rel="noopener noreferrer" style={{ color: "#0879ec", textDecoration: "underline" }}>
            Watch on YouTube
          </a>
        </div>
      )}
    </>
  );
}
