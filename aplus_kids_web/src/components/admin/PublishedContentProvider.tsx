"use client";

import { Component, createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { resolveApiBaseUrl } from "@/utils/auth";
import ContentLoadError from "./ContentLoadError";
import { contentUnavailable, fetchPublishedContent } from "./publishedContent";

class ContentRenderBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <ContentLoadError message="Published content could not be displayed. Please review it in the admin panel and publish again." />;
    return this.props.children;
  }
}

const PublishedContentContext = createContext<Record<string, string>>({});

export function PublishedContentProvider({ content, keys = Object.keys(content), initialError, children }: {
  content: Record<string, string>; keys?: string[]; initialError?: string; children: ReactNode;
}) {
  const parent = useContext(PublishedContentContext);
  const [snapshot, setSnapshot] = useState(content);
  const [error, setError] = useState(initialError);
  const [attempt, setAttempt] = useState(0);
  const keyList = JSON.stringify(keys);
  const hasServerContent = !initialError && keys.every((key) => typeof content[key] === "string");
  const hasLoadedRef = useRef(hasServerContent);
  const serializedRef = useRef(JSON.stringify(content));

  useEffect(() => {
    let cancelled = false;
    let generation = 0;
    async function load(isBackground: boolean) {
      const current = ++generation;
      try {
        const entries = await Promise.all(
          (JSON.parse(keyList) as string[]).map(async (key) => [key, await fetchPublishedContent(resolveApiBaseUrl(), key)] as const),
        );
        if (!cancelled && current === generation) {
          const next = Object.fromEntries(entries);
          const nextSerialized = JSON.stringify(next);
          if (nextSerialized !== serializedRef.current) {
            serializedRef.current = nextSerialized;
            setSnapshot(next);
          }
          hasLoadedRef.current = true;
          setError(undefined);
        }
      } catch (cause) {
        if (!cancelled && current === generation && (!isBackground || !hasLoadedRef.current)) {
          setError(
            cause instanceof Error && !(cause instanceof TypeError) && cause.name !== "TimeoutError"
              ? cause.message
              : contentUnavailable,
          );
        }
      }
    }
    if (!hasServerContent || attempt > 0) void load(false);
    const visible = () => { if (document.visibilityState === "visible") void load(true); };
    const onPublished = () => { void load(true); };
    window.addEventListener("focus", visible);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("aplus-content-published", onPublished);
    const timer = window.setInterval(visible, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", visible);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("aplus-content-published", onPublished);
    };
  }, [keyList, attempt, hasServerContent]);

  if (error) return <ContentLoadError message={error} retry={() => setAttempt((value) => value + 1)} />;
  return (
    <PublishedContentContext.Provider value={{ ...parent, ...snapshot }}>
      <ContentRenderBoundary>{children}</ContentRenderBoundary>
    </PublishedContentContext.Provider>
  );
}

export function useInitialPublishedContent(key: string) {
  return useContext(PublishedContentContext)[key];
}
