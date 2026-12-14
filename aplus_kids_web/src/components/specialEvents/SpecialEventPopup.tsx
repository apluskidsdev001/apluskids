"use client";

import AccessibleDialog from "@/components/AccessibleDialog";
import { resolveApiBaseUrl } from "@/utils/auth";
import { safeEmbedVideoUrl, safeHref, safeMediaUrl } from "@/utils/safeUrl";

type SpecialEventPopupProps = {
  event: {
    name: string;
    date: string;
    place: string;
    description: string;
    guests: string[];
    contact: string;
    youtubeUrl: string;
  };
  onClose: () => void;
};

export default function SpecialEventPopup({
  event,
  onClose,
}: SpecialEventPopupProps) {
  const rawVideo = (event.youtubeUrl || "").trim();
  const isDirectVideo = /\.(mp4|webm)(?:$|[?#])/i.test(rawVideo);
  const directVideoSrc = isDirectVideo
    ? (rawVideo.startsWith("/api/") ? `${resolveApiBaseUrl()}${rawVideo}` : safeMediaUrl(rawVideo))
    : "";
  const embedUrl = !isDirectVideo ? safeEmbedVideoUrl(rawVideo) : null;
  const externalVideoLink = !isDirectVideo && rawVideo ? safeHref(rawVideo, "") : "";

  return (
    <AccessibleDialog
      label={event.name}
      onClose={onClose}
      className="mobile-event-dialog fixed inset-0 z-[80] grid place-items-center bg-[#07256f]/88 px-3 py-4 backdrop-blur-sm tablet:px-5 tablet:py-6"
    >
      <div data-public-popup="event" className="relative max-h-[92vh] w-full max-w-[1180px] overflow-y-auto rounded-[24px] bg-[radial-gradient(circle_at_42%_42%,rgba(222,198,255,0.48),transparent_28%),linear-gradient(135deg,#ffffff_0%,#f7f4ff_48%,#eef5ff_100%)] p-5 shadow-[0_30px_90px_rgba(0,20,84,0.42)] tablet:rounded-[30px] tablet:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close event details"
          className="absolute right-4 top-4 z-20 grid h-11 w-11 place-items-center rounded-full bg-white text-[26px] font-bold leading-none text-[#071B63] shadow-[0_12px_28px_rgba(7,27,99,0.16)] tablet:right-7 tablet:top-7 tablet:h-14 tablet:w-14 tablet:text-[34px]"
        >
          ×
        </button>

        <div className="pointer-events-none absolute left-[47%] top-24 hidden text-[48px] font-bold text-[#ffc20a] lg:block">
          *
        </div>
        <div className="pointer-events-none absolute left-[50%] top-44 hidden text-[38px] font-bold text-[#ff49b0] lg:block">
          ♪
        </div>
        <div className="pointer-events-none absolute left-[36%] top-28 hidden text-[36px] font-bold text-[#57b7ff] lg:block">
          ))
        </div>

        <div className="grid gap-8 lg:grid-cols-[1fr_426px] lg:gap-9">
          <div className="relative lg:min-h-[620px]">
            <span className="inline-flex items-center gap-3 rounded-full bg-[#eadcff] px-4 py-2 text-[14px] font-bold text-[#5627ff] tablet:px-5 tablet:py-3 tablet:text-[18px]">
              <span className="text-[20px] leading-none">*</span>
              Special Event
            </span>

            <h3 className="mt-4 max-w-[600px] pr-12 text-[30px] font-bold leading-[1.08] text-[#071B63] tablet:mt-5 tablet:text-[46px] lg:text-[56px]">
              {event.name}
            </h3>
            {event.description ? (
              <p className="mt-4 max-w-[560px] text-[16px] font-medium leading-[1.45] text-[#071B63]/82 tablet:mt-6 tablet:text-[21px]">
                {event.description}
              </p>
            ) : null}

            {(directVideoSrc || embedUrl) ? (
              <div className="mt-6 aspect-video max-w-[650px] overflow-hidden rounded-[22px] bg-black shadow-[0_20px_44px_rgba(7,27,99,0.2)] tablet:mt-8 tablet:rounded-[28px]">
                {directVideoSrc ? (
                  <video src={directVideoSrc} controls autoPlay playsInline className="h-full w-full" />
                ) : embedUrl ? (
                  <iframe
                    title={`${event.name} video`}
                    src={embedUrl}
                    className="h-full w-full"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                ) : null}
              </div>
            ) : null}

            {event.guests.length > 0 ? (
              <>
                <h4 className="mt-6 text-[20px] font-bold text-[#071B63] tablet:mt-7 tablet:text-[24px]">
                  Who comes
                </h4>
                <div className="mt-3 flex flex-wrap gap-3 tablet:mt-4 tablet:gap-4">
                  {event.guests.map((guest) => (
                    <span
                      key={guest}
                      className="rounded-full bg-white px-5 py-2.5 text-[15px] font-bold text-[#071B63] shadow-[0_10px_24px_rgba(7,27,99,0.1)] tablet:px-6 tablet:py-3 tablet:text-[17px]"
                    >
                      {guest}
                    </span>
                  ))}
                </div>
              </>
            ) : null}
          </div>

          <aside className="relative overflow-hidden rounded-[28px] border border-white bg-white/62 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_22px_54px_rgba(86,39,255,0.16)] backdrop-blur-xl tablet:rounded-[34px] tablet:p-9 lg:mt-24">
            <div className="absolute inset-x-0 bottom-0 h-24 bg-[radial-gradient(circle_at_18%_100%,rgba(198,177,255,0.6),transparent_32%),radial-gradient(circle_at_72%_100%,rgba(198,177,255,0.52),transparent_30%)]" />

            <div className="relative flex gap-5 border-b border-[#dcd7ff] pb-6 tablet:pb-7">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[20px] bg-[#eadcff] text-[24px] font-bold text-[#5627ff] tablet:h-16 tablet:w-16 tablet:rounded-[22px] tablet:text-[28px]">
                D
              </span>
              <div>
                <p className="text-[16px] font-bold text-[#071B63]/62 tablet:text-[18px]">Date</p>
                <p className="mt-2 text-[20px] font-bold text-[#071B63] tablet:mt-3 tablet:text-[23px]">
                  {event.date}
                </p>
                <p className="mt-1.5 text-[16px] font-medium text-[#071B63]/80 tablet:mt-2 tablet:text-[18px]">
                  Event day
                </p>
              </div>
            </div>

            <div className="relative flex gap-5 border-b border-[#dcd7ff] py-6 tablet:py-7">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[20px] bg-[#eadcff] text-[24px] font-bold text-[#5627ff] tablet:h-16 tablet:w-16 tablet:rounded-[22px] tablet:text-[28px]">
                P
              </span>
              <div>
                <p className="text-[16px] font-bold text-[#071B63]/62 tablet:text-[18px]">Place</p>
                <p className="mt-2 text-[20px] font-bold text-[#071B63] tablet:mt-3 tablet:text-[23px]">
                  {event.place}
                </p>
              </div>
            </div>

            {event.contact ? (
              <div className="relative flex gap-5 py-6 tablet:py-7">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[20px] bg-[#eadcff] text-[24px] font-bold text-[#5627ff] tablet:h-16 tablet:w-16 tablet:rounded-[22px] tablet:text-[28px]">
                  C
                </span>
                <div>
                  <p className="text-[16px] font-bold text-[#071B63]/62 tablet:text-[18px]">
                    Contact
                  </p>
                  <p className="mt-2 text-[20px] font-bold text-[#071B63] tablet:mt-3 tablet:text-[23px]">
                    {event.contact}
                  </p>
                </div>
              </div>
            ) : null}

            {externalVideoLink ? (
              <a
                href={externalVideoLink}
                target="_blank"
                rel="noopener noreferrer"
                className="relative mt-3 flex h-14 items-center justify-center gap-3 rounded-[24px] bg-[linear-gradient(180deg,#ffd83d,#ffb51f)] px-4 text-[17px] font-bold text-[#071B63] shadow-[0_12px_24px_rgba(255,181,31,0.28)] tablet:text-[18px]"
              >
                Watch event video
              </a>
            ) : null}
          </aside>
        </div>
      </div>
    </AccessibleDialog>
  );
}
