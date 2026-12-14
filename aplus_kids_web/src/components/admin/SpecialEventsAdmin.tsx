"use client";
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState } from "react";
import MediaUploadField from "./MediaUploadField";
import { apiFetch, resolveApiBaseUrl } from "@/utils/auth";
import { safeMediaUrl } from "@/utils/safeUrl";
import type { SpecialEvent } from "@/components/specialEvents/SpecialEventsSection";
import { getYouTubeThumbnail } from "@/components/trailers/youtube";

type Notify = (message: string) => void;
type Device = "mobile" | "tablet" | "desktop";
type EditorSize = "compact" | "comfortable" | "wide";
const empty = { name: "", date: "", place: "", youtubeUrl: "", description: "", guests: "", contact: "", active: true, displayOrder: 0 };
const field = "mt-1.5 min-h-11 w-full rounded-[11px] border border-[#D8E2EC] bg-white px-3 text-[14px] font-normal outline-none transition focus:border-[#2488F4] focus:ring-4 focus:ring-blue-100";
const sizes: Record<EditorSize, string> = { compact: "max-w-[390px]", comfortable: "max-w-[500px]", wide: "max-w-[620px]" };
const deviceFrames: Record<Device, string> = { mobile: "w-[260px]", tablet: "w-[390px]", desktop: "w-full max-w-[570px]" };

async function read<T>(response: Response) {
  const body = await response.json().catch(() => null) as T | { code?: string; message?: string } | null;
  if (!response.ok) {
    const err = new Error(body && typeof body === "object" && "message" in body && body.message ? body.message : "The request could not be completed.") as Error & { code?: string };
    if (body && typeof body === "object" && "code" in body) err.code = body.code;
    throw err;
  }
  return body as T;
}
function message(error: unknown) {
  const code = error instanceof Error && "code" in error ? String((error as { code?: string }).code || "").toLowerCase() : "";
  const text = `${code} ${error instanceof Error ? error.message.toLowerCase() : ""}`;
  if (text.includes("event_image_type_invalid")) return "Use a JPG, PNG or WebP cover image.";
  if (text.includes("event_image_too_large")) return "The cover image must be 20 MB or smaller.";
  if (text.includes("event_video_invalid")) return "Use a valid YouTube or Vimeo link.";
  return error instanceof Error && error.message ? error.message : "The event could not be saved. Please try again.";
}
function coverUrl(event: SpecialEvent) { return event.coverUrl?.startsWith("/api/") ? `${resolveApiBaseUrl()}${event.coverUrl}` : event.coverUrl; }

function EventPreview({ form, image, device }: { form: typeof empty; image: string; device: Device }) {
  const thumbnail = safeMediaUrl(image || getYouTubeThumbnail(form.youtubeUrl), { allowBlob: true });
  return <div className={`mx-auto overflow-hidden rounded-[18px] border border-[#DCE7F2] bg-white p-2 shadow-[0_12px_28px_rgba(24,54,94,.12)] transition-all ${deviceFrames[device]}`}><div className="relative aspect-video overflow-hidden rounded-[13px] bg-[#E8F3FF]">{thumbnail ? <img src={thumbnail} alt="" className="h-full w-full object-cover" /> : null}<div className="absolute inset-0 bg-gradient-to-t from-[#071B63]/60 via-transparent to-transparent" /><span className="absolute left-2 top-2 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-medium text-[#5627FF] shadow-sm">Special Event · {form.place || "Your location"}</span><span className="absolute inset-0 grid place-items-center"><span className="ml-1 h-0 w-0 border-y-[8px] border-l-[12px] border-y-transparent border-l-[#0C84E8]" /></span></div><div className="px-2 pb-2 pt-3"><strong className="block min-h-[22px] text-[14px] font-semibold text-[#102A56]">{form.name || "Your event title"}</strong><span className="mt-1 block text-[11px] font-medium text-[#67809F]">{form.date || "Event date"}</span></div></div>;
}

export default function SpecialEventsAdmin({ notify }: { notify: Notify }) {
  const [events, setEvents] = useState<SpecialEvent[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<SpecialEvent | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [device, setDevice] = useState<Device>("desktop");
  const [editorSize, setEditorSize] = useState<EditorSize>("comfortable");
  const coverInputRef = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => { try { setEvents(await read<SpecialEvent[]>(await apiFetch("/api/v1/admin/special-events"))); } catch (error) { notify(message(error)); } }, [notify]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  useEffect(() => () => { if (coverPreview.startsWith("blob:")) URL.revokeObjectURL(coverPreview); }, [coverPreview]);
  function selectCover(file: File | null) { if (coverPreview.startsWith("blob:")) URL.revokeObjectURL(coverPreview); setCover(file); setCoverPreview(file ? URL.createObjectURL(file) : editing ? coverUrl(editing) || "" : ""); }
  function reset() {
    setForm(empty);
    setEditing(null);
    if (coverPreview.startsWith("blob:")) URL.revokeObjectURL(coverPreview);
    setCover(null);
    setCoverPreview("");
    if (coverInputRef.current) coverInputRef.current.value = "";
  }
  function edit(event: SpecialEvent) {
    setEditing(event);
    setForm({ name: event.name, date: event.date.slice(0, 10), place: event.place, youtubeUrl: event.youtubeUrl || "", description: event.description || "", guests: event.guests.join(", "), contact: event.contact || "", active: event.active, displayOrder: event.displayOrder || 0 });
    if (coverPreview.startsWith("blob:")) URL.revokeObjectURL(coverPreview);
    setCover(null);
    setCoverPreview(coverUrl(event) || "");
    if (coverInputRef.current) coverInputRef.current.value = "";
  }
  async function save() {
    if (!form.name.trim() || !form.date || !form.place.trim()) { notify("Add an event name, date and place."); return; }
    setSaving(true);
    let savedRecord = false;
    try {
      const payload = { ...form, guests: form.guests.split(",").map((value) => value.trim()).filter(Boolean) };
      let saved = await read<SpecialEvent>(await apiFetch(editing ? `/api/v1/admin/special-events/${editing.id}` : "/api/v1/admin/special-events", { method: editing ? "PUT" : "POST", body: JSON.stringify(payload), notifyDataUpdated: false }));
      savedRecord = true;
      // Remember the saved record immediately so retrying after a cover upload error updates instead of duplicating.
      setEditing(saved);
      if (cover) {
        const data = new FormData(); data.append("file", cover);
        saved = await read<SpecialEvent>(await apiFetch(`/api/v1/admin/special-events/${saved.id}/cover`, { method: "POST", body: data, notifyDataUpdated: false }));
      }
      await load(); reset();
      notify(saved.coverUrl ? "Event and cover image saved." : "Event saved. You can upload a cover image any time.");
    } catch (error) {
      if (savedRecord) await load();
      notify(message(error));
    }
    finally { setSaving(false); }
  }
  async function remove(event: SpecialEvent) { if (!window.confirm(`Permanently delete “${event.name}”? Its cover image will also be removed.`)) return; try { await read<unknown>(await apiFetch(`/api/v1/admin/special-events/${event.id}`, { method: "DELETE", notifyDataUpdated: false })); await load(); if (editing?.id === event.id) reset(); notify("Event permanently deleted."); } catch (error) { notify(message(error)); } }
  return <section className="mt-6 grid gap-6 desktop:grid-cols-[minmax(390px,620px)_1fr]"><div className={`h-fit w-full rounded-[20px] border border-[#DCE7F2] bg-white p-5 shadow-sm transition-all ${sizes[editorSize]}`}><div className="flex items-start justify-between gap-4"><div><p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#2488F4]">Special Events</p><h2 className="mt-1 text-[20px] font-semibold text-[#173A68]">{editing ? "Edit event" : "Add an event"}</h2><p className="mt-1 text-[13px] leading-5 text-[#718096]">Upload a cover image to create the Home-page event card.</p></div><button type="button" aria-label="Open add event display settings" onClick={() => setSettingsOpen(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#D8E2EC] bg-[#F8FBFF] text-lg text-[#405675] transition hover:border-[#2488F4] hover:text-[#2488F4]">⚙</button></div><div className="mt-5 grid gap-4"><label className="text-[12px] font-medium text-[#59687E]">Event name<input className={field} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label><label className="text-[12px] font-medium text-[#59687E]">Event date<input type="date" className={field} value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></label><label className="text-[12px] font-medium text-[#59687E]">Location<input className={field} value={form.place} onChange={(event) => setForm({ ...form, place: event.target.value })} /></label><label className="text-[12px] font-medium text-[#59687E]">Cover image (JPG, PNG or WebP)<input ref={coverInputRef} type="file" accept="image/jpeg,image/png,image/webp" className={field} onChange={(event) => selectCover(event.target.files?.[0] || null)} /><span className="mt-1 block text-[11px] font-normal text-[#7A879A]">{cover?.name || (editing?.coverUrl ? "Current cover: " + editing.coverUrl : "Optional while drafting; recommended before publishing")}</span></label><MediaUploadField label="Event video" value={form.youtubeUrl} onChange={url => setForm(current => ({ ...current, youtubeUrl: url }))} /><label className="text-[12px] font-medium text-[#59687E]">Guests (comma separated)<input className={field} value={form.guests} onChange={(event) => setForm({ ...form, guests: event.target.value })} /></label><label className="text-[12px] font-medium text-[#59687E]">Contact (optional)<input className={field} value={form.contact} onChange={(event) => setForm({ ...form, contact: event.target.value })} /></label><label className="text-[12px] font-medium text-[#59687E]">Description<textarea rows={4} className={`${field} h-auto py-3`} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label><label className="flex items-center gap-2 text-[13px] font-medium text-[#405675]"><input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} />Show on Home page</label></div><div className="mt-5 rounded-[16px] border border-[#DDEAF6] bg-[#F8FBFF] p-4"><div className="flex items-center justify-between gap-3"><div><p className="text-[13px] font-semibold text-[#173A68]">Live card preview</p><p className="mt-0.5 text-[11px] text-[#718096]">{device[0].toUpperCase() + device.slice(1)} view</p></div><button type="button" onClick={() => setSettingsOpen(true)} className="text-[11px] font-bold text-[#2488F4]">Preview settings</button></div><div className="mt-4"><EventPreview form={form} image={coverPreview} device={device} /></div></div><div className="mt-5 flex gap-2"><button type="button" disabled={saving} onClick={() => void save()} className="h-11 flex-1 rounded-[11px] bg-[#2488F4] text-[13px] font-medium text-white disabled:opacity-50">{saving ? "Saving…" : editing ? "Update event" : "Add event"}</button>{editing ? <button type="button" onClick={reset} className="h-11 rounded-[11px] border border-[#D8E2EC] px-4 text-[13px] text-[#405675]">Cancel</button> : null}</div></div><div className="grid gap-3 tablet:grid-cols-2">{events.map((event) => <article key={event.id} className="overflow-hidden rounded-[18px] border border-[#E0E7EF] bg-white shadow-sm"><div className="aspect-video bg-[#EAF4FF]">{coverUrl(event) ? <img src={coverUrl(event)} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-[12px] font-medium text-[#718096]">No cover image yet</div>}</div><div className="p-4"><div className="flex items-start justify-between gap-2"><div><h3 className="text-[15px] font-semibold text-[#173A68]">{event.name}</h3><p className="mt-1 text-[11px] text-[#7A879A]">{event.date} · {event.place}</p></div><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${event.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{event.active ? "Visible" : "Hidden"}</span></div><div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => edit(event)} className="rounded-[8px] bg-[#EDF5FF] px-3 py-2 text-[11px] text-[#0877EF]">Edit</button><button type="button" onClick={() => void remove(event)} className="rounded-[8px] bg-[#FFF0F0] px-3 py-2 text-[11px] text-[#D84444]">Delete</button></div></div></article>)}{!events.length ? <div className="rounded-[18px] border border-dashed border-[#C9D9E9] p-8 text-center text-[13px] text-[#718096]">No events have been added yet.</div> : null}</div>{settingsOpen ? <div className="fixed inset-0 z-[220] grid place-items-center bg-slate-950/40 p-4"><div role="dialog" aria-modal="true" aria-label="Add event display settings" className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"><div data-admin-dialog-header className="flex items-start justify-between gap-4"><div><p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#2488F4]">Add event settings</p><h3 className="mt-1 text-xl font-semibold text-[#173A68]">Preview and editor layout</h3><p className="mt-1 text-sm text-[#718096]">Choose the add-box width and inspect the card before you save it.</p></div><button aria-label="Close event settings" type="button" onClick={() => setSettingsOpen(false)} className="grid h-9 w-9 place-items-center rounded-full border border-[#D8E2EC] text-[#405675]">×</button></div><div className="mt-6"><p className="text-xs font-bold uppercase tracking-[.1em] text-[#59687E]">Add box size</p><div className="mt-2 grid grid-cols-3 gap-2">{(["compact", "comfortable", "wide"] as EditorSize[]).map((size) => <button key={size} type="button" onClick={() => setEditorSize(size)} className={`rounded-xl border px-3 py-3 text-xs font-bold capitalize ${editorSize === size ? "border-[#2488F4] bg-[#EDF6FF] text-[#0877EF]" : "border-[#D8E2EC] text-[#59687E] hover:bg-slate-50"}`}>{size}</button>)}</div></div><div className="mt-5"><p className="text-xs font-bold uppercase tracking-[.1em] text-[#59687E]">Live preview device</p><div className="mt-2 grid grid-cols-3 gap-2">{(["mobile", "tablet", "desktop"] as Device[]).map((item) => <button key={item} type="button" onClick={() => setDevice(item)} className={`rounded-xl border px-3 py-3 text-xs font-bold capitalize ${device === item ? "border-[#2488F4] bg-[#EDF6FF] text-[#0877EF]" : "border-[#D8E2EC] text-[#59687E] hover:bg-slate-50"}`}>{item}</button>)}</div></div><div className="mt-6 rounded-2xl bg-[#F6FAFF] p-4"><EventPreview form={form} image={coverPreview} device={device} /></div><button aria-label="Apply event settings" type="button" onClick={() => setSettingsOpen(false)} className="mt-6 h-11 w-full rounded-xl bg-[#2488F4] text-sm font-bold text-white">Apply settings</button></div></div> : null}</section>;
}
