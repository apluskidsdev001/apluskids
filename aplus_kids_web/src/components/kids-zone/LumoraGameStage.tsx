"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { sitePath } from "@/utils/sitePath";
import type { KidsZoneGameItem } from "./gamesData";

interface LumoraGameStageProps {
  game: KidsZoneGameItem;
}

export default function LumoraGameStage({ game }: LumoraGameStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Prevent accidental page scroll behind the fixed full-viewport game stage
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (stageRef.current?.requestFullscreen) {
        await stageRef.current.requestFullscreen();
      }
    } catch {
      // Some iOS browsers restrict Fullscreen API on non-video containers; stage still fills 100dvh.
    }
  }, []);

  const handleReloadGame = useCallback(() => {
    setFrameLoaded(false);
    setReloadNonce((n) => n + 1);
  }, []);

  const iframeSrc =
    reloadNonce > 0
      ? `${sitePath(game.embedPath)}?r=${reloadNonce}`
      : sitePath(game.embedPath);

  return (
    <div
      ref={stageRef}
      style={{ colorScheme: "only dark" }}
      className="fixed inset-0 z-50 flex h-dvh w-dvw flex-col overflow-hidden bg-[#07111f] text-[#eef6ff] overscroll-none"
    >
      {/* Slim distraction-free top utility bar */}
      <header
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
        className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#0b172a]/95 px-3 py-1.5 backdrop-blur-md sm:px-4"
      >
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <Link
            href={sitePath("/kids-zone/")}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 text-[13px] font-semibold text-white no-underline transition hover:bg-white/20 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
          >
            <svg
              viewBox="0 0 20 20"
              className="h-4 w-4 fill-none stroke-current stroke-[2.2]"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M12.5 5l-5 5 5 5" />
            </svg>
            <span>Kids Zone</span>
          </Link>

          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[14px] font-bold tracking-wide text-[#FFE36E] sm:text-[15px]">
              {game.title}
            </span>
            <span className="hidden truncate text-[12px] font-medium text-white/65 md:inline">
              {game.subtitle} · {game.missionLabel}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleReloadGame}
            title="Reload game"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 text-[12.5px] font-semibold text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
          >
            <svg
              viewBox="0 0 20 20"
              className="h-3.5 w-3.5 fill-none stroke-current stroke-[2]"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.8 9.2A6 6 0 1 1 14 5.2M14 3v2.8h-2.8"
              />
            </svg>
            <span className="hidden sm:inline">Reload</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#0B8ED8] px-3.5 text-[12.5px] font-bold text-white transition hover:bg-[#13A8DF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE36E]"
          >
            <svg
              viewBox="0 0 20 20"
              className="h-3.5 w-3.5 fill-none stroke-current stroke-[2]"
              aria-hidden="true"
            >
              {isFullscreen ? (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M7 3v4H3m14 0h-4V3M3 13h4v4m6 0v-4h4"
                />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 7V3h4m6 0h4v4m0 6v4h-4M7 17H3v-4"
                />
              )}
            </svg>
            <span>{isFullscreen ? "Exit Full" : "Fullscreen"}</span>
          </button>
        </div>
      </header>

      {/* Isolated same-origin WebGL 2 game viewport */}
      <main className="relative flex-1 overflow-hidden bg-[#07111f]">
        {!frameLoaded && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-[#07111f] px-6 text-center"
          >
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#13A8DF]/30 border-t-[#53f0ff]" />
            <div>
              <p className="text-[18px] font-bold tracking-wide text-white">
                Loading {game.title}: {game.subtitle}…
              </p>
              <p className="mt-1 text-[13px] font-medium text-white/65">
                Preparing Willowbrook 3D world &amp; controls
              </p>
            </div>
          </div>
        )}

        <iframe
          ref={iframeRef}
          key={reloadNonce}
          src={iframeSrc}
          title={`${game.title}: ${game.subtitle} — Playable 3D Game`}
          allow="fullscreen; autoplay; gamepad"
          allowFullScreen
          onLoad={() => {
            setFrameLoaded(true);
            iframeRef.current?.focus();
          }}
          className="block h-full w-full border-0 bg-[#07111f]"
        />
      </main>
    </div>
  );
}
