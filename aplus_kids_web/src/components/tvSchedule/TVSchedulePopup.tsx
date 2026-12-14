import Link from "next/link";
import { getYouTubeEmbedUrl } from "../trailers/youtube";
import AccessibleDialog from "@/components/AccessibleDialog";

type TVSchedulePopupProps = {
  program: {
    name: string;
    timePeriod: string;
    description: string;
    contact: string;
    trailerUrl: string;
    links: { label: string; href: string }[];
  };
  onClose: () => void;
};

export default function TVSchedulePopup({
  program,
  onClose,
}: TVSchedulePopupProps) {
  const embedUrl = getYouTubeEmbedUrl(program.trailerUrl);

  return (
    <AccessibleDialog
      label={program.name}
      onClose={onClose}
      className="fixed inset-0 z-[80] grid place-items-center bg-[#07256f]/88 px-3 py-4 backdrop-blur-sm tablet:px-5 tablet:py-6"
    >
      <div data-public-popup="schedule" className="relative max-h-[92vh] w-full max-w-[1390px] overflow-y-auto rounded-[24px] bg-[radial-gradient(circle_at_76%_12%,rgba(85,150,255,0.38),transparent_34%),linear-gradient(135deg,#ffffff_0%,#f1f7ff_48%,#dce9ff_100%)] p-5 shadow-[0_30px_90px_rgba(0,20,84,0.42)] tablet:rounded-[30px] tablet:p-8 lg:p-12">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close program details"
          className="absolute right-4 top-4 z-20 grid h-11 w-11 place-items-center rounded-full bg-white text-[26px] font-bold leading-none text-[#071B63] shadow-[0_12px_28px_rgba(7,27,99,0.16)] tablet:right-7 tablet:top-7 tablet:h-14 tablet:w-14 tablet:text-[34px]"
        >
          ×
        </button>

        <div className="pointer-events-none absolute left-[36%] top-20 hidden text-[58px] font-bold text-[#ffd83d] lg:block">
          *
        </div>
        <div className="pointer-events-none absolute right-[8%] top-16 hidden text-[54px] font-bold text-[#fff1a8] lg:block">
          *
        </div>
        <div className="pointer-events-none absolute bottom-8 left-[18%] hidden h-28 w-80 rounded-[50%] bg-white/62 blur-sm lg:block" />

        <div className="grid gap-8 lg:grid-cols-[480px_1fr] lg:gap-12">
          <div className="relative lg:min-h-[620px]">
            <span className="inline-flex items-center gap-3 rounded-full bg-[#d7e9ff] px-4 py-2 text-[14px] font-bold text-[#005eff] tablet:px-5 tablet:py-3 tablet:text-[18px]">
              <span className="text-[18px] leading-none tablet:text-[20px]">TV</span>
              TV Schedule
            </span>

            <h3 className="mt-4 pr-12 text-[32px] font-bold leading-[1.06] text-[#071B63] tablet:mt-6 tablet:text-[48px] lg:text-[62px]">
              {program.name}
            </h3>

            <p className="mt-5 inline-flex rounded-full bg-[#ffd83d] px-5 py-2.5 text-[16px] font-bold text-[#071B63] tablet:mt-8 tablet:px-6 tablet:py-4 tablet:text-[23px]">
              {program.timePeriod}
            </p>

            <h4 className="mt-7 text-[20px] font-bold text-[#071B63] tablet:mt-10 tablet:text-[26px]">
              About this program
            </h4>
            <p className="mt-3 max-w-[410px] text-[16px] font-medium leading-[1.55] text-[#071B63]/82 tablet:mt-4 tablet:text-[21px]">
              {program.description}
            </p>

            <h4 className="mt-7 text-[20px] font-bold text-[#071B63] tablet:mt-10 tablet:text-[26px]">
              Contact
            </h4>
            <p className="mt-3 text-[18px] font-bold text-[#071B63] tablet:mt-4 tablet:text-[23px]">
              {program.contact}
            </p>
          </div>

          <aside className="relative lg:pt-14">
            <h4 className="mb-4 text-[22px] font-bold text-[#071B63] tablet:mb-6 tablet:text-[28px]">
              Program Trailer
            </h4>
            <div className="aspect-video overflow-hidden rounded-[20px] bg-black shadow-[0_22px_52px_rgba(7,27,99,0.22)] tablet:rounded-[24px]">
              {embedUrl ? (
                <iframe
                  title={`${program.name} trailer`}
                  src={embedUrl}
                  className="h-full w-full"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              ) : (
                <div className="grid h-full place-items-center p-6 text-center text-sm text-white/80">
                  No trailer available for this programme yet.
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-center gap-4 tablet:mt-8 tablet:gap-7">
              <Link
                href="/watch"
                className="inline-flex h-13 items-center gap-4 rounded-[24px] bg-[#005eff] px-6 text-[17px] font-bold text-white shadow-[0_12px_28px_rgba(0,94,255,0.24)] tablet:h-16 tablet:gap-5 tablet:rounded-[28px] tablet:px-9 tablet:text-[22px]"
              >
                More videos
                <span className="grid h-8 w-12 place-items-center rounded-full bg-white/16 text-[14px] tablet:h-10 tablet:w-16 tablet:text-[18px]">
                  TV
                </span>
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </AccessibleDialog>
  );
}
