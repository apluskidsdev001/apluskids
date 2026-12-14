"use client";

import { useState } from "react";
import { publishAdminKeys } from "./useAdminStorage";
import { INFO_DRAFT_KEY, parseInfoContent } from "../about_us/infoContent";

export default function PublishAllButton() {
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(false);

  async function publishAll() {
    if (publishing) return;
    if (!window.confirm("Publish all saved admin drafts to the live website?")) return;
    setPublishing(true);
    try {
      const infoDraft = window.localStorage.getItem(INFO_DRAFT_KEY);
      if (infoDraft) parseInfoContent(infoDraft);
      await publishAdminKeys([
        { draft: "aplus-admin-info-content", published: "aplus-published-info-content", optional: true },
        { draft: "aplus-admin-home-hero", published: "aplus-published-home-hero", optional: true },
        { draft: "aplus-admin-home-shortcuts", published: "aplus-published-home-shortcuts", optional: true },
        { draft: "aplus-admin-home-live", published: "aplus-published-home-live", optional: true },
        { draft: "aplus-admin-home-trailers", published: "aplus-published-home-trailers", optional: true },
        { draft: "aplus-admin-watch-categories", published: "aplus-published-watch-categories", optional: true },
        { draft: "aplus-admin-watch-videos", published: "aplus-published-watch-videos", optional: true },
        { draft: "aplus-admin-watch-copy", published: "aplus-published-watch-copy", optional: true },
        { draft: "aplus-admin-watch-schedule", published: "aplus-published-watch-schedule", optional: true },
        { draft: "aplus-admin-kids-zone-content", published: "aplus-published-kids-zone-content", optional: true },
        { draft: "aplus-admin-footer-content", published: "aplus-published-footer-content", optional: true },
      ]);
      setPublished(true);
      window.setTimeout(() => setPublished(false), 2400);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Publishing failed. Drafts are retained. Please retry.");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <button
      type="button"
      disabled={publishing}
      onClick={() => void publishAll()}
      className="inline-flex h-11 items-center rounded-[12px] bg-[#238A55] px-5 text-[14px] font-medium text-white shadow-sm disabled:cursor-wait disabled:opacity-60"
    >
      {publishing ? "Publishing…" : published ? "Published successfully" : "Publish all drafts"}
    </button>
  );
}
