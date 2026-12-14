"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { defaultFooterContent, type ContentItem } from "./adminData";
import { makeAdminId, publishAdminKeys, useAdminStorage } from "./useAdminStorage";
import { AdminNotice, useAdminNotice } from "./AdminNotice";
import {
  detectSocialPlatform,
  getSocialPlatformMeta,
  SOCIAL_PLATFORMS,
  SocialPlatformLogo,
  type SocialPlatformKey,
} from "@/components/layout/SocialPlatformIcons";

const STORAGE_KEY = "aplus-admin-footer-content";
const PUBLISHED_KEY = "aplus-published-footer-content";

function ensureBaseSocialPlatforms(items: ContentItem[]): ContentItem[] {
  const existingSocial = items.filter((item) => item.section.toLowerCase() === "social");
  const existingKeys = new Set(existingSocial.map((item) => detectSocialPlatform(item)));
  const existingIds = new Set(items.map((item) => item.id));
  const missingDefaults: ContentItem[] = SOCIAL_PLATFORMS.filter(
    (platform) => !existingKeys.has(platform.key) && !existingIds.has(`social-${platform.key}`),
  ).map(
    (platform) => ({
      id: `social-${platform.key}`,
      section: "Social",
      title: platform.defaultLabel,
      description: `Official ${platform.name} channel`,
      linkLabel: platform.key,
      linkUrl: platform.defaultUrl,
      active: false,
    }),
  );
  return [...items, ...missingDefaults];
}

export default function FooterAdmin() {
  const store = useAdminStorage(STORAGE_KEY, defaultFooterContent, PUBLISHED_KEY);
  const { notice, notify, dismissNotice } = useAdminNotice();
  const [isEditing, setIsEditing] = useState(false);
  const [undoState, setUndoState] = useState<ContentItem[] | null>(null);
  const previousStateRef = useRef<ContentItem[] | null>(null);
  const sessionStateRef = useRef<ContentItem[] | null>(null);
  const restoringRef = useRef(false);

  const [newPlatform, setNewPlatform] = useState<SocialPlatformKey>("youtube");
  const [newTitle, setNewTitle] = useState("");
  const [newUrl, setNewUrl] = useState("");

  useEffect(() => {
    if (previousStateRef.current && isEditing && !restoringRef.current) {
      setUndoState(previousStateRef.current);
    }
    previousStateRef.current = store.value;
  }, [isEditing, store.value]);

  const normalizedItems = useMemo(() => ensureBaseSocialPlatforms(store.value), [store.value]);

  const brandItem = useMemo(
    () =>
      normalizedItems.find((item) => item.section.toLowerCase() === "brand")
      ?? defaultFooterContent[0],
    [normalizedItems],
  );

  const contactItems = useMemo(
    () => normalizedItems.filter((item) => item.section.toLowerCase() === "contact"),
    [normalizedItems],
  );

  const socialItems = useMemo(
    () => normalizedItems.filter((item) => item.section.toLowerCase() === "social"),
    [normalizedItems],
  );

  const activeSocialItems = useMemo(
    () => socialItems.filter((item) => item.active && item.linkUrl.trim().length > 0),
    [socialItems],
  );

  function applyEditorState(state: ContentItem[]) {
    restoringRef.current = true;
    previousStateRef.current = state;
    store.setValue(state);
    window.setTimeout(() => {
      restoringRef.current = false;
    }, 0);
  }

  function beginEditing() {
    const seeded = ensureBaseSocialPlatforms(store.value);
    restoringRef.current = true;
    sessionStateRef.current = store.value;
    previousStateRef.current = seeded;
    store.setValue(seeded);
    setUndoState(null);
    setIsEditing(true);
    window.setTimeout(() => {
      restoringRef.current = false;
    }, 0);
  }

  function updateItem(id: string, patch: Partial<ContentItem>) {
    store.setValue((current) => {
      const base = ensureBaseSocialPlatforms(current);
      const exists = base.some((item) => item.id === id);
      if (!exists) {
        return base;
      }
      return base.map((item) => (item.id === id ? { ...item, ...patch } : item));
    });
  }

  function moveSocial(index: number, direction: -1 | 1) {
    store.setValue((current) => {
      const base = ensureBaseSocialPlatforms(current);
      const nonSocial = base.filter((item) => item.section.toLowerCase() !== "social");
      const socials = base.filter((item) => item.section.toLowerCase() === "social");
      const target = index + direction;
      if (target < 0 || target >= socials.length) return base;
      [socials[index], socials[target]] = [socials[target], socials[index]];
      return [...nonSocial, ...socials];
    });
  }

  function addSocialChannel() {
    const meta = getSocialPlatformMeta(newPlatform);
    const trimmedUrl = newUrl.trim() || meta.defaultUrl;
    if (!/^https?:\/\/\S+$/i.test(trimmedUrl)) {
      notify("Enter a valid https:// channel URL.");
      return;
    }
    const nextItem: ContentItem = {
      id: makeAdminId(`social-${newPlatform}`),
      section: "Social",
      title: newTitle.trim() || meta.defaultLabel,
      description: `Official ${meta.name} channel`,
      linkLabel: newPlatform,
      linkUrl: trimmedUrl,
      active: true,
    };
    store.setValue((current) => [...ensureBaseSocialPlatforms(current), nextItem]);
    setNewTitle("");
    setNewUrl("");
    notify(`${meta.name} icon added to footer draft.`);
  }

  function removeSocial(item: ContentItem) {
    if (!window.confirm(`Remove "${item.title || getSocialPlatformMeta(detectSocialPlatform(item)).name}" from the footer?`)) {
      return;
    }
    store.setValue((current) => ensureBaseSocialPlatforms(current).filter((entry) => entry.id !== item.id));
    notify("Social icon removed from draft.");
  }

  async function publishFooter() {
    const payload = ensureBaseSocialPlatforms(store.value);
    const invalidSocial = payload.find(
      (item) =>
        item.section.toLowerCase() === "social"
        && item.active
        && !/^https?:\/\/\S+$/i.test(item.linkUrl.trim()),
    );
    if (invalidSocial) {
      const meta = getSocialPlatformMeta(detectSocialPlatform(invalidSocial));
      notify(`Please enter a valid https:// URL for ${meta.name} before publishing.`);
      return;
    }
    try {
      store.setValue(payload);
      await publishAdminKeys([
        { draft: STORAGE_KEY, published: PUBLISHED_KEY, fallbackValue: payload },
      ]);
      setUndoState(null);
      setIsEditing(false);
      notify("Footer published. Returning to view mode.");
      window.setTimeout(() => window.location.reload(), 450);
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Publishing failed. Drafts are retained. Please retry.",
      );
    }
  }

  return (
    <>
      <div className="flex flex-col gap-4 tablet:flex-row tablet:items-end tablet:justify-between">
        <div>
          <p className="text-[13px] font-medium text-[#2488F4]">Page manager</p>
          <h1 className="mt-1 text-[30px] font-semibold tracking-[-0.03em] tablet:text-[38px]">
            Footer
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] font-normal leading-6 text-[#6E7C91]">
            Choose which official social media icons appear in the website footer, update each channel link, and manage contact details.
          </p>
        </div>
        <div data-admin-actions className="flex flex-wrap gap-2">
          <a
            href="/?footerPreview=1&adminPreview=1#site-footer"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center rounded-[12px] border border-[#D7E2EE] bg-white px-5 text-[13px] font-medium"
          >
            Preview draft ↗
          </a>
          {!isEditing ? (
            <button
              type="button"
              onClick={beginEditing}
              className="h-11 rounded-[12px] bg-[#2488F4] px-5 text-[13px] font-medium text-white"
            >
              Edit Page
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={!undoState}
                onClick={() => {
                  if (undoState) {
                    applyEditorState(undoState);
                    setUndoState(null);
                    notify("Last change undone.");
                  }
                }}
                className="h-11 rounded-[12px] border border-[#D7E2EE] bg-white px-5 text-[13px] font-medium disabled:opacity-40"
              >
                Undo
              </button>
              <button
                type="button"
                onClick={() => {
                  if (sessionStateRef.current) applyEditorState(sessionStateRef.current);
                  setUndoState(null);
                  setIsEditing(false);
                  notify("Editing cancelled.");
                }}
                className="h-11 rounded-[12px] border border-[#E4C9C9] bg-white px-5 text-[13px] font-medium text-[#B34242]"
              >
                Cancel Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setUndoState(null);
                  setIsEditing(false);
                  notify("Draft saved locally. Public website was not changed.");
                }}
                className="h-11 rounded-[12px] bg-[#2488F4] px-5 text-[13px] font-medium text-white"
              >
                Save Draft
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void publishFooter()}
            className="h-11 rounded-[12px] bg-[#238A55] px-5 text-[13px] font-medium text-white"
          >
            Publish
          </button>
        </div>
      </div>

      <AdminNotice notice={notice} onDismiss={dismissNotice} />

      {!isEditing ? (
        <div className="mt-6 rounded-[14px] border border-[#D8E8F7] bg-[#EDF6FF] px-4 py-3 text-[13px] text-[#55708F]">
          View mode is active. Click <strong>Edit Page</strong> to select social icons, edit channel URLs, or update contact details.
        </div>
      ) : null}

      {/* Live Preview of Selected Icon-Only Social Bar */}
      <section className="mt-6 rounded-[20px] border border-[#E0E7EF] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-semibold text-[#17243D]">
              Live footer social bar preview
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6E7C91]">
              {activeSocialItems.length} of {socialItems.length} social icon
              {socialItems.length === 1 ? "" : "s"} active (displayed centered as icon-only badges)
            </p>
          </div>
        </div>
        <div className="mt-4 flex min-h-[68px] flex-wrap items-center justify-center gap-3 rounded-[16px] border border-[#DCE8F6] bg-[#0F172A] px-4 py-4">
          {activeSocialItems.length > 0 ? (
            activeSocialItems.map((item) => {
              const platform = detectSocialPlatform(item);
              const meta = getSocialPlatformMeta(platform);
              return (
                <span
                  key={item.id}
                  title={`${item.title || meta.name} — ${item.linkUrl}`}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#24365C] bg-[#142038] shadow-sm"
                >
                  <SocialPlatformLogo platform={platform} size={24} />
                </span>
              );
            })
          ) : (
            <p className="text-[12px] text-slate-400">
              No social icons selected. Enable at least one platform below to show icons in the footer.
            </p>
          )}
        </div>
      </section>

      <fieldset disabled={!isEditing} className={!isEditing ? "opacity-75" : ""}>
        {/* Section 1: Social Media Icons Selector & Link Manager */}
        <section className="mt-6 rounded-[20px] border border-[#E0E7EF] bg-white p-5 shadow-sm tablet:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-semibold text-[#17243D]">
                Social media icons &amp; channel links
              </h2>
              <p className="mt-1 text-[12.5px] text-[#6E7C91]">
                Toggle which official platform logos show in the footer, choose each platform icon, reorder them, and set your channel links.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Reset all footer drafts back to defaults?")) {
                  store.reset();
                  notify("Footer draft reset to defaults.");
                }
              }}
              className="text-[12px] font-medium text-[#D45B5B]"
            >
              Reset defaults
            </button>
          </div>

          <div className="mt-5 space-y-3">
            {socialItems.map((item, index) => {
              const platform = detectSocialPlatform(item);
              const meta = getSocialPlatformMeta(platform);
              const isCoreSlot = SOCIAL_PLATFORMS.some((p) => item.id === `social-${p.key}`);
              return (
                <article
                  key={item.id}
                  className={`rounded-[16px] border p-4 transition ${
                    item.active
                      ? "border-[#CFE2F7] bg-[#FAFDFE]"
                      : "border-[#E5EBF2] bg-[#F8FAFC] opacity-80"
                  }`}
                >
                  <div className="flex flex-col gap-4 desktop:flex-row desktop:items-center">
                    {/* Toggle + Platform Logo + Platform Picker */}
                    <div className="flex items-center gap-3 desktop:w-[270px] desktop:shrink-0">
                      <label className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={item.active}
                          onChange={(event) => updateItem(item.id, { active: event.target.checked })}
                          className="h-4 w-4 accent-[#2488F4]"
                          aria-label={`Show ${meta.name} icon in footer`}
                        />
                        <span className="sr-only">Show {meta.name}</span>
                      </label>

                      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#D7E2EE] bg-white shadow-xs">
                        <SocialPlatformLogo platform={platform} size={24} />
                      </span>

                      <div className="min-w-0 flex-1">
                        <label className="block text-[11px] font-medium text-[#6E7C91]">
                          Platform icon
                          <select
                            value={platform}
                            onChange={(event) => {
                              const nextKey = event.target.value as SocialPlatformKey;
                              const nextMeta = getSocialPlatformMeta(nextKey);
                              updateItem(item.id, {
                                linkLabel: nextKey,
                                title:
                                  !item.title || item.title === meta.defaultLabel
                                    ? nextMeta.defaultLabel
                                    : item.title,
                                description: `Official ${nextMeta.name} channel`,
                              });
                            }}
                            className="mt-1 h-9 w-full rounded-[9px] border border-[#D8E2EC] bg-white px-2.5 text-[13px] font-medium text-[#17243D]"
                          >
                            {SOCIAL_PLATFORMS.map((opt) => (
                              <option key={opt.key} value={opt.key}>
                                {opt.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    </div>

                    {/* Channel URL & Accessible Tooltip */}
                    <div className="grid flex-1 gap-3 tablet:grid-cols-[1.35fr_1fr]">
                      <label className="block text-[11px] font-medium text-[#6E7C91]">
                        Channel / Profile URL
                        <input
                          type="url"
                          value={item.linkUrl}
                          onChange={(event) => updateItem(item.id, { linkUrl: event.target.value })}
                          placeholder={meta.placeholder}
                          className="mt-1 h-9 w-full rounded-[9px] border border-[#D8E2EC] bg-white px-3 text-[13px] font-normal text-[#17243D]"
                        />
                      </label>
                      <label className="block text-[11px] font-medium text-[#6E7C91]">
                        Hover tooltip / label
                        <input
                          type="text"
                          value={item.title}
                          onChange={(event) => updateItem(item.id, { title: event.target.value })}
                          placeholder={meta.defaultLabel}
                          className="mt-1 h-9 w-full rounded-[9px] border border-[#D8E2EC] bg-white px-3 text-[13px] font-normal text-[#17243D]"
                        />
                      </label>
                    </div>

                    {/* Reorder + Remove */}
                    <div className="flex shrink-0 items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveSocial(index, -1)}
                        aria-label={`Move ${meta.name} up`}
                        title="Move up"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-[9px] border border-[#D8E2EC] bg-white text-[13px] text-[#33445F] disabled:opacity-35"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={index === socialItems.length - 1}
                        onClick={() => moveSocial(index, 1)}
                        aria-label={`Move ${meta.name} down`}
                        title="Move down"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-[9px] border border-[#D8E2EC] bg-white text-[13px] text-[#33445F] disabled:opacity-35"
                      >
                        ↓
                      </button>
                      {!isCoreSlot ? (
                        <button
                          type="button"
                          onClick={() => removeSocial(item)}
                          className="h-9 rounded-[9px] bg-[#FFF0F0] px-3 text-[12px] font-medium text-[#D84444]"
                        >
                          Remove
                        </button>
                      ) : (
                        <span
                          className={`inline-flex h-9 min-w-[66px] items-center justify-center rounded-[9px] px-2.5 text-[11px] font-semibold ${
                            item.active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {item.active ? "Shown" : "Hidden"}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Add Extra Social Channel */}
          <div className="mt-5 rounded-[16px] border border-dashed border-[#C7DAEE] bg-[#F7FBFF] p-4">
            <h3 className="text-[14px] font-semibold text-[#17243D]">
              Add another social channel icon
            </h3>
            <p className="mt-0.5 text-[12px] text-[#6E7C91]">
              Need a second channel (for example a second YouTube channel or WhatsApp group)? Pick its platform logo and paste the link.
            </p>
            <div className="mt-3 grid gap-3 tablet:grid-cols-[180px_1fr_1fr_auto] tablet:items-end">
              <label className="block text-[11px] font-medium text-[#6E7C91]">
                Platform
                <select
                  value={newPlatform}
                  onChange={(event) => setNewPlatform(event.target.value as SocialPlatformKey)}
                  className="mt-1 h-10 w-full rounded-[10px] border border-[#D8E2EC] bg-white px-3 text-[13px] font-medium text-[#17243D]"
                >
                  {SOCIAL_PLATFORMS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[11px] font-medium text-[#6E7C91]">
                Channel URL
                <input
                  type="url"
                  value={newUrl}
                  onChange={(event) => setNewUrl(event.target.value)}
                  placeholder={getSocialPlatformMeta(newPlatform).placeholder}
                  className="mt-1 h-10 w-full rounded-[10px] border border-[#D8E2EC] bg-white px-3 text-[13px] font-normal text-[#17243D]"
                />
              </label>
              <label className="block text-[11px] font-medium text-[#6E7C91]">
                Tooltip label (optional)
                <input
                  type="text"
                  value={newTitle}
                  onChange={(event) => setNewTitle(event.target.value)}
                  placeholder={getSocialPlatformMeta(newPlatform).defaultLabel}
                  className="mt-1 h-10 w-full rounded-[10px] border border-[#D8E2EC] bg-white px-3 text-[13px] font-normal text-[#17243D]"
                />
              </label>
              <button
                type="button"
                onClick={addSocialChannel}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] bg-[#2488F4] px-4 text-[13px] font-medium text-white"
              >
                <SocialPlatformLogo platform={newPlatform} size={18} />
                <span>+ Add icon</span>
              </button>
            </div>
          </div>
        </section>

        {/* Section 2: Brand Tagline & Contact Details */}
        <section className="mt-6 grid gap-6 desktop:grid-cols-2">
          <div className="rounded-[20px] border border-[#E0E7EF] bg-white p-5 shadow-sm tablet:p-6">
            <h2 className="text-[18px] font-semibold text-[#17243D]">Brand tagline</h2>
            <p className="mt-1 text-[12.5px] text-[#6E7C91]">
              Shown centered right beneath the A+ Kids TV logo in the footer.
            </p>
            <label className="mt-4 block text-[12px] font-medium text-[#59687E]">
              Tagline text
              <textarea
                rows={3}
                value={brandItem.description}
                onChange={(event) => updateItem(brandItem.id, { description: event.target.value })}
                className="mt-1.5 w-full rounded-[11px] border border-[#D8E2EC] bg-white p-3 text-[13.5px] font-normal text-[#17243D]"
              />
            </label>
          </div>

          <div className="rounded-[20px] border border-[#E0E7EF] bg-white p-5 shadow-sm tablet:p-6">
            <h2 className="text-[18px] font-semibold text-[#17243D]">Contact cards</h2>
            <p className="mt-1 text-[12.5px] text-[#6E7C91]">
              Update phone, email, and studio location details displayed in the footer.
            </p>
            <div className="mt-4 space-y-3">
              {contactItems.map((contact) => (
                <div
                  key={contact.id}
                  className="rounded-[14px] border border-[#E5EBF2] bg-[#FAFDFE] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[#17243D]">
                      {contact.title}
                    </span>
                    <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#59687E]">
                      <input
                        type="checkbox"
                        checked={contact.active}
                        onChange={(event) => updateItem(contact.id, { active: event.target.checked })}
                        className="h-4 w-4 accent-[#2488F4]"
                      />
                      <span>Visible</span>
                    </label>
                  </div>
                  <div className="mt-2.5 grid gap-2.5 tablet:grid-cols-2">
                    <label className="block text-[11px] font-medium text-[#6E7C91]">
                      Display text
                      <input
                        type="text"
                        value={contact.description}
                        onChange={(event) =>
                          updateItem(contact.id, { description: event.target.value })
                        }
                        className="mt-1 h-9 w-full rounded-[9px] border border-[#D8E2EC] bg-white px-3 text-[13px] font-normal text-[#17243D]"
                      />
                    </label>
                    <label className="block text-[11px] font-medium text-[#6E7C91]">
                      Link URL (tel:, mailto:, or https://)
                      <input
                        type="text"
                        value={contact.linkUrl}
                        onChange={(event) => updateItem(contact.id, { linkUrl: event.target.value })}
                        className="mt-1 h-9 w-full rounded-[9px] border border-[#D8E2EC] bg-white px-3 text-[13px] font-normal text-[#17243D]"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </fieldset>
    </>
  );
}
