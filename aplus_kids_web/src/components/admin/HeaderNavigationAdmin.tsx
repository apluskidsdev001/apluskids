"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/utils/auth";
import { sitePath } from "@/utils/sitePath";
import { actions, tabs } from "@/components/taskBar/navigationItems";
import { cacheNavigation, defaults, type NavigationItem } from "@/components/taskBar/useHeaderNavigation";

export default function HeaderNavigationAdmin() {
  const [saved, setSaved] = useState<NavigationItem[]>([]);
  const [items, setItems] = useState<NavigationItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [dragged, setDragged] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const dragTargetRef = useRef<string | null>(null);
  const [mobile, setMobile] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const dirty = JSON.stringify(saved) !== JSON.stringify(items);
  const sendPreview = useCallback(() => frame.current?.contentWindow?.postMessage({ type: "aplus-navigation-preview", items }, window.location.origin), [items]);
  const load = useCallback(async () => {
    setBusy(true); setError("");
    try {
      const response = await apiFetch("/api/v1/admin/header-navigation");
      if (!response.ok) throw new Error("Unable to load navigation settings. Please retry.");
      const result = await response.json() as NavigationItem[];
      if (result.length !== defaults.length) throw new Error("Navigation settings are incomplete.");
      setSaved(result); setItems(result);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load settings."); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { const timer = setTimeout(() => void load(), 0); return () => clearTimeout(timer); }, [load]);
  useEffect(() => {
    sendPreview();
    const ready = (event: MessageEvent) => { if (event.origin === window.location.origin && event.source === frame.current?.contentWindow && event.data?.type === "aplus-navigation-preview-ready") sendPreview(); };
    window.addEventListener("message", ready);
    return () => window.removeEventListener("message", ready);
  }, [sendPreview]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function move(id: string, targetId: string) {
    if (busy || id === targetId) return;
    const main = items.filter(i => i.navigationGroup === "main");
    const from = main.findIndex(i => i.id === id), to = main.findIndex(i => i.id === targetId);
    if (from < 0 || to < 0) return;
    main.splice(to, 0, main.splice(from, 1)[0]);
    setItems([...main.map((item, displayOrder) => ({ ...item, displayOrder })), ...items.filter(i => i.navigationGroup === "actions")]);
    setMessage("");
  }
  async function save() {
    setBusy(true); setMessage(""); setError("");
    try {
      const response = await apiFetch("/api/v1/admin/header-navigation", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: items.map(({ id, enabled }) => ({ id, enabled })), order: items.filter(i => i.navigationGroup === "main").map(i => i.id) }) });
      if (!response.ok) { const body = await response.json().catch(() => null); throw new Error(body?.message || "Unable to save changes. Please retry."); }
      const result = await response.json() as NavigationItem[];
      setSaved(result); setItems(result); cacheNavigation(result);
      setMessage("Navigation saved. Public headers update within 15 seconds.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save changes."); }
    finally { setBusy(false); }
  }
  return <section className="space-y-6">
    <div><p className="text-xs font-bold uppercase tracking-widest text-[#087BF1]">Website Management</p><h1 className="mt-2 text-2xl font-bold">Header Navigation</h1><p className="mt-2 text-sm text-slate-500">Drag the six-dot handle onto another main navigation row to change its order, then click Save Changes. Search, Live and Login / Sign up stay in the right-side group.</p></div>
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">{error} {!items.length && <button onClick={() => void load()} disabled={busy} className="ml-3 underline">Retry</button>}</div>}
    {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">{message}</p>}
    {!items.length && busy && <p role="status">Loading navigation settings...</p>}
    {items.length > 0 && <>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm"><table data-admin-mobile-cards role="table" className="w-full text-left text-sm"><caption className="sr-only">Header visibility and order settings</caption><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-4">Order</th><th className="p-4">Navigation item</th><th className="p-4">Destination</th><th className="p-4">Group</th><th className="p-4">Visibility</th></tr></thead><tbody>
        {items.map(item => {
          const icon = [...tabs, ...actions].find(i => i.key === item.id)?.icon;
          const main = items.filter(i => i.navigationGroup === "main");
          const index = main.findIndex(i => i.id === item.id);
          return <tr key={item.id} data-navigation-id={index >= 0 ? item.id : undefined} className={`border-t transition-colors ${dropTarget === item.id && dragged !== item.id ? "border-[#087BF1] bg-blue-50 ring-2 ring-inset ring-[#087BF1]" : "border-slate-100"} ${dragged === item.id ? "bg-slate-50 opacity-50" : ""}`}>
            <td data-label="Order" className="p-4"><div className="flex items-center gap-2">{index >= 0 ? <>
              <button type="button" disabled={busy} aria-label={`Drag to reorder ${item.label}`} title="Drag to reorder; or use the arrow buttons" className="flex size-9 touch-none select-none items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-blue-300 hover:bg-blue-50 hover:text-[#087BF1] focus-visible:outline-2 focus-visible:outline-[#087BF1] cursor-grab active:cursor-grabbing disabled:opacity-40"
                onPointerDown={event => {
                  if (event.button !== 0 || busy) return;
                  event.preventDefault();
                  event.currentTarget.focus();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  dragTargetRef.current = item.id;
                  setDragged(item.id); setDropTarget(item.id);
                }}
                onPointerMove={event => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId) || dragged !== item.id) return;
                  const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLTableRowElement>("tr[data-navigation-id]");
                  const target = row?.dataset.navigationId ?? null;
                  dragTargetRef.current = target;
                  setDropTarget(target);
                  if (event.clientY < 80) window.scrollBy(0, -12);
                  else if (event.clientY > window.innerHeight - 80) window.scrollBy(0, 12);
                }}
                onPointerUp={event => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId) || dragged !== item.id) return;
                  const target = dragTargetRef.current;
                  if (target) move(item.id, target);
                  event.currentTarget.releasePointerCapture(event.pointerId);
                  dragTargetRef.current = null; setDragged(null); setDropTarget(null);
                }}
                onPointerCancel={() => { dragTargetRef.current = null; setDragged(null); setDropTarget(null); }}
                onLostPointerCapture={() => { dragTargetRef.current = null; setDragged(null); setDropTarget(null); }}
                onKeyDown={event => {
                  if (event.key === "Escape") { dragTargetRef.current = null; setDragged(null); setDropTarget(null); }
                  if (event.key === "ArrowUp" && index > 0) { event.preventDefault(); move(item.id, main[index - 1].id); }
                  if (event.key === "ArrowDown" && index < main.length - 1) { event.preventDefault(); move(item.id, main[index + 1].id); }
                }}>
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor"><circle cx="8" cy="5" r="2" /><circle cx="16" cy="5" r="2" /><circle cx="8" cy="12" r="2" /><circle cx="16" cy="12" r="2" /><circle cx="8" cy="19" r="2" /><circle cx="16" cy="19" r="2" /></svg>
              </button>
              <span className="w-4 text-center tabular-nums">{index + 1}</span>
              <button type="button" disabled={busy || index === 0} aria-label={`Move ${item.label} up`} onClick={() => move(item.id, main[index - 1].id)} className="rounded border p-1.5 disabled:opacity-25"><svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 14 6-6 6 6" /></svg></button>
              <button type="button" disabled={busy || index === main.length - 1} aria-label={`Move ${item.label} down`} onClick={() => move(item.id, main[index + 1].id)} className="rounded border p-1.5 disabled:opacity-25"><svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 10 6 6 6-6" /></svg></button>
            </> : <span className="text-slate-400">Fixed</span>}</div></td>
            <td data-label="Navigation item" className="p-4"><span className="flex items-center gap-3 whitespace-nowrap font-semibold">{icon ? <Image src={sitePath(icon)} alt="" width={32} height={32} className="size-8 object-contain" /> : <span className="grid size-8 place-items-center rounded-lg bg-slate-100 text-xs font-bold text-slate-500">•</span>}{item.label}</span></td><td data-label="Destination" className="p-4 text-slate-500">{item.destination}{item.id === "profile" && <span className="block text-xs">Login dialog for guests</span>}</td><td data-label="Group" className="p-4 capitalize text-slate-500">{item.navigationGroup}</td>
            <td data-label="Visibility" className="p-4"><button role="switch" aria-checked={item.enabled} aria-label={`${item.label} visibility`} disabled={busy} onClick={() => { setItems(items.map(i => i.id === item.id ? { ...i, enabled: !i.enabled } : i)); setMessage(""); }} className="flex items-center gap-3 disabled:opacity-50"><span className={`flex h-6 w-11 items-center rounded-full p-1 ${item.enabled ? "bg-[#087BF1]" : "bg-slate-300"}`}><span className={`size-4 rounded-full bg-white transition-transform ${item.enabled ? "translate-x-5" : ""}`} /></span><span>{item.enabled ? "Enabled" : "Disabled"}</span></button></td>
          </tr>;
        })}
      </tbody></table></div>
      <div className="flex flex-wrap items-center gap-3"><button disabled={busy || !dirty} onClick={() => void save()} className="rounded-xl bg-[#087BF1] px-5 py-3 text-sm font-semibold text-white disabled:opacity-40">{busy ? "Saving..." : "Save Changes"}</button><button disabled={busy || !dirty} onClick={() => { setItems(saved); setError(""); setMessage(""); }} className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm disabled:opacity-40">Reset Unsaved Changes</button>{dirty && <span className="text-sm text-amber-700">Unsaved changes</span>}</div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Header preview</h2><button onClick={() => setMobile(!mobile)} className="rounded-lg border px-3 py-2 text-sm">{mobile ? "Show desktop" : "Show mobile"}</button></div><p className="mb-3 text-xs text-slate-500">Preview uses the website header with your unsaved settings.</p><div className="overflow-x-auto rounded-xl bg-sky-50"><iframe ref={frame} title="Header navigation preview" src={sitePath("/?headerNavigationPreview=1")} onLoad={sendPreview} className="block border-0" style={{ width: mobile ? 390 : 1600, height: mobile ? 440 : 260 }} /></div></div>
    </>}
  </section>;
}
