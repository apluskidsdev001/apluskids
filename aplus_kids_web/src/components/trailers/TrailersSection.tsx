"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  defaultHomeTrailersConfig,
  type AdminVideo,
  type HomeTrailerItem,
  type HomeTrailersConfig,
} from "@/components/admin/adminData";
import { useAdminDisplayContent } from "@/components/admin/useAdminStorage";
import type { CatalogPage, CatalogVideo } from "@/components/watch/youtubeCatalog";
import { resolveApiBaseUrl } from "@/utils/auth";
import TrailerCard from "./TrailerCard";
import TrailerPopup from "./TrailerPopup";
import { getYouTubeId } from "./youtube";

type HomeTrailer = {
  id: string;
  title: string;
  youtubeUrl: string;
  thumbnailUrl?: string;
  type: "Trailer" | "Short" | "Program";
  category: string;
};

function normalizeConfig(raw: unknown): HomeTrailersConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return defaultHomeTrailersConfig;
  const obj = raw as Partial<HomeTrailersConfig>;
  const mode = obj.mode === "auto" || obj.mode === "manual" || obj.mode === "hybrid" ? obj.mode : defaultHomeTrailersConfig.mode;
  const autoSource =
    obj.autoSource === "trailers_first" || obj.autoSource === "latest" || obj.autoSource === "trailers_only"
      ? obj.autoSource
      : defaultHomeTrailersConfig.autoSource;
  const maxItems = typeof obj.maxItems === "number" && Number.isFinite(obj.maxItems) ? Math.max(1, Math.min(20, Math.round(obj.maxItems))) : defaultHomeTrailersConfig.maxItems;
  const title = typeof obj.title === "string" && obj.title.trim() ? obj.title.trim() : defaultHomeTrailersConfig.title;
  const items: HomeTrailerItem[] = Array.isArray(obj.items)
    ? obj.items.filter(
        (item): item is HomeTrailerItem =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof item.id === "string" &&
          typeof item.title === "string" &&
          typeof item.youtubeUrl === "string" &&
          typeof item.active === "boolean",
      ).map((item) => ({
        id: item.id,
        title: item.title,
        youtubeUrl: item.youtubeUrl,
        type: item.type === "Short" || item.type === "Program" ? item.type : "Trailer",
        category: typeof item.category === "string" ? item.category : "",
        active: item.active,
      }))
    : [];
  return { title, mode, autoSource, maxItems, items };
}

function catalogVideoToTrailer(video: CatalogVideo): HomeTrailer {
  const displayTitle = video.customTitle?.trim() || video.title;
  const category = video.programmeName?.trim() || video.categories[0]?.name || video.channelName || "A Plus TV";
  return {
    id: `yt-${video.id}`,
    title: displayTitle,
    youtubeUrl: video.videoUrl || `https://www.youtube.com/watch?v=${video.id}`,
    thumbnailUrl: video.thumbnailUrl || undefined,
    type: video.type,
    category,
  };
}

export default function TrailersSection() {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeTrailer, setActiveTrailer] = useState<HomeTrailer>();
  const [config, setConfig] = useState<HomeTrailersConfig>(defaultHomeTrailersConfig);
  const [syncedTrailers, setSyncedTrailers] = useState<CatalogVideo[]>([]);
  const [syncedLatest, setSyncedLatest] = useState<CatalogVideo[]>([]);
  const [catalogConfigured, setCatalogConfigured] = useState(false);

  const managedVideos = useAdminDisplayContent<AdminVideo[]>(
    "aplus-admin-watch-videos",
    "aplus-published-watch-videos",
    [],
  );

  // Load optional Home Trailers admin curation config (gracefully defaults if never published yet)
  useEffect(() => {
    let cancelled = false;
    const loadConfig = async () => {
      try {
        const isPreview = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("adminPreview") === "1";
        if (isPreview) {
          const draft = window.localStorage.getItem("aplus-admin-home-trailers");
          if (draft) {
            if (!cancelled) setConfig(normalizeConfig(JSON.parse(draft)));
            return;
          }
        }
        const res = await fetch(`${resolveApiBaseUrl()}/api/v1/site-content/aplus-published-home-trailers`, { cache: "no-store" });
        if (!res.ok) return;
        const body = (await res.json()) as { payload?: string };
        if (!cancelled && body.payload) {
          setConfig(normalizeConfig(JSON.parse(body.payload)));
        }
      } catch {
        // Keep safe default config
      }
    };
    void loadConfig();
    window.addEventListener("aplus-content-published", loadConfig);
    return () => {
      cancelled = true;
      window.removeEventListener("aplus-content-published", loadConfig);
    };
  }, []);

  // Load latest synced YouTube trailers & videos from the connected channel
  useEffect(() => {
    if (config.mode === "manual") return;
    const controller = new AbortController();
    const api = resolveApiBaseUrl();

    const loadYouTube = async () => {
      try {
        const [trailerRes, latestRes] = await Promise.all([
          fetch(`${api}/api/v1/youtube/videos?type=Trailer&sort=latest&size=12`, { signal: controller.signal, cache: "no-store" }),
          fetch(`${api}/api/v1/youtube/videos?sort=latest&size=24`, { signal: controller.signal, cache: "no-store" }),
        ]);
        const trailerData = trailerRes.ok ? ((await trailerRes.json()) as CatalogPage<CatalogVideo>) : null;
        const latestData = latestRes.ok ? ((await latestRes.json()) as CatalogPage<CatalogVideo>) : null;
        if (controller.signal.aborted) return;
        setCatalogConfigured(Boolean(trailerData?.catalogConfigured || latestData?.catalogConfigured));
        setSyncedTrailers(Array.isArray(trailerData?.items) ? trailerData.items : []);
        setSyncedLatest(Array.isArray(latestData?.items) ? latestData.items : []);
      } catch {
        // Fallback to manual or legacy videos
      }
    };
    void loadYouTube();
    return () => controller.abort();
  }, [config.mode]);

  const trailers = useMemo<HomeTrailer[]>(() => {
    const seenVideoIds = new Set<string>();
    const result: HomeTrailer[] = [];
    const pushUnique = (item: HomeTrailer) => {
      const ytId = getYouTubeId(item.youtubeUrl);
      const dedupeKey = ytId || item.youtubeUrl;
      if (!dedupeKey || seenVideoIds.has(dedupeKey)) return;
      seenVideoIds.add(dedupeKey);
      result.push(item);
    };

    const manualItems: HomeTrailer[] = config.items
      .filter((item) => item.active && Boolean(getYouTubeId(item.youtubeUrl)))
      .map((item) => ({
        id: item.id,
        title: item.title,
        youtubeUrl: item.youtubeUrl,
        type: item.type,
        category: item.category || "Featured",
      }));

    if (config.mode === "manual") {
      for (const item of manualItems) pushUnique(item);
      return result.slice(0, config.maxItems);
    }

    if (config.mode === "hybrid") {
      for (const item of manualItems) pushUnique(item);
    }

    // Build ordered auto list from synced YouTube channel videos
    const autoList: CatalogVideo[] = [];
    if (config.autoSource === "latest") {
      autoList.push(...syncedLatest);
    } else if (config.autoSource === "trailers_only") {
      autoList.push(...syncedTrailers, ...syncedLatest.filter((v) => v.type === "Short"));
    } else {
      // trailers_first: Trailers first, then Shorts, then latest channel uploads
      autoList.push(
        ...syncedTrailers,
        ...syncedLatest.filter((v) => v.type === "Short"),
        ...syncedLatest,
      );
    }

    for (const video of autoList) {
      if (result.length >= config.maxItems) break;
      pushUnique(catalogVideoToTrailer(video));
    }

    // Fallback to legacy Watch CMS trailers only if no synced channel & no manual videos filled the shelf
    if (result.length === 0 && !catalogConfigured) {
      for (const video of managedVideos) {
        if (result.length >= config.maxItems) break;
        if (!video.active || video.type === "Program") continue;
        pushUnique({
          id: video.id,
          title: video.title,
          youtubeUrl: video.youtubeUrl,
          type: video.type,
          category: video.category,
        });
      }
    }

    return result.slice(0, config.maxItems);
  }, [catalogConfigured, config, managedVideos, syncedLatest, syncedTrailers]);

  function scrollByCards(direction: "left" | "right") {
    scrollerRef.current?.scrollBy({
      left: direction === "left" ? -640 : 640,
      behavior: "smooth",
    });
  }

  return (
    <section className="mobile-content-section w-full bg-white px-5 py-6 md:px-8 md:py-7">
      <div className="mx-auto max-w-[1720px]">
        <div data-scroll-reveal="slide-right" className="mb-5 flex items-center justify-between md:mb-6">
          <h2 className="text-[20px] font-bold leading-none text-[#071B63] md:text-[28px]">
            <span className="md:hidden">{config.title === "Trailers" ? "Top Picks For You" : config.title}</span>
            <span className="hidden md:inline">{config.title}</span>
          </h2>
          <Link href="/watch#watch-library" className="text-[13px] font-bold text-[#0077ff] md:text-[16px]">
            View All
          </Link>
        </div>

        {!trailers.length && <p role="status" className="text-sm text-[#647797]">No trailers have been published yet.</p>}
        <div className="relative">
          {trailers.length > 1 ? (
            <button
              type="button"
              aria-label="Previous trailers"
              onClick={() => scrollByCards("left")}
              className="absolute left-2 top-[92px] z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/80 bg-white/85 text-[#071B63] shadow-[0_10px_24px_rgba(7,27,99,0.14)] backdrop-blur-md transition-transform hover:scale-105 md:grid"
            >
              ‹
            </button>
          ) : null}
          <div
            ref={scrollerRef}
            data-focus-strip
            data-focus-mode="layout"
            data-focus-kind="media"
            className="-mx-5 flex snap-x items-end gap-3 overflow-x-auto overflow-y-hidden px-5 scroll-px-5 scroll-smooth pb-5 [scrollbar-width:none] tablet:-mx-8 tablet:gap-5 tablet:px-8 tablet:scroll-px-8 laptop:gap-6 desktop:gap-7 monitor:gap-8 [&::-webkit-scrollbar]:hidden"
          >
            {trailers.map((trailer, index) => (
              <div
                key={trailer.id}
                data-focus-item
                data-scroll-reveal="pop"
                style={{ "--reveal-delay": `${Math.min(index, 6) * 60}ms` } as CSSProperties}
                className="snap-start"
              >
                <TrailerCard
                  title={trailer.title}
                  youtubeUrl={trailer.youtubeUrl}
                  thumbnailUrl={trailer.thumbnailUrl}
                  type={trailer.type}
                  category={trailer.category}
                  onClick={() => setActiveTrailer(trailer)}
                />
              </div>
            ))}
          </div>
          {trailers.length > 1 ? (
            <button
              type="button"
              aria-label="Next trailers"
              onClick={() => scrollByCards("right")}
              className="absolute right-2 top-[92px] z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/80 bg-white/85 text-[#071B63] shadow-[0_10px_24px_rgba(7,27,99,0.14)] backdrop-blur-md transition-transform hover:scale-105 md:grid"
            >
              ›
            </button>
          ) : null}
        </div>
      </div>

      {activeTrailer ? (
        <TrailerPopup
          title={activeTrailer.title}
          youtubeUrl={activeTrailer.youtubeUrl}
          onClose={() => setActiveTrailer(undefined)}
        />
      ) : null}
    </section>
  );
}
