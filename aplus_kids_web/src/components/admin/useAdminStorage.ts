"use client";

import { useCallback, useEffect, useMemo, useState, type SetStateAction } from "react";
import { apiFetch, resolveApiBaseUrl } from "@/utils/auth";
import { useInitialPublishedContent } from "./PublishedContentProvider";

export function useAdminStorage<T>(key: string, initialValue: T, publishedKey = key.replace("aplus-admin-", "aplus-published-")) {
  const [value, setValueState] = useState<T>(initialValue);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const storageKey = key;
        const saved = window.localStorage.getItem(storageKey);
        if (saved) setValueState(JSON.parse(saved) as T);
        else if (publishedKey) {
          const response = await fetch(`${resolveApiBaseUrl()}/api/v1/site-content/${publishedKey}`, { cache: "no-store" });
          if (response.ok) {
            const body = await response.json() as { payload?: string };
            if (!cancelled && body.payload) setValueState(JSON.parse(body.payload) as T);
          }
        }
      } catch {
        // Keep the safe defaults when browser storage is unavailable or invalid.
      } finally {
        if (!cancelled) setReady(true);
      }
    }, 0);

    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [key, publishedKey]);

  const setValue = useCallback((next: SetStateAction<T>) => {
    setValueState((current) => {
      const resolved = typeof next === "function" ? (next as (prev: T) => T)(current) : next;
      try {
        window.localStorage.setItem(key, JSON.stringify(resolved));
      } catch {
        // Ignore browser storage quota errors.
      }
      return resolved;
    });
  }, [key]);

  const reset = useCallback(() => {
    setValue(initialValue);
  }, [initialValue, setValue]);

  return { value, setValue, ready, reset };
}

export function makeAdminId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export type PublishAdminKeyEntry = {
  draft: string;
  published: string;
  fallbackValue?: unknown;
  optional?: boolean;
};

export async function publishAdminKeys(keys: PublishAdminKeyEntry[]) {
  await Promise.all(keys.map(async ({ draft, published, fallbackValue, optional }) => {
    let value = window.localStorage.getItem(draft);
    if (!value) {
      const checkResponse = await fetch(`${resolveApiBaseUrl()}/api/v1/site-content/${published}`, { cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (checkResponse.ok) return;
      if (fallbackValue !== undefined) {
        value = JSON.stringify(fallbackValue);
      } else if (optional) {
        return;
      } else {
        throw new Error("Open the content editor and save a draft before publishing.");
      }
    }
    const response = await apiFetch(`/api/v1/admin/site-content/${published}`, { method: "PUT", body: JSON.stringify({ payload: value }), notifyDataUpdated: false });
    if (!response.ok) {
      const errorBody = await response.json().catch(() => null) as { message?: string } | null;
      throw new Error(errorBody?.message || "Published content could not be saved to the shared service.");
    }
    window.localStorage.setItem(published, value);
    window.localStorage.removeItem(draft);
  }));
  window.localStorage.setItem("aplus-admin-last-published", new Date().toISOString());
  window.dispatchEvent(new Event("aplus-content-published"));
}

export function useAdminDisplayContent<T>(draftKey: string, publishedKey: string, _fallback: T, _refreshOnFocus = false): T {
  void _refreshOnFocus;
  const payload = useInitialPublishedContent(publishedKey);
  const [draftPreview, setDraftPreview] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isPreview = new URLSearchParams(window.location.search).get("adminPreview") === "1";
    if (!isPreview) return;
    const readDraft = () => {
      try {
        const stored = window.localStorage.getItem(draftKey);
        setDraftPreview(stored);
      } catch {
        setDraftPreview(null);
      }
    };
    const timer = window.setTimeout(readDraft, 0);
    window.addEventListener("storage", readDraft);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", readDraft);
    };
  }, [draftKey]);

  const effectivePayload = draftPreview ?? payload;
  const value = useMemo(() => {
    if (!effectivePayload) return undefined;
    try {
      return JSON.parse(effectivePayload) as T;
    } catch {
      return payload ? JSON.parse(payload) as T : undefined;
    }
  }, [effectivePayload, payload]);
  // Public pages only render after their provider has loaded the backend payload.
  if (!payload && !draftPreview) throw new Error(`Missing published content provider for ${publishedKey}`);
  return value as T;
}
