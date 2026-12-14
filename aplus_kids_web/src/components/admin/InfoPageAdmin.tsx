"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, resolveApiBaseUrl } from "@/utils/auth";
import { sitePath } from "@/utils/sitePath";
import {
  defaultInfoContent, INFO_DRAFT_KEY, INFO_PUBLISHED_KEY, infoFieldOptions,
  infoSections, parseInfoContent, type InfoContent, type InfoSection,
} from "@/components/about_us/infoContent";
import MediaUploadField from "./MediaUploadField";

type FieldPath = Array<string | number>;
const buttonBase = "inline-flex items-center justify-center gap-2 rounded-xl border font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-40";
const button = `${buttonBase} min-h-10 border-[#D7E2EE] bg-white px-4 py-2 text-[13px] text-[#33445F] hover:bg-slate-50`;
const compactButton = `${buttonBase} min-h-8 border-[#D7E2EE] bg-white px-3 py-1.5 text-xs text-[#33445F] hover:bg-slate-50`;
const compactDangerButton = `${buttonBase} min-h-8 border-red-200 bg-white px-3 py-1.5 text-xs text-red-600 hover:bg-red-50`;
const dangerButton = `${buttonBase} min-h-10 border-red-200 bg-white px-4 py-2 text-[13px] text-red-700 hover:bg-red-50`;
const primaryButton = `${buttonBase} min-h-10 border-blue-500 bg-[#2488F4] px-4 py-2 text-[13px] text-white hover:bg-blue-600`;
const publishButton = `${buttonBase} min-h-10 border-[#238A55] bg-[#238A55] px-4 py-2 text-[13px] text-white hover:bg-emerald-700`;
const inputBase = "mt-2 w-full rounded-xl border border-[#D8E2EC] bg-white text-[13px] font-normal leading-6 text-[#263852] outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50";
const input = `${inputBase} px-3 py-2.5`;
const colorInput = `${inputBase} h-11 p-1`;
const hiddenFields = new Set(["id", "startAngle", "endAngle", "percent", "share", "daily", "monthly", "pct", "hasDecimal", "isOverviewOnly"]);
const labels: Record<string, string> = {
  title: "Title", highlightedTitle: "Highlighted title", positioning: "Introduction", since: "Established in",
  image: "Hero image", imageAlt: "Image description", primaryLabel: "Primary button label", primaryHref: "Primary button link",
  secondaryLabel: "Secondary button label", secondaryHref: "Secondary button link", watchLabel: "Watch button label", watchHref: "Watch button link",
  broadcastLabel: "Broadcast badge label", broadcastValue: "Broadcast badge text", audienceLabel: "Audience badge label",
  participationLabel: "Participation badge label", participationValue: "Participation badge text",
  videoWebm: "Introduction video (WebM)", videoMp4: "Introduction video (MP4)", poster: "Animation loading image", settledPoster: "Still image when animations are paused",
  pillars: "Content pillars", slices: "Audience groups", prog: "Related programme", details: "Description", numericPercent: "Audience share (%)",
  items: "Entries", body: "Description", dailyTarget: "Daily contributions", monthlyTarget: "Monthly contributions", monthlyFormat: "Monthly number format",
  campaigns: "Campaign reach", events: "Event attendance", targetK: "Reported reach (thousands)", campaignPhotos: "Campaign photo gallery", eventPhotos: "Event photo gallery",
  photo: "Project photo", photoAlt: "Photo description", photoWidth: "Photo width", photoHeight: "Photo height", recognitionIcon: "Award icon",
  featured: "Featured programmes", overview: "Additional programmes", copy: "Section headings", alsoTitle: "Additional programmes heading", alsoSubtitle: "Additional programmes description",
  monogram: "Programme initials", artworkImage: "Programme artwork", secondaryImage: "Programme scene image", previewVideoUrl: "Card preview video",
  shortDescription: "Card description", synopsis: "Full programme description", runningTime: "Running time", freshEpisodes: "Fresh episodes",
  airingSchedule: "Airing schedule", trailerUrl: "Trailer link", watchProgrammeUrl: "Watch programme link", ctaLabel: "Action button label", ctaHref: "Action button link",
  platforms: "Viewing platforms", contacts: "Studio contacts", href: "Destination link", src: "Photo", alt: "Image description",
  logo: "Platform logo", logoWidth: "Logo width", logoHeight: "Logo height", cta: "Watch button label", value: "Contact details",
  color: "Chart colour", accent: "Accent colour", tone: "Card colour", eyebrow: "Section label",
};
function labelFor(key: string) { return labels[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, first => first.toUpperCase()); }
function readPath(root: unknown, path: FieldPath): unknown {
  return path.reduce<unknown>((value, key) => value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined, root);
}
function replacePath(root: InfoContent, path: FieldPath, value: unknown) {
  const next = structuredClone(root);
  let cursor = next as unknown as Record<string, unknown>;
  for (const part of path.slice(0, -1)) cursor = cursor[part] as Record<string, unknown>;
  cursor[path.at(-1)!] = value;
  return next;
}
const programmeExtras = { artworkImage: "", secondaryImage: "", previewVideoUrl: "", runningTime: "", freshEpisodes: "", placement: "", airingSchedule: [] as string[], trailerUrl: "", watchProgrammeUrl: "", ctaLabel: "", ctaHref: "" };

function ContentFields({
  value,
  path,
  onChange,
  lastAddedKey,
  onMarkAdded,
}: {
  value: Record<string, unknown>;
  path: FieldPath;
  onChange: (path: FieldPath, value: unknown) => void;
  lastAddedKey: string;
  onMarkAdded: (key: string) => void;
}) {
  const fields = path[0] === "programmes" && typeof path.at(-1) === "number" ? { ...programmeExtras, ...value } : value;
  const isPlatformCard = path[0] === "watch" && path[1] === "platforms" && typeof path.at(-1) === "number";
  return <div className="grid gap-5 tablet:grid-cols-2">
    {Object.entries(fields).filter(([key]) =>
      !hiddenFields.has(key)
      && key !== "previewVideoUrl"
      && !(isPlatformCard && ["logoWidth", "logoHeight", "icon"].includes(key))
      && !(path[0] === "whoWeAre" && ["videoWebm", "videoMp4", "poster", "settledPoster"].includes(key))
      && !(key === "value" && path[0] === "community")
    ).map(([key, field]) => {
      const fieldPath = [...path, key];
      const id = `info-${fieldPath.join("-")}`;
      const label = labelFor(key);
      if (Array.isArray(field)) {
        if (field.every(item => typeof item === "string") && !["featured", "overview", "items", "platforms", "contacts", "campaigns", "events", "campaignPhotos", "eventPhotos"].includes(key)) {
          const options = infoFieldOptions[key];
          return <div key={key} className="tablet:col-span-2">
            {options ? <fieldset><legend className="text-xs font-medium text-[#59687E]">{label}</legend><div className="mt-2 flex flex-wrap gap-2">{options.map(option => <label key={option} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600"><input type="checkbox" checked={field.includes(option)} onChange={event => onChange(fieldPath, event.target.checked ? [...field, option] : field.filter(item => item !== option))} className="accent-blue-500" />{option}</label>)}</div></fieldset> : <label htmlFor={id} className="text-xs font-medium text-[#59687E]">{label}<textarea id={id} rows={3} value={field.join("\n")} onChange={event => onChange(fieldPath, event.target.value.split("\n"))} onBlur={event => onChange(fieldPath, event.target.value.split("\n").map(line => line.trim()).filter(Boolean))} className={input} /><span className="mt-1 block text-[11px] text-slate-400">One entry per line.</span></label>}
          </div>;
        }
        const fixed = key === "pillars" || key === "slices";
        const initial = readPath(defaultInfoContent, fieldPath) as Record<string, unknown>[];
        const isPlatformsList = key === "platforms";
        const addLabel = isPlatformsList ? "+ Add platform card" : key === "contacts" ? "+ Add contact card" : "+ Add entry";
        return <section key={key} className="min-w-0 space-y-3 rounded-2xl border border-[#E4EBF3] bg-[#F8FAFD] p-4 tablet:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#263852]">{label} <span className="ml-1 font-normal text-slate-400">{field.length}</span></h3>
              {isPlatformsList && <p className="mt-0.5 text-[11px] text-slate-500">Add, reorder, or remove Watch &amp; Connect platform icons. Leave Destination link empty for details-only icons. Official social media icons also sync links automatically from Footer Admin.</p>}
            </div>
            {!fixed && <button type="button" className={primaryButton} onClick={() => {
              const entry = structuredClone(initial[0]);
              const nextNum = field.length + 1;
              if ("id" in entry) entry.id = `info-${crypto.randomUUID()}`;
              if (isPlatformsList) {
                const accents = ["blue", "yellow", "orange", "purple"];
                entry.name = `Platform ${nextNum}`;
                entry.type = "Digital";
                entry.detail = "";
                entry.description = "";
                entry.href = "";
                entry.accent = accents[field.length % accents.length];
                entry.logo = "/images/about_us/profile/aplus-logo-official.webp";
                entry.logoWidth = 256;
                entry.logoHeight = 256;
              } else {
                for (const name of ["title", "name", "label"]) if (name in entry) entry[name] = `New entry ${nextNum}`;
                for (const name of ["body", "description", "synopsis", "shortDescription"]) if (name in entry) entry[name] = "";
              }
              onMarkAdded(`${fieldPath.join(".")}:${field.length}`);
              onChange(fieldPath, [...field, entry]);
            }}>{addLabel}</button>}
          </div>
          {fixed && <p className="text-xs leading-5 text-slate-500">{key === "pillars" ? "The chart uses twelve equally sized content pillars." : "The three audience percentages must total 100%. Chart angles update automatically."}</p>}
          {!field.length && <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">No entries yet. Add an entry to include it on the page.</p>}
          {field.map((entry, index) => {
            const record = entry as Record<string, unknown>;
            const title = String(record.name ?? record.title ?? record.label ?? `Entry ${index + 1}`);
            const subtitle = typeof record.type === "string" && record.type
              ? record.type
              : typeof record.detail === "string" && record.detail
                ? record.detail
                : "";
            const previewSrc = [record.logo, record.artworkImage, record.photo, record.src]
              .find((candidate): candidate is string => typeof candidate === "string" && candidate.trim().length > 0);
            const rowKey = `${fieldPath.join(".")}:${index}`;
            const isJustAdded = lastAddedKey === rowKey;
            return <details key={String(record.id ?? index)} open={isJustAdded || undefined} className="group rounded-xl border border-slate-200 bg-white open:shadow-sm">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-3.5 text-sm font-medium text-[#33445F] focus-visible:outline-2 focus-visible:outline-blue-400">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#EDF5FF] text-[11px] font-semibold text-blue-600">{String(index + 1).padStart(2, "0")}</span>
                {previewSrc ? (
                  <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={sitePath(previewSrc)} alt="" className="h-full w-full object-contain" />
                  </span>
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-[#263852]">{title}</span>
                  {subtitle ? <span className="block truncate text-[11px] font-normal text-slate-400">{subtitle}</span> : null}
                </span>
                {!fixed && (
                  <span className="flex shrink-0 items-center gap-1.5" onClick={(event) => event.stopPropagation()}>
                    <button
                      type="button"
                      disabled={index === 0}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs text-slate-500 hover:bg-slate-50 disabled:opacity-35"
                      aria-label={`Move ${title} up`}
                      title="Move up"
                      onClick={(event) => {
                        event.preventDefault();
                        const next = [...field];
                        [next[index - 1], next[index]] = [next[index], next[index - 1]];
                        onChange(fieldPath, next);
                      }}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={index === field.length - 1}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs text-slate-500 hover:bg-slate-50 disabled:opacity-35"
                      aria-label={`Move ${title} down`}
                      title="Move down"
                      onClick={(event) => {
                        event.preventDefault();
                        const next = [...field];
                        [next[index + 1], next[index]] = [next[index], next[index + 1]];
                        onChange(fieldPath, next);
                      }}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-7 items-center justify-center rounded-lg border border-red-200 bg-white px-2 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-35"
                      aria-label={`Quick remove ${title}`}
                      onClick={(event) => {
                        event.preventDefault();
                        if (window.confirm(`Remove ${title} from the draft?`)) {
                          onChange(fieldPath, field.filter((_, itemIndex) => itemIndex !== index));
                        }
                      }}
                    >
                      Remove
                    </button>
                  </span>
                )}
                <span className="text-lg text-slate-400 transition-transform group-open:rotate-90" aria-hidden="true">›</span>
              </summary>
              <div className="border-t border-slate-100 p-4"><ContentFields value={record} path={[...fieldPath, index]} onChange={onChange} lastAddedKey={lastAddedKey} onMarkAdded={onMarkAdded} /><div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                <button type="button" disabled={index === 0} className={compactButton} aria-label={`Move ${title} up`} onClick={() => { const next = [...field]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; onChange(fieldPath, next); }}>Move up</button>
                <button type="button" disabled={index === field.length - 1} className={compactButton} aria-label={`Move ${title} down`} onClick={() => { const next = [...field]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; onChange(fieldPath, next); }}>Move down</button>
                {!fixed && <button type="button" className={compactButton} onClick={() => {
                  const copy = structuredClone(record);
                  if ("id" in copy) copy.id = `info-${crypto.randomUUID()}`;
                  for (const name of ["title", "name", "label"]) if (name in copy) copy[name] = `${String(copy[name])} (Copy)`;
                  const next = [...field];
                  next.splice(index + 1, 0, copy);
                  onMarkAdded(`${fieldPath.join(".")}:${index + 1}`);
                  onChange(fieldPath, next);
                }}>Duplicate</button>}
                {!fixed && <button type="button" className={`${compactDangerButton} ml-auto`} onClick={() => { if (window.confirm(`Remove ${title} from the draft?`)) onChange(fieldPath, field.filter((_, itemIndex) => itemIndex !== index)); }}>Remove entry</button>}
              </div></div>
            </details>;
          })}
        </section>;
      }
      if (field && typeof field === "object") return <section key={key} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 tablet:col-span-2"><h3 className="mb-4 text-sm font-semibold">{label}</h3><ContentFields value={field as Record<string, unknown>} path={fieldPath} onChange={onChange} lastAddedKey={lastAddedKey} onMarkAdded={onMarkAdded} /></section>;
      if (typeof field === "boolean") return <label key={key} className="flex items-center gap-3 text-xs text-slate-600"><input type="checkbox" checked={field} onChange={event => onChange(fieldPath, event.target.checked)} />{label}</label>;
      const image = /^(image|artworkImage|secondaryImage|photo|src|logo|poster|settledPoster)$/.test(key);
      const video = /^(previewVideoUrl|videoWebm|videoMp4)$/.test(key);
      const long = /description|body|synopsis|details|subtitle|positioning/i.test(key);
      let options = infoFieldOptions[key];
      if (key === "tone" && (path[0] === "projects" || path.includes("campaignPhotos") || path.includes("eventPhotos"))) options = ["blue", "teal", "coral", "purple"];
      return <div key={key} className={long || image || video ? "min-w-0 tablet:col-span-2" : "min-w-0"}>
        <label htmlFor={id} className="block text-xs font-medium text-[#59687E]">{label}
          {options ? <select id={id} value={String(field)} onChange={event => onChange(fieldPath, event.target.value)} className={input}>{options.map(option => <option key={option} value={option}>{option === "decimalK" ? "Thousands (4.5K+)" : option === "commaInt" ? "Number with commas (1,500+)" : option === "int" ? "Whole number (750+)" : option}</option>)}</select> : long ? <textarea id={id} rows={key === "synopsis" ? 5 : 3} value={String(field)} onChange={event => onChange(fieldPath, event.target.value)} className={input} /> : <input id={id} type={typeof field === "number" ? "number" : key === "color" ? "color" : "text"} min={typeof field === "number" ? 0 : undefined} max={key === "numericPercent" ? 100 : undefined} step={typeof field === "number" ? "any" : undefined} value={String(field)} onChange={event => onChange(fieldPath, typeof field === "number" ? Number(event.target.value) : event.target.value)} className={key === "color" ? colorInput : input} />}
        </label>
        {(image || video) && <div className="mt-3"><MediaUploadField label={label} value={String(field)} kind={image ? "image" : "video"} onChange={url => onChange(fieldPath, url)} /></div>}
        {key === "targetK" && <p className="mt-1 text-[11px] text-slate-400">Enter 6.5 to show 6.5K+. The chart scales automatically.</p>}
      </div>;
    })}
  </div>;
}

export default function InfoPageAdmin() {
  const [section, setSection] = useState<InfoSection>("hero");
  const [content, setContent] = useState<InfoContent | null>(null);
  const [saved, setSaved] = useState<InfoContent | null>(null);
  const [published, setPublished] = useState<InfoContent | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [updatedAt, setUpdatedAt] = useState("");
  const [undo, setUndo] = useState<InfoContent[]>([]);
  const [lastAddedKey, setLastAddedKey] = useState("");
  const sectionHeading = useRef<HTMLHeadingElement>(null);
  const dirty = JSON.stringify(content) !== JSON.stringify(saved);
  const unpublished = JSON.stringify(content) !== JSON.stringify(published);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`${resolveApiBaseUrl()}/api/v1/site-content/${INFO_PUBLISHED_KEY}`, { cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (response.status === 404) throw new Error("Info content is not available yet. Please ask your system administrator to update the service, then retry.");
      if (!response.ok) throw new Error("Unable to load the published Info page. Check the connection and retry.");
      const result = await response.json() as { payload: string; updatedAt: string };
      const live = parseInfoContent(result.payload);
      let draft = live;
      try {
        const local = window.localStorage.getItem(INFO_DRAFT_KEY);
        if (local) draft = parseInfoContent(local);
      } catch { setMessage("The browser draft could not be loaded. Published content is shown; save a new draft to replace it."); }
      setContent(draft); setSaved(draft); setPublished(live); setUpdatedAt(result.updatedAt);
      setEditing(false); setUndo([]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Info content could not be loaded. Please retry."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function change(path: FieldPath, value: unknown) {
    if (!content || !editing || publishing) return;
    setUndo(history => [...history.slice(-19), content]);
    setContent(replacePath(content, path, value)); setMessage(""); setError("");
  }
  function saveDraft() {
    if (!content) return null;
    const draft = parseInfoContent(content);
    window.localStorage.setItem(INFO_DRAFT_KEY, JSON.stringify(draft));
    setContent(draft); setSaved(draft);
    return draft;
  }
  function save() {
    try { if (!saveDraft()) return; setEditing(false); setUndo([]); setError(""); setMessage("Draft saved in this browser. Preview it, then publish when you are ready."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The draft could not be saved. Check browser storage and retry."); }
  }
  function preview() {
    try {
      if (!saveDraft()) return;
      const anchor = infoSections.find(item => item.id === section)!.anchor;
      const previewWindow = window.open(sitePath(`/about-us?adminPreview=1${anchor ? `#${anchor}` : ""}`), "_blank");
      if (previewWindow) previewWindow.opener = null;
      setError(""); setMessage("Draft saved. Preview opened in a new tab.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Save a valid draft before previewing."); }
  }
  async function publish() {
    setError(""); setMessage("");
    try {
      const draft = saveDraft();
      if (!draft) return;
      setPublishing(true);
      const response = await apiFetch(`/api/v1/admin/site-content/${INFO_PUBLISHED_KEY}`, { method: "PUT", body: JSON.stringify({ payload: JSON.stringify(draft) }), notifyDataUpdated: false });
      if (!response.ok) {
        const errorBody = await response.json().catch(() => null) as { message?: string } | null;
        throw new Error(errorBody?.message || "Publishing failed. Your draft is saved in this browser. Check your connection and administrator access, then retry.");
      }
      const result = await response.json() as { payload: string; updatedAt: string };
      const live = parseInfoContent(result.payload);
      try { window.localStorage.removeItem(INFO_DRAFT_KEY); } catch { /* ignore */ }
      setPublished(live); setContent(live); setSaved(live); setUpdatedAt(result.updatedAt); setEditing(false); setUndo([]);
      window.dispatchEvent(new Event("aplus-content-published"));
      setMessage("Info page published. Visitors on every device can now see these changes.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Publishing failed. Your draft is retained. Please retry."); }
    finally { setPublishing(false); }
  }

  const selected = infoSections.find(item => item.id === section)!;
  return <>
    <div className="flex flex-col gap-5 desktop:flex-row desktop:items-end desktop:justify-between">
      <div><p className="text-[13px] font-medium text-[#2488F4]">Page manager</p><div className="mt-1 flex flex-wrap items-center gap-3"><h1 className="text-[30px] font-semibold tracking-[-0.03em] text-[#17243D] tablet:text-[38px]">Info Page</h1><span className={`rounded-full px-3 py-1 text-[11px] font-medium ${unpublished ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{content ? dirty ? "Unsaved changes" : unpublished ? "Unpublished draft" : "Published" : "Loading"}</span></div><p className="mt-2 max-w-xl text-[14px] leading-6 text-[#6E7C91]">Tell the A+ TV story. Manage your channel profile, programmes and the ways families connect with you.</p></div>
      <div data-admin-actions className="flex flex-wrap gap-2">
        <button type="button" onClick={preview} disabled={!content || loading || publishing} className={button}>Preview draft <span aria-hidden="true">↗</span></button>
        {!editing ? <button type="button" onClick={() => { setEditing(true); setUndo([]); setMessage(""); }} disabled={!content || loading || publishing} className={primaryButton}>Edit page</button> : <><button type="button" disabled={!undo.length || publishing} className={button} onClick={() => { setContent(undo.at(-1)!); setUndo(undo.slice(0, -1)); }}>Undo</button><button type="button" disabled={publishing} onClick={() => { setContent(saved); setEditing(false); setUndo([]); setError(""); }} className={button}>Cancel</button><button type="button" disabled={publishing} onClick={save} className={primaryButton}>Save draft</button></>}
        <button type="button" onClick={() => void publish()} disabled={!content || loading || publishing || !unpublished} className={publishButton}>{publishing ? "Publishing…" : "Publish page"}</button>
      </div>
    </div>
    {error && <div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-[13px] leading-6 text-red-800"><p>{error}</p>{!content && <button type="button" onClick={() => void load()} disabled={loading} className={dangerButton}>Retry loading</button>}</div>}
    {message && <p role="status" className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-4 text-[13px] leading-6 text-blue-800">{message}</p>}
    {loading && <p role="status" className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading Info page content…</p>}
    {content && <>
      <div className="mt-6 grid gap-3 tablet:grid-cols-3">{[
        [String(Object.values(content.visibility).filter(Boolean).length + 1).padStart(2, "0"), "Visible sections"],
        [String(content.programmes.featured.length + content.programmes.overview.length).padStart(2, "0"), "Programmes in the line-up"],
        [updatedAt && !Number.isNaN(Date.parse(updatedAt)) ? new Date(updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Colombo" }) : "—", "Last published"],
      ].map(([value, label]) => <div key={label} className="rounded-2xl border border-[#E1E8F0] bg-white px-5 py-4"><p className="text-[23px] font-semibold tracking-tight text-[#263852]">{value}</p><p className="mt-1 text-xs text-[#8490A2]">{label}</p></div>)}</div>
      <div className="mt-7 grid items-start gap-5 laptop:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="rounded-[20px] border border-[#E0E7EF] bg-white p-3 laptop:sticky laptop:top-6"><p className="px-3 py-3 text-[10px] font-bold uppercase tracking-[.14em] text-[#8490A2]">Page sections</p><nav aria-label="Info editor sections" className="flex gap-1 overflow-x-auto laptop:flex-col">
          {infoSections.map((item, index) => <button key={item.id} type="button" aria-current={section === item.id ? "page" : undefined} onClick={() => { setSection(item.id); window.setTimeout(() => sectionHeading.current?.focus({ preventScroll: true }), 0); }} className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-3 text-left text-[12px] transition ${section === item.id ? "bg-[#EDF5FF] font-semibold text-[#0877EF]" : "text-[#68758A] hover:bg-slate-50"}`}><span className={`text-[10px] ${section === item.id ? "text-blue-400" : "text-slate-300"}`}>{String(index + 1).padStart(2, "0")}</span><span className="flex-1 whitespace-nowrap">{item.label}</span>{item.id !== "hero" && !content.visibility[item.id] && <span className="size-1.5 rounded-full bg-amber-400" title="Hidden section" />}</button>)}
        </nav><p className="m-3 hidden border-t border-slate-100 pt-4 text-[11px] leading-5 text-slate-400 laptop:block">Save a draft to keep your work in this browser. Publish to update the shared website.</p></aside>
        <div className="min-w-0 overflow-hidden rounded-[20px] border border-[#E0E7EF] bg-white shadow-[0_8px_28px_rgba(25,48,79,0.04)]">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 px-5 py-5 tablet:px-7"><div><p className="text-[10px] font-semibold uppercase tracking-widest text-[#2488F4]">Section {infoSections.findIndex(item => item.id === section) + 1} of {infoSections.length}</p><h2 ref={sectionHeading} tabIndex={-1} className="mt-2 text-xl font-semibold tracking-tight text-[#263852] outline-none">{selected.label}</h2><p className="mt-1.5 max-w-lg text-xs leading-6 text-[#8490A2]">{selected.description}</p></div>{section !== "hero" && <label className="flex items-center gap-2 rounded-full bg-slate-50 px-3 py-2 text-xs text-slate-600"><input type="checkbox" disabled={!editing || publishing} checked={content.visibility[section]} onChange={event => change(["visibility", section], event.target.checked)} className="accent-blue-500" />Visible on website</label>}</div>
          {!editing && <p className="border-b border-blue-100 bg-[#F5FAFF] px-5 py-3 text-xs leading-5 text-[#55708F]">View mode. Choose <strong>Edit page</strong> to change this content.</p>}
          <fieldset key={section} disabled={!editing || publishing} className={`min-w-0 p-5 tablet:p-7 ${!editing ? "opacity-75" : ""}`}><legend className="sr-only">{selected.label} content</legend><ContentFields value={content[section] as unknown as Record<string, unknown>} path={[section]} onChange={change} lastAddedKey={lastAddedKey} onMarkAdded={setLastAddedKey} /></fieldset>
          {editing && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-4 tablet:px-7"><p className="text-[11px] text-slate-400">{dirty ? "You have unsaved changes." : "Your draft is up to date."}</p><button type="button" disabled={publishing} className="text-xs font-medium text-red-500 disabled:opacity-40" onClick={() => { if (window.confirm(`Restore the original ${selected.label.toLowerCase()} content in this draft?`)) change([section], structuredClone(defaultInfoContent[section])); }}>Restore section defaults</button></div>}
        </div>
      </div>
    </>}
  </>;
}
