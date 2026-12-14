"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { defaultFooterContent, type ContentItem } from "@/components/admin/adminData";
import { apiFetch, resolveApiBaseUrl } from "@/utils/auth";
import { safeHref } from "@/utils/safeUrl";
import { sitePath } from "@/utils/sitePath";
import {
  detectSocialPlatform,
  getSocialPlatformMeta,
  SocialPlatformLogo,
  type SocialPlatformKey,
} from "./SocialPlatformIcons";

const FOOTER_PUBLISHED_KEY = "aplus-published-footer-content";
const FOOTER_DRAFT_KEY = "aplus-admin-footer-content";

const linkGroups = [
  {
    title: "Explore",
    links: [
      { label: "Home", href: "/" },
      { label: "Watch", href: "/watch" },
      { label: "Kids Zone", href: "/kids-zone" },
    ],
  },
  {
    title: "Fun Time",
    links: [
      { label: "Market", href: "/market" },
      { label: "Search", href: "/search" },
      { label: "Info", href: "/about-us" },
    ],
  },
  {
    title: "Kids Zone",
    links: [
      { label: "Birthdays", href: "/kids-zone#birthdays" },
      { label: "Kids Champ", href: "/kids-zone#kids-champ-section" },
      { label: "Events", href: "/kids-zone#events" },
    ],
  },
];

function parseFooterItems(raw: unknown): ContentItem[] | null {
  if (!Array.isArray(raw)) return null;
  const valid = raw.filter(
    (entry): entry is ContentItem =>
      Boolean(entry)
      && typeof entry === "object"
      && typeof (entry as ContentItem).id === "string"
      && typeof (entry as ContentItem).section === "string"
      && typeof (entry as ContentItem).title === "string"
      && typeof (entry as ContentItem).description === "string"
      && typeof (entry as ContentItem).linkLabel === "string"
      && typeof (entry as ContentItem).linkUrl === "string"
      && typeof (entry as ContentItem).active === "boolean",
  );
  return valid.length > 0 ? valid : null;
}

function contactIconFor(item: ContentItem): string {
  const probe = `${item.id} ${item.title} ${item.linkLabel} ${item.linkUrl}`.toLowerCase();
  if (probe.includes("phone") || probe.includes("call") || probe.startsWith("tel:") || probe.includes("tel:")) {
    return "/images/footer/call.png";
  }
  if (probe.includes("email") || probe.includes("mail")) {
    return "/images/footer/email.png";
  }
  return "/images/footer/location.png";
}

export default function Footer() {
  const [items, setItems] = useState<ContentItem[]>(defaultFooterContent);

  useEffect(() => {
    let active = true;

    async function loadFooter() {
      try {
        const params = new URLSearchParams(window.location.search);
        const wantsPreview = params.get("adminPreview") === "1" || params.get("footerPreview") === "1";
        if (wantsPreview) {
          const authCheck = await apiFetch("/api/v1/admin/session", { notifyDataUpdated: false }).catch(() => null);
          if (active && authCheck?.ok) {
            const rawDraft = window.localStorage.getItem(FOOTER_DRAFT_KEY);
            if (rawDraft) {
              const parsedDraft = parseFooterItems(JSON.parse(rawDraft));
              if (parsedDraft) {
                setItems(parsedDraft);
                return;
              }
            }
          }
        }
      } catch {
        // Fall through to published footer content.
      }

      try {
        const response = await fetch(
          `${resolveApiBaseUrl()}/api/v1/site-content/${encodeURIComponent(FOOTER_PUBLISHED_KEY)}`,
          { cache: "no-store", signal: AbortSignal.timeout(10000) },
        );
        if (!active || !response.ok) return;
        const body = (await response.json()) as { payload?: string };
        if (!body?.payload) return;
        const parsed = parseFooterItems(JSON.parse(body.payload));
        if (active && parsed) {
          setItems(parsed);
        }
      } catch {
        // Keep default footer content when unpublished or offline.
      }
    }

    void loadFooter();
    const handlePublished = () => void loadFooter();
    window.addEventListener("aplus-content-published", handlePublished);
    return () => {
      active = false;
      window.removeEventListener("aplus-content-published", handlePublished);
    };
  }, []);

  const brandItem = items.find((item) => item.section.toLowerCase() === "brand" && item.active);
  const tagline =
    brandItem?.description?.trim()
    || "A happy kids TV space for songs, stories, learning moments, and bright little smiles.";

  const contactItems = items
    .filter((item) => item.section.toLowerCase() === "contact" && item.active)
    .map((item) => {
      const href = safeHref(item.linkUrl, "", { allowContact: true });
      const isExternal = /^https?:\/\//i.test(href);
      return {
        id: item.id,
        label: item.title || item.linkLabel || "Contact",
        href,
        isExternal,
        icon: contactIconFor(item),
        text: item.description || item.title,
      };
    })
    .filter((item) => Boolean(item.text));

  const socialLinks: Array<{
    id: string;
    platform: SocialPlatformKey;
    label: string;
    href: string;
  }> = items
    .filter((item) => item.section.toLowerCase() === "social" && item.active)
    .map((item) => {
      const platform = detectSocialPlatform(item);
      const meta = getSocialPlatformMeta(platform);
      const href = safeHref(item.linkUrl, "", { allowContact: true });
      return {
        id: item.id,
        platform,
        label: item.title?.trim() || meta.defaultLabel,
        href,
      };
    })
    .filter((item) => Boolean(item.href));

  return (
    <footer
      id="site-footer"
      className="site-footer relative overflow-hidden border-t border-[#D7ECFA] bg-[#F5FBFF] px-4 pb-[112px] pt-9 text-[#071B63] sm:px-6 sm:pt-12 md:px-10 lg:px-16 lg:pb-10 xl:px-20"
    >
      <div className="pointer-events-none absolute left-0 top-0 h-28 w-28 rounded-full bg-[#FFE36E]/30 blur-3xl sm:h-36 sm:w-36" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-32 w-32 rounded-full bg-[#13A8DF]/14 blur-3xl sm:h-44 sm:w-44" />

      <div className="relative mx-auto w-full max-w-[1160px] text-center">
        {/* Centered Brand Logo & Tagline */}
        <div className="flex flex-col items-center text-center">
          <Link href="/" aria-label="A Plus Kids home" className="inline-flex items-center justify-center">
            <Image
              src={sitePath("/icons/taskBar/a-plus-tv.png")}
              alt="A Plus Kids logo"
              width={220}
              height={94}
              className="h-auto w-[124px] object-contain sm:w-[154px] lg:w-[174px]"
              priority={false}
            />
          </Link>

          <p className="site-footer-muted mt-3 max-w-[460px] text-[13px] font-medium leading-[1.6] text-[#435A84] sm:text-[14.5px]">
            {tagline}
          </p>
        </div>

        {/* Centered 3-Column Navigation */}
        <nav
          aria-label="Footer navigation"
          className="mx-auto mt-7 grid max-w-[780px] grid-cols-3 justify-items-center gap-x-4 gap-y-5 border-b border-[#D7ECFA] pb-7 text-center sm:mt-8 sm:gap-x-10 sm:pb-8"
        >
          {linkGroups.map((group) => (
            <div key={group.title} className="min-w-0">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#F04B23] sm:text-[12.5px]">
                {group.title}
              </h2>

              <ul className="mt-2.5 space-y-2 sm:mt-3.5 sm:space-y-2.5">
                {group.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="site-footer-link inline-block py-0.5 text-[12.5px] font-medium leading-snug text-[#233C72] transition-colors hover:text-[#13A8DF] sm:text-[14px] lg:text-[15px]"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {/* Centered Contact Section */}
        {contactItems.length > 0 && (
          <div className="py-6 sm:py-7">
            <h2 className="text-center text-[11px] font-bold uppercase tracking-[0.11em] text-[#F04B23] sm:text-[12.5px]">
              Say Hello
            </h2>

            <div className="mx-auto mt-3.5 grid max-w-[960px] gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
              {contactItems.map((item) =>
                item.href ? (
                  <a
                    key={item.id}
                    href={item.href}
                    target={item.isExternal ? "_blank" : undefined}
                    rel={item.isExternal ? "noopener noreferrer" : undefined}
                    className="site-footer-card flex min-h-12 items-center justify-center gap-3 rounded-xl border border-[#D7ECFA] bg-white/85 px-4 py-2.5 text-center text-[12.5px] font-medium leading-[1.35] text-[#233C72] transition-colors hover:border-[#13A8DF]/50 hover:text-[#0876D8] sm:text-[13px]"
                  >
                    <span className="site-footer-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EDF7FF]">
                      <Image
                        src={sitePath(item.icon)}
                        alt={`${item.label} icon`}
                        width={24}
                        height={24}
                        className="h-4 w-4 object-contain sm:h-5 sm:w-5"
                      />
                    </span>
                    <span className="min-w-0 break-words">{item.text}</span>
                  </a>
                ) : (
                  <div
                    key={item.id}
                    className="site-footer-card flex min-h-12 items-center justify-center gap-3 rounded-xl border border-[#D7ECFA] bg-white/85 px-4 py-2.5 text-center text-[12.5px] font-medium leading-[1.35] text-[#233C72] sm:text-[13px]"
                  >
                    <span className="site-footer-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EDF7FF]">
                      <Image
                        src={sitePath(item.icon)}
                        alt={`${item.label} icon`}
                        width={24}
                        height={24}
                        className="h-4 w-4 object-contain sm:h-5 sm:w-5"
                      />
                    </span>
                    <span className="min-w-0 break-words">{item.text}</span>
                  </div>
                ),
              )}
            </div>
          </div>
        )}

        {/* Centered Icon-Only Social Media Row + Copyright */}
        <div className="site-footer-divider flex flex-col items-center gap-4 border-t border-[#D7ECFA] pt-5 text-center">
          {socialLinks.length > 0 && (
            <div
              className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3"
              aria-label="Follow A Plus Kids TV on social media"
            >
              {socialLinks.map((item) => (
                <a
                  key={item.id}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={item.label}
                  title={item.label}
                  className="site-footer-social inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#D7ECFA] bg-white/90 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#13A8DF]/60 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#13A8DF]"
                >
                  <SocialPlatformLogo platform={item.platform} size={24} />
                </a>
              ))}
            </div>
          )}

          <p className="site-footer-muted text-[11.5px] font-medium text-[#5A6F95] sm:text-[12px]">
            © A Plus Kids TV. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
