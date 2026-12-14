"use client";

import { useId } from "react";
import type { ContentItem } from "@/components/admin/adminData";

export type SocialPlatformKey =
  | "youtube"
  | "facebook"
  | "tiktok"
  | "instagram"
  | "linkedin"
  | "threads"
  | "whatsapp";

export type SocialPlatformMeta = {
  key: SocialPlatformKey;
  name: string;
  defaultLabel: string;
  defaultUrl: string;
  placeholder: string;
  brandColor: string;
};

export const SOCIAL_PLATFORMS: readonly SocialPlatformMeta[] = [
  {
    key: "youtube",
    name: "YouTube",
    defaultLabel: "A Plus Kids TV on YouTube",
    defaultUrl: "https://www.youtube.com/@Apluskidstvofficial",
    placeholder: "https://www.youtube.com/@yourchannel",
    brandColor: "#FF0000",
  },
  {
    key: "facebook",
    name: "Facebook",
    defaultLabel: "A Plus Kids TV on Facebook",
    defaultUrl: "https://www.facebook.com/",
    placeholder: "https://www.facebook.com/yourpage",
    brandColor: "#1877F2",
  },
  {
    key: "tiktok",
    name: "TikTok",
    defaultLabel: "A Plus Kids TV on TikTok",
    defaultUrl: "https://www.tiktok.com/",
    placeholder: "https://www.tiktok.com/@yourhandle",
    brandColor: "#010101",
  },
  {
    key: "instagram",
    name: "Instagram",
    defaultLabel: "A Plus Kids TV on Instagram",
    defaultUrl: "https://www.instagram.com/",
    placeholder: "https://www.instagram.com/yourhandle",
    brandColor: "#E1306C",
  },
  {
    key: "linkedin",
    name: "LinkedIn",
    defaultLabel: "A Plus Kids TV on LinkedIn",
    defaultUrl: "https://www.linkedin.com/",
    placeholder: "https://www.linkedin.com/company/yourcompany",
    brandColor: "#0A66C2",
  },
  {
    key: "threads",
    name: "Threads",
    defaultLabel: "A Plus Kids TV on Threads",
    defaultUrl: "https://www.threads.net/",
    placeholder: "https://www.threads.net/@yourhandle",
    brandColor: "#000000",
  },
  {
    key: "whatsapp",
    name: "WhatsApp",
    defaultLabel: "A Plus Kids TV on WhatsApp",
    defaultUrl: "https://wa.me/94768212266",
    placeholder: "https://wa.me/94768212266 or WhatsApp Channel URL",
    brandColor: "#25D366",
  },
] as const;

export function getSocialPlatformMeta(key: SocialPlatformKey): SocialPlatformMeta {
  return SOCIAL_PLATFORMS.find((item) => item.key === key) ?? SOCIAL_PLATFORMS[0];
}

export function detectSocialPlatform(item: Pick<ContentItem, "id" | "title" | "linkLabel" | "linkUrl">): SocialPlatformKey {
  const probe = `${item.linkLabel || ""} ${item.id || ""} ${item.title || ""} ${item.linkUrl || ""}`.toLowerCase();
  if (probe.includes("youtube") || probe.includes("youtu.be") || /\byt\b/.test(probe)) return "youtube";
  if (probe.includes("facebook") || probe.includes("fb.com") || /\bfb\b/.test(probe)) return "facebook";
  if (probe.includes("tiktok")) return "tiktok";
  if (probe.includes("instagram") || probe.includes("instagr.am") || /\big\b/.test(probe)) return "instagram";
  if (probe.includes("linkedin")) return "linkedin";
  if (probe.includes("threads")) return "threads";
  if (probe.includes("whatsapp") || probe.includes("wa.me")) return "whatsapp";
  return "youtube";
}

export function SocialPlatformLogo({
  platform,
  size = 24,
  className = "",
}: {
  platform: SocialPlatformKey;
  size?: number;
  className?: string;
}) {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const igGradId = `ig-grad-${safeId}`;
  const fbClipId = `fb-clip-${safeId}`;

  switch (platform) {
    case "youtube":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814Z"
            fill="#FF0000"
          />
          <path d="M9.545 15.568V8.432L15.818 12l-6.273 3.568Z" fill="#FFFFFF" />
        </svg>
      );

    case "facebook":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <defs>
            <clipPath id={fbClipId}>
              <circle cx="12" cy="12" r="11.5" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${fbClipId})`}>
            <circle cx="12" cy="12" r="11.5" fill="#1877F2" />
            <path
              d="M16.45 15.05l.5-3.25h-3.12V9.7c0-.89.44-1.76 1.83-1.76h1.42V5.17s-1.29-.22-2.52-.22c-2.57 0-4.25 1.56-4.25 4.38v2.47H7.45v3.25h2.86v8.95h3.52v-8.95h2.62Z"
              fill="#FFFFFF"
            />
          </g>
        </svg>
      );

    case "tiktok":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <circle cx="12" cy="12" r="11.2" fill="#010101" stroke="rgba(255,255,255,0.22)" strokeWidth="0.9" />
          <g transform="translate(3.4 3.8) scale(0.68)">
            <path
              transform="translate(-0.75 -0.6)"
              d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z"
              fill="#25F4EE"
            />
            <path
              transform="translate(0.75 0.6)"
              d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z"
              fill="#FE2C55"
            />
            <path
              d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z"
              fill="#FFFFFF"
            />
          </g>
        </svg>
      );

    case "instagram":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <defs>
            <radialGradient id={igGradId} cx="30%" cy="107%" r="150%">
              <stop offset="0%" stopColor="#FDF497" />
              <stop offset="8%" stopColor="#FCAF45" />
              <stop offset="38%" stopColor="#F77737" />
              <stop offset="64%" stopColor="#E1306C" />
              <stop offset="85%" stopColor="#C13584" />
              <stop offset="100%" stopColor="#5851DB" />
            </radialGradient>
          </defs>
          <rect x="1" y="1" width="22" height="22" rx="6" fill={`url(#${igGradId})`} />
          <rect x="5.1" y="5.1" width="13.8" height="13.8" rx="4" stroke="#FFFFFF" strokeWidth="1.9" />
          <circle cx="12" cy="12" r="3.4" stroke="#FFFFFF" strokeWidth="1.9" />
          <circle cx="16.25" cy="7.75" r="1.05" fill="#FFFFFF" />
        </svg>
      );

    case "linkedin":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <rect x="1" y="1" width="22" height="22" rx="4.5" fill="#0A66C2" />
          <circle cx="7.15" cy="7.15" r="1.55" fill="#FFFFFF" />
          <rect x="5.8" y="10.05" width="2.7" height="8.35" rx="0.4" fill="#FFFFFF" />
          <path
            d="M10.5 10.05h2.58v1.18h.04c.36-.68 1.24-1.4 2.55-1.4 2.73 0 3.23 1.79 3.23 4.12v4.45h-2.7v-3.95c0-.94-.02-2.16-1.31-2.16-1.32 0-1.52 1.03-1.52 2.09v4.02h-2.87v-8.35Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case "threads":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <circle cx="12" cy="12" r="11.2" fill="#000000" stroke="rgba(255,255,255,0.24)" strokeWidth="0.9" />
          <g transform="translate(4.8 4.8) scale(0.6)">
            <path
              d="M12.186 24h-.007c-3.581-.024-6.334-1.205-8.184-3.509C2.35 18.44 1.5 15.586 1.472 12.01v-.017c.03-3.579.879-6.43 2.525-8.482C5.845 1.205 8.6.024 12.18 0h.014c2.746.02 5.043.725 6.826 2.098 1.677 1.29 2.858 3.13 3.509 5.467l-2.04.569c-1.104-3.96-3.898-5.984-8.304-6.015-2.91.022-5.11.936-6.54 2.717C4.307 6.504 3.616 8.914 3.589 12c.027 3.086.718 5.496 2.057 7.164 1.43 1.783 3.631 2.698 6.54 2.717 2.623-.02 4.358-.631 5.8-2.045 1.647-1.613 1.618-3.593 1.09-4.798-.31-.71-.873-1.3-1.634-1.75-.192 1.352-.622 2.446-1.284 3.272-.886 1.102-2.14 1.704-3.73 1.79-1.202.065-2.361-.218-3.259-.801-1.063-.689-1.685-1.74-1.752-2.964-.065-1.19.408-2.285 1.33-3.082.88-.76 2.119-1.207 3.583-1.291a13.853 13.853 0 0 1 3.02.142c-.126-.742-.375-1.332-.75-1.757-.513-.586-1.308-.883-2.359-.89h-.029c-.844 0-1.992.232-2.721 1.32L7.734 7.847c.98-1.454 2.568-2.256 4.478-2.256h.044c3.194.02 5.097 1.975 5.287 5.388.108.046.216.094.321.142 1.49.7 2.58 1.761 3.154 3.07.797 1.82.871 4.79-1.548 7.158-1.85 1.81-4.094 2.628-7.277 2.65Zm1.003-11.69c-.242 0-.487.007-.739.021-1.836.103-2.98.946-2.916 2.143.067 1.256 1.452 1.839 2.784 1.767 1.224-.065 2.818-.543 3.086-3.71a10.5 10.5 0 0 0-2.215-.221Z"
              fill="#FFFFFF"
            />
          </g>
        </svg>
      );

    case "whatsapp":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M12.031 1C5.94 1 1 5.932 1 12.012c0 2.09.583 4.044 1.594 5.71L1.02 23l5.424-1.535A11.01 11.01 0 0 0 12.03 23c6.09 0 11.031-4.933 11.031-11.013C23.062 5.932 18.121 1 12.031 1Z"
            fill="#25D366"
          />
          <path
            d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z"
            fill="#FFFFFF"
          />
        </svg>
      );
  }
}
