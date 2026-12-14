"use client";

import Image from "next/image";
import Link from "next/link";
import WatchLayoutEditor from "./WatchLayoutEditor";
import WatchViewInsights from "./WatchViewInsights";
import { defaultWatchCopy, isValidDuration, normalizeWatchLayout, youtubeId, youtubeWatchUrl, type WatchCopy } from "@/components/watch/watchModel";
import ScheduleDragHandle from "./ScheduleDragHandle";
import { useEffect, useMemo, useState } from "react";
import { resolveApiBaseUrl } from "@/utils/auth";
import { defaultCategories, defaultVideos, defaultWeeklySchedule, scheduleDayNames, type AdminVideo, type ScheduleDayName } from "./adminData";
import { makeAdminId, publishAdminKeys, useAdminStorage } from "./useAdminStorage";
import { AdminNotice, useAdminNotice } from "./AdminNotice";

type EditorTab = "Videos" | "Layout & featured" | "Site views" | "Categories" | "TV Schedule" | "Titles";

const defaultCopy: WatchCopy = defaultWatchCopy;

const emptyVideo: Omit<AdminVideo, "id"> = { title: "", youtubeUrl: "", type: "Program", category: "Stories", active: true, programme: "", description: "", duration: "", publishedAt: "" };

function getVideoId(url: string) {
  return youtubeId(url);
}

export default function WatchAdmin() {
  const [catalogConnected, setCatalogConnected] = useState(false);
  useEffect(() => { const controller = new AbortController(); void fetch(`${resolveApiBaseUrl()}/api/v1/youtube/videos?size=1`, { signal: controller.signal }).then(r => r.ok ? r.json() : null).then(d => { if (d) setCatalogConnected(d.catalogConfigured === true); }).catch(() => {}); return () => controller.abort(); }, []);
  const categoriesStore = useAdminStorage("aplus-admin-watch-categories", defaultCategories, "aplus-published-watch-categories");
  const videosStore = useAdminStorage("aplus-admin-watch-videos", defaultVideos, "aplus-published-watch-videos");
  const copyStore = useAdminStorage("aplus-admin-watch-copy", defaultCopy, "aplus-published-watch-copy");
  const scheduleStore = useAdminStorage("aplus-admin-watch-schedule", defaultWeeklySchedule, "aplus-published-watch-schedule");
  const [tab, setTab] = useState<EditorTab>("Videos");
  const [videoForm, setVideoForm] = useState(emptyVideo);
  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categoryIcon, setCategoryIcon] = useState("✨");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<"All" | AdminVideo["type"]>("All");
  const { notice, notify, dismissNotice } = useAdminNotice();
  const [activeScheduleDay, setActiveScheduleDay] = useState<ScheduleDayName>("Monday");
  const [scheduleTime, setScheduleTime] = useState("");
  const [scheduleTitle, setScheduleTitle] = useState("");
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [copyTarget, setCopyTarget] = useState<ScheduleDayName>("Tuesday");
  const [scheduleDrag, setScheduleDrag] = useState<{ source: string | null; target: string | null }>({ source: null, target: null });
  const videoCategory = categoriesStore.value.some(category => category.name === videoForm.category)
    ? videoForm.category : categoriesStore.value[0]?.name ?? "";

  const filteredVideos = useMemo(
    () => videosStore.value.filter((video) => filterType === "All" || video.type === filterType),
    [filterType, videosStore.value],
  );

  function saveVideo() {
    if (!videoCategory) { notify("Add a category before adding a video."); return; }
    if (!videoForm.title.trim() || !getVideoId(videoForm.youtubeUrl)) {
      notify("Add a title and a valid YouTube video link.");
      return;
    }
    if (!isValidDuration(videoForm.duration ?? "")) { notify("Use a duration such as 10:25 or 1:02:30, or leave it blank."); return; }
    const id = getVideoId(videoForm.youtubeUrl);
    if (videosStore.value.some(video => video.id !== editingVideoId && getVideoId(video.youtubeUrl) === id)) { notify("That YouTube video is already in this library. Edit its existing entry instead."); return; }
    const value = { ...videoForm, title: videoForm.title.trim(), youtubeUrl: youtubeWatchUrl(id), category: videoCategory };

    if (editingVideoId) {
      videosStore.setValue((items) => items.map((item) => item.id === editingVideoId ? { ...item, ...value } : item));
      notify("Video updated.");
    } else {
      videosStore.setValue((items) => [{ ...value, id: makeAdminId("video") }, ...items]);
      notify("Video added to the admin playlist.");
    }
    setVideoForm(emptyVideo);
    setEditingVideoId(null);
  }

  function editVideo(video: AdminVideo) {
    setEditingVideoId(video.id);
    setVideoForm({ ...emptyVideo, ...video });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function saveCategory() {
    const name = categoryName.trim();
    if (!name) { notify("Enter a category name."); return; }
    if (name.toLowerCase() === "all" || categoriesStore.value.some(category => category.id !== editingCategoryId && category.name.toLowerCase() === name.toLowerCase())) {
      notify("Choose a unique category name. All is reserved for the public filter."); return;
    }
    if (editingCategoryId) {
      const oldName = categoriesStore.value.find((item) => item.id === editingCategoryId)?.name;
      categoriesStore.setValue((items) => items.map((item) => item.id === editingCategoryId ? { ...item, name: categoryName.trim(), icon: categoryIcon } : item));
      if (oldName) videosStore.setValue((items) => items.map((item) => item.category === oldName ? { ...item, category: categoryName.trim() } : item));
      if (videoForm.category === oldName) setVideoForm(current => ({ ...current, category: name }));
      notify("Category draft updated. Click Publish to update the public Watch page.");
    } else {
      categoriesStore.setValue((items) => [...items, { id: makeAdminId("category"), name: categoryName.trim(), icon: categoryIcon, active: true }]);
      notify("Category added to draft. Click Publish to update the public Watch page.");
    }
    setCategoryName("");
    setCategoryIcon("✨");
    setEditingCategoryId(null);
  }

  function saveScheduleEntry() {
    if (!scheduleTime.trim() || !scheduleTitle.trim()) {
      notify("Add both time and program title.");
      return;
    }
    scheduleStore.setValue((week) => ({
      ...week,
      [activeScheduleDay]: editingScheduleId
        ? week[activeScheduleDay].map((entry) => entry.id === editingScheduleId ? { ...entry, time: scheduleTime.trim(), title: scheduleTitle.trim() } : entry)
        : [...week[activeScheduleDay], { id: makeAdminId("slot"), time: scheduleTime.trim(), title: scheduleTitle.trim() }],
    }));
    notify(editingScheduleId ? "Schedule entry updated." : "Schedule entry added.");
    setScheduleTime("");
    setScheduleTitle("");
    setEditingScheduleId(null);
  }

  function moveScheduleEntry(index: number, direction: -1 | 1) {
    scheduleStore.setValue((week) => {
      const rows = [...week[activeScheduleDay]];
      const target = index + direction;
      if (target < 0 || target >= rows.length) return week;
      [rows[index], rows[target]] = [rows[target], rows[index]];
      return { ...week, [activeScheduleDay]: rows };
    });
  }

  function reorderSchedule(source: string, target: string) {
    scheduleStore.setValue(week => {
      const rows = [...week[activeScheduleDay]];
      const from = rows.findIndex(row => row.id === source);
      const to = rows.findIndex(row => row.id === target);
      if (from < 0 || to < 0 || from === to) return week;
      rows.splice(to, 0, rows.splice(from, 1)[0]);
      return { ...week, [activeScheduleDay]: rows };
    });
    notify("Schedule order updated in draft. Click Publish to update the public schedule.");
  }

  if (!categoriesStore.ready || !videosStore.ready || !copyStore.ready || !scheduleStore.ready) {
    return <p role="status" className="py-8 text-sm text-[#68778D]">Loading Watch settings...</p>;
  }

  return (
    <>
      <div className="flex flex-col gap-4 tablet:flex-row tablet:items-end tablet:justify-between">
        <div>
          <p className="text-[13px] font-medium text-[#2488F4]">Page manager</p>
          <h1 className="mt-1 text-[30px] font-semibold tracking-[-0.03em] tablet:text-[38px]">Watch Page</h1>
          <p className="mt-2 text-[14px] font-normal text-[#6E7C91]">Add, edit, remove and organise Watch page content drafts.</p>
        </div>
        <div data-admin-actions className="flex gap-2">
          <a href="/watch" target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded-[12px] border border-[#D7E2EE] bg-white px-5 text-[13px] font-medium">View published page ↗</a>
          <button type="button" onClick={() => notify("Draft saved locally. Public website was not changed.")} className="h-11 rounded-[12px] bg-[#2488F4] px-5 text-[13px] font-medium text-white">Save draft</button>
          <button type="button" onClick={async () => { try { await publishAdminKeys([{ draft: "aplus-admin-watch-categories", published: "aplus-published-watch-categories", fallbackValue: categoriesStore.value }, { draft: "aplus-admin-watch-videos", published: "aplus-published-watch-videos", fallbackValue: videosStore.value }, { draft: "aplus-admin-watch-copy", published: "aplus-published-watch-copy", fallbackValue: copyStore.value }, { draft: "aplus-admin-watch-schedule", published: "aplus-published-watch-schedule", fallbackValue: scheduleStore.value }]); notify("Watch page published."); } catch (error) { notify(error instanceof Error ? error.message : "Publishing failed. Drafts are retained. Please retry."); } }} className="h-11 rounded-[12px] bg-[#238A55] px-5 text-[13px] font-medium text-white">Publish</button>
        </div>
      </div>

      <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm leading-6 text-blue-900">Automatic imports, synchronized video settings and featured order are managed in <Link className="font-semibold underline" href="/admin/youtube">YouTube Integration</Link>. This editor controls page headings, categories, layout and the TV schedule. Manual video picks apply until a channel is connected.</div>
      <AdminNotice notice={notice} onDismiss={dismissNotice} />

      <div data-admin-tabs className="mt-7 flex gap-2 overflow-x-auto border-b border-[#DCE4ED]">
        {(["Videos", "Layout & featured", "Site views", "Categories", "TV Schedule", "Titles"] as EditorTab[]).map((item) => (
          <button key={item} type="button" onClick={() => setTab(item)} className={`shrink-0 border-b-2 px-5 py-3 text-[14px] font-medium ${tab === item ? "border-[#2488F4] text-[#0877EF]" : "border-transparent text-[#718096]"}`}>{item}</button>
        ))}
      </div>

      {tab === "Videos" ? (
        <section className="mt-6 grid gap-6 desktop:grid-cols-[360px_1fr]">
          <div className="h-fit rounded-[20px] border border-[#E0E7EF] bg-white p-5 shadow-sm">
            <h2 className="text-[18px] font-semibold">{editingVideoId ? "Edit video" : "Add video"}</h2>
            <div className="mt-5 space-y-4">
              <label className="block text-[12px] font-medium text-[#59687E]">Video title<input value={videoForm.title} onChange={(e) => setVideoForm({ ...videoForm, title: e.target.value })} className="mt-1.5 h-11 w-full rounded-[11px] border border-[#D8E2EC] px-3 text-[14px] font-normal outline-none focus:border-[#2488F4]" placeholder="Enter a clear title" /></label>
              <label className="block text-[12px] font-medium text-[#59687E]">YouTube link<input type="url" value={videoForm.youtubeUrl} onChange={event => setVideoForm(current => ({ ...current, youtubeUrl: event.target.value }))} placeholder="https://www.youtube.com/watch?v=..." className="mt-1.5 min-h-11 w-full rounded-[11px] border border-[#D8E2EC] px-3 py-2 text-sm font-normal" /><span className="mt-1.5 block text-xs font-normal leading-5 text-slate-500">Paste a YouTube, Shorts or youtu.be link. The thumbnail is fetched automatically.</span></label>
              <label className="block text-[12px] font-medium text-[#59687E]">Programme name (optional)<input value={videoForm.programme ?? ""} onChange={event => setVideoForm(current => ({ ...current, programme: event.target.value }))} placeholder="e.g. Story Line" className="mt-1.5 min-h-11 w-full rounded-[11px] border border-[#D8E2EC] px-3 py-2 text-sm font-normal" /></label>
              <label className="block text-[12px] font-medium text-[#59687E]">Description (optional)<textarea rows={3} value={videoForm.description ?? ""} onChange={event => setVideoForm(current => ({ ...current, description: event.target.value }))} className="mt-1.5 w-full rounded-[11px] border border-[#D8E2EC] px-3 py-2 text-sm font-normal" /></label>
              <div className="grid grid-cols-2 gap-3"><label className="block text-[12px] font-medium text-[#59687E]">Duration (optional)<input value={videoForm.duration ?? ""} onChange={event => setVideoForm(current => ({ ...current, duration: event.target.value }))} placeholder="10:25" className="mt-1.5 min-h-11 w-full rounded-[11px] border border-[#D8E2EC] px-3 py-2 text-sm font-normal" /></label><label className="block text-[12px] font-medium text-[#59687E]">Published date (optional)<input type="date" value={videoForm.publishedAt ?? ""} onChange={event => setVideoForm(current => ({ ...current, publishedAt: event.target.value }))} className="mt-1.5 min-h-11 w-full rounded-[11px] border border-[#D8E2EC] px-3 py-2 text-sm font-normal" /></label></div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-[12px] font-medium text-[#59687E]">Type<select value={videoForm.type} onChange={(e) => setVideoForm({ ...videoForm, type: e.target.value as AdminVideo["type"] })} className="mt-1.5 h-11 w-full rounded-[11px] border border-[#D8E2EC] bg-white px-3 text-[13px] font-normal"><option>Program</option><option>Trailer</option><option>Short</option></select></label>
                <label className="block text-[12px] font-medium text-[#59687E]">Category<select aria-label="Video category" value={videoCategory} onChange={(e) => setVideoForm({ ...videoForm, category: e.target.value })} className="mt-1.5 h-11 w-full rounded-[11px] border border-[#D8E2EC] bg-white px-3 text-[13px] font-normal">{categoriesStore.value.map((category) => <option key={category.id}>{category.name}</option>)}</select></label>
              </div>
              <label className="flex items-center gap-3 text-[13px] font-normal text-[#526178]"><input type="checkbox" checked={videoForm.active} onChange={(e) => setVideoForm({ ...videoForm, active: e.target.checked })} className="h-4 w-4" />Active in playlist</label>
              {getVideoId(videoForm.youtubeUrl) ? <div className="relative aspect-video overflow-hidden rounded-[13px] bg-[#EAF0F6]"><Image src={`https://i.ytimg.com/vi/${getVideoId(videoForm.youtubeUrl)}/hqdefault.jpg`} alt="Video thumbnail preview" fill className="object-cover" /></div> : null}
              <div className="flex gap-2"><button type="button" onClick={saveVideo} className="h-11 flex-1 rounded-[11px] bg-[#2488F4] text-[13px] font-medium text-white">{editingVideoId ? "Update video" : "Add video"}</button>{editingVideoId ? <button type="button" onClick={() => { setEditingVideoId(null); setVideoForm(emptyVideo); }} className="h-11 rounded-[11px] border border-[#D8E2EC] px-4 text-[13px] font-medium">Cancel</button> : null}</div>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-[18px] font-semibold">Playlist <span className="font-normal text-[#8793A5]">({filteredVideos.length})</span></h2><div className="flex gap-1.5">{(["All", "Program", "Trailer", "Short"] as const).map((type) => <button key={type} type="button" onClick={() => setFilterType(type)} className={`rounded-full px-3 py-2 text-[12px] font-medium ${filterType === type ? "bg-[#2488F4] text-white" : "bg-white text-[#66758B]"}`}>{type}</button>)}</div></div>
            <div className="mt-4 grid gap-4 tablet:grid-cols-2 monitor:grid-cols-3">
              {filteredVideos.map((video) => {
                const videoId = getVideoId(video.youtubeUrl);
                return <article key={video.id} className="overflow-hidden rounded-[18px] border border-[#E0E7EF] bg-white shadow-sm"><div className="relative aspect-video bg-[#EAF0F6]">{videoId ? <Image src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`} alt="" fill className="object-cover" /> : null}<span className="absolute left-2 top-2 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-medium text-[#0877EF]">{video.type}</span></div><div className="p-4"><h3 className="line-clamp-2 min-h-[42px] text-[15px] font-semibold leading-5">{video.title}</h3><div className="mt-3 flex items-center justify-between gap-2"><span className="rounded-full bg-[#F0F4F8] px-2.5 py-1 text-[10px] font-medium text-[#627087]">{video.category}</span><span className={`text-[10px] font-medium ${video.active ? "text-[#238A55]" : "text-[#A16A00]"}`}>{video.active ? "Active" : "Hidden"}</span></div><div className="mt-4 grid grid-cols-3 gap-2"><button type="button" onClick={() => editVideo(video)} className="h-9 rounded-[9px] bg-[#EDF5FF] text-[12px] font-medium text-[#0877EF]">Edit</button><button type="button" onClick={() => videosStore.setValue((items) => items.map((item) => item.id === video.id ? { ...item, active: !item.active } : item))} className="h-9 rounded-[9px] bg-[#F3F5F8] text-[12px] font-medium">{video.active ? "Hide" : "Show"}</button><button type="button" onClick={() => { if (window.confirm(`Remove ${video.title}?`)) { videosStore.setValue((items) => items.filter((item) => item.id !== video.id)); if (editingVideoId === video.id) { setEditingVideoId(null); setVideoForm(emptyVideo); } } }} className="h-9 rounded-[9px] bg-[#FFF0F0] text-[12px] font-medium text-[#D84444]">Remove</button></div></div></article>;
              })}
            </div>
          </div>
        </section>
      ) : null}

      {tab === "Layout & featured" && <WatchLayoutEditor value={normalizeWatchLayout(copyStore.value.layout)} onChange={layout => copyStore.setValue(current => ({ ...current, layout }))} videos={videosStore.value} categories={categoriesStore.value} catalogConnected={catalogConnected} />}
      {tab === "Site views" && <WatchViewInsights videos={videosStore.value} />}

      {tab === "Categories" ? (
        <section className="mt-6 grid gap-6 desktop:grid-cols-[340px_1fr]">
          <div className="h-fit rounded-[20px] border border-[#E0E7EF] bg-white p-5"><h2 className="text-[18px] font-semibold">{editingCategoryId ? "Edit category" : "Add category"}</h2><label className="mt-5 block text-[12px] font-medium text-[#59687E]">Category name<input value={categoryName} onChange={(e) => setCategoryName(e.target.value)} className="mt-1.5 h-11 w-full rounded-[11px] border border-[#D8E2EC] px-3 text-[14px] font-normal" /></label><label className="mt-4 block text-[12px] font-medium text-[#59687E]">Icon or emoji<input value={categoryIcon} onChange={(e) => setCategoryIcon(e.target.value)} className="mt-1.5 h-11 w-full rounded-[11px] border border-[#D8E2EC] px-3 text-[18px] font-normal" /></label><div className="mt-5 flex gap-2"><button type="button" onClick={saveCategory} className="h-11 flex-1 rounded-[11px] bg-[#2488F4] text-[13px] font-medium text-white">{editingCategoryId ? "Update category" : "Add category"}</button>{editingCategoryId ? <button type="button" onClick={() => { setEditingCategoryId(null); setCategoryName(""); setCategoryIcon("✨"); }} className="h-11 rounded-[11px] border border-[#D8E2EC] px-4 text-[13px] font-medium">Cancel</button> : null}</div></div>
          <div className="grid gap-3 tablet:grid-cols-2 monitor:grid-cols-3">{categoriesStore.value.map((category) => <article key={category.id} className="rounded-[17px] border border-[#E0E7EF] bg-white p-4"><div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-[12px] bg-[#F0F6FC] text-[22px]">{category.icon}</span><div className="min-w-0"><h3 className="truncate text-[15px] font-semibold">{category.name}</h3><p className="text-[11px] font-normal text-[#8793A5]">{videosStore.value.filter((video) => video.category === category.name).length} videos</p></div></div><div className="mt-4 grid grid-cols-3 gap-2"><button type="button" onClick={() => { setEditingCategoryId(category.id); setCategoryName(category.name); setCategoryIcon(category.icon); }} className="h-9 rounded-[9px] bg-[#EDF5FF] text-[12px] font-medium text-[#0877EF]">Edit</button><button type="button" onClick={() => categoriesStore.setValue((items) => items.map((item) => item.id === category.id ? { ...item, active: !item.active } : item))} className="h-9 rounded-[9px] bg-[#F3F5F8] text-[12px] font-medium">{category.active ? "Hide" : "Show"}</button><button type="button" onClick={() => { if (window.confirm(`Remove ${category.name}?`)) { categoriesStore.setValue((items) => items.filter((item) => item.id !== category.id)); if (editingCategoryId === category.id) { setEditingCategoryId(null); setCategoryName(""); setCategoryIcon("✨"); } } }} className="h-9 rounded-[9px] bg-[#FFF0F0] text-[12px] font-medium text-[#D84444]">Remove</button></div></article>)}</div>
        </section>
      ) : null}

      {tab === "TV Schedule" ? (
        <section className="mt-6">
          <div className="flex gap-1.5 overflow-x-auto border-b border-[#DCE4ED] pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {scheduleDayNames.map((day) => (
              <button key={day} type="button" onClick={() => { setActiveScheduleDay(day); setCopyTarget(scheduleDayNames.find((item) => item !== day) ?? "Monday"); setEditingScheduleId(null); setScheduleTime(""); setScheduleTitle(""); }} className={`shrink-0 rounded-t-[12px] border border-b-0 px-4 py-3 text-[13px] font-medium ${activeScheduleDay === day ? "border-[#2488F4] bg-[#2488F4] text-white" : "border-[#DCE4ED] bg-white text-[#68778D]"}`}>{day}</button>
            ))}
          </div>

          <div className="mt-5 grid gap-6 desktop:grid-cols-[350px_1fr]">
            <div className="h-fit space-y-5">
              <div className="rounded-[20px] border border-[#E0E7EF] bg-white p-5 shadow-sm">
                <h2 className="text-[18px] font-semibold">{editingScheduleId ? "Edit program slot" : "Add program slot"}</h2>
                <p className="mt-1 text-[12px] font-normal text-[#8490A2]">Editing {activeScheduleDay}</p>
                <label className="mt-5 block text-[12px] font-medium text-[#59687E]">Time<input value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} className="mt-1.5 h-11 w-full rounded-[11px] border border-[#D8E2EC] px-3 text-[14px] font-normal" placeholder="06.00" /></label>
                <label className="mt-4 block text-[12px] font-medium text-[#59687E]">Program title<input value={scheduleTitle} onChange={(e) => setScheduleTitle(e.target.value)} className="mt-1.5 h-11 w-full rounded-[11px] border border-[#D8E2EC] px-3 text-[14px] font-normal" placeholder="Program name" /></label>
                <div className="mt-5 flex gap-2"><button type="button" onClick={saveScheduleEntry} className="h-11 flex-1 rounded-[11px] bg-[#2488F4] text-[13px] font-medium text-white">{editingScheduleId ? "Update slot" : "Add slot"}</button>{editingScheduleId ? <button type="button" onClick={() => { setEditingScheduleId(null); setScheduleTime(""); setScheduleTitle(""); }} className="h-11 rounded-[11px] border border-[#D8E2EC] px-4 text-[13px] font-medium">Cancel</button> : null}</div>
              </div>

              <div className="rounded-[20px] border border-[#E0E7EF] bg-white p-5 shadow-sm">
                <h2 className="text-[16px] font-semibold">Copy day schedule</h2>
                <p className="mt-1 text-[12px] font-normal leading-5 text-[#8490A2]">Replace another day with the current {activeScheduleDay} schedule.</p>
                <select value={copyTarget} onChange={(e) => setCopyTarget(e.target.value as ScheduleDayName)} className="mt-4 h-11 w-full rounded-[11px] border border-[#D8E2EC] bg-white px-3 text-[13px] font-normal">{scheduleDayNames.filter((day) => day !== activeScheduleDay).map((day) => <option key={day}>{day}</option>)}</select>
                <button type="button" onClick={() => { scheduleStore.setValue((week) => ({ ...week, [copyTarget]: week[activeScheduleDay].map((entry) => ({ ...entry, id: makeAdminId("slot") })) })); notify(`${activeScheduleDay} copied to ${copyTarget}.`); }} className="mt-3 h-10 w-full rounded-[10px] bg-[#EEF5FC] text-[12px] font-medium text-[#0877EF]">Copy to {copyTarget}</button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-3"><div><h2 className="text-[18px] font-semibold">{activeScheduleDay} schedule</h2><p className="mt-1 text-[12px] font-normal text-[#8490A2]">{scheduleStore.value[activeScheduleDay].length} program slots · displayed in this order</p></div><button type="button" onClick={() => { if (window.confirm(`Reset ${activeScheduleDay} schedule?`)) scheduleStore.setValue((week) => ({ ...week, [activeScheduleDay]: defaultWeeklySchedule[activeScheduleDay] })); }} className="text-[12px] font-medium text-[#D45B5B]">Reset day</button></div>
              <div className="mt-4 overflow-hidden rounded-[18px] border border-[#E0E7EF] bg-white shadow-sm">
                {scheduleStore.value[activeScheduleDay].map((entry, index) => (
                  <div key={entry.id} data-schedule-id={entry.id} data-schedule-day={activeScheduleDay} className={`grid grid-cols-[108px_1fr] items-center gap-3 px-4 py-3 tablet:grid-cols-[116px_1fr_auto] tablet:px-5 ${scheduleDrag.target === entry.id && scheduleDrag.source !== entry.id ? "bg-[#EDF6FF] ring-2 ring-inset ring-[#2488F4]" : ""} ${scheduleDrag.source === entry.id ? "opacity-50" : ""} ${index < scheduleStore.value[activeScheduleDay].length - 1 ? "border-b border-[#E7EDF3]" : ""}`}>
                    <div className="flex items-center gap-3"><ScheduleDragHandle id={entry.id} day={activeScheduleDay} title={entry.title} onMove={reorderSchedule} onDragChange={(source, target) => setScheduleDrag({ source, target })} /><span className="text-[13px] font-semibold text-[#0877EF]">{entry.time}</span></div>
                    <span className="min-w-0 truncate text-[14px] font-normal text-[#263852]">{entry.title}</span>
                    <div className="col-span-2 flex justify-end gap-1 tablet:col-span-1"><button type="button" onClick={() => moveScheduleEntry(index, -1)} disabled={index === 0} aria-label="Move up" className="grid h-8 w-8 place-items-center rounded-[8px] bg-[#F1F4F7] text-[12px] disabled:opacity-30">↑</button><button type="button" onClick={() => moveScheduleEntry(index, 1)} disabled={index === scheduleStore.value[activeScheduleDay].length - 1} aria-label="Move down" className="grid h-8 w-8 place-items-center rounded-[8px] bg-[#F1F4F7] text-[12px] disabled:opacity-30">↓</button><button type="button" onClick={() => { setEditingScheduleId(entry.id); setScheduleTime(entry.time); setScheduleTitle(entry.title); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="h-8 rounded-[8px] bg-[#EDF5FF] px-2.5 text-[11px] font-medium text-[#0877EF]">Edit</button><button type="button" onClick={() => { if (window.confirm(`Remove ${entry.title}?`)) { scheduleStore.setValue((week) => ({ ...week, [activeScheduleDay]: week[activeScheduleDay].filter((item) => item.id !== entry.id) })); if (editingScheduleId === entry.id) { setEditingScheduleId(null); setScheduleTime(""); setScheduleTitle(""); } } }} className="h-8 rounded-[8px] bg-[#FFF0F0] px-2.5 text-[11px] font-medium text-[#D84444]">Remove</button></div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {tab === "Titles" ? (
        <section className="mt-6 max-w-3xl rounded-[20px] border border-[#E0E7EF] bg-white p-5 tablet:p-6"><h2 className="text-[18px] font-semibold">Watch page titles</h2><p className="mt-1 text-[13px] font-normal text-[#7A879A]">Edit important headings and introduction text without changing the public page yet.</p><div className="mt-6 grid gap-4 tablet:grid-cols-2">{(["pageTitle", "programsTitle", "trailersTitle", "categoriesTitle"] as const).map((field) => <label key={field} className="block text-[12px] font-medium capitalize text-[#59687E]">{field.replace(/([A-Z])/g, " $1")}<input value={copyStore.value[field]} onChange={(e) => copyStore.setValue({ ...copyStore.value, [field]: e.target.value })} className="mt-1.5 h-11 w-full rounded-[11px] border border-[#D8E2EC] px-3 text-[14px] font-normal" /></label>)}<label className="block text-[12px] font-medium text-[#59687E] tablet:col-span-2">Page description<textarea value={copyStore.value.pageDescription} onChange={(e) => copyStore.setValue({ ...copyStore.value, pageDescription: e.target.value })} rows={4} className="mt-1.5 w-full rounded-[11px] border border-[#D8E2EC] p-3 text-[14px] font-normal" /></label></div><button type="button" onClick={() => notify("Watch page title draft updated.")} className="mt-5 h-11 rounded-[11px] bg-[#2488F4] px-5 text-[13px] font-medium text-white">Update title draft</button></section>
      ) : null}
    </>
  );
}
