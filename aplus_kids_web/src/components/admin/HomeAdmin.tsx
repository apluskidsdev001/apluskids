"use client";

import Link from "next/link";
import Image from "next/image";
import MediaUploadField from "./MediaUploadField";
import { useEffect, useRef, useState } from "react";
import {
  defaultHomeHero,
  defaultHomeLiveCard,
  defaultHomeShortcuts,
  defaultHomeTrailersConfig,
  type HomeShortcut,
  type HomeTrailerItem,
  type HomeTrailersConfig,
} from "./adminData";
import {
  makeAdminId,
  publishAdminKeys,
  useAdminStorage,
} from "./useAdminStorage";
import { AdminNotice, useAdminNotice } from "./AdminNotice";
import SpecialEventsAdmin from "./SpecialEventsAdmin";
import type { CatalogPage, CatalogVideo } from "@/components/watch/youtubeCatalog";
import { youtubeId, youtubeThumbnail, youtubeWatchUrl } from "@/components/watch/watchModel";
import { resolveApiBaseUrl } from "@/utils/auth";

type HomeTab =
  | "Hero"
  | "Shortcuts"
  | "Trailers"
  | "Live TV"
  | "Special Events"
  | "Shared Sections";
const emptyShortcut: Omit<HomeShortcut, "id"> = {
  label: "",
  description: "",
  href: "",
  icon: "",
  scene: "auto",
  active: true,
};
const emptyTrailer: Omit<HomeTrailerItem, "id"> = {
  title: "",
  youtubeUrl: "",
  type: "Trailer",
  category: "Stories",
  active: true,
};
const shortcutQuickLinks = [
  { label: "Birthdays", href: "/birthdays" },
  { label: "Kids Champ", href: "/kids-champ" },
  { label: "Kids Zone", href: "/kids-zone" },
  { label: "Watch", href: "/watch" },
  { label: "About / Info", href: "/about-us" },
  { label: "Market", href: "/market" },
];
const inputClass =
  "mt-1.5 h-11 w-full rounded-[11px] border border-[#D8E2EC] bg-white px-3 text-[14px] font-normal outline-none focus:border-[#2488F4]";
const areaClass =
  "mt-1.5 w-full rounded-[11px] border border-[#D8E2EC] bg-white p-3 text-[14px] font-normal outline-none focus:border-[#2488F4]";

export default function HomeAdmin() {
  const heroStore = useAdminStorage("aplus-admin-home-hero", defaultHomeHero);
  const shortcutStore = useAdminStorage(
    "aplus-admin-home-shortcuts",
    defaultHomeShortcuts,
  );
  const liveStore = useAdminStorage(
    "aplus-admin-home-live",
    defaultHomeLiveCard,
  );
  const trailersStore = useAdminStorage<HomeTrailersConfig>(
    "aplus-admin-home-trailers",
    defaultHomeTrailersConfig,
    "aplus-published-home-trailers",
  );
  const [tab, setTab] = useState<HomeTab>("Hero");
  const { notice, notify, dismissNotice } = useAdminNotice();
  const [shortcutForm, setShortcutForm] = useState(emptyShortcut);
  const [editingShortcutId, setEditingShortcutId] = useState<string | null>(
    null,
  );
  const [trailerForm, setTrailerForm] = useState(emptyTrailer);
  const [editingTrailerId, setEditingTrailerId] = useState<string | null>(null);
  const [channelVideos, setChannelVideos] = useState<CatalogVideo[]>([]);
  const [channelPickerOpen, setChannelPickerOpen] = useState(false);
  const [channelLoading, setChannelLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [undoState, setUndoState] = useState<HomeEditorState | null>(null);
  const previousStateRef = useRef<HomeEditorState | null>(null);
  const sessionStateRef = useRef<HomeEditorState | null>(null);
  const restoringRef = useRef(false);
  const [dragItem, setDragItem] = useState<{
    kind: "shortcut" | "trailer";
    id: string;
  } | null>(null);
  const [dropItemId, setDropItemId] = useState<string | null>(null);

  type HomeEditorState = {
    hero: typeof heroStore.value;
    shortcuts: typeof shortcutStore.value;
    live: typeof liveStore.value;
    trailers: typeof trailersStore.value;
  };

  useEffect(() => {
    const current: HomeEditorState = {
      hero: heroStore.value,
      shortcuts: shortcutStore.value,
      live: liveStore.value,
      trailers: trailersStore.value,
    };
    if (previousStateRef.current && isEditing && !restoringRef.current)
      setUndoState(previousStateRef.current);
    previousStateRef.current = current;
  }, [
    heroStore.value,
    isEditing,
    liveStore.value,
    shortcutStore.value,
    trailersStore.value,
  ]);

  function applyEditorState(state: HomeEditorState) {
    restoringRef.current = true;
    previousStateRef.current = state;
    heroStore.setValue(state.hero);
    shortcutStore.setValue(state.shortcuts);
    liveStore.setValue(state.live);
    trailersStore.setValue(state.trailers);
    window.setTimeout(() => {
      restoringRef.current = false;
    }, 0);
  }

  function beginEditing() {
    const current: HomeEditorState = {
      hero: heroStore.value,
      shortcuts: shortcutStore.value,
      live: liveStore.value,
      trailers: trailersStore.value,
    };
    restoringRef.current = true;
    sessionStateRef.current = current;
    previousStateRef.current = current;
    setUndoState(null);
    setIsEditing(true);
    window.setTimeout(() => {
      restoringRef.current = false;
    }, 0);
  }

  async function publishHome() {
    try {
      await publishAdminKeys([
        {
          draft: "aplus-admin-home-hero",
          published: "aplus-published-home-hero",
          fallbackValue: heroStore.value,
        },
        {
          draft: "aplus-admin-home-shortcuts",
          published: "aplus-published-home-shortcuts",
          fallbackValue: shortcutStore.value,
        },
        {
          draft: "aplus-admin-home-live",
          published: "aplus-published-home-live",
          fallbackValue: liveStore.value,
        },
        {
          draft: "aplus-admin-home-trailers",
          published: "aplus-published-home-trailers",
          fallbackValue: trailersStore.value,
        },
      ]);
      setUndoState(null);
      setIsEditing(false);
      notify("Home page published. Returning to view mode.");
      window.setTimeout(() => window.location.reload(), 450);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Publishing failed. Drafts are retained. Please retry.");
    }
  }

  function saveShortcut() {
    if (!shortcutForm.label.trim() || !shortcutForm.href.trim()) {
      return notify("Add a label and destination link.");
    }
    const cleanShortcut: Omit<HomeShortcut, "id"> = {
      label: shortcutForm.label.trim(),
      description: shortcutForm.description?.trim() ?? "",
      href: shortcutForm.href.trim(),
      icon: shortcutForm.icon.trim(),
      scene: shortcutForm.scene ?? "auto",
      active: shortcutForm.active,
    };
    shortcutStore.setValue((items) =>
      editingShortcutId
        ? items.map((item) =>
            item.id === editingShortcutId ? { ...item, ...cleanShortcut } : item,
          )
        : [...items, { ...cleanShortcut, id: makeAdminId("shortcut") }],
    );
    setShortcutForm(emptyShortcut);
    setEditingShortcutId(null);
    notify(editingShortcutId ? "Shortcut updated." : "Shortcut card added.");
  }

  function moveShortcut(index: number, delta: -1 | 1) {
    shortcutStore.setValue((items) => {
      const target = index + delta;
      if (target < 0 || target >= items.length) return items;
      const copy = [...items];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  }

  function saveTrailer() {
    const id = youtubeId(trailerForm.youtubeUrl);
    if (!trailerForm.title.trim() || !id) {
      return notify("Enter a title and a valid YouTube link.");
    }
    const normalizedUrl = youtubeWatchUrl(id);
    const exists = trailersStore.value.items.some(
      (item) => item.id !== editingTrailerId && youtubeId(item.youtubeUrl) === id,
    );
    if (exists) {
      return notify("That YouTube video is already in the Home Trailers list.");
    }
    const entry: Omit<HomeTrailerItem, "id"> = {
      title: trailerForm.title.trim(),
      youtubeUrl: normalizedUrl,
      type: trailerForm.type,
      category: trailerForm.category.trim() || "Featured",
      active: trailerForm.active,
    };
    trailersStore.setValue((current) => ({
      ...current,
      items: editingTrailerId
        ? current.items.map((item) =>
            item.id === editingTrailerId ? { ...item, ...entry } : item,
          )
        : [{ ...entry, id: makeAdminId("home-trailer") }, ...current.items],
    }));
    setTrailerForm(emptyTrailer);
    setEditingTrailerId(null);
    notify(editingTrailerId ? "Home video updated." : "YouTube video added to Home.");
  }

  function moveTrailer(index: number, delta: -1 | 1) {
    trailersStore.setValue((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.items.length) return current;
      const copy = [...current.items];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return { ...current, items: copy };
    });
  }

  async function loadChannelPicker() {
    setChannelPickerOpen((open) => !open);
    if (channelVideos.length > 0 || channelLoading) return;
    setChannelLoading(true);
    try {
      const res = await fetch(`${resolveApiBaseUrl()}/api/v1/youtube/videos?sort=latest&size=16`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as CatalogPage<CatalogVideo>;
        setChannelVideos(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      notify("Could not load synced YouTube videos right now.");
    } finally {
      setChannelLoading(false);
    }
  }

  function pinSyncedVideo(video: CatalogVideo) {
    const exists = trailersStore.value.items.some((item) => youtubeId(item.youtubeUrl) === video.id);
    if (exists) {
      return notify("This YouTube video is already pinned in Home Trailers.");
    }
    const entry: HomeTrailerItem = {
      id: makeAdminId("home-trailer"),
      title: video.customTitle?.trim() || video.title,
      youtubeUrl: youtubeWatchUrl(video.id),
      type: video.type,
      category: video.programmeName?.trim() || video.categories[0]?.name || video.channelName || "A Plus TV",
      active: true,
    };
    trailersStore.setValue((current) => ({
      ...current,
      items: [entry, ...current.items],
    }));
    notify(`Pinned "${entry.title}" to Home.`);
  }

  function reorderItems<T extends { id: string }>(
    items: T[],
    sourceId: string,
    targetId: string,
  ) {
    const copy = [...items];
    const sourceIndex = copy.findIndex((item) => item.id === sourceId);
    const targetIndex = copy.findIndex((item) => item.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex)
      return items;
    const [moved] = copy.splice(sourceIndex, 1);
    copy.splice(targetIndex, 0, moved);
    return copy;
  }

  function finishDrop(kind: "shortcut" | "trailer", targetId: string) {
    if (!dragItem || dragItem.kind !== kind) return;
    if (kind === "shortcut")
      shortcutStore.setValue((items) =>
        reorderItems(items, dragItem.id, targetId),
      );
    else
      trailersStore.setValue((current) => ({
        ...current,
        items: reorderItems(current.items, dragItem.id, targetId),
      }));
    setDragItem(null);
    setDropItemId(null);
  }

  return (
    <>
      <div className="flex flex-col gap-4 tablet:flex-row tablet:items-end tablet:justify-between">
        <div>
          <p className="text-[13px] font-medium text-[#2488F4]">Page manager</p>
          <h1 className="mt-1 text-[30px] font-semibold tracking-[-0.03em] tablet:text-[38px]">
            Home Page
          </h1>
          <p className="mt-2 text-[14px] text-[#6E7C91]">
            Manage Home-only content and open shared Watch content from one
            workspace.
          </p>
        </div>
        <div data-admin-actions className="flex flex-wrap gap-2">
          <a
            href="/?adminPreview=1"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center rounded-[12px] border border-[#D7E2EE] bg-white px-5 text-[13px] font-medium"
          >
            Preview draft ↗
          </a>
          {!isEditing ? (
            <button
              type="button"
              onClick={beginEditing}
              className="h-11 rounded-[12px] bg-[#2488F4] px-5 text-[13px] font-medium text-white"
            >
              Edit Page
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={!undoState}
                onClick={() => {
                  if (undoState) {
                    applyEditorState(undoState);
                    setUndoState(null);
                    notify("Last change undone.");
                  }
                }}
                className="h-11 rounded-[12px] border border-[#D7E2EE] bg-white px-5 text-[13px] font-medium disabled:opacity-40"
              >
                Undo
              </button>
              <button
                type="button"
                onClick={() => {
                  if (sessionStateRef.current)
                    applyEditorState(sessionStateRef.current);
                  setUndoState(null);
                  setIsEditing(false);
                  notify("Editing cancelled.");
                }}
                className="h-11 rounded-[12px] border border-[#E4C9C9] bg-white px-5 text-[13px] font-medium text-[#B34242]"
              >
                Cancel Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setUndoState(null);
                  setIsEditing(false);
                  notify("Home page draft saved locally.");
                }}
                className="h-11 rounded-[12px] bg-[#2488F4] px-5 text-[13px] font-medium text-white"
              >
                Save Draft
              </button>
            </>
          )}
          <button
            type="button"
            onClick={publishHome}
            className="h-11 rounded-[12px] bg-[#238A55] px-5 text-[13px] font-medium text-white"
          >
            Publish
          </button>
        </div>
      </div>
      <AdminNotice notice={notice} onDismiss={dismissNotice} />

      <div data-admin-tabs className="mt-7 flex gap-2 overflow-x-auto border-b border-[#DCE4ED]">
        {(
          [
            "Hero",
            "Shortcuts",
            "Trailers",
            "Live TV",
            "Special Events",
            "Shared Sections",
          ] as HomeTab[]
        ).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={`shrink-0 border-b-2 px-5 py-3 text-[14px] font-medium ${tab === item ? "border-[#2488F4] text-[#0877EF]" : "border-transparent text-[#718096]"}`}
          >
            {item}
          </button>
        ))}
      </div>

      {tab === "Special Events" ? (
        <SpecialEventsAdmin notify={notify} />
      ) : (
        <>
          {!isEditing && tab !== "Shared Sections" ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[#D8E8F7] bg-[#EDF6FF] px-4 py-3 text-[13px] text-[#55708F]">
              <span>
                View mode is active. Click <strong>Edit Page</strong> to unlock Home
                content controls.
              </span>
              {tab === "Shortcuts" ? (
                <button
                  type="button"
                  onClick={() => setTab("Live TV")}
                  className="h-8 rounded-[9px] bg-white px-3 text-[12px] font-semibold text-[#0877EF] shadow-xs"
                >
                  Open Live Card tab
                </button>
              ) : null}
            </div>
          ) : null}

          {tab === "Shared Sections" ? (
            <section className="mt-6 grid gap-5 tablet:grid-cols-2">
              <article className="rounded-[20px] border border-[#D8E8F7] bg-[#EDF6FF] p-6">
                <h2 className="text-[19px] font-semibold text-[#173A68]">
                  YouTube Channel Sync
                </h2>
                <p className="mt-2 text-[13px] leading-6 text-[#55708F]">
                  Home Trailers automatically pull latest videos from your connected YouTube channel. Manage sync settings or pin links in the Trailers tab.
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setTab("Trailers")}
                    className="inline-flex h-10 items-center rounded-[10px] bg-[#2488F4] px-4 text-[13px] font-medium text-white"
                  >
                    Open Home Trailers
                  </button>
                  <Link
                    href="/admin/youtube"
                    className="inline-flex h-10 items-center rounded-[10px] border border-[#B8D7F8] bg-white px-4 text-[13px] font-medium text-[#173A68]"
                  >
                    YouTube Integration
                  </Link>
                </div>
              </article>
              <article className="rounded-[20px] border border-[#E6DCF8] bg-[#F7F1FF] p-6">
                <h2 className="text-[19px] font-semibold text-[#503078]">
                  Home TV Schedule
                </h2>
                <p className="mt-2 text-[13px] leading-6 text-[#725C8E]">
                  Home schedule uses today&apos;s published Watch timetable and
                  automatically selects the current program.
                </p>
                <Link
                  href="/admin/watch"
                  className="mt-5 inline-flex h-10 items-center rounded-[10px] bg-[#8B5CF6] px-4 text-[13px] font-medium text-white"
                >
                  Manage TV schedule
                </Link>
              </article>
            </section>
          ) : (
          <fieldset
            disabled={!isEditing}
            className={!isEditing ? "opacity-75" : ""}
          >
            {tab === "Hero" ? (
              <section className="mt-6 max-w-4xl rounded-[20px] border border-[#E0E7EF] bg-white p-5 tablet:p-6">
                <h2 className="text-[18px] font-semibold">Hero content</h2>
                <div className="mt-5 grid gap-4 tablet:grid-cols-2">
                  {(
                    [
                      "titleLineOne",
                      "titleLineTwo",
                      "titleLineThree",
                      "primaryLabel",
                      "primaryUrl",
                      "secondaryLabel",
                      "secondaryUrl",
                    ] as const
                  ).map((field) => (
                    <label
                      key={field}
                      className="text-[12px] font-medium capitalize text-[#59687E]"
                    >
                      {field.replace(/([A-Z])/g, " $1")}
                      <input
                        value={heroStore.value[field]}
                        onChange={(event) =>
                          heroStore.setValue({
                            ...heroStore.value,
                            [field]: event.target.value,
                          })
                        }
                        className={inputClass}
                      />
                    </label>
                  ))}
                  <label className="text-[12px] font-medium text-[#59687E] tablet:col-span-2">
                    Description
                    <textarea
                      rows={4}
                      value={heroStore.value.description}
                      onChange={(event) =>
                        heroStore.setValue({
                          ...heroStore.value,
                          description: event.target.value,
                        })
                      }
                      className={areaClass}
                    />
                  </label>
                </div>
              </section>
            ) : null}

            {tab === "Shortcuts" ? (
              <section className="mt-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-[#DCE8F6] bg-[#F4F9FF] px-5 py-4">
                  <div>
                    <p className="text-[14px] font-semibold text-[#15305B]">
                      Watch Live card in Shortcuts ({liveStore.value.visible !== false ? "Visible" : "Hidden"})
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#5B7090]">
                      All active shortcut cards below appear on the Homepage alongside the Watch Live card. Hide or show any card anytime.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        liveStore.setValue((current) => ({
                          ...current,
                          visible: current.visible === false,
                        }))
                      }
                      className={`h-9 rounded-[10px] px-3.5 text-[12px] font-semibold ${
                        liveStore.value.visible !== false
                          ? "border border-[#D5E1EE] bg-white text-[#23395B]"
                          : "bg-[#238A55] text-white"
                      }`}
                    >
                      {liveStore.value.visible !== false ? "Hide Watch Live" : "Show Watch Live"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab("Live TV")}
                      className="h-9 rounded-[10px] bg-[#E8F2FF] px-3.5 text-[12px] font-semibold text-[#0877EF]"
                    >
                      Edit Live Card
                    </button>
                  </div>
                </div>

                <div className="grid gap-6 desktop:grid-cols-[360px_1fr]">
                  <div className="h-fit rounded-[20px] border border-[#E0E7EF] bg-white p-5">
                    <h2 className="text-[18px] font-semibold">
                      {editingShortcutId ? "Edit shortcut card" : "Add new shortcut card"}
                    </h2>
                    <label className="mt-4 block text-[12px] font-medium text-[#59687E]">
                      Card title
                      <input
                        value={shortcutForm.label}
                        onChange={(event) =>
                          setShortcutForm({ ...shortcutForm, label: event.target.value })
                        }
                        placeholder="e.g. Birthdays, Kids Champ, Watch"
                        className={inputClass}
                      />
                    </label>
                    <label className="mt-4 block text-[12px] font-medium text-[#59687E]">
                      Description
                      <input
                        value={shortcutForm.description ?? ""}
                        onChange={(event) =>
                          setShortcutForm({ ...shortcutForm, description: event.target.value })
                        }
                        placeholder="Short subtitle shown under the card title"
                        className={inputClass}
                      />
                    </label>
                    <label className="mt-4 block text-[12px] font-medium text-[#59687E]">
                      Link destination
                      <input
                        value={shortcutForm.href}
                        onChange={(event) =>
                          setShortcutForm({ ...shortcutForm, href: event.target.value })
                        }
                        placeholder="/kids-zone or https://..."
                        className={inputClass}
                      />
                    </label>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {shortcutQuickLinks.map((preset) => (
                        <button
                          key={preset.href}
                          type="button"
                          onClick={() =>
                            setShortcutForm((current) => ({
                              ...current,
                              href: preset.href,
                              label: current.label || preset.label,
                            }))
                          }
                          className="rounded-full border border-[#D9E6F4] bg-[#F7FAFE] px-2.5 py-1 text-[11px] font-medium text-[#37537A] hover:border-[#2488F4] hover:text-[#0877EF]"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <label className="mt-4 block text-[12px] font-medium text-[#59687E]">
                      Built-in illustration (used when no custom image is uploaded)
                      <select
                        value={shortcutForm.scene ?? "auto"}
                        onChange={(event) =>
                          setShortcutForm({
                            ...shortcutForm,
                            scene: event.target.value as HomeShortcut["scene"],
                          })
                        }
                        className={inputClass}
                      >
                        <option value="auto">Auto (based on title/link)</option>
                        <option value="birthday">Birthday Cake</option>
                        <option value="art">Creative Art &amp; Easel</option>
                        <option value="tv">A+ Kids TV</option>
                      </select>
                    </label>
                    <div className="mt-4">
                      <MediaUploadField
                        label="Custom card image (optional)"
                        kind="image"
                        value={shortcutForm.icon}
                        onChange={(url) =>
                          setShortcutForm((current) => ({
                            ...current,
                            icon: url,
                          }))
                        }
                      />
                    </div>
                    <label className="mt-4 flex items-center gap-2.5 text-[13px] text-[#4C607D]">
                      <input
                        type="checkbox"
                        checked={shortcutForm.active}
                        onChange={(event) =>
                          setShortcutForm({ ...shortcutForm, active: event.target.checked })
                        }
                        className="h-4 w-4"
                      />
                      Show this card on Homepage
                    </label>
                    <div className="mt-5 flex gap-2">
                      <button
                        type="button"
                        onClick={saveShortcut}
                        className="h-11 flex-1 rounded-[11px] bg-[#2488F4] text-[13px] font-medium text-white"
                      >
                        {editingShortcutId ? "Update card" : "Add shortcut card"}
                      </button>
                      {editingShortcutId ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingShortcutId(null);
                            setShortcutForm(emptyShortcut);
                          }}
                          className="h-11 rounded-[11px] border border-[#D8E2EC] px-4 text-[13px] font-medium"
                        >
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid h-fit gap-3 tablet:grid-cols-2">
                    {shortcutStore.value.map((item, index) => (
                      <article
                        key={item.id}
                        data-home-drag-id={item.id}
                        draggable={isEditing}
                        onDragStart={() => {
                          setDragItem({ kind: "shortcut", id: item.id });
                          setDropItemId(item.id);
                        }}
                        onDragOver={(event) => {
                          event.preventDefault();
                          setDropItemId(item.id);
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          finishDrop("shortcut", item.id);
                        }}
                        onDragEnd={() => {
                          setDragItem(null);
                          setDropItemId(null);
                        }}
                        className={`rounded-[17px] border p-4 transition-colors ${dropItemId === item.id && dragItem?.id !== item.id ? "border-[#2488F4] bg-[#EDF6FF] ring-2 ring-[#2488F4]/20" : "border-[#E0E7EF] bg-white"}`}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            aria-label={`Drag ${item.label}`}
                            onTouchStart={() => {
                              setDragItem({ kind: "shortcut", id: item.id });
                              setDropItemId(item.id);
                            }}
                            onTouchMove={(event) => {
                              const touch = event.touches[0];
                              const target = document
                                .elementFromPoint(touch.clientX, touch.clientY)
                                ?.closest<HTMLElement>("[data-home-drag-id]")
                                ?.dataset.homeDragId;
                              if (target) setDropItemId(target);
                            }}
                            onTouchEnd={() => {
                              if (dropItemId) finishDrop("shortcut", dropItemId);
                            }}
                            className="grid h-9 w-9 shrink-0 cursor-grab touch-none place-items-center rounded-[9px] bg-[#F1F5F9] text-[18px] text-[#718096]"
                          >
                            ⋮⋮
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="truncate text-[15px] font-semibold">
                                {item.label}
                              </h3>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  item.active
                                    ? "bg-[#E9F9F0] text-[#1D7F4C]"
                                    : "bg-[#F2F4F8] text-[#6B7A90]"
                                }`}
                              >
                                {item.active ? "Visible" : "Hidden"}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-[11px] text-[#7A879A]">
                              {item.description || "No description"}
                            </p>
                            <p className="mt-1 truncate text-[10px] text-[#9AA5B5]">
                              {item.href}{item.icon ? ` · ${item.icon}` : " · Built-in artwork"}
                            </p>
                          </div>
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={index === 0}
                            aria-label="Move up"
                            onClick={() => moveShortcut(index, -1)}
                            className="rounded-[8px] bg-[#F3F5F8] px-2.5 py-2 text-[11px] disabled:opacity-35"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            disabled={index === shortcutStore.value.length - 1}
                            aria-label="Move down"
                            onClick={() => moveShortcut(index, 1)}
                            className="rounded-[8px] bg-[#F3F5F8] px-2.5 py-2 text-[11px] disabled:opacity-35"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingShortcutId(item.id);
                              setShortcutForm({
                                label: item.label,
                                description: item.description ?? "",
                                href: item.href,
                                icon: item.icon,
                                scene: item.scene ?? "auto",
                                active: item.active,
                              });
                            }}
                            className="rounded-[8px] bg-[#EDF5FF] px-3 py-2 text-[11px] text-[#0877EF]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              shortcutStore.setValue((items) =>
                                items.map((row) =>
                                  row.id === item.id
                                    ? { ...row, active: !row.active }
                                    : row,
                                ),
                              )
                            }
                            className="rounded-[8px] bg-[#F3F5F8] px-3 py-2 text-[11px]"
                          >
                            {item.active ? "Hide" : "Show"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              shortcutStore.setValue((items) =>
                                items.filter((row) => row.id !== item.id),
                              );
                              if (editingShortcutId === item.id) {
                                setEditingShortcutId(null);
                                setShortcutForm(emptyShortcut);
                              }
                            }}
                            className="rounded-[8px] bg-[#FFF0F0] px-3 py-2 text-[11px] text-[#D84444]"
                          >
                            Remove
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              </section>
            ) : null}

            {tab === "Trailers" ? (
              <section className="mt-6 space-y-6">
                <div className="rounded-[20px] border border-[#E0E7EF] bg-white p-5 tablet:p-6">
                  <h2 className="text-[18px] font-semibold">Home Trailers &amp; YouTube source</h2>
                  <p className="mt-1 text-[13px] text-[#68778D]">
                    Automatically load the latest trailers from your connected YouTube channel, pin specific YouTube links first, or show only manually selected videos.
                  </p>
                  <div className="mt-5 grid gap-4 tablet:grid-cols-3">
                    <label className="text-[12px] font-medium text-[#59687E]">
                      Section heading
                      <input
                        value={trailersStore.value.title}
                        onChange={(event) =>
                          trailersStore.setValue((current) => ({
                            ...current,
                            title: event.target.value,
                          }))
                        }
                        placeholder="Trailers"
                        className={inputClass}
                      />
                    </label>
                    <label className="text-[12px] font-medium text-[#59687E]">
                      Display mode
                      <select
                        value={trailersStore.value.mode}
                        onChange={(event) =>
                          trailersStore.setValue((current) => ({
                            ...current,
                            mode: event.target.value as HomeTrailersConfig["mode"],
                          }))
                        }
                        className={inputClass}
                      >
                        <option value="hybrid">Pinned links first + Auto latest YT</option>
                        <option value="auto">Auto latest YouTube only</option>
                        <option value="manual">Manual YouTube links only</option>
                      </select>
                    </label>
                    <label className="text-[12px] font-medium text-[#59687E]">
                      Max cards shown on Home
                      <select
                        value={String(trailersStore.value.maxItems)}
                        onChange={(event) =>
                          trailersStore.setValue((current) => ({
                            ...current,
                            maxItems: Number(event.target.value) || 10,
                          }))
                        }
                        className={inputClass}
                      >
                        {[4, 6, 8, 10, 12, 16].map((n) => (
                          <option key={n} value={n}>{n} videos</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {trailersStore.value.mode !== "manual" ? (
                    <label className="mt-4 block max-w-md text-[12px] font-medium text-[#59687E]">
                      Auto-load preference (from synced YouTube channel)
                      <select
                        value={trailersStore.value.autoSource}
                        onChange={(event) =>
                          trailersStore.setValue((current) => ({
                            ...current,
                            autoSource: event.target.value as HomeTrailersConfig["autoSource"],
                          }))
                        }
                        className={inputClass}
                      >
                        <option value="trailers_first">Trailers &amp; Shorts first, then latest uploads</option>
                        <option value="latest">Latest channel uploads (all types)</option>
                        <option value="trailers_only">Trailers &amp; Shorts only</option>
                      </select>
                    </label>
                  ) : null}
                </div>

                <div className="grid gap-6 desktop:grid-cols-[360px_1fr]">
                  <div className="h-fit rounded-[20px] border border-[#E0E7EF] bg-white p-5">
                    <h3 className="text-[17px] font-semibold">
                      {editingTrailerId ? "Edit pinned YouTube video" : "Add YouTube video link"}
                    </h3>
                    <p className="mt-1 text-[12px] text-[#7A879A]">
                      Paste any YouTube watch, Shorts, or youtu.be link to feature it on the Homepage.
                    </p>
                    <label className="mt-4 block text-[12px] font-medium text-[#59687E]">
                      YouTube link
                      <input
                        type="url"
                        value={trailerForm.youtubeUrl}
                        onChange={(event) =>
                          setTrailerForm((current) => ({ ...current, youtubeUrl: event.target.value }))
                        }
                        placeholder="https://www.youtube.com/watch?v=..."
                        className={inputClass}
                      />
                    </label>
                    {youtubeId(trailerForm.youtubeUrl) ? (
                      <div className="relative mt-3 aspect-video overflow-hidden rounded-[12px] bg-[#EAF0F6]">
                        <Image
                          src={youtubeThumbnail(youtubeId(trailerForm.youtubeUrl))}
                          alt="YouTube thumbnail preview"
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      </div>
                    ) : null}
                    <label className="mt-4 block text-[12px] font-medium text-[#59687E]">
                      Video title
                      <input
                        value={trailerForm.title}
                        onChange={(event) =>
                          setTrailerForm((current) => ({ ...current, title: event.target.value }))
                        }
                        placeholder="e.g. Story Line Season 2 Trailer"
                        className={inputClass}
                      />
                    </label>
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <label className="text-[12px] font-medium text-[#59687E]">
                        Badge type
                        <select
                          value={trailerForm.type}
                          onChange={(event) =>
                            setTrailerForm((current) => ({
                              ...current,
                              type: event.target.value as HomeTrailerItem["type"],
                            }))
                          }
                          className={inputClass}
                        >
                          <option value="Trailer">Trailer</option>
                          <option value="Short">Short</option>
                          <option value="Program">Program</option>
                        </select>
                      </label>
                      <label className="text-[12px] font-medium text-[#59687E]">
                        Category tag
                        <input
                          value={trailerForm.category}
                          onChange={(event) =>
                            setTrailerForm((current) => ({ ...current, category: event.target.value }))
                          }
                          placeholder="Stories"
                          className={inputClass}
                        />
                      </label>
                    </div>
                    <label className="mt-4 flex items-center gap-2.5 text-[13px] text-[#4C607D]">
                      <input
                        type="checkbox"
                        checked={trailerForm.active}
                        onChange={(event) =>
                          setTrailerForm((current) => ({ ...current, active: event.target.checked }))
                        }
                        className="h-4 w-4"
                      />
                      Visible on Homepage
                    </label>
                    <div className="mt-5 flex gap-2">
                      <button
                        type="button"
                        onClick={saveTrailer}
                        className="h-11 flex-1 rounded-[11px] bg-[#2488F4] text-[13px] font-medium text-white"
                      >
                        {editingTrailerId ? "Update video" : "Add YouTube card"}
                      </button>
                      {editingTrailerId ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTrailerId(null);
                            setTrailerForm(emptyTrailer);
                          }}
                          className="h-11 rounded-[11px] border border-[#D8E2EC] px-4 text-[13px] font-medium"
                        >
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-[#DCE8F6] bg-[#F5FAFF] px-4 py-3">
                      <p className="text-[13px] font-medium text-[#1D3964]">
                        Pinned manual YouTube cards ({trailersStore.value.items.length})
                      </p>
                      <button
                        type="button"
                        onClick={loadChannelPicker}
                        className="h-9 rounded-[10px] bg-white px-3.5 text-[12px] font-semibold text-[#0877EF] shadow-sm ring-1 ring-[#D5E6FA] hover:bg-[#EDF6FF]"
                      >
                        {channelPickerOpen ? "Hide channel picker" : "Pick from synced YouTube videos"}
                      </button>
                    </div>

                    {channelPickerOpen ? (
                      <div className="rounded-[18px] border border-[#DCE8F6] bg-white p-4">
                        <p className="text-[12px] font-semibold text-[#4B6080]">
                          Latest videos from your connected YouTube channel — click to pin to Home:
                        </p>
                        {channelLoading ? (
                          <p className="py-4 text-[13px] text-[#7A879A]">Loading synced YouTube videos...</p>
                        ) : channelVideos.length === 0 ? (
                          <p className="py-4 text-[13px] text-[#7A879A]">
                            No synced YouTube videos found yet. Import your channel in{" "}
                            <Link href="/admin/youtube" className="font-semibold text-[#0877EF] underline">
                              YouTube Integration
                            </Link>
                            .
                          </p>
                        ) : (
                          <div className="mt-3 grid max-h-[320px] gap-2.5 overflow-y-auto pr-1 tablet:grid-cols-2">
                            {channelVideos.map((video) => {
                              const alreadyPinned = trailersStore.value.items.some(
                                (item) => youtubeId(item.youtubeUrl) === video.id,
                              );
                              return (
                                <div
                                  key={video.id}
                                  className="flex items-center gap-3 rounded-[12px] border border-[#E5EDF6] p-2.5"
                                >
                                  <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-[8px] bg-[#EAF0F6]">
                                    <Image
                                      src={video.thumbnailUrl || youtubeThumbnail(video.id)}
                                      alt=""
                                      fill
                                      unoptimized
                                      className="object-cover"
                                    />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-[12px] font-semibold text-[#152D55]">
                                      {video.customTitle?.trim() || video.title}
                                    </p>
                                    <p className="text-[10px] text-[#7A879A]">{video.type}</p>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={alreadyPinned}
                                    onClick={() => pinSyncedVideo(video)}
                                    className="shrink-0 rounded-[8px] bg-[#EDF5FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#0877EF] disabled:opacity-45"
                                  >
                                    {alreadyPinned ? "Pinned" : "+ Pin"}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : null}

                    {trailersStore.value.items.length === 0 ? (
                      <div className="rounded-[18px] border border-dashed border-[#D2DFEE] bg-white p-6 text-center text-[13px] text-[#6E7F97]">
                        No manually pinned YouTube links yet.{" "}
                        {trailersStore.value.mode === "manual"
                          ? "Add a YouTube link on the left or switch Display mode to Auto / Hybrid."
                          : "The Homepage will automatically load the latest trailers & uploads from your connected YouTube channel."}
                      </div>
                    ) : (
                      <div className="grid gap-3 tablet:grid-cols-2">
                        {trailersStore.value.items.map((item, index) => {
                          const vid = youtubeId(item.youtubeUrl);
                          return (
                            <article
                              key={item.id}
                              draggable={isEditing}
                              onDragStart={() => {
                                setDragItem({ kind: "trailer", id: item.id });
                                setDropItemId(item.id);
                              }}
                              onDragOver={(event) => {
                                event.preventDefault();
                                setDropItemId(item.id);
                              }}
                              onDrop={(event) => {
                                event.preventDefault();
                                finishDrop("trailer", item.id);
                              }}
                              onDragEnd={() => {
                                setDragItem(null);
                                setDropItemId(null);
                              }}
                              className={`overflow-hidden rounded-[17px] border bg-white transition-colors ${dropItemId === item.id && dragItem?.id !== item.id ? "border-[#2488F4] bg-[#EDF6FF] ring-2 ring-[#2488F4]/20" : "border-[#E0E7EF]"}`}
                            >
                              <div className="relative aspect-video bg-[#EAF0F6]">
                                {vid ? (
                                  <Image
                                    src={youtubeThumbnail(vid)}
                                    alt=""
                                    fill
                                    unoptimized
                                    className="object-cover"
                                  />
                                ) : null}
                                <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold text-[#0877EF]">
                                  {item.type} · {item.category || "Featured"}
                                </span>
                                <span
                                  className={`absolute right-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    item.active
                                      ? "bg-[#E9F9F0] text-[#1D7F4C]"
                                      : "bg-slate-800/80 text-white"
                                  }`}
                                >
                                  {item.active ? "Visible" : "Hidden"}
                                </span>
                              </div>
                              <div className="p-3.5">
                                <h4 className="line-clamp-2 min-h-[38px] text-[14px] font-semibold text-[#132952]">
                                  {item.title}
                                </h4>
                                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={index === 0}
                                    aria-label="Move up"
                                    onClick={() => moveTrailer(index, -1)}
                                    className="rounded-[8px] bg-[#F3F5F8] px-2.5 py-1.5 text-[11px] disabled:opacity-35"
                                  >
                                    ↑
                                  </button>
                                  <button
                                    type="button"
                                    disabled={index === trailersStore.value.items.length - 1}
                                    aria-label="Move down"
                                    onClick={() => moveTrailer(index, 1)}
                                    className="rounded-[8px] bg-[#F3F5F8] px-2.5 py-1.5 text-[11px] disabled:opacity-35"
                                  >
                                    ↓
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingTrailerId(item.id);
                                      setTrailerForm({
                                        title: item.title,
                                        youtubeUrl: item.youtubeUrl,
                                        type: item.type,
                                        category: item.category,
                                        active: item.active,
                                      });
                                    }}
                                    className="rounded-[8px] bg-[#EDF5FF] px-3 py-1.5 text-[11px] font-medium text-[#0877EF]"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      trailersStore.setValue((current) => ({
                                        ...current,
                                        items: current.items.map((row) =>
                                          row.id === item.id
                                            ? { ...row, active: !row.active }
                                            : row,
                                        ),
                                      }))
                                    }
                                    className="rounded-[8px] bg-[#F3F5F8] px-3 py-1.5 text-[11px] font-medium"
                                  >
                                    {item.active ? "Hide" : "Show"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      trailersStore.setValue((current) => ({
                                        ...current,
                                        items: current.items.filter((row) => row.id !== item.id),
                                      }));
                                      if (editingTrailerId === item.id) {
                                        setEditingTrailerId(null);
                                        setTrailerForm(emptyTrailer);
                                      }
                                    }}
                                    className="rounded-[8px] bg-[#FFF0F0] px-3 py-1.5 text-[11px] font-medium text-[#D84444]"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            ) : null}

            {tab === "Live TV" ? (
              <section className="mt-6 max-w-4xl rounded-[20px] border border-[#E0E7EF] bg-white p-5 tablet:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-[18px] font-semibold">Home live card</h2>
                  <label className="flex items-center gap-2.5 text-[13px] font-medium text-[#274066]">
                    <input
                      type="checkbox"
                      checked={liveStore.value.visible !== false}
                      onChange={(event) =>
                        liveStore.setValue({
                          ...liveStore.value,
                          visible: event.target.checked,
                        })
                      }
                      className="h-4 w-4"
                    />
                    Show Watch Live card in Home Shortcuts
                  </label>
                </div>
                <div className="mt-5 grid gap-4 tablet:grid-cols-2">
                  {(
                    [
                      "title",
                      "badge",
                      "nowLabel",
                      "programName",
                      "description",
                      "buttonLabel",
                      "linkUrl",
                      "channelLabel",
                    ] as const
                  ).map((field) => (
                    <label
                      key={field}
                      className="text-[12px] font-medium capitalize text-[#59687E]"
                    >
                      {field.replace(/([A-Z])/g, " $1")}
                      <input
                        value={liveStore.value[field]}
                        onChange={(event) =>
                          liveStore.setValue({
                            ...liveStore.value,
                            [field]: event.target.value,
                          })
                        }
                        className={inputClass}
                      />
                    </label>
                  ))}
                </div>
              </section>
            ) : null}
          </fieldset>
          )}
        </>
      )}
    </>
  );
}
