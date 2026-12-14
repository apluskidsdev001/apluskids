"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  apiFetch,
  getStoredCurrentUser,
  resolveApiBaseUrl,
  type AuthenticatedUser,
} from "@/utils/auth";
import { youtubeWatchUrl } from "@/utils/safeUrl";
import { useAdminDisplayContent } from "@/components/admin/useAdminStorage";
import type { WeeklySchedule } from "@/components/admin/adminData";
import AdvertisementBanner from "@/components/Advertisements/AdvertisementBox";
import {
  defaultWatchCopy,
  normalizeWatchLayout,
  relativeDate,
  formatViews,
  type WatchCopy,
} from "./watchModel";
import type {
  CatalogPage,
  CatalogVideo,
  CatalogOptions,
  CatalogShortsPage,
} from "./youtubeCatalog";
import { durationLabel, playbackPath } from "./youtubeCatalog";
import YouTubeThumbnail from "./YouTubeThumbnail";
import WatchSchedule from "./WatchSchedule";
import { useWatchTheme, WatchThemeToggle } from "./WatchTheme";
import { WatchAuthModal, WatchEmailVerifyModal } from "./WatchAuthModal";
import ShortsViewer from "./ShortsViewer";
import {
  BookmarkIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  ExternalLinkIcon,
  HomeIcon,
  MenuIcon,
  PlayIcon,
  PlaylistsIcon,
  SearchIcon,
  ShortsIcon,
  ThumbUpIcon,
  TrendingIcon,
  TvIcon,
  UserIcon,
} from "./WatchIcons";
import styles from "./Watch.module.css";

const CATEGORY_TABS = new Set(["Stories", "Education", "Songs & Rhymes", "Events", "TV Programs", "Learning", "Entertainment"]);

export function CatalogCard({
  video,
  showViews = true,
  now = null,
  priority = false,
  playlistId,
}: {
  video: CatalogVideo;
  showViews?: boolean;
  now?: Date | null;
  priority?: boolean;
  playlistId?: string;
}) {
  const relDate = now && video.publishedAt ? relativeDate(video.publishedAt, now) : "";
  const isShort = video.type === "Short";
  return (
    <article className={styles.videoCard}>
      <Link href={playbackPath(video.id, playlistId)} className={styles.cardButton}>
        <span className={`${styles.thumbnail} ${isShort ? styles.shortThumbnail : ""}`}>
          <YouTubeThumbnail
            videoId={video.id}
            title=""
            priority={priority}
            className={styles.thumbnailImage}
          />
          {durationLabel(video.durationSeconds) && (
            <span className={styles.duration}>{durationLabel(video.durationSeconds)}</span>
          )}
          {isShort && <span className={styles.shortPillBadge}>SHORTS</span>}
          <span className={styles.cardHoverPlay} aria-hidden="true">
            <PlayIcon size={28} />
          </span>
        </span>
        <h3 className={styles.cardTitle}>{video.title}</h3>
      </Link>
      <p className={styles.cardMeta}>
        {video.programmeName || video.channelName}
        <br />
        {showViews && typeof video.youtubeViews === "number"
          ? `${formatViews(video.youtubeViews)} YouTube views${relDate ? " · " : ""}`
          : ""}
        {relDate}
      </p>
      <a
        className={styles.youtubeCardLink}
        href={youtubeWatchUrl(video.id)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Watch ${video.title} on YouTube`}
      >
        <span>YouTube</span>
        <ExternalLinkIcon size={12} />
      </a>
    </article>
  );
}

function ShortVerticalCard({
  video,
  onOpen,
  priority = false,
}: {
  video: CatalogVideo;
  onOpen: () => void;
  priority?: boolean;
}) {
  return (
    <div className={styles.shortCard}>
      <button type="button" className={styles.shortCardButton} onClick={onOpen}>
        <span className={styles.shortCardPoster}>
          <YouTubeThumbnail
            videoId={video.id}
            title=""
            priority={priority}
            sizes="(max-width: 600px) 48vw, 220px"
            className={styles.shortCardImg}
          />
          <span className={styles.shortCardShade} />
          <span className={styles.shortCardBadge}>SHORTS</span>
          {durationLabel(video.durationSeconds) && (
            <span className={styles.shortCardDuration}>{durationLabel(video.durationSeconds)}</span>
          )}
          <span className={styles.shortCardPlay} aria-hidden="true">
            <PlayIcon size={30} />
          </span>
        </span>
        <strong className={styles.shortCardTitle}>{video.title}</strong>
        <span className={styles.shortCardViews}>
          {typeof video.youtubeViews === "number" ? `${formatViews(video.youtubeViews)} views` : video.channelName}
        </span>
      </button>
    </div>
  );
}

const CHIP_TABS = [
  "Discover",
  "Stories",
  "Education",
  "Songs & Rhymes",
  "Events",
  "TV Programs",
  "Trailers",
  "Popular Videos",
  "Latest Videos",
];

type GuideSection = "home" | "shorts" | "playlists" | "liked" | "saved";

const initialQuery = new URLSearchParams({
  page: "0",
  size: "20",
  search: "",
  category: "",
  channel: "",
  playlist: "",
  sort: "latest",
  featured: "false",
  type: "Regular",
}).toString();

export default function CatalogWatch({
  initial,
  featuredInitial = [],
  shortsInitial = [],
  shortsTotalInitial = 0,
}: {
  initial: CatalogPage<CatalogVideo>;
  featuredInitial?: CatalogVideo[];
  popularInitial?: CatalogVideo[];
  shortsInitial?: CatalogVideo[];
  shortsTotalInitial?: number;
}) {
  const copy = useAdminDisplayContent<WatchCopy>(
    "aplus-admin-watch-copy",
    "aplus-published-watch-copy",
    defaultWatchCopy,
  );
  const schedule = useAdminDisplayContent<WeeklySchedule>(
    "aplus-admin-watch-schedule",
    "aplus-published-watch-schedule",
    {} as WeeklySchedule,
  );
  const layout = normalizeWatchLayout(copy.layout);
  const { theme, toggleTheme } = useWatchTheme();

  const [guideOpen, setGuideOpen] = useState(true);
  const [section, setSection] = useState<GuideSection>("home");
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [authModal, setAuthModal] = useState<{ open: boolean; reason: string; after?: () => void }>({
    open: false,
    reason: "",
  });
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [options, setOptions] = useState<CatalogOptions>({ categories: [], channels: [], playlists: [] });
  const [slide, setSlide] = useState(0);
  const [now, setNow] = useState<Date | null>(null);

  const featured = featuredInitial.filter((v) => v.featured);

  const [tab, setTab] = useState("Discover");
  const [tabEmpty, setTabEmpty] = useState(false);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [category, setCategory] = useState("");
  const [channel, setChannel] = useState("");
  const [playlist, setPlaylist] = useState("");
  const [sort, setSort] = useState<string>(
    layout.defaultSort === "popular" ? "siteViews" : layout.defaultSort,
  );
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);

  // Shorts dedicated tab & vertical feed state
  const [shortsList, setShortsList] = useState<CatalogVideo[]>(shortsInitial);
  const [shortsTotal, setShortsTotal] = useState<number>(shortsTotalInitial);
  const [shortsCursor, setShortsCursor] = useState<string | null>(null);
  const [shortsHasMore, setShortsHasMore] = useState<boolean>(shortsTotalInitial > shortsInitial.length);
  const [shortsSort, setShortsSort] = useState<"latest" | "views">("latest");
  const [shortsLoading, setShortsLoading] = useState(false);
  const [activeShortIndex, setActiveShortIndex] = useState<number | null>(null);

  // Personal Liked / Watch Later library
  const [myVideos, setMyVideos] = useState<CatalogPage<CatalogVideo> | null>(null);
  const [myLoading, setMyLoading] = useState(false);
  const [myPage, setMyPage] = useState(0);

  useEffect(() => {
    const syncUser = () => {
      setUser(typeof getStoredCurrentUser === "function" ? getStoredCurrentUser() : null);
    };
    const t = window.setTimeout(() => {
      setNow(new Date());
      syncUser();
    }, 0);
    window.addEventListener("aplus-auth-changed", syncUser);
    window.addEventListener("aplus:user-updated", syncUser);
    window.addEventListener("aplus-auth-cleared", syncUser);
    window.addEventListener("storage", syncUser);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("aplus-auth-changed", syncUser);
      window.removeEventListener("aplus:user-updated", syncUser);
      window.removeEventListener("aplus-auth-cleared", syncUser);
      window.removeEventListener("storage", syncUser);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(search);
      setPage(0);
    }, 280);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${resolveApiBaseUrl()}/api/v1/youtube/options`, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((raw) => {
        if (!raw || typeof raw !== "object") return;
        const body = raw as Partial<CatalogOptions>;
        setOptions({
          categories: Array.isArray(body.categories) ? body.categories : [],
          channels: Array.isArray(body.channels) ? body.channels : [],
          playlists: Array.isArray(body.playlists) ? body.playlists : [],
        });
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const loadShortsFeed = useCallback(
    async (cursor = "", append = false, sortMode: "latest" | "views" = shortsSort) => {
      setShortsLoading(true);
      try {
        const qs = new URLSearchParams({ sort: sortMode, size: "18" });
        if (cursor) qs.set("cursor", cursor);
        const res = await fetch(`${resolveApiBaseUrl()}/api/v1/youtube/shorts?${qs}`);
        if (!res.ok) throw new Error();
        const body = (await res.json()) as Partial<CatalogShortsPage>;
        const nextItems = Array.isArray(body?.items) ? body.items : [];
        setShortsList((prev) => {
          if (!append) return nextItems;
          const seen = new Set(prev.map((v) => v.id));
          return [...prev, ...nextItems.filter((v) => !seen.has(v.id))];
        });
        setShortsTotal(typeof body?.total === "number" ? body.total : nextItems.length);
        setShortsCursor(typeof body?.nextCursor === "string" ? body.nextCursor : null);
        setShortsHasMore(Boolean(body?.hasMore));
      } catch {
        // Keep existing shorts list if transient failure occurs
      } finally {
        setShortsLoading(false);
      }
    },
    [shortsSort],
  );

  useEffect(() => {
    const onWatchReset = () => {
      setActiveShortIndex(null);
      setSection("home");
      setTab("Discover");
    };
    window.addEventListener("aplus-watch-reset", onWatchReset);
    return () => window.removeEventListener("aplus-watch-reset", onWatchReset);
  }, []);

  useEffect(() => {
    if (section !== "shorts") return;
    const t = window.setTimeout(() => void loadShortsFeed("", false, shortsSort), 0);
    return () => window.clearTimeout(t);
  }, [section, shortsSort, loadShortsFeed]);

  useEffect(() => {
    if (section !== "liked" && section !== "saved") return;
    if (!user) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      setMyLoading(true);
      void apiFetch(`/api/v1/watch/me/library?type=${section}&page=${myPage}&size=20`)
        .then(async (r) => (r.ok ? ((await r.json()) as CatalogPage<CatalogVideo>) : null))
        .then((body) => {
          if (!cancelled && body) setMyVideos(body);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setMyLoading(false);
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [section, user, myPage]);

  const effectiveSort = playlist && sort === "latest" ? "playlist" : sort;
  const params = new URLSearchParams({
    page: String(page),
    size: "20",
    search: debounced,
    category,
    channel,
    playlist,
    sort: effectiveSort,
    featured: String(tab === "Featured Programmes"),
    type:
      debounced.trim()
        ? ""
        : tab === "Shorts"
          ? "Short"
          : tab === "Trailers"
            ? "Trailer"
            : ["Programmes", "Featured Programmes"].includes(tab)
              ? "Program"
              : playlist
                ? ""
                : "Regular",
  }).toString();

  const firstLoad = useRef(true);
  useEffect(() => {
    if (tabEmpty || section === "shorts" || section === "liked" || section === "saved") return;
    if (firstLoad.current) {
      firstLoad.current = false;
      if (params === initialQuery && revision === 0) return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      void fetch(`${resolveApiBaseUrl()}/api/v1/youtube/videos?${params}`, {
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok)
            throw new Error("The video library is temporarily unavailable. Please retry.");
          return response.json() as Promise<CatalogPage<CatalogVideo>>;
        })
        .then(setData)
        .catch((e) => {
          if (!controller.signal.aborted)
            setError(e instanceof Error ? e.message : "Unable to load videos.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [params, revision, tabEmpty, section]);

  function openAuthPrompt(reason: string, after?: () => void) {
    setAuthModal({ open: true, reason, after });
  }

  function selectGuideSection(next: GuideSection) {
    if ((next === "liked" || next === "saved") && !user) {
      openAuthPrompt(
        next === "liked"
          ? "Sign in or join quickly with your mobile number to view your Liked Videos."
          : "Sign in or join quickly with your mobile number to access Watch Later.",
        () => {
          setSection(next);
          setMyPage(0);
        },
      );
      return;
    }
    setSection(next);
    setMyPage(0);
    if (next === "home") {
      setTab("Discover");
      setCategory("");
      setPlaylist("");
      setTabEmpty(false);
      setPage(0);
    } else if (next === "shorts") {
      setTab("Shorts");
    } else if (next === "playlists") {
      setTab("Playlists");
      setCategory("");
      setTabEmpty(false);
      setPage(0);
    }
  }

  function chooseTab(value: string) {
    if (value === "Shorts") {
      setSection("shorts");
      setTab("Shorts");
      return;
    }
    if (value === "Playlists") {
      setSection("playlists");
      setTab("Playlists");
      setCategory("");
      setTabEmpty(false);
      setPage(0);
      return;
    }
    setSection("home");
    setTab(value);
    setPage(0);
    setPlaylist("");
    setSort(value === "Popular Videos" ? "views" : value === "Featured Programmes" ? "featured" : "latest");
    if (CATEGORY_TABS.has(value)) {
      const ids =
        value === "Learning"
          ? layout.learningCategoryIds
          : value === "Entertainment"
            ? layout.entertainmentCategoryIds
            : [];
      const matches = options.categories.filter(
        (c) =>
          ids.includes(c.id) ||
          c.name.toLowerCase() === value.toLowerCase() ||
          (value === "Stories" && (c.id === "stories" || /stor/i.test(c.name))) ||
          (value === "Education" && (c.id === "education" || /educat|learn/i.test(c.name))) ||
          (value === "Songs & Rhymes" && (c.id === "songs" || /song|rhyme|music/i.test(c.name))) ||
          (value === "Events" && (c.id === "events" || /event/i.test(c.name))) ||
          (value === "TV Programs" && (c.id === "tv-programs" || /program/i.test(c.name))) ||
          (value === "Learning" && !ids.length && /learn|educat|school/i.test(c.name)) ||
          (value === "Entertainment" && !ids.length && /entertain|song|music|creativ/i.test(c.name)),
      );
      if (matches.length > 0) {
        setCategory(matches.map((c) => c.id).join(","));
        setTabEmpty(false);
      } else {
        // Direct canonical ID fallback when options haven't loaded yet
        const canonicalMap: Record<string, string> = {
          Stories: "stories",
          Education: "education",
          "Songs & Rhymes": "songs",
          Events: "events",
          "TV Programs": "tv-programs",
        };
        const directId = canonicalMap[value] || "";
        setCategory(directId);
        setTabEmpty(!directId);
      }
    } else {
      setCategory("");
      setTabEmpty(false);
    }
  }

  function clearAllFilters() {
    setSection("home");
    setTab("Discover");
    setTabEmpty(false);
    setSearch("");
    setDebounced("");
    setCategory("");
    setChannel("");
    setPlaylist("");
    setPage(0);
  }

  function openShortsAt(idx: number) {
    if (shortsList.length > 0) {
      setActiveShortIndex(idx);
      if (!shortsCursor && shortsTotal > shortsList.length) {
        void loadShortsFeed("", false, shortsSort);
      }
      return;
    }
    void loadShortsFeed("", false, shortsSort).then(() => {
      setActiveShortIndex(0);
    });
  }

  const displayedData = tabEmpty
    ? { ...data, items: [], total: 0, totalPages: 0, page: 0 }
    : data;
  const hero = featured[slide % Math.max(1, featured.length)];
  const tabLabel = (value: string) =>
    value === "Discover"
      ? "All"
      : value === "Programmes"
        ? copy.programsTitle
        : value === "Trailers"
          ? copy.trailersTitle
          : value;
  const discover =
    section === "home" && tab === "Discover" && !search && !category && !channel && !playlist;
  const hasFilters = Boolean(search || category || channel || playlist || tab !== "Discover");
  const nonEmptyPlaylists = options.playlists.filter((p) => p.videoCount > 0);
  const selectedPlaylistObj = playlist
    ? nonEmptyPlaylists.find((p) => p.id === playlist) ?? null
    : null;

  return (
    <main className={styles.page} data-watch-theme={theme}>
      <div className={styles.ytStudioWrap}>
        {/* YouTube-style collapsible Left Guide Sidebar */}
        <aside
          className={`${styles.ytGuide} ${guideOpen ? styles.ytGuideExpanded : styles.ytGuideCompact}`}
          aria-label="Watch navigation"
        >
          <button
            type="button"
            className={styles.ytGuideToggle}
            onClick={() => setGuideOpen((v) => !v)}
            aria-label={guideOpen ? "Collapse sidebar" : "Expand sidebar"}
            title={guideOpen ? "Collapse menu" : "Expand menu"}
          >
            <MenuIcon size={19} />
            {guideOpen && <span>Watch Menu</span>}
          </button>

          <nav className={styles.ytGuideNav}>
            <button
              type="button"
              className={section === "home" ? styles.ytGuideItemActive : styles.ytGuideItem}
              onClick={() => selectGuideSection("home")}
            >
              <HomeIcon size={19} filled={section === "home"} />
              {guideOpen && <span>Home</span>}
            </button>
            <button
              type="button"
              className={section === "shorts" ? styles.ytGuideItemActive : styles.ytGuideItem}
              onClick={() => selectGuideSection("shorts")}
            >
              <ShortsIcon size={19} filled={section === "shorts"} />
              {guideOpen && (
                <span>
                  Shorts {shortsTotal > 0 ? <em className={styles.guideCount}>{shortsTotal}</em> : null}
                </span>
              )}
            </button>
            <button
              type="button"
              className={section === "playlists" ? styles.ytGuideItemActive : styles.ytGuideItem}
              onClick={() => selectGuideSection("playlists")}
            >
              <PlaylistsIcon size={19} />
              {guideOpen && (
                <span>
                  Playlists{" "}
                  {nonEmptyPlaylists.length > 0 ? (
                    <em className={styles.guideCount}>{nonEmptyPlaylists.length}</em>
                  ) : null}
                </span>
              )}
            </button>

            <hr className={styles.ytGuideDivider} />

            <button
              type="button"
              className={section === "liked" ? styles.ytGuideItemActive : styles.ytGuideItem}
              onClick={() => selectGuideSection("liked")}
            >
              <ThumbUpIcon size={19} filled={section === "liked"} />
              {guideOpen && <span>Liked Videos</span>}
            </button>
            <button
              type="button"
              className={section === "saved" ? styles.ytGuideItemActive : styles.ytGuideItem}
              onClick={() => selectGuideSection("saved")}
            >
              <BookmarkIcon size={19} filled={section === "saved"} />
              {guideOpen && <span>Watch Later</span>}
            </button>

            <hr className={styles.ytGuideDivider} />

            <button
              type="button"
              className={styles.ytGuideItem}
              onClick={() => {
                setSection("home");
                window.setTimeout(() => {
                  const el = document.getElementById("watch-schedule") as HTMLDetailsElement | null;
                  if (el) {
                    el.open = true;
                    el.scrollIntoView({ behavior: "smooth", block: "start" });
                  }
                }, 40);
              }}
            >
              <TvIcon size={19} />
              {guideOpen && <span>TV Schedule</span>}
            </button>
          </nav>

          {guideOpen && (
            <div className={styles.ytGuideFooter}>
              <p>Categories</p>
              <div className={styles.ytGuideCats}>
                {["Stories", "Education", "Songs & Rhymes", "Events", "TV Programs"].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={tab === cat ? styles.ytGuideCatActive : styles.ytGuideCat}
                    onClick={() => chooseTab(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Main YouTube-style Feed Canvas */}
        <div className={styles.ytMain}>
          {/* Studio Top Bar: Responsive Grid for Title, Subtitle, Search, Dark Mode & Account */}
          <header className={styles.ytTopBar}>
            <h1 id="watch-hero-title" className={styles.ytTopHeading}>
              {copy.pageTitle}
            </h1>
            <p className={`${styles.introduction} ${styles.ytTopSubtitle}`}>
              {copy.pageDescription}
            </p>

            <label className={styles.search}>
              <SearchIcon size={17} />
              <span className={styles.srOnly}>Search videos in any language</span>
              <input
                type="search"
                placeholder="Search in English, Sinhala, Tamil..."
                value={search}
                onChange={(e) => {
                  if (section !== "home") setSection("home");
                  if (tab === "Playlists" || tab === "Shorts") setTab("Discover");
                  setSearch(e.target.value);
                }}
              />
              {search && (
                <button
                  type="button"
                  className={styles.searchClear}
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                >
                  <CloseIcon size={15} />
                </button>
              )}
            </label>

            <div className={styles.ytTopActions}>
              <WatchThemeToggle
                theme={theme}
                onToggle={toggleTheme}
                className={styles.themeToggleBtn}
              />

              {user ? (
                <div className={styles.watchUserBar}>
                  <Link href="/profile" className={styles.watchUserPill} title={user.accountHolderName || "Viewer"}>
                    <span className={styles.watchUserAvatar}>
                      {(user.accountHolderName || "AP").slice(0, 2).toUpperCase()}
                    </span>
                    <span className={styles.watchUserName}>{(user.accountHolderName || "Viewer").split(" ")[0]}</span>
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
                      "Join in seconds with your mobile number or sign in to comment, like, and save videos.",
                    )
                  }
                >
                  <UserIcon size={16} />
                  <span>Sign in</span>
                </button>
              )}
            </div>
          </header>

          {/* Mobile quick section tabs */}
          <div className={styles.mobileGuideStrip} role="tablist" aria-label="Watch sections">
            <button
              type="button"
              role="tab"
              aria-selected={section === "home"}
              onClick={() => selectGuideSection("home")}
            >
              <HomeIcon size={16} filled={section === "home"} />
              <span>Home</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === "shorts"}
              onClick={() => selectGuideSection("shorts")}
            >
              <ShortsIcon size={16} filled={section === "shorts"} />
              <span>Shorts</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === "playlists"}
              onClick={() => selectGuideSection("playlists")}
            >
              <PlaylistsIcon size={16} />
              <span>Playlists</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === "liked"}
              onClick={() => selectGuideSection("liked")}
            >
              <ThumbUpIcon size={16} filled={section === "liked"} />
              <span>Liked</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === "saved"}
              onClick={() => selectGuideSection("saved")}
            >
              <BookmarkIcon size={16} filled={section === "saved"} />
              <span>Saved</span>
            </button>
          </div>

          {/* Horizontal YouTube Category Chips (Home feed filters only — no duplicate Shorts/Playlists) */}
          {section === "home" && (
            <div className={styles.browseControls}>
              <div className={styles.tabs} aria-label="Browse videos">
                {CHIP_TABS.map((t) => (
                  <button
                    type="button"
                    key={t}
                    aria-pressed={tab === t}
                    onClick={() => chooseTab(t)}
                  >
                    {tabLabel(t)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* DEDICATED SHORTS TAB */}
          {section === "shorts" && (
            <section className={styles.shortsSection} aria-label="A+ Kids TV Shorts">
              <div className={styles.sectionHeader}>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => { setSection("home"); setTab("Discover"); }}
                    className={styles.textLink}
                    aria-label="Back to normal Watch videos"
                  >
                    ← Back to Watch
                  </button>
                  <h2 className={styles.shortsHeading}>
                    <ShortsIcon size={22} className={styles.shortsHeadingIcon} />
                    Shorts <span>({shortsTotal.toLocaleString()})</span>
                  </h2>
                </div>
                <div className={styles.shortsControls}>
                  {shortsList.length > 0 && (
                    <button
                      type="button"
                      className={styles.playShortsFeedBtn}
                      onClick={() => openShortsAt(0)}
                    >
                      <PlayIcon size={14} />
                      <span>Watch Shorts Feed</span>
                    </button>
                  )}
                  <label className={styles.sort}>
                    <span>Sort by</span>
                    <span className={styles.selectWrap}>
                      <select
                        value={shortsSort}
                        onChange={(e) => setShortsSort(e.target.value as "latest" | "views")}
                        aria-label="Sort Shorts"
                      >
                        <option value="latest">Latest</option>
                        <option value="views">Most viewed</option>
                      </select>
                      <ChevronDownIcon size={15} className={styles.selectChevron} />
                    </span>
                  </label>
                </div>
              </div>

              {shortsLoading && shortsList.length === 0 ? (
                <div className={styles.shortsGrid}>
                  {Array.from({ length: 10 }, (_, i) => (
                    <div key={i} className={styles.shortSkeleton} />
                  ))}
                </div>
              ) : shortsList.length > 0 ? (
                <>
                  <div className={styles.shortsGrid}>
                    {shortsList.map((shortVideo, idx) => (
                      <ShortVerticalCard
                        key={shortVideo.id}
                        video={shortVideo}
                        priority={idx < 10}
                        onOpen={() => openShortsAt(idx)}
                      />
                    ))}
                  </div>
                  {shortsHasMore && (
                    <button
                      type="button"
                      className={styles.loadMore}
                      disabled={shortsLoading}
                      onClick={() => void loadShortsFeed(shortsCursor || "", true, shortsSort)}
                    >
                      {shortsLoading ? "Loading more Shorts..." : "Load more Shorts"}
                    </button>
                  )}
                </>
              ) : (
                <div className={styles.emptyState}>
                  <h3>No Shorts found yet.</h3>
                  <p>Short vertical clips will appear here automatically after sync.</p>
                </div>
              )}
            </section>
          )}

          {/* LIKED VIDEOS / WATCH LATER PERSONAL TABS */}
          {(section === "liked" || section === "saved") && (
            <section className={styles.library} aria-label={section === "liked" ? "Liked Videos" : "Watch Later"}>
              <div className={styles.sectionHeader}>
                <h2>
                  {section === "liked" ? "Liked Videos" : "Watch Later"}{" "}
                  <span>({(myVideos?.total ?? 0).toLocaleString()})</span>
                </h2>
                <button
                  type="button"
                  className={styles.textLink}
                  onClick={() => selectGuideSection("home")}
                >
                  ← Back to Home
                </button>
              </div>
              {myLoading ? (
                <div className={styles.videoGrid}>
                  {Array.from({ length: 8 }, (_, i) => (
                    <div key={i} className={styles.skeleton}>
                      <div />
                      <span />
                      <span />
                    </div>
                  ))}
                </div>
              ) : myVideos && myVideos.items.length > 0 ? (
                <>
                  <div className={styles.videoGrid}>
                    {myVideos.items.map((v, idx) => (
                      <CatalogCard key={v.id} video={v} showViews={layout.showViews} now={now} priority={idx < 8} />
                    ))}
                  </div>
                  {myVideos.totalPages > 1 && (
                    <nav className={styles.pagination} aria-label="Library pages">
                      <button
                        type="button"
                        disabled={myPage === 0}
                        onClick={() => setMyPage((p) => Math.max(0, p - 1))}
                      >
                        ← Previous
                      </button>
                      <span>
                        Page {myVideos.page + 1} of {myVideos.totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={myPage + 1 >= myVideos.totalPages}
                        onClick={() => setMyPage((p) => p + 1)}
                      >
                        Next →
                      </button>
                    </nav>
                  )}
                </>
              ) : (
                <div className={styles.emptyState}>
                  <h3>
                    {section === "liked"
                      ? "You haven't liked any videos yet."
                      : "Your Watch Later list is empty."}
                  </h3>
                  <p>
                    Tap {section === "liked" ? "Like" : "Save"} on any video or Short to keep it here.
                  </p>
                  <button type="button" onClick={() => selectGuideSection("home")}>
                    Explore videos
                  </button>
                </div>
              )}
            </section>
          )}

          {/* HOME & PLAYLISTS VIEW */}
          {(section === "home" || section === "playlists") && (
            <>
              {discover && layout.showFeatured && hero && (
                <section className={styles.featured} aria-label="Featured programmes">
                  <YouTubeThumbnail
                    videoId={hero.id}
                    title=""
                    large
                    priority
                    className={styles.featuredImage}
                    sizes="(max-width: 768px) 100vw, 1440px"
                  />
                  <div className={styles.featuredShade} />
                  <div className={styles.featuredCopy}>
                    <p className={styles.featuredEyebrow}>{layout.featuredLabel}</p>
                    <h2>{hero.programmeName || hero.title}</h2>
                    <p className={styles.featuredDescription}>{(hero.description || "").slice(0, 180)}</p>
                    <div className={styles.featuredActions}>
                      <Link className={styles.watchButton} href={playbackPath(hero.id)}>
                        <PlayIcon size={15} />
                        <span>Watch Now</span>
                      </Link>
                      <Link
                        className={styles.infoButton}
                        href={`${playbackPath(hero.id)}#video-description`}
                      >
                        More Info
                      </Link>
                    </div>
                  </div>
                  {featured.length > 1 && (
                    <div className={styles.featuredDots}>
                      {featured.map((v, i) => (
                        <button
                          type="button"
                          key={v.id}
                          aria-label={`Show ${v.title}`}
                          aria-pressed={i === slide % featured.length}
                          onClick={() => setSlide(i)}
                        />
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Discover Shorts Horizontal 9:16 Rail */}
              {discover && shortsList.length > 0 && (
                <section className={styles.shortsShelf} aria-label="Shorts">
                  <div className={styles.sectionHeader}>
                    <h2 className={styles.shortsHeading}>
                      <ShortsIcon size={22} className={styles.shortsHeadingIcon} />
                      Shorts
                    </h2>
                    <button
                      type="button"
                      className={styles.textLink}
                      onClick={() => selectGuideSection("shorts")}
                    >
                      View all Shorts →
                    </button>
                  </div>
                  <div className={styles.shortsRailRow}>
                    {shortsList.slice(0, 8).map((s, idx) => (
                      <ShortVerticalCard
                        key={s.id}
                        video={s}
                        priority={idx < 8}
                        onOpen={() => openShortsAt(idx)}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Clean 2-Button Quick Access for Popular & Playlists (Desktop + Mobile) */}
              {discover && (
                <section className={styles.quickExploreSection} aria-label="Popular videos and show playlists">
                  <div
                    className={`${styles.quickExploreGrid} ${!layout.showPopular ? styles.quickExploreSingle : ""}`}
                  >
                    {layout.showPopular && (
                      <button
                        type="button"
                        className={`${styles.quickExploreBtn} ${styles.quickExplorePopular}`}
                        onClick={() => {
                          chooseTab("Popular Videos");
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                      >
                        <span className={styles.quickExploreIconPopular} aria-hidden="true">
                          <TrendingIcon size={20} />
                        </span>
                        <span className={styles.quickExploreText}>
                          <strong>{layout.popularTitle}</strong>
                          <small>Most-watched videos</small>
                        </span>
                        <ChevronRightIcon size={18} className={styles.quickExploreArrow} />
                      </button>
                    )}

                    <button
                      type="button"
                      className={`${styles.quickExploreBtn} ${styles.quickExplorePlaylists}`}
                      onClick={() => {
                        selectGuideSection("playlists");
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      <span className={styles.quickExploreIconPlaylists} aria-hidden="true">
                        <PlaylistsIcon size={20} />
                      </span>
                      <span className={styles.quickExploreText}>
                        <strong>
                          Show Playlists
                          {nonEmptyPlaylists.length > 0 && (
                            <em className={styles.quickExploreCount}>{nonEmptyPlaylists.length}</em>
                          )}
                        </strong>
                        <small>Browse all shows &amp; series</small>
                      </span>
                      <ChevronRightIcon size={18} className={styles.quickExploreArrow} />
                    </button>
                  </div>
                </section>
              )}

              {/* Dedicated Playlists Gallery */}
              {section === "playlists" && (
                <section className={styles.playlistsSection} aria-label="Playlists">
                  <div className={styles.sectionHeader}>
                    <div className={styles.sectionHeaderLeading}>
                      <button
                        type="button"
                        onClick={() => selectGuideSection("home")}
                        className={styles.textLink}
                        aria-label="Back to normal Watch videos"
                      >
                        ← Back to Watch
                      </button>
                      <h2>
                        All Playlists <span>({nonEmptyPlaylists.length})</span>
                      </h2>
                    </div>
                  </div>

                  {nonEmptyPlaylists.length > 0 ? (
                    <div className={styles.playlistGrid}>
                      {nonEmptyPlaylists.map((p, idx) => (
                        <button
                          type="button"
                          key={p.id}
                          aria-pressed={playlist === p.id}
                          className={styles.playlistVisualCard}
                          onClick={() => {
                            setPlaylist(p.id);
                            setSort("playlist");
                            setTabEmpty(false);
                            setPage(0);
                            window.setTimeout(() => {
                              document
                                .getElementById("watch-library")
                                ?.scrollIntoView({ behavior: "smooth", block: "start" });
                            }, 50);
                          }}
                        >
                          <span className={styles.playlistThumbBox}>
                            {p.thumbnailUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={p.thumbnailUrl}
                                alt=""
                                loading={idx < 4 ? "eager" : "lazy"}
                                decoding={idx < 4 ? "sync" : "async"}
                                referrerPolicy="no-referrer"
                                className={styles.playlistThumbImg}
                                onError={(event) => {
                                  const img = event.currentTarget;
                                  if (!img.dataset.retried && img.src.includes("maxresdefault")) {
                                    img.dataset.retried = "1";
                                    img.src = img.src.replace("maxresdefault", "hqdefault");
                                    return;
                                  }
                                  img.style.display = "none";
                                }}
                              />
                            ) : (
                              <span className={styles.playlistThumbFallback}>A+ Playlist</span>
                            )}
                            <span className={styles.playlistCountBadge}>
                              <PlaylistsIcon size={13} />
                              <span>{p.videoCount} videos</span>
                            </span>
                          </span>
                          <strong className={styles.playlistCardTitle}>{p.title}</strong>
                          <span className={styles.playlistCardCta}>View playlist →</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className={styles.introduction}>
                      Public playlists will appear after synchronization.
                    </p>
                  )}
                </section>
              )}

              <AdvertisementBanner slot="WATCH_BEFORE_CATEGORIES" />

              {/* Main Video Library Grid */}
              <section
                id="watch-library"
                className={styles.library}
                aria-busy={loading}
                aria-labelledby="watch-library-title"
              >
                <div className={styles.sectionHeader}>
                  <div>
                    <h2 id="watch-library-title">
                      {debounced.trim()
                        ? `Results for "${debounced.trim()}"`
                        : selectedPlaylistObj
                          ? selectedPlaylistObj.title
                          : tab === "Discover"
                            ? layout.allVideosTitle
                            : tabLabel(tab)}{" "}
                      <span>({displayedData.total.toLocaleString()})</span>
                    </h2>
                    {selectedPlaylistObj && displayedData.items.length > 0 && (
                      <Link
                        href={playbackPath(displayedData.items[0].id, selectedPlaylistObj.id)}
                        className={styles.playAllLink}
                      >
                        <PlayIcon size={13} />
                        <span>Play all in playlist queue</span>
                      </Link>
                    )}
                  </div>
                  {(playlist || hasFilters) && (
                    <div className={styles.filterHeaderActions}>
                      {playlist && (
                        <button
                          type="button"
                          onClick={() => {
                            setPlaylist("");
                            setSort("latest");
                            setPage(0);
                          }}
                          className={styles.filterResetBtn}
                        >
                          <CloseIcon size={13} />
                          <span>Clear playlist</span>
                        </button>
                      )}
                      {hasFilters && (
                        <button
                          type="button"
                          onClick={clearAllFilters}
                          className={styles.filterResetBtn}
                        >
                          <CloseIcon size={13} />
                          <span>Reset filters</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className={styles.filterToolbar} role="region" aria-label="Filter and sort videos">
                  <label className={styles.filterField}>
                    <span className={styles.filterFieldLabel}>{copy.categoriesTitle}</span>
                    <span className={styles.selectWrap}>
                      <select
                        value={category}
                        onChange={(e) => {
                          const next = e.target.value;
                          setCategory(next);
                          if (!next && tab !== "Discover" && tab !== "Shorts") {
                            setTab("Discover");
                          }
                          setTabEmpty(false);
                          setPage(0);
                        }}
                      >
                        <option value="">All categories</option>
                        {category.includes(",") && <option value={category}>{tab} categories</option>}
                        {options.categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDownIcon size={15} className={styles.selectChevron} />
                    </span>
                  </label>

                  <label className={styles.filterField}>
                    <span className={styles.filterFieldLabel}>Channel</span>
                    <span className={styles.selectWrap}>
                      <select
                        value={channel}
                        onChange={(e) => {
                          setChannel(e.target.value);
                          setPage(0);
                        }}
                      >
                        <option value="">All channels</option>
                        {options.channels.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDownIcon size={15} className={styles.selectChevron} />
                    </span>
                  </label>

                  <label className={`${styles.filterField} ${styles.filterFieldSort}`}>
                    <span className={styles.filterFieldLabel}>Sort by</span>
                    <span className={styles.selectWrap}>
                      <select
                        value={effectiveSort}
                        onChange={(e) => {
                          setSort(e.target.value);
                          setPage(0);
                        }}
                        aria-label="Sort videos"
                      >
                        {playlist && <option value="playlist">Playlist order</option>}
                        <option value="latest">Latest</option>
                        <option value="oldest">Oldest</option>
                        <option value="views">Most viewed</option>
                        <option value="featured">Featured</option>
                        <option value="title">Title A to Z</option>
                        <option value="siteViews">Most site views</option>
                      </select>
                      <ChevronDownIcon size={15} className={styles.selectChevron} />
                    </span>
                  </label>
                </div>

                {error && (
                  <p role="alert" className={styles.errorMessage}>
                    {error}{" "}
                    <button type="button" onClick={() => setRevision((v) => v + 1)}>
                      Retry
                    </button>
                  </p>
                )}

                {loading ? (
                  <div className={styles.videoGrid} aria-label="Loading videos">
                    {Array.from({ length: 10 }, (_, i) => (
                      <div key={i} className={styles.skeleton}>
                        <div />
                        <span />
                        <span />
                      </div>
                    ))}
                  </div>
                ) : displayedData.items.length ? (
                  <div className={styles.videoGrid}>
                    {displayedData.items.map((v, idx) => (
                      <CatalogCard
                        key={v.id}
                        video={v}
                        showViews={layout.showViews}
                        now={now}
                        priority={idx < 8}
                        playlistId={playlist || undefined}
                      />
                    ))}
                  </div>
                ) : displayedData.suggestions && displayedData.suggestions.length > 0 ? (
                  <div className={styles.suggestionsBlock}>
                    <div className={styles.suggestionBanner} role="status">
                      <div>
                        <h3>
                          No exact match for &ldquo;{debounced.trim()}&rdquo;
                        </h3>
                        <p>
                          {displayedData.suggestionReason === "fuzzy"
                            ? "Here are the closest related videos matching similar words or names."
                            : "Try another spelling or explore popular videos on A Plus TV below."}
                        </p>
                      </div>
                      <button
                        type="button"
                        className={styles.filterResetBtn}
                        onClick={clearAllFilters}
                      >
                        <CloseIcon size={13} />
                        <span>Clear search</span>
                      </button>
                    </div>
                    <div className={styles.videoGrid}>
                      {displayedData.suggestions.map((v) => (
                        <CatalogCard
                          key={v.id}
                          video={v}
                          showViews={layout.showViews}
                          now={now}
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className={styles.emptyState}>
                    <h3>No videos to show yet.</h3>
                    <p>
                      {hasFilters
                        ? "Try another search, tab, or category."
                        : "New A Plus TV programmes will appear here after they are published."}
                    </p>
                    {hasFilters && (
                      <button type="button" onClick={clearAllFilters}>
                        Clear filters
                      </button>
                    )}
                  </div>
                )}

                {displayedData.totalPages > 1 && (
                  <nav className={styles.pagination} aria-label="Video pages">
                    <button
                      type="button"
                      disabled={page === 0 || loading}
                      onClick={() => setPage((v) => Math.max(0, v - 1))}
                    >
                      ← Previous
                    </button>
                    <span>
                      Page {displayedData.page + 1} of {displayedData.totalPages.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      disabled={page + 1 >= displayedData.totalPages || loading}
                      onClick={() => setPage((v) => v + 1)}
                    >
                      Next →
                    </button>
                  </nav>
                )}
              </section>

              <WatchSchedule
                schedule={schedule}
                channel={layout.channelLabel}
                compact={layout.showToday}
              />
            </>
          )}
        </div>
      </div>

      {/* Floating Shorts Button for instant full-screen Shorts viewing */}
      {(shortsList.length > 0 || shortsTotal > 0) &&
        activeShortIndex === null &&
        !authModal.open &&
        !emailModalOpen && (
          <button
            type="button"
            className={styles.shortsFab}
            onClick={() => openShortsAt(0)}
            aria-label="Open full-screen Shorts player"
          >
            <ShortsIcon size={19} />
            <span>Shorts</span>
          </button>
        )}

      {/* Vertical Shorts Player Modal */}
      {activeShortIndex !== null && shortsList.length > 0 && (
        <ShortsViewer
          shorts={shortsList}
          startIndex={activeShortIndex}
          hasMore={shortsHasMore}
          onLoadMore={() => {
            if (!shortsLoading && shortsHasMore) {
              void loadShortsFeed(shortsCursor || "", true, shortsSort);
            }
          }}
          onClose={() => setActiveShortIndex(null)}
          onRequireAuth={openAuthPrompt}
          onOpenEmailVerify={() => setEmailModalOpen(true)}
        />
      )}

      {/* Quick Mobile Login / Join Modal */}
      <WatchAuthModal
        open={authModal.open}
        reason={authModal.reason}
        onClose={() => setAuthModal({ open: false, reason: "" })}
        onAuthenticated={(loggedUser) => {
          setUser(loggedUser);
          authModal.after?.();
        }}
      />

      {/* Deferred Email Add & Verification Modal */}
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
