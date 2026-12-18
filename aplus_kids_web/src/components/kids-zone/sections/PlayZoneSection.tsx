"use client";

import Image from "next/image";
import Link from "next/link";
import { sitePath } from "@/utils/sitePath";
import { KIDS_ZONE_GAMES } from "../gamesData";

export default function PlayZoneSection() {
  const featured = KIDS_ZONE_GAMES[0];

  return (
    <section
      id="play-zone"
      className="relative w-full scroll-mt-28 overflow-hidden bg-white px-4 py-12 sm:px-6 md:px-10 md:py-16 lg:px-16 xl:px-20"
    >
      {/* Subtle decorative accents matching Kids Zone styling */}
      <div className="pointer-events-none absolute left-[6%] top-[14%] h-40 w-40 rounded-full bg-[#13A8DF]/12 blur-3xl" />
      <div className="pointer-events-none absolute bottom-[10%] right-[6%] h-44 w-44 rounded-full bg-[#FFD23F]/20 blur-3xl" />
      <div className="pointer-events-none absolute left-[4%] top-[9%] h-3 w-3 rounded-full bg-[#FFD23F]/85" />
      <div className="pointer-events-none absolute right-[14%] top-[18%] h-2.5 w-10 -rotate-12 rounded-full bg-[#13A8DF]/30" />

      <div className="relative z-10 mx-auto w-full max-w-[1220px]">
        {/* Section header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-[720px]">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#e8f8ff] px-3.5 py-1 text-[12px] font-bold uppercase tracking-[0.18em] text-[#0B8ED8]">
              <span className="h-2 w-2 rounded-full bg-[#13A8DF]" aria-hidden="true" />
              A+ Play Zone
            </span>
            <h2 className="mt-3 text-[38px] font-bold leading-[1.06] text-[#071B63] sm:text-[50px] lg:text-[62px]">
              Play Original{" "}
              <span className="text-[#13A8DF]">3D</span>{" "}
              <span className="text-[#F04B23]">Games!</span>
            </h2>
            <p className="mt-3 max-w-[580px] text-[17px] font-medium leading-[1.5] text-[#071B63]/75 sm:text-[20px]">
              Jump straight into interactive worlds right inside your browser — no download
              required, playable on desktop, tablets, and phones.
            </p>
          </div>
        </div>

        {/* Featured Game Showcase Card (on-demand launch — zero 3D assets loaded until clicked!) */}
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.55fr_0.65fr] lg:items-stretch">
          <article className="group relative overflow-hidden rounded-[22px] border border-[#071B63]/10 bg-[#F7FCFF] shadow-[0_20px_54px_rgba(7,27,99,0.1)] transition-shadow duration-300 hover:shadow-[0_26px_68px_rgba(7,27,99,0.16)]">
            <div className="grid h-full md:grid-cols-[1.12fr_0.88fr]">
              {/* Real in-engine preview cover with explicit aspect-ratio to prevent CLS */}
              <Link
                href={sitePath(featured.playRoute)}
                aria-label={`Play ${featured.title}: ${featured.subtitle}`}
                className="relative block aspect-[16/10] w-full overflow-hidden bg-[#0b1830] md:aspect-auto md:min-h-[340px]"
              >
                <Image
                  src={sitePath(featured.coverImage)}
                  alt={`${featured.title}: ${featured.subtitle} — Willowbrook twilight village 3D adventure preview`}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 55vw, 560px"
                  className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(7,17,34,0.14)_0%,rgba(7,17,34,0.08)_45%,rgba(7,17,34,0.72)_100%)]"
                  aria-hidden="true"
                />

                {/* Top badge */}
                <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-[#071B63]/85 px-3.5 py-1.5 text-[12px] font-bold tracking-wide text-[#FFE36E] backdrop-blur-md">
                  <span className="h-2 w-2 rounded-full bg-[#53f0ff]" aria-hidden="true" />
                  {featured.badge}
                </span>

                {/* Center floating Play indicator */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/75 bg-[#0B8ED8]/88 text-white shadow-[0_14px_34px_rgba(0,0,0,0.42)] backdrop-blur-sm transition-transform duration-300 group-hover:scale-110">
                    <svg
                      viewBox="0 0 24 24"
                      className="ml-1 h-7 w-7 fill-current"
                      aria-hidden="true"
                    >
                      <path d="M8 5.14v14l11-7-11-7z" />
                    </svg>
                  </span>
                </div>

                {/* Bottom mission caption */}
                <div className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-2 text-[13px] font-semibold text-white">
                  <span className="rounded-full bg-black/45 px-3 py-1 backdrop-blur-sm">
                    {featured.missionLabel}
                  </span>
                  <span className="rounded-full bg-[#13A8DF]/90 px-3 py-1 text-[12px] font-bold">
                    WebGL 3D
                  </span>
                </div>
              </Link>

              {/* Game details & Play CTA */}
              <div className="flex flex-col justify-between p-6 sm:p-7">
                <div>
                  <div className="flex flex-wrap gap-2">
                    {featured.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-white px-3 py-1 text-[12px] font-bold text-[#071B63] shadow-[0_2px_8px_rgba(7,27,99,0.06)]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  <h3 className="mt-4 text-[30px] font-bold leading-[1.08] text-[#071B63] sm:text-[34px]">
                    {featured.title}
                    <span className="mt-1 block text-[18px] font-semibold text-[#13A8DF]">
                      {featured.subtitle}
                    </span>
                  </h3>

                  <p className="mt-3 text-[15.5px] font-medium leading-[1.55] text-[#071B63]/75">
                    {featured.description}
                  </p>

                  <div className="mt-4 space-y-1.5 rounded-[14px] bg-white/90 p-3.5 text-[12.5px] font-medium text-[#071B63]/80 shadow-[inset_0_0_0_1px_rgba(7,27,99,0.06)]">
                    <p>
                      <strong className="font-bold text-[#071B63]">Desktop:</strong>{" "}
                      {featured.desktopControls}
                    </p>
                    <p>
                      <strong className="font-bold text-[#071B63]">Mobile:</strong>{" "}
                      {featured.mobileControls}
                    </p>
                  </div>
                </div>

                <div className="mt-6">
                  <Link
                    href={sitePath(featured.playRoute)}
                    className="play-zone-cta flex h-14 w-full items-center justify-between gap-4 rounded-full bg-[#0B8ED8] pl-6 pr-2.5 text-[18px] font-bold leading-none text-white no-underline shadow-[0_14px_28px_rgba(11,142,216,0.28)] transition duration-200 hover:scale-[1.02] hover:bg-[#097ec2] hover:no-underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#13A8DF]/40"
                  >
                    <span>Play Lumora Now</span>
                    <span
                      aria-hidden="true"
                      className="play-zone-cta-arrow flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#071B63]"
                    >
                      <Image
                        src={sitePath("/icons/shortcuts/Arrow 1.png")}
                        alt=""
                        width={22}
                        height={22}
                        className="h-[22px] w-[22px] object-contain"
                      />
                    </span>
                  </Link>
                </div>
              </div>
            </div>
          </article>

          {/* Future Play Zone Arcade Teaser Slot */}
          <aside className="flex flex-col justify-between rounded-[22px] border border-dashed border-[#13A8DF]/35 bg-[#F7FCFF] p-6 sm:p-7">
            <div>
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFE36E] text-amber-950 shadow-[0_8px_20px_rgba(255,210,63,0.35)]">
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6 fill-none stroke-current stroke-[2.2]"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 3l1.9 4.5L18.5 9l-4.6 1.5L12 15l-1.9-4.5L5.5 9l4.6-1.5L12 3z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M18.5 15.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8.8-1.9z"
                  />
                </svg>
              </span>

              <h3 className="mt-5 text-[24px] font-bold leading-tight text-[#071B63]">
                More Adventures Coming Soon
              </h3>
              <p className="mt-3 text-[15px] font-medium leading-[1.55] text-[#071B63]/75">
                New chapters of <strong>Lumora</strong> and more kid-friendly A+ Games are on the
                way. Your game progress saves automatically in your browser!
              </p>
            </div>

            <div className="mt-6 space-y-2.5 border-t border-[#071B63]/10 pt-4 text-[13.5px] font-semibold text-[#071B63]/80">
              <div className="flex items-center gap-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#13A8DF]" aria-hidden="true" />
                <span>Auto-saved checkpoints with A+ Lightstones</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#FFD23F]" aria-hidden="true" />
                <span>Adjustable graphics (Low · Medium · High · Ultra)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F04B23]" aria-hidden="true" />
                <span>Kid-safe · No downloads or ads inside gameplay</span>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <style>{`
        .play-zone-cta:hover .play-zone-cta-arrow {
          animation: playZoneArrowNudge 520ms ease both;
        }
        @keyframes playZoneArrowNudge {
          0%, 100% { transform: translateX(0); }
          48% { transform: translateX(5px); }
        }
        @media (prefers-reduced-motion: reduce) {
          .play-zone-cta:hover .play-zone-cta-arrow {
            animation: none;
          }
        }
      `}</style>
    </section>
  );
}
