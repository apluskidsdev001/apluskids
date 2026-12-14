import { getYouTubeThumbnail } from "./youtube";
import CreativeScene from "@/components/illustrations/CreativeScene";

type TrailerCardProps = {
  title: string;
  youtubeUrl: string;
  thumbnailUrl?: string;
  type: "Trailer" | "Short" | "Program";
  category: string;
  onClick: () => void;
};

export default function TrailerCard({
  title,
  youtubeUrl,
  thumbnailUrl,
  type,
  category,
  onClick,
}: TrailerCardProps) {
  const thumbnail = thumbnailUrl || getYouTubeThumbnail(youtubeUrl);
  const badgeColor =
    type === "Short"
      ? "text-[#7C3AED]"
      : type === "Program"
        ? "text-[#0877EF]"
        : "text-[#F04B23]";
  const badgeText = category ? `${type} · ${category}` : type;

  return (
    <button
      type="button"
      onClick={onClick}
      className="group w-full shrink-0 overflow-hidden rounded-[18px] border border-[#DCE7F2] bg-white p-2 text-left shadow-[0_10px_28px_rgba(24,54,94,0.08)] transition-[border-color,box-shadow] duration-300 hover:border-[#B7D8F4] hover:shadow-[0_18px_38px_rgba(24,54,94,0.14)] tablet:rounded-[22px] tablet:p-2.5"
    >
      <span className="relative block aspect-video overflow-hidden rounded-[14px] bg-[#DCEEFF] tablet:rounded-[17px]">
        {thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbnail}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <span className="absolute inset-0"><CreativeScene className="h-full" animate={false} /></span>
        )}
        <span className="absolute inset-0 bg-gradient-to-t from-[#071B63]/55 via-transparent to-transparent" />
        <span className={`absolute left-2 top-2 max-w-[calc(100%-1rem)] truncate rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-medium shadow-sm tablet:left-3 tablet:top-3 tablet:px-3 tablet:text-[11px] ${badgeColor}`}>
          {badgeText}
        </span>
        <span className="absolute inset-0 grid place-items-center opacity-90 transition-transform group-hover:scale-105">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-white/90 shadow-[0_8px_20px_rgba(7,27,99,0.16)] backdrop-blur-md tablet:h-12 tablet:w-12">
            <span className="ml-1 h-0 w-0 border-y-[8px] border-l-[12px] border-y-transparent border-l-[#0C84E8]" />
          </span>
        </span>
      </span>
      <span className="line-clamp-2 min-h-[44px] px-2 pb-2 pt-3 text-left text-[14px] font-semibold leading-[1.4] text-[#102A56] tablet:min-h-[48px] tablet:text-[15px]">
        {title}
      </span>
    </button>
  );
}
