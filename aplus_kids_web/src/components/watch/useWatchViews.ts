"use client";
import { useCallback, useEffect, useState } from "react";
import { resolveApiBaseUrl } from "@/utils/auth";

function validCounts(value: unknown): value is Record<string, number> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value) && Object.entries(value).every(([id, count]) => /^[A-Za-z0-9_-]{11}$/.test(id) && Number.isSafeInteger(count) && (count as number) >= 0));
}
export function useWatchViews(videoIds: string[]) {
  const ids = [...new Set(videoIds)].sort();
  const key = ids.join(",");
  const [snapshot, setSnapshot] = useState<{ key: string; counts: Record<string, number>; available: boolean }>({ key: "", counts: {}, available: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const requested = key.split(",");
    const batches = Array.from({ length: Math.ceil(requested.length / 80) }, (_, index) => requested.slice(index * 80, index * 80 + 80));
    void Promise.all(batches.map(async batch => {
      const response = await fetch(`${resolveApiBaseUrl()}/api/v1/watch/views?ids=${encodeURIComponent(batch.join(","))}`, { signal: controller.signal, cache: "no-store" });
      if (!response.ok) throw new Error("View counts unavailable");
      const result = await response.json();
      if (!validCounts(result.counts)) throw new Error("Invalid view counts");
      return result.counts;
    })).then(values => {
      if (!controller.signal.aborted) setSnapshot({ key, counts: Object.assign({}, ...values), available: true });
    }).catch(() => { if (!controller.signal.aborted) setSnapshot({ key, counts: {}, available: false }); });
    return () => controller.abort();
  }, [key, attempt]);
  const recordStart = useCallback(async (videoId: string) => {
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId) || !key.split(",").includes(videoId)) return;
    try {
      const response = await fetch(`${resolveApiBaseUrl()}/api/v1/watch/views/${videoId}`, { method: "POST", cache: "no-store" });
      if (!response.ok) return;
      const result = await response.json();
      if (result.videoId !== videoId || !Number.isSafeInteger(result.views) || result.views < 0) return;
      setSnapshot(current => ({ key, available: true, counts: { ...(current.key === key ? current.counts : {}), [videoId]: result.views } }));
    } catch { /* A counter outage must never interrupt playback. */ }
  }, [key]);
  return { counts: snapshot.key === key ? snapshot.counts : {}, available: snapshot.key === key && snapshot.available, recordStart, refresh: () => setAttempt(value => value + 1) };
}
