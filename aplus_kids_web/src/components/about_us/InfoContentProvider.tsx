"use client";

import { Fragment, createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useInitialPublishedContent } from "@/components/admin/PublishedContentProvider";
import { apiFetch } from "@/utils/auth";
import { INFO_DRAFT_KEY, INFO_PUBLISHED_KEY, parseInfoContent, type InfoContent } from "./infoContent";

const InfoContext = createContext<InfoContent | null>(null);

export function InfoContentProvider({ children }: { children: ReactNode }) {
  const payload = useInitialPublishedContent(INFO_PUBLISHED_KEY);
  const published = useMemo(() => parseInfoContent(payload), [payload]);
  const [draft, setDraft] = useState<InfoContent | null>(null);
  const [previewMessage, setPreviewMessage] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("adminPreview") !== "1") return;
    let cancelled = false;
    let authorized = false;
    const load = () => {
      if (!authorized || cancelled) return;
      try {
        const saved = window.localStorage.getItem(INFO_DRAFT_KEY);
        if (!saved) throw new Error("Save an Info page draft in the admin panel first.");
        const content = parseInfoContent(saved);
        setDraft(content);
        setPreviewMessage("Draft preview — only you can see these changes. Publish from the admin panel to update the website.");
      } catch (error) {
        setDraft(null);
        setPreviewMessage(error instanceof Error ? error.message : "The draft could not be loaded.");
      }
    };
    void apiFetch("/api/v1/admin/session").then(response => {
      if (cancelled) return;
      authorized = response.ok;
      if (authorized) load();
      else setPreviewMessage("Sign in as an administrator to preview a draft. Published content is shown below.");
    }).catch(() => { if (!cancelled) setPreviewMessage("Draft preview is unavailable. Published content is shown below."); });
    const storageChanged = (event: StorageEvent) => { if (event.key === INFO_DRAFT_KEY) load(); };
    window.addEventListener("storage", storageChanged);
    return () => { cancelled = true; window.removeEventListener("storage", storageChanged); };
  }, []);

  return <InfoContext.Provider value={draft ?? published}>
    {previewMessage && <p role="status" className="relative z-50 border-b border-blue-200 bg-blue-50 px-5 py-3 text-center text-sm text-blue-900">{previewMessage}</p>}
    <Fragment key={JSON.stringify(draft ?? published)}>{children}</Fragment>
  </InfoContext.Provider>;
}

export function useInfoContent() {
  const content = useContext(InfoContext);
  if (!content) throw new Error("Info content has not been loaded.");
  return content;
}
