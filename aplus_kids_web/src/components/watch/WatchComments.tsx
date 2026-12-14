"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  apiFetch,
  getStoredCurrentUser,
  optionalAuthFetch,
  type AuthenticatedUser,
} from "@/utils/auth";
import type { WatchComment, WatchCommentPage } from "./youtubeCatalog";
import { relativeDate } from "./watchModel";
import { ChevronDownIcon, ChevronUpIcon, PinIcon, ThumbUpIcon } from "./WatchIcons";
import styles from "./Watch.module.css";

export default function WatchComments({
  videoId,
  initialTotal = 0,
  compact = false,
  onRequireAuth,
  onOpenEmailVerify,
  onTotalChange,
}: {
  videoId: string;
  initialTotal?: number;
  compact?: boolean;
  onRequireAuth: (reason: string, afterLogin?: () => void) => void;
  onOpenEmailVerify?: () => void;
  onTotalChange?: (total: number) => void;
}) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [sort, setSort] = useState<"top" | "newest">("top");
  const [items, setItems] = useState<WatchComment[]>([]);
  const [total, setTotal] = useState(initialTotal);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [composerFocused, setComposerFocused] = useState(false);
  const [posting, setPosting] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [replyPosting, setReplyPosting] = useState(false);
  const [repliesByParent, setRepliesByParent] = useState<
    Record<string, { open: boolean; loading: boolean; items: WatchComment[]; nextCursor: string | null; hasMore: boolean }>
  >({});

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState("");
  const [dismissEmailNudge, setDismissEmailNudge] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const onTotalChangeRef = useRef(onTotalChange);
  useEffect(() => {
    onTotalChangeRef.current = onTotalChange;
  }, [onTotalChange]);

  useEffect(() => {
    const syncUser = () => {
      setUser(typeof getStoredCurrentUser === "function" ? getStoredCurrentUser() : null);
    };
    const timer = window.setTimeout(() => {
      setNow(new Date());
      syncUser();
    }, 0);
    window.addEventListener("aplus-auth-changed", syncUser);
    window.addEventListener("aplus:user-updated", syncUser);
    window.addEventListener("aplus-auth-cleared", syncUser);
    window.addEventListener("storage", syncUser);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("aplus-auth-changed", syncUser);
      window.removeEventListener("aplus:user-updated", syncUser);
      window.removeEventListener("aplus-auth-cleared", syncUser);
      window.removeEventListener("storage", syncUser);
    };
  }, []);

  const fetchComments = useCallback(
    async (cursor = "", append = false, signal?: AbortSignal) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError("");
      try {
        const qs = new URLSearchParams({ sort, size: compact ? "12" : "20" });
        if (cursor) qs.set("cursor", cursor);
        const res = await optionalAuthFetch(
          `/api/v1/watch/videos/${encodeURIComponent(videoId)}/comments?${qs}`,
          { signal },
        );
        if (!res.ok) throw new Error("Comments are temporarily unavailable.");
        const page = (await res.json()) as WatchCommentPage;
        if (signal?.aborted) return;
        setItems((prev) => (append ? [...prev, ...page.items] : page.items));
        setTotal(page.totalCount);
        onTotalChangeRef.current?.(page.totalCount);
        setNextCursor(page.nextCursor);
        setHasMore(page.hasMore);
      } catch (err) {
        if (signal?.aborted) return;
        setError(err instanceof Error ? err.message : "Could not load comments.");
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [videoId, sort, compact],
  );

  useEffect(() => {
    const controller = new AbortController();
    const t = window.setTimeout(() => {
      setRepliesByParent({});
      setReplyingTo(null);
      setEditingId(null);
      void fetchComments("", false, controller.signal);
    }, 0);
    return () => {
      window.clearTimeout(t);
      controller.abort();
    };
  }, [fetchComments, user?.publicId]);

  const isAdmin = Boolean(
    user?.roles?.some((r) => r === "ROLE_ADMIN" || r === "ROLE_SUPER_ADMIN"),
  );

  async function submitNewComment() {
    if (!user) {
      onRequireAuth("Sign in or join quickly with your mobile number to post a comment.", () => {
        window.setTimeout(() => inputRef.current?.focus(), 60);
      });
      return;
    }
    const text = draft.trim();
    if (!text) return;
    setPosting(true);
    setError("");
    try {
      const res = await apiFetch(`/api/v1/watch/videos/${encodeURIComponent(videoId)}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: text }),
      });
      const body = (await res.json().catch(() => null)) as WatchComment & { message?: string };
      if (!res.ok) throw new Error(body?.message || "Could not post your comment.");
      setDraft("");
      setComposerFocused(false);
      setItems((prev) => {
        const pinned = prev.filter((c) => c.pinned);
        const rest = prev.filter((c) => !c.pinned);
        return [...pinned, body, ...rest];
      });
      setTotal((t) => {
        const next = t + 1;
        onTotalChange?.(next);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post your comment.");
    } finally {
      setPosting(false);
    }
  }

  async function toggleReplies(parentId: string) {
    const current = repliesByParent[parentId];
    if (current?.open) {
      setRepliesByParent((prev) => ({
        ...prev,
        [parentId]: { ...prev[parentId], open: false },
      }));
      return;
    }
    if (current?.items.length) {
      setRepliesByParent((prev) => ({
        ...prev,
        [parentId]: { ...prev[parentId], open: true },
      }));
      return;
    }
    await loadMoreReplies(parentId, "");
  }

  async function loadMoreReplies(parentId: string, cursor: string) {
    setRepliesByParent((prev) => ({
      ...prev,
      [parentId]: {
        open: true,
        loading: true,
        items: prev[parentId]?.items ?? [],
        nextCursor: prev[parentId]?.nextCursor ?? null,
        hasMore: prev[parentId]?.hasMore ?? false,
      },
    }));
    try {
      const qs = new URLSearchParams({ size: "15" });
      if (cursor) qs.set("cursor", cursor);
      const res = await optionalAuthFetch(
        `/api/v1/watch/comments/${encodeURIComponent(parentId)}/replies?${qs}`,
      );
      if (!res.ok) throw new Error();
      const page = (await res.json()) as WatchCommentPage;
      setRepliesByParent((prev) => ({
        ...prev,
        [parentId]: {
          open: true,
          loading: false,
          items: cursor ? [...(prev[parentId]?.items ?? []), ...page.items] : page.items,
          nextCursor: page.nextCursor,
          hasMore: page.hasMore,
        },
      }));
    } catch {
      setRepliesByParent((prev) => ({
        ...prev,
        [parentId]: { ...(prev[parentId] ?? { open: true, items: [], nextCursor: null, hasMore: false }), loading: false },
      }));
    }
  }

  async function submitReply(parentId: string) {
    if (!user) {
      onRequireAuth("Sign in or join with your mobile number to reply.");
      return;
    }
    const text = replyDraft.trim();
    if (!text) return;
    setReplyPosting(true);
    setError("");
    try {
      const res = await apiFetch(`/api/v1/watch/videos/${encodeURIComponent(videoId)}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: text, parentId }),
      });
      const created = (await res.json().catch(() => null)) as WatchComment & { message?: string };
      if (!res.ok) throw new Error(created?.message || "Could not post reply.");
      setReplyDraft("");
      setReplyingTo(null);
      setItems((prev) =>
        prev.map((c) => (c.id === parentId ? { ...c, replyCount: c.replyCount + 1 } : c)),
      );
      setRepliesByParent((prev) => {
        const existing = prev[parentId];
        return {
          ...prev,
          [parentId]: {
            open: true,
            loading: false,
            items: [...(existing?.items ?? []), created],
            nextCursor: existing?.nextCursor ?? null,
            hasMore: existing?.hasMore ?? false,
          },
        };
      });
      setTotal((t) => {
        const next = t + 1;
        onTotalChange?.(next);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post reply.");
    } finally {
      setReplyPosting(false);
    }
  }

  async function toggleLike(comment: WatchComment, parentId?: string) {
    if (!user) {
      onRequireAuth("Sign in or join quickly with your mobile number to like comments.");
      return;
    }
    try {
      const res = await apiFetch(`/api/v1/watch/comments/${encodeURIComponent(comment.id)}/like`, {
        method: "POST",
      });
      if (!res.ok) return;
      const result = (await res.json()) as { active: boolean; count: number };
      if (parentId) {
        setRepliesByParent((prev) => ({
          ...prev,
          [parentId]: {
            ...prev[parentId],
            items: prev[parentId].items.map((r) =>
              r.id === comment.id ? { ...r, likedByViewer: result.active, likeCount: result.count } : r,
            ),
          },
        }));
      } else {
        setItems((prev) =>
          prev.map((c) =>
            c.id === comment.id ? { ...c, likedByViewer: result.active, likeCount: result.count } : c,
          ),
        );
      }
    } catch {
      // Ignore transient toggle failures
    }
  }

  async function saveEdit(comment: WatchComment, parentId?: string) {
    const text = editDraft.trim();
    if (!text) return;
    try {
      const res = await apiFetch(`/api/v1/watch/comments/${encodeURIComponent(comment.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ body: text }),
      });
      const updated = (await res.json().catch(() => null)) as WatchComment & { message?: string };
      if (!res.ok) throw new Error(updated?.message || "Could not update comment.");
      setEditingId(null);
      setEditDraft("");
      if (parentId) {
        setRepliesByParent((prev) => ({
          ...prev,
          [parentId]: {
            ...prev[parentId],
            items: prev[parentId].items.map((r) => (r.id === comment.id ? updated : r)),
          },
        }));
      } else {
        setItems((prev) => prev.map((c) => (c.id === comment.id ? updated : c)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update comment.");
    }
  }

  async function removeComment(comment: WatchComment, parentId?: string) {
    if (!window.confirm("Remove this comment?")) return;
    try {
      const endpoint = comment.isOwner
        ? `/api/v1/watch/comments/${encodeURIComponent(comment.id)}`
        : `/api/v1/admin/watch/comments/${encodeURIComponent(comment.id)}`;
      const res = await apiFetch(endpoint, { method: "DELETE" });
      if (!res.ok) return;
      if (parentId) {
        setRepliesByParent((prev) => ({
          ...prev,
          [parentId]: {
            ...prev[parentId],
            items: prev[parentId].items.filter((r) => r.id !== comment.id),
          },
        }));
        setItems((prev) =>
          prev.map((c) => (c.id === parentId ? { ...c, replyCount: Math.max(0, c.replyCount - 1) } : c)),
        );
        setTotal((t) => {
          const next = Math.max(0, t - 1);
          onTotalChange?.(next);
          return next;
        });
      } else {
        setItems((prev) => prev.filter((c) => c.id !== comment.id));
        setTotal((t) => {
          const next = Math.max(0, t - 1 - comment.replyCount);
          onTotalChange?.(next);
          return next;
        });
      }
    } catch {
      setError("Could not delete comment.");
    }
  }

  async function pinComment(comment: WatchComment) {
    try {
      const res = await apiFetch(`/api/v1/admin/watch/comments/${encodeURIComponent(comment.id)}/pin`, {
        method: "POST",
      });
      if (!res.ok) return;
      void fetchComments("", false);
    } catch {
      // ignore
    }
  }

  async function reportComment(commentId: string, reason: string) {
    if (!user) {
      onRequireAuth("Sign in to report comments.");
      return;
    }
    try {
      const res = await apiFetch(`/api/v1/watch/comments/${encodeURIComponent(commentId)}/report`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      if (res.ok) {
        setReportingId(null);
        setActionMessage("Thank you — this comment has been flagged for review.");
        window.setTimeout(() => setActionMessage(""), 4000);
      }
    } catch {
      // ignore
    }
  }

  const viewerInitials = user?.accountHolderName
    ? user.accountHolderName
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || "")
        .join("")
    : "?";

  function renderCommentRow(comment: WatchComment, parentId?: string) {
    const isEditing = editingId === comment.id;
    const dateText = now ? relativeDate(comment.createdAt, now) : "";
    return (
      <div key={comment.id} className={parentId ? styles.replyRow : styles.commentRow}>
        <div className={styles.commentAvatar} aria-hidden="true">
          {comment.authorInitials}
        </div>
        <div className={styles.commentBody}>
          {comment.pinned && (
            <p className={styles.pinnedLabel}>
              <PinIcon size={13} />
              <span>Pinned by A+ Kids TV</span>
            </p>
          )}
          <div className={styles.commentMeta}>
            <strong>{comment.authorName}</strong>
            {comment.authorBadge && (
              <span className={styles.commentBadge}>{comment.authorBadge}</span>
            )}
            <span>{dateText}</span>
            {comment.edited && <span>(edited)</span>}
          </div>

          {isEditing ? (
            <div className={styles.commentEditBox}>
              <textarea
                rows={2}
                maxLength={1500}
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
              />
              <div className={styles.composerActions}>
                <button
                  type="button"
                  className={styles.btnGhost}
                  onClick={() => {
                    setEditingId(null);
                    setEditDraft("");
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={!editDraft.trim()}
                  onClick={() => void saveEdit(comment, parentId)}
                >
                  Save
                </button>
              </div>
            </div>
          ) : (
            <p className={styles.commentText}>{comment.body}</p>
          )}

          <div className={styles.commentActions}>
            <button
              type="button"
              className={comment.likedByViewer ? styles.commentActionActive : styles.commentAction}
              onClick={() => void toggleLike(comment, parentId)}
              aria-pressed={comment.likedByViewer}
            >
              <ThumbUpIcon size={15} filled={comment.likedByViewer} />
              <span>{comment.likeCount > 0 ? comment.likeCount.toLocaleString() : "Like"}</span>
            </button>

            {!parentId && (
              <button
                type="button"
                className={styles.commentAction}
                onClick={() => {
                  if (!user) {
                    onRequireAuth("Sign in or join quickly with your mobile number to reply.");
                    return;
                  }
                  setReplyingTo(replyingTo === comment.id ? null : comment.id);
                  setReplyDraft("");
                }}
              >
                Reply
              </button>
            )}

            {comment.isOwner && !isEditing && (
              <button
                type="button"
                className={styles.commentAction}
                onClick={() => {
                  setEditingId(comment.id);
                  setEditDraft(comment.body);
                }}
              >
                Edit
              </button>
            )}

            {(comment.isOwner || isAdmin) && (
              <button
                type="button"
                className={styles.commentAction}
                onClick={() => void removeComment(comment, parentId)}
              >
                {comment.isOwner ? "Delete" : "Remove"}
              </button>
            )}

            {!parentId && isAdmin && (
              <button
                type="button"
                className={styles.commentAction}
                onClick={() => void pinComment(comment)}
              >
                {comment.pinned ? "Unpin" : "Pin"}
              </button>
            )}

            {!comment.isOwner && (
              <button
                type="button"
                className={styles.commentAction}
                onClick={() => setReportingId(reportingId === comment.id ? null : comment.id)}
              >
                Report
              </button>
            )}
          </div>

          {reportingId === comment.id && (
            <div className={styles.reportBar}>
              <span>Report reason:</span>
              {["SPAM", "INAPPROPRIATE", "HARASSMENT"].map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => void reportComment(comment.id, reason)}
                >
                  {reason.toLowerCase()}
                </button>
              ))}
              <button type="button" onClick={() => setReportingId(null)}>
                Cancel
              </button>
            </div>
          )}

          {!parentId && replyingTo === comment.id && (
            <div className={styles.replyComposer}>
              <textarea
                rows={2}
                maxLength={1500}
                placeholder={`Reply to ${comment.authorName}...`}
                value={replyDraft}
                onChange={(e) => setReplyDraft(e.target.value)}
              />
              <div className={styles.composerActions}>
                <button
                  type="button"
                  className={styles.btnGhost}
                  onClick={() => {
                    setReplyingTo(null);
                    setReplyDraft("");
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={replyPosting || !replyDraft.trim()}
                  onClick={() => void submitReply(comment.id)}
                >
                  {replyPosting ? "Replying..." : "Reply"}
                </button>
              </div>
            </div>
          )}

          {!parentId && comment.replyCount > 0 && (
            <div className={styles.repliesWrap}>
              <button
                type="button"
                className={styles.repliesToggle}
                onClick={() => void toggleReplies(comment.id)}
              >
                {repliesByParent[comment.id]?.open ? (
                  <ChevronUpIcon size={15} />
                ) : (
                  <ChevronDownIcon size={15} />
                )}
                <span>
                  {repliesByParent[comment.id]?.open ? "Hide" : "View"} {comment.replyCount}{" "}
                  {comment.replyCount === 1 ? "reply" : "replies"}
                </span>
              </button>
              {repliesByParent[comment.id]?.open && (
                <div className={styles.repliesList}>
                  {repliesByParent[comment.id].items.map((reply) =>
                    renderCommentRow(reply, comment.id),
                  )}
                  {repliesByParent[comment.id].loading && (
                    <p className={styles.commentHint}>Loading replies...</p>
                  )}
                  {repliesByParent[comment.id].hasMore &&
                    !repliesByParent[comment.id].loading && (
                      <button
                        type="button"
                        className={styles.repliesToggle}
                        onClick={() =>
                          void loadMoreReplies(
                            comment.id,
                            repliesByParent[comment.id].nextCursor || "",
                          )
                        }
                      >
                        Show more replies
                      </button>
                    )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <section className={compact ? styles.commentsCompact : styles.commentsSection} aria-label="Comments">
      <div className={styles.commentsHeader}>
        <h2>
          {total.toLocaleString()} {total === 1 ? "Comment" : "Comments"}
        </h2>
        <div className={styles.commentSortGroup} role="group" aria-label="Sort comments">
          <button
            type="button"
            aria-pressed={sort === "top"}
            onClick={() => setSort("top")}
          >
            Top comments
          </button>
          <button
            type="button"
            aria-pressed={sort === "newest"}
            onClick={() => setSort("newest")}
          >
            Newest first
          </button>
        </div>
      </div>

      {user && !user.email && !dismissEmailNudge && onOpenEmailVerify && (
        <div className={styles.emailNudge}>
          <span>
            Signed in with mobile. Add &amp; verify your email anytime for password recovery.
          </span>
          <div className={styles.emailNudgeActions}>
            <button type="button" className={styles.btnPrimarySm} onClick={onOpenEmailVerify}>
              Add email
            </button>
            <button
              type="button"
              className={styles.btnGhostSm}
              onClick={() => setDismissEmailNudge(true)}
            >
              Later
            </button>
          </div>
        </div>
      )}

      <div className={styles.composer}>
        <div className={styles.commentAvatar} aria-hidden="true">
          {viewerInitials}
        </div>
        <div className={styles.composerMain}>
          <textarea
            ref={inputRef}
            rows={composerFocused || draft ? 3 : 1}
            maxLength={1500}
            placeholder={
              user
                ? "Add a friendly comment..."
                : "Add a comment... (quick mobile sign-in required)"
            }
            value={draft}
            onFocus={() => {
              if (!user) {
                inputRef.current?.blur();
                onRequireAuth(
                  "Sign in or join in seconds with your mobile number to comment on this video.",
                  () => window.setTimeout(() => inputRef.current?.focus(), 60),
                );
                return;
              }
              setComposerFocused(true);
            }}
            onChange={(e) => setDraft(e.target.value)}
          />
          {(composerFocused || draft) && user && (
            <div className={styles.composerBar}>
              <span className={styles.charCount}>{draft.length}/1500</span>
              <div className={styles.composerActions}>
                <button
                  type="button"
                  className={styles.btnGhost}
                  onClick={() => {
                    setDraft("");
                    setComposerFocused(false);
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={posting || !draft.trim()}
                  onClick={() => void submitNewComment()}
                >
                  {posting ? "Posting..." : "Comment"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className={styles.authError}>
          {error}
        </p>
      )}
      {actionMessage && (
        <p role="status" className={styles.authNotice}>
          {actionMessage}
        </p>
      )}

      {loading ? (
        <p className={styles.commentHint}>Loading comments...</p>
      ) : items.length === 0 ? (
        <p className={styles.commentEmpty}>
          Be the first to share a friendly comment on this video!
        </p>
      ) : (
        <div className={styles.commentList}>
          {items.map((item) => renderCommentRow(item))}
        </div>
      )}

      {hasMore && (
        <button
          type="button"
          className={styles.loadMoreComments}
          disabled={loadingMore}
          onClick={() => void fetchComments(nextCursor || "", true)}
        >
          {loadingMore ? "Loading more..." : "Load more comments"}
        </button>
      )}
    </section>
  );
}
