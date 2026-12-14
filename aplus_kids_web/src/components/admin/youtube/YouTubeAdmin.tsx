"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { KeysPanel, ChannelsPanel } from "./ConfigurationPanels";
import VideosPanel from "./VideosPanel";
import { type Dashboard, type Options, type Settings, type Job, type SyncLog, type CatalogPage, type Run, youtubeApi, panel, field, primary, button, Label, Toggle, date, Pager } from "./shared";
const tabs = ["Overview", "API keys", "Channels", "Videos", "Sync settings", "History"];
function SettingsPanel({ initial, busy, run }: { initial: Settings; busy: boolean; run: Run }) {
  const [form, setForm] = useState(initial);
  return <section className={panel}><h2 className="text-lg font-semibold">Automatic synchronization</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">Manual imports work while automatic synchronization is off. Background workers must also be enabled in the backend environment. Auto-publication is controlled per channel; existing hidden videos remain hidden.</p><form className="mt-5 space-y-5" onSubmit={e => { e.preventDefault(); void run(() => youtubeApi("/settings", form, "PUT"), "Synchronization settings saved."); }}><Toggle title="Automatically synchronize enabled channels" value={form.enabled} onChange={enabled => setForm({ ...form, enabled })}/><div className="grid gap-4 tablet:grid-cols-3"><Label title="Check for new uploads"><select className={field} value={form.newVideoIntervalMinutes} onChange={e => setForm({ ...form, newVideoIntervalMinutes: Number(e.target.value) })}>{[1, 5, 10, 15, 30, 60].map(n => <option key={n} value={n}>Every {n} minute{n === 1 ? "" : "s"}</option>)}</select></Label><Label title="Metadata refresh (hours)"><input className={field} type="number" min={1} max={168} required value={form.metadataIntervalHours} onChange={e => setForm({ ...form, metadataIntervalHours: Number(e.target.value) })}/></Label><Label title="Availability and playlists check (hours)"><input className={field} type="number" min={1} max={168} required value={form.availabilityIntervalHours} onChange={e => setForm({ ...form, availabilityIntervalHours: Number(e.target.value) })}/></Label></div><p className="text-xs leading-6 text-slate-500">Imports pause when their API configuration reaches its daily quota budget. The quota day resets at midnight in Pacific time. Stored YouTube metadata is hidden after 29 days without a successful refresh and cleared at 30 days.</p><button className={primary} disabled={busy}>Save sync settings</button></form></section>;
}
function HistoryPanel({ busy, run }: { busy: boolean; run: Run }) {
  const [jobs, setJobs] = useState<CatalogPage<Job> | null>(null), [logs, setLogs] = useState<CatalogPage<SyncLog> | null>(null), [page, setPage] = useState(0), [logPage, setLogPage] = useState(0), [error, setError] = useState(""), [revision, setRevision] = useState(0);
  useEffect(() => {
    let stopped = false;
    async function load() {
      if (document.hidden) return;
      try {
        const [j, l] = await Promise.all([youtubeApi<CatalogPage<Job>>(`/jobs?page=${page}`), youtubeApi<CatalogPage<SyncLog>>(`/logs?page=${logPage}`)]);
        if (!stopped) { setJobs(j); setLogs(l); setError(""); }
      } catch (e) { if (!stopped) setError(e instanceof Error ? e.message : "History unavailable."); }
    }
    const onVisibility = () => { if (!document.hidden) void load(); };
    const initial = setTimeout(() => void load(), 0), timer = setInterval(() => void load(), 10000);
    document.addEventListener("visibilitychange", onVisibility);
    return () => { stopped = true; clearTimeout(initial); clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [page, logPage, revision]);
  return <div className="space-y-5"><section className={panel}><div className="flex justify-between gap-4"><h2 className="text-lg font-semibold">Synchronization jobs</h2><button className={button} onClick={() => setRevision(v => v + 1)}>Refresh</button></div>{error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}<div className="mt-4 space-y-4">{jobs?.items.map(job => <article key={job.id} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap justify-between gap-3"><strong className="text-sm">{job.channelName} · {job.mode}</strong><span className="text-xs font-semibold text-blue-600">{job.status} · {job.phase}</span></div><p className="mt-2 text-xs leading-6 text-slate-500">{date(job.createdAt)} · {job.importedCount} imported · {job.updatedCount} updated · {job.unavailableCount} unavailable · ~{job.apiUnits} quota units · {Math.round(job.durationMs / 1000)} seconds</p>{job.status === "RETRY" && <p className="mt-2 text-xs text-amber-800">Retry {job.attempts} scheduled for {date(job.nextAttemptAt)}.</p>}{job.errorMessage && <p className="mt-2 text-sm text-red-700">{job.errorMessage}</p>}{job.status === "FAILED" && <button className={`${button} mt-3`} disabled={busy} onClick={() => void run(() => youtubeApi(`/jobs/${job.id}/retry`, {}), "Job requeued from its saved checkpoint.").then(ok => { if (ok) setRevision(v => v + 1); })}>Retry saved job</button>}</article>)}{jobs && !jobs.items.length && <p className="py-4 text-sm text-slate-500">No synchronization jobs yet.</p>}</div><Pager page={page} pages={jobs?.totalPages || 0} busy={busy} change={setPage}/></section><section className={panel}><h2 className="text-lg font-semibold">Synchronization log</h2><div className="mt-4 divide-y divide-slate-100">{logs?.items.map(log => <article key={log.id} className="py-4 text-xs leading-6 text-slate-500"><strong className="text-slate-700">{date(log.createdAt)} · {log.channelId} · {log.status}</strong><p>{log.importedCount} imported · {log.updatedCount} updated · {log.unavailableCount} unavailable · ~{log.apiUnits} units · {Math.round(log.durationMs / 1000)}s</p><p>{log.message}</p></article>)}{logs && !logs.items.length && <p className="py-4 text-sm text-slate-500">Completed jobs and retries appear here.</p>}</div><Pager page={logPage} pages={logs?.totalPages || 0} busy={busy} change={setLogPage}/></section></div>;
}
export default function YouTubeAdmin() {
  const [tab, setTab] = useState("Overview"), [dashboard, setDashboard] = useState<Dashboard | null>(null), [options, setOptions] = useState<Options>({ categories: [], programmes: [], playlists: [] }), [canManage, setCanManage] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  const load = useCallback(async () => {
    const [d, o, p] = await Promise.all([youtubeApi<Dashboard>("/dashboard"), youtubeApi<Options>("/options"), youtubeApi<{ canManageCredentials: boolean }>("/permissions")]);
    if (!d) throw new Error("Unable to load YouTube dashboard.");
    setDashboard(d);
    setOptions({ categories: o?.categories ?? [], programmes: o?.programmes ?? [], playlists: o?.playlists ?? [] });
    setCanManage(Boolean(p?.canManageCredentials));
    setError("");
  }, []);
  useEffect(() => {
    let stopped = false;
    const refresh = (force = false) => {
      if (!force && document.hidden) return;
      void load().catch(e => { if (!stopped) setError(e instanceof Error ? e.message : "Unable to load YouTube settings."); });
    };
    const onVisibility = () => { if (!document.hidden) refresh(true); };
    const initial = setTimeout(() => {
      const section = new URLSearchParams(window.location.search).get("section");
      if (section && tabs.includes(section)) setTab(section);
      refresh(true);
    }, 0), timer = setInterval(() => refresh(false), 10000);
    document.addEventListener("visibilitychange", onVisibility);
    return () => { stopped = true; clearTimeout(initial); clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [load]);
  const run: Run = async (task, success) => { if (busy) return false; setBusy(true); setError(""); setMessage(""); try { await task(); await load(); setMessage(success); return true; } catch (e) { setError(e instanceof Error ? e.message : "Unable to complete this action."); return false; } finally { setBusy(false); } };
  return <div className="space-y-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-blue-600">Website management</p><h1 className="mt-2 text-2xl font-bold">YouTube Integration</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">Connect channels once. Public uploads sync to the Watch library while playback stays on YouTube’s infrastructure.</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={button} onClick={() => void run(() => youtubeApi("/reclassify", {}), "Automatic Shorts, Trailers, and Watch categories refreshed.")}>Auto-categorize videos</button><Link href="/admin/watch" className={button}>Watch layout &amp; schedule</Link><Link href="/watch" target="_blank" rel="noopener noreferrer" className={button}>Open Watch ↗</Link></div></div><nav className="flex flex-wrap gap-2" aria-label="YouTube integration sections">{tabs.map(t => <button key={t} className={tab === t ? primary : button} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</nav>{error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error} <button className="ml-2 underline" disabled={busy} onClick={() => void run(load, "Settings refreshed.")}>Retry</button></p>}{message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}{!dashboard && !error && <p role="status">Loading YouTube integration...</p>}{dashboard && <>{!dashboard.backgroundWorkEnabled && <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Background workers are disabled in the backend environment. Queued jobs will wait until APLUS_BACKGROUND_WORK_ENABLED=true is set and the backend is started with it.</p>}
    {tab === "Overview" && <><div className="grid gap-4 tablet:grid-cols-3 laptop:grid-cols-4">{[["Imported videos", dashboard.importedVideos], ["Publicly visible", dashboard.publishedVideos], ["Manually hidden", dashboard.hiddenVideos], ["Imported today", dashboard.importedToday], ["Connected channels", dashboard.channels.length], ["Failed jobs", dashboard.failedJobs], ["Estimated quota units today", dashboard.quotaUnitsToday], ["Active jobs", dashboard.activeJobs.length]].map(([label, value]) => <div key={label} className={panel}><p className="text-xs text-slate-500">{label}</p><strong className="mt-3 block text-3xl font-semibold">{Number(value).toLocaleString()}</strong></div>)}</div><section className={panel}><h2 className="text-lg font-semibold">Connection &amp; synchronization</h2><div className="mt-4 grid gap-4 text-sm tablet:grid-cols-2"><p>Credential status: <strong>{!dashboard.configurations.length ? "Not configured" : dashboard.configurations.some(c => c.enabled && c.connectionStatus === "VALID") ? "Validated configuration available" : "No enabled valid configuration"}</strong></p><p>Automatic sync: <strong>{dashboard.settings.enabled ? "Enabled" : "Off"}</strong></p><p>Last successful sync: {date(dashboard.lastSuccessfulSync)}</p><p>Next scheduled sync: {dashboard.settings.enabled ? date(dashboard.nextScheduledSync) : "Automatic sync is off"}</p></div><div className="mt-5 space-y-3">{dashboard.activeJobs.map(job => <div key={job.id} className="rounded-lg bg-blue-50 p-4 text-sm"><strong>{job.channelName}</strong> · {job.mode} · {job.status}<p className="mt-2 text-xs text-slate-600">Phase: {job.phase} · {job.importedCount} imported · {job.updatedCount} updated · ~{job.apiUnits} quota units{job.status === "RETRY" && ` · Retry at ${date(job.nextAttemptAt)}`}</p></div>)}</div><p className="mt-5 text-xs leading-6 text-slate-500">Quota figures are estimates for requests made by this integration. Other applications sharing the same Google project can consume additional quota. Saved configuration status reflects the latest test or synchronization response.</p></section></>}
    {tab === "API keys" && <KeysPanel dashboard={dashboard} canManage={canManage} busy={busy} run={run}/>}
    {tab === "Channels" && <ChannelsPanel dashboard={dashboard} options={options} busy={busy} run={run}/>}
    {tab === "Videos" && <VideosPanel dashboard={dashboard} options={options} busy={busy} run={run}/>}
    {tab === "Sync settings" && <SettingsPanel key={JSON.stringify(dashboard.settings)} initial={dashboard.settings} busy={busy} run={run}/>}
    {tab === "History" && <HistoryPanel busy={busy} run={run}/>}
  </>}</div>;
}
