"use client";

import Image from "next/image";
import AccessibleDialog from "@/components/AccessibleDialog";
import { resolveApiBaseUrl } from "@/utils/auth";
import { safeMediaUrl } from "@/utils/safeUrl";
import { sitePath } from "@/utils/sitePath";
import { getYouTubeEmbedUrl } from "./youtube";

type TrailerPopupProps = {
  title: string;
  youtubeUrl: string;
  onClose: () => void;
};

export default function TrailerPopup({
  title,
  youtubeUrl,
  onClose,
}: TrailerPopupProps) {
  const embedUrl = getYouTubeEmbedUrl(youtubeUrl);
  const directVideo = /\.(mp4|webm)(?:$|[?#])/i.test(youtubeUrl)
    ? (youtubeUrl.startsWith("/api/") ? `${resolveApiBaseUrl()}${youtubeUrl}` : safeMediaUrl(youtubeUrl))
    : "";

  return (
    <AccessibleDialog label={title} onClose={onClose} className="trailer-popup-dialog fixed inset-0 z-[80] grid place-items-center bg-[#ffffff]/82 px-3 py-4 backdrop-blur-2xl tablet:px-5">
      <div data-public-popup="trailer" className="w-full max-w-5xl rounded-[24px] bg-[#3b4b86] p-3 shadow-[0_28px_90px_rgba(7,27,99,0.38)] tablet:rounded-[30px] tablet:p-7">
        <div className="overflow-hidden rounded-[20px] bg-[#24a9f3] shadow-[0_18px_48px_rgba(0,0,0,0.22)] tablet:rounded-[28px]">
          <div className="flex min-h-[60px] items-center justify-between gap-3 rounded-t-[20px] bg-white px-4 py-2.5 tablet:h-[76px] tablet:gap-4 tablet:rounded-t-[28px] tablet:px-9">
            <Image
              src={sitePath("/icons/taskBar/a-plus-tv.png")}
              alt="A Plus Kids"
              width={116}
              height={58}
              className="h-[40px] w-[84px] shrink-0 object-contain tablet:h-[58px] tablet:w-[116px]"
              priority
            />
            <div className="flex min-w-0 items-center gap-3 tablet:gap-5">
              <h3 className="min-w-0 truncate text-[16px] font-bold text-[#071B63] tablet:max-w-[520px] tablet:text-[22px]">
                {title}
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close trailer"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#edf6ff] text-[22px] font-bold leading-none text-[#071B63] transition-colors hover:bg-[#dff0ff] tablet:h-12 tablet:w-12 tablet:text-[28px]"
              >
                ×
              </button>
            </div>
          </div>
          <div className="aspect-video bg-black">
            {directVideo ? (
              <video src={directVideo} controls autoPlay playsInline className="h-full w-full" />
            ) : embedUrl ? (
              <iframe
                title={title}
                src={embedUrl}
                className="h-full w-full"
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            ) : (
              <div className="grid h-full place-items-center p-6 text-center text-sm text-white/80">
                This trailer video is currently unavailable.
              </div>
            )}
          </div>
        </div>
      </div>
    </AccessibleDialog>
  );
}
