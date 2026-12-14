"use client";
import type { ReactNode } from "react";
import { apiFetch } from "@/utils/auth";
import type { CatalogCategory, CatalogPlaylist, CatalogVideo, CatalogPage } from "@/components/watch/youtubeCatalog";
export const panel = "rounded-2xl border border-slate-200 bg-white p-5 tablet:p-6";
export const field = "min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-2 focus:outline-blue-500";
const buttonBase = "inline-flex min-h-10 items-center justify-center rounded-lg border px-4 py-2 text-sm font-medium disabled:cursor-default disabled:opacity-40";
export const button = `${buttonBase} border-slate-200 bg-white text-slate-700 hover:bg-blue-50`;
export const primary = `${buttonBase} border-blue-600 bg-blue-600 text-white hover:bg-blue-700`;
export type Configuration = { id: string; label: string; maskedKey: string; enabled: boolean; dailyQuotaLimit: number; connectionStatus: string; testedAt?: string | null };
export type Channel = { id: string; name: string; handle?: string | null; thumbnailUrl?: string | null; apiConfigurationId: string; enabled: boolean; publicVisible: boolean; autoPublish: boolean; defaultCategoryId?: string | null; initialImportComplete: boolean; lastNewSyncAt?: string | null; lastMetadataSyncAt?: string | null; lastAvailabilitySyncAt?: string | null };
export type Settings = { enabled: boolean; newVideoIntervalMinutes: number; metadataIntervalHours: number; availabilityIntervalHours: number };
export type Job = { id: string; channelId: string; channelName: string; mode: string; status: string; phase: string; importedCount: number; updatedCount: number; unavailableCount: number; apiUnits: number; attempts: number; errorMessage?: string | null; createdAt: string; startedAt?: string | null; finishedAt?: string | null; nextAttemptAt?: string | null; durationMs: number };
export type SyncLog = { id: number; jobId: string; channelId: string; status: string; importedCount: number; updatedCount: number; unavailableCount: number; apiUnits: number; durationMs: number; message: string; createdAt: string };
export type Dashboard = { encryptionConfigured: boolean; backgroundWorkEnabled: boolean; configurations: Configuration[]; channels: Channel[]; settings: Settings; importedVideos: number; publishedVideos: number; hiddenVideos: number; importedToday: number; failedJobs: number; quotaUnitsToday: number; lastSuccessfulSync?: string | null; nextScheduledSync?: string | null; activeJobs: Job[] };
export type Options = { categories: CatalogCategory[]; programmes: CatalogCategory[]; playlists: CatalogPlaylist[] };
export type Run = (task: () => Promise<unknown>, message: string) => Promise<boolean>;
export type { CatalogVideo, CatalogPage };
export async function youtubeApi<T = unknown>(path: string, body?: unknown, method?: string, signal?: AbortSignal): Promise<T> {
  const response = await apiFetch(`/api/v1/admin/youtube${path}`, { method: method || (body === undefined ? "GET" : "POST"), body: body === undefined ? undefined : JSON.stringify(body), signal, notifyDataUpdated: false, cache: "no-store" });
  if (!response.ok) { const error = await response.json().catch(() => null); throw new Error(error?.message || "Unable to complete this YouTube action."); }
  if (response.status === 204 || response.headers.get("content-length") === "0") return undefined as T;
  const text = await response.text();
  if (!text.trim()) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("The server returned an unexpected YouTube response.");
  }
}
export function Label({ title, children }: { title: string; children: ReactNode }) { return <label className="grid gap-2 text-xs font-medium text-slate-600">{title}{children}</label>; }
export function Toggle({ title, value, onChange }: { title: string; value: boolean; onChange: (value: boolean) => void }) { return <label className="flex min-h-10 items-center gap-3 text-sm text-slate-700"><input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} className="size-4 accent-blue-600"/>{title}</label>; }
export function date(value?: string | null) {
  if (!value) return "Not yet";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "Not yet" : parsed.toLocaleString("en-GB", { timeZone: "Asia/Colombo" });
}
export function Pager({ page, pages, busy, change }: { page: number; pages: number; busy: boolean; change: (page: number) => void }) { return pages > 1 ? <nav className="flex flex-wrap items-center justify-center gap-4 pt-5" aria-label="Results pages"><button className={button} disabled={page === 0 || busy} onClick={() => change(page - 1)}>Previous</button><span className="text-sm">{page + 1} / {pages}</span><button className={button} disabled={page + 1 >= pages || busy} onClick={() => change(page + 1)}>Next</button></nav> : null; }
