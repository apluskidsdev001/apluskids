"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { playbackPath } from "./youtubeCatalog";
import AdvertisementBanner from "@/components/Advertisements/AdvertisementBox";
import { useAdminDisplayContent } from "@/components/admin/useAdminStorage";
import { scheduleDayNames, type AdminCategory, type AdminVideo, type ScheduleDayName, type ScheduleEntry, type WeeklySchedule } from "@/components/admin/adminData";
import { useWatchViews } from "./useWatchViews";
import { useWatchTheme } from "./WatchTheme";
import YouTubeThumbnail from "./YouTubeThumbnail";
import {
  defaultWatchCopy, filterVideos, formatViews, normalizeWatchLayout, relativeDate,
  scheduleVideo, selectVideos, sortVideos, todaySchedule, visibleYouTubeVideos,
  watchTabs, youtubeId, youtubeWatchUrl, type WatchCopy, type WatchSort, type WatchTab,
} from "./watchModel";
import styles from "./Watch.module.css";

type IconName = "play" | "search" | "arrow" | "grid" | "book" | "spark" | "bolt" | "film" | "tv" | "calendar" | "close" | "more";
export function WatchIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, string> = {
    play: "m9 5 11 7-11 7V5Z", search: "M21 21l-5-5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z",
    arrow: "M4 12h16m-6-6 6 6-6 6", grid: "M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z",
    book: "M3 5c4-2 6-1 9 1 3-2 5-3 9-1v15c-4-2-6-1-9 1-3-2-5-3-9-1V5Zm9 1v15",
    spark: "m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z", bolt: "m14 2-9 12h6l-1 8 9-12h-6l1-8Z",
    film: "M3 3h18v18H3ZM7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4",
    tv: "M8 2l4 4 4-4M3 7h18v13H3ZM8 23h8", calendar: "M4 5h16v16H4ZM8 2v6M16 2v6M4 11h16M8 15h1M14 15h1",
    close: "m6 6 12 12M18 6 6 18", more: "M12 4h.01M12 12h.01M12 20h.01",
  };
  return <svg viewBox="0 0 24 24" fill={name === "play" || name === "grid" || name === "bolt" ? "currentColor" : "none"} stroke="currentColor" strokeWidth={name === "more" ? 4 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
const tabIcons: Record<WatchTab, IconName> = { Discover: "grid", Programmes: "play", Learning: "book", Entertainment: "spark", Shorts: "bolt", Trailers: "film" };
type OpenVideo = (video: AdminVideo, play?: boolean) => void;

function VideoCard({ video, views, now, onOpen, popular = false }: {
  video: AdminVideo; views?: number; now: Date | null; onOpen: OpenVideo; popular?: boolean;
}) {
  const id = youtubeId(video.youtubeUrl);
  const date = now ? relativeDate(video.publishedAt, now) : "";
  return <article className={styles.videoCard}>
    <button type="button" className={styles.cardButton} onClick={() => onOpen(video, true)} aria-label={`Watch ${video.title} video`}>
      <span className={styles.thumbnail}>
        <YouTubeThumbnail key={id} videoId={id} title={video.title} className={styles.thumbnailImage} />
        {video.duration && <span className={styles.duration}>{video.duration}</span>}
        <span className={styles.cardHoverPlay}><WatchIcon name="play" /></span>
      </span>
      <span className={styles.cardTitle}>{popular && <span className={styles.smallPlay}><WatchIcon name="play" /></span>}{popular ? video.programme || video.title : video.title}</span>
    </button>
    <div className={styles.cardBottom}>
      <p className={styles.cardMeta}>{popular ? video.category : <>{typeof views === "number" ? `${formatViews(views)} site ${views === 1 ? "view" : "views"}` : video.category}{date && <><span aria-hidden="true"> · </span>{date}</>}</>}</p>
      {!popular && <details className={styles.cardMenu}><summary aria-label={`More options for ${video.title}`}><WatchIcon name="more" /></summary><div><button type="button" onClick={() => onOpen(video, false)}>More info</button><a href={youtubeWatchUrl(id)} target="_blank" rel="noopener noreferrer">Open on YouTube</a></div></details>}
    </div>
  </article>;
}

function Featured({ videos, label, description, onOpen }: { videos: AdminVideo[]; label: string; description: string; onOpen: OpenVideo }) {
  const [selectedId, setSelectedId] = useState("");
  const featured = videos.find(video => video.id === selectedId) ?? videos[0];
  if (!featured) return null;
  const id = youtubeId(featured.youtubeUrl);
  return <section className={styles.featured} aria-label="Featured programmes">
    <YouTubeThumbnail key={id} videoId={id} title="" large priority sizes="(max-width: 768px) 100vw, 1440px" className={styles.featuredImage} />
    <div className={styles.featuredShade} />
    <div className={styles.featuredCopy}>
      <p className={styles.featuredEyebrow}>{label}</p>
      <h2>{featured.programme || featured.title}</h2>
      <p className={styles.featuredDescription}>{featured.description || description}</p>
      <div className={styles.featuredActions}><button type="button" onClick={() => onOpen(featured, true)} className={styles.watchButton}><WatchIcon name="play" />Watch Now</button><button type="button" onClick={() => onOpen(featured, false)} className={styles.infoButton}>More Info</button></div>
    </div>
    {videos.length > 1 && <div className={styles.featuredDots} aria-label="Choose featured programme">{videos.map((video, index) => <button key={video.id} type="button" aria-label={`Show featured programme ${index + 1}: ${video.programme || video.title}`} aria-pressed={video.id === featured.id} onClick={() => setSelectedId(video.id)} />)}</div>}
  </section>;
}

export default function Watch() {
  const router = useRouter();
  const { theme } = useWatchTheme();
  const categories = useAdminDisplayContent<AdminCategory[]>("aplus-admin-watch-categories", "aplus-published-watch-categories", []);
  const storedVideos = useAdminDisplayContent<AdminVideo[]>("aplus-admin-watch-videos", "aplus-published-watch-videos", []);
  const copy = useAdminDisplayContent<WatchCopy>("aplus-admin-watch-copy", "aplus-published-watch-copy", defaultWatchCopy);
  const schedule = useAdminDisplayContent<WeeklySchedule>("aplus-admin-watch-schedule", "aplus-published-watch-schedule", {} as WeeklySchedule);
  const layout = normalizeWatchLayout(copy.layout);
  const videos = useMemo(() => visibleYouTubeVideos(storedVideos), [storedVideos]);
  const videoIds = useMemo(() => videos.map(video => youtubeId(video.youtubeUrl)).filter(Boolean), [videos]);
  const { counts, available } = useWatchViews(videoIds);
  const [tab, setTab] = useState<WatchTab>("Discover");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [sortOverride, setSortOverride] = useState<WatchSort | null>(null);
  const [limit, setLimit] = useState(15);
  const [now, setNow] = useState<Date | null>(null);
  const [selectedDay, setSelectedDay] = useState<ScheduleDayName | null>(null);
  const onOpen: OpenVideo = (video, play = true) => router.push(`${playbackPath(youtubeId(video.youtubeUrl))}${play ? "" : "#video-description"}`);
  const activeCategories = categories.filter(item => item.active);
  const selectedCategory = activeCategories.some(item => item.name === category) ? category : "All";
  const sort = sortOverride ?? layout.defaultSort;
  const filtered = sortVideos(filterVideos(videos, tab, query, selectedCategory, activeCategories, layout), sort === "popular" && !available ? "latest" : sort, counts);
  const featured = selectVideos(videos, layout.featuredVideoIds, 4);
  const popular = selectVideos(sortVideos(videos, available ? "popular" : "latest", counts), layout.popularVideoIds, 4);
  const today = now ? todaySchedule(schedule, now) : { day: "Monday" as ScheduleDayName, current: schedule.Monday?.[0], next: schedule.Monday?.[1] };
  const activeDay = selectedDay ?? today.day;
  const currentVideo = scheduleVideo(today.current, videos);
  const nextVideo = scheduleVideo(today.next, videos);
  const dayRows = schedule[activeDay] ?? [];
  useEffect(() => {
    const sync = () => setNow(new Date());
    const init = window.setTimeout(sync, 0);
    const timer = window.setInterval(sync, 60000);
    return () => { window.clearTimeout(init); window.clearInterval(timer); };
  }, []);
  const showDiscover = tab === "Discover" && !query.trim() && selectedCategory === "All";
  const tabLabel = (item: WatchTab) => item === "Programmes" ? copy.programsTitle : item === "Trailers" ? copy.trailersTitle : item;
  function openSchedule() { const element = document.getElementById("watch-schedule") as HTMLDetailsElement | null; if (element) { element.open = true; element.scrollIntoView({ behavior: "smooth", block: "start" }); } }
  function openScheduled(entry: ScheduleEntry | undefined) { const video = scheduleVideo(entry, videos); if (video) onOpen(video); else openSchedule(); }
  function clearFilters() { setTab("Discover"); setQuery(""); setCategory("All"); setLimit(15); }

  return <main className={styles.page} data-watch-theme={theme}>
    <div className={styles.shell}>
      {layout.showFeatured && <Featured videos={featured} label={layout.featuredLabel} description={copy.pageDescription} onOpen={onOpen} />}
      <section className={styles.explore} aria-labelledby="watch-hero-title">
        <div className={styles.exploreHeading}><div><h1 id="watch-hero-title">{copy.pageTitle}</h1><p className={styles.introduction}>{copy.pageDescription}</p></div><label className={styles.search}><WatchIcon name="search" /><span className={styles.srOnly}>Search programmes, stories and shorts</span><input type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(15); }} placeholder="Search programmes, stories and shorts..." /></label></div>
        <div className={styles.browseControls}><div className={styles.tabs} role="group" aria-label="Browse videos">{watchTabs.map(item => <button type="button" key={item} aria-pressed={tab === item} onClick={() => { setTab(item); setLimit(15); }}><WatchIcon name={tabIcons[item]} />{tabLabel(item)}</button>)}</div><label className={styles.categorySelect}><span className={styles.srOnly}>{copy.categoriesTitle}</span><select aria-label={copy.categoriesTitle || "Categories"} value={selectedCategory} onChange={event => { setCategory(event.target.value); setLimit(15); }}><option value="All">All categories</option>{activeCategories.map(item => <option key={item.id} value={item.name}>{item.icon && !item.icon.startsWith("/") ? item.icon + " " : ""}{item.name}</option>)}</select></label></div>
      </section>
      {showDiscover && layout.showPopular && popular.length > 0 && <section className={styles.popular} aria-labelledby="watch-popular-title"><div className={styles.sectionHeader}><h2 id="watch-popular-title">{layout.popularTitle}</h2><button type="button" className={styles.textLink} onClick={() => document.getElementById("watch-library")?.scrollIntoView({ behavior: "smooth" })}>View all<WatchIcon name="arrow" /></button></div><div className={styles.popularGrid}>{popular.map(video => <VideoCard key={video.id} video={video} now={now} popular onOpen={onOpen} />)}</div></section>}
      {layout.showToday && <section className={styles.todayStrip} aria-label="On television today"><div className={styles.todayTitle}><WatchIcon name="tv" /><strong>On television today<small>{layout.channelLabel}</small></strong></div><button type="button" className={styles.todayProgramme} onClick={() => openScheduled(today.current)}>{currentVideo && <span className={styles.todayThumb}><YouTubeThumbnail videoId={youtubeId(currentVideo.youtubeUrl)} title="" className={styles.thumbnailImage} /></span>}<span><span className={styles.nowLabel}><span />Now showing</span><strong>{today.current?.title || "Our daily line-up"}</strong><small>{today.current ? "View programme details" : "Explore the full TV schedule"}</small></span></button><button type="button" className={styles.todayProgramme} onClick={() => openScheduled(today.next)}>{nextVideo && <span className={styles.todayThumb}><YouTubeThumbnail videoId={youtubeId(nextVideo.youtubeUrl)} title="" className={styles.thumbnailImage} /></span>}<span><span className={styles.nextLabel}>Up next</span><strong>{today.next?.title || "More stories coming soon"}</strong><small>{today.next ? `Today at ${today.next.time.replace(".", ":")}` : "Find your favourites in the timetable"}</small></span></button><button type="button" className={styles.scheduleLink} onClick={openSchedule}><WatchIcon name="calendar" />Explore full TV schedule<WatchIcon name="arrow" /></button></section>}
      <AdvertisementBanner slot="WATCH_BEFORE_CATEGORIES" />
      <section id="watch-library" className={styles.library} aria-labelledby="watch-library-title"><div className={styles.sectionHeader}><h2 id="watch-library-title">{tab === "Discover" ? layout.allVideosTitle : tabLabel(tab)} <span>({filtered.length.toLocaleString("en")})</span></h2><label className={styles.sort}>Sort by:<select aria-label="Sort videos" value={sort === "popular" && !available ? "latest" : sort} onChange={event => { setSortOverride(event.target.value as WatchSort); setLimit(15); }}><option value="latest">Latest</option><option value="popular" disabled={!available}>Most viewed on site</option><option value="title">Title A–Z</option></select></label></div>
        {filtered.length > 0 ? <div className={styles.videoGrid}>{filtered.slice(0, limit).map(video => <VideoCard key={video.id} video={video} views={layout.showViews ? counts[youtubeId(video.youtubeUrl)] : undefined} now={now} onOpen={onOpen} />)}</div> : <div className={styles.emptyState}><WatchIcon name="search" /><h3>{videos.length ? "No videos match your search." : "New stories are on their way."}</h3><p>{videos.length ? "Try another title, interest or category." : "Come back soon for more A Plus TV programmes."}</p>{videos.length > 0 && <button type="button" onClick={clearFilters}>Clear filters</button>}</div>}
        {filtered.length > limit && <button type="button" className={styles.loadMore} onClick={() => setLimit(value => value + 15)}>Load more videos<WatchIcon name="arrow" /></button>}
        {layout.showViews && available && <p className={styles.viewNote}>Site views count playback starts here on A Plus TV.</p>}
      </section>
      <details id="watch-schedule" className={styles.fullSchedule}><summary><WatchIcon name="calendar" /><span>Full TV schedule<small>{layout.channelLabel} · Sri Lanka time</small></span><WatchIcon name="arrow" /></summary><div className={styles.scheduleBody}><div className={styles.dayTabs} role="group" aria-label="Schedule day">{scheduleDayNames.map(day => <button type="button" aria-label={day} key={day} aria-pressed={day === activeDay} onClick={() => setSelectedDay(day)}>{day}</button>)}</div><div className={styles.scheduleRows}>{dayRows.length ? dayRows.map(entry => { const video = scheduleVideo(entry, videos); return <div className={styles.scheduleRow} key={entry.id} data-schedule-id={entry.id}><time>{entry.time.replace(".", ":")}</time><strong>{entry.title}</strong>{video ? <button type="button" onClick={() => onOpen(video)} aria-label={`Watch ${entry.title}`}><WatchIcon name="play" />Watch</button> : <span>On TV</span>}</div>; }) : <p className={styles.scheduleEmpty}>No programmes scheduled for {activeDay}.</p>}</div></div></details>
    </div>
  </main>;
}
