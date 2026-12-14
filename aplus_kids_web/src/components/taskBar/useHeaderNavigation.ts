"use client";

import { useEffect, useState } from "react";
import { resolveApiBaseUrl } from "@/utils/auth";
import { tabs, actions } from "./navigationItems";

export type NavigationItem = { id: string; label: string; destination: string; displayOrder: number; navigationGroup: string; enabled?: boolean; updatedAt?: string };
export const defaults: NavigationItem[] = [...tabs, ...actions].map((item, index) => ({ id: item.key, label: item.key === "profile" ? "Login / Sign up" : item.label, destination: item.href, displayOrder: index, navigationGroup: index < 5 ? "main" : "actions", enabled: true }));
export const navigationCacheKey = "aplus-header-navigation-v1";
export function parseNavigation(value: unknown): NavigationItem[] {
  if (!Array.isArray(value) || value.length > 8) throw new Error("Invalid navigation response");
  const ids = new Set<string>();
  for (const item of value) {
    const original = defaults.find(d => d.id === item?.id);
    if (!original || ids.has(item.id) || item.destination !== original.destination || item.navigationGroup !== original.navigationGroup || !Number.isInteger(item.displayOrder) || item.displayOrder < 0) throw new Error("Invalid navigation response");
    ids.add(item.id);
  }
  return (value as NavigationItem[]).filter(item => item.enabled !== false).sort((a, b) => a.displayOrder - b.displayOrder);
}
export function cacheNavigation(items: NavigationItem[]) {
  try { localStorage.setItem(navigationCacheKey, JSON.stringify(parseNavigation(items))); } catch { /* Storage may be disabled. */ }
  window.dispatchEvent(new Event("aplus-navigation-updated"));
}
export function useHeaderNavigation() {
  const [configuration, setConfiguration] = useState(defaults);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let disposed = false;
    let pending = false;
    const controller = new AbortController();
    const preview = new URLSearchParams(window.location.search).get("headerNavigationPreview") === "1" && window.parent !== window;
    const readCache = () => {
      try {
        const cached = localStorage.getItem(navigationCacheKey);
        if (cached) { setConfiguration(parseNavigation(JSON.parse(cached))); setReady(true); }
      } catch { /* Keep last known settings. */ }
    };
    const refresh = async () => {
      if (pending || disposed || preview) return;
      pending = true;
      try {
        const response = await fetch(`${resolveApiBaseUrl()}/api/v1/header-navigation`, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4000)]) });
        if (!response.ok) throw new Error("Navigation unavailable");
        const items = parseNavigation(await response.json());
        if (!disposed) {
          setConfiguration(items);
          try { localStorage.setItem(navigationCacheKey, JSON.stringify(items)); } catch { /* Optional cache. */ }
        }
      } catch { /* Cached settings, or the original header on first visit. */ }
      finally { pending = false; if (!disposed) setReady(true); }
    };
    const receivePreview = (event: MessageEvent) => {
      if (!preview || event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== "aplus-navigation-preview") return;
      try { setConfiguration(parseNavigation(event.data.items)); setReady(true); } catch { /* Ignore malformed preview. */ }
    };
    const update = () => { readCache(); void refresh(); };
    const initial = window.setTimeout(() => {
    readCache();
    if (preview) { setReady(true); window.parent.postMessage({ type: "aplus-navigation-preview-ready" }, window.location.origin); }
    else void refresh();
    }, 0);
    const interval = window.setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 15000);
    window.addEventListener("focus", update);
    window.addEventListener("storage", update);
    window.addEventListener("aplus-navigation-updated", update);
    window.addEventListener("message", receivePreview);
    return () => { disposed = true; clearTimeout(initial); controller.abort(); clearInterval(interval); window.removeEventListener("focus", update); window.removeEventListener("storage", update); window.removeEventListener("aplus-navigation-updated", update); window.removeEventListener("message", receivePreview); };
  }, []);
  return { configuration, ready };
}
