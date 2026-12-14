"use client";

import CreativeScene from "@/components/illustrations/CreativeScene";
import { defaultHomeHero, type HomeHeroContent } from "@/components/admin/adminData";
import { useAdminDisplayContent } from "@/components/admin/useAdminStorage";
import { safeHref } from "@/utils/safeUrl";
import { sitePath } from "@/utils/sitePath";

export default function HeroSection() {
  const hero = useAdminDisplayContent<HomeHeroContent>("aplus-admin-home-hero", "aplus-published-home-hero", defaultHomeHero);
  const primaryHref = safeHref(hero.primaryUrl, sitePath("/watch"));
  const secondaryHref = safeHref(hero.secondaryUrl, sitePath("/kids-zone"));

  function scrollToShortcuts() {
    document.getElementById("home-shortcuts")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  return (
    <section className="mobile-home-hero relative mx-3 mt-[88px] h-auto min-h-0 w-auto overflow-hidden rounded-[24px] bg-white pt-0 shadow-[0_16px_38px_rgba(7,27,99,0.12)] tablet:rounded-[30px] laptop:mx-0 laptop:mt-0 laptop:h-screen laptop:min-h-[760px] laptop:w-full laptop:rounded-none laptop:pt-[124px] laptop:shadow-none desktop:min-h-[820px]">
      <div className="home-hero-illustration pointer-events-none absolute right-0 top-[16%] hidden h-[74%] w-[54%] laptop:block">
        <CreativeScene priority className="h-full" />
      </div>

      <div className="home-hero-fade-tint absolute inset-0 hidden bg-white/10 laptop:block" />
      <div className="home-hero-fade-linear pointer-events-none absolute inset-y-0 left-0 hidden w-[52%] bg-[linear-gradient(90deg,#ffffff_0%,rgba(255,255,255,0.9)_65%,rgba(255,255,255,0)_100%)] laptop:block" />
      <div className="home-hero-fade-radial absolute inset-y-0 left-0 hidden w-[50%] bg-[radial-gradient(circle_at_15%_52%,rgba(255,255,255,0.98)_0%,rgba(255,255,255,0.82)_38%,rgba(255,255,255,0)_72%)] laptop:block" />

      <svg
        aria-hidden="true"
        className="absolute left-0 top-0 z-10 hidden h-[16%] w-full laptop:block"
        preserveAspectRatio="none"
        viewBox="0 0 1440 220"
      >
        <path
          className="hero-wave-fill"
          fill="#ffffff"
          d="M0 0H1440V47C1270 77 1090 88 881 70C646 51 468 18 242 31C143 36 64 31 0 18V0Z"
        />
      </svg>

      <svg
        aria-hidden="true"
        className="absolute -bottom-px left-0 z-10 hidden h-[18%] w-full laptop:block"
        preserveAspectRatio="none"
        viewBox="0 0 1440 260"
      >
        <path
          className="hero-wave-fill"
          fill="#ffffff"
          d="M0 78C157 83 312 112 459 138C656 173 875 184 1091 143C1215 119 1328 77 1440 26V260H0V78Z"
        />
      </svg>

      <div className="mobile-hero-content relative z-20 flex h-full items-center px-5 py-6 sm:px-10 laptop:px-[5vw] laptop:pb-20 laptop:pt-4">
        <div className="mobile-hero-copy max-w-[240px] tablet:max-w-[500px] laptop:max-w-[660px] desktop:max-w-[740px]">
          <span className="mobile-hero-eyebrow hidden"><svg aria-hidden="true" width="10" height="10" viewBox="0 0 20 20" fill="currentColor"><path d="m10 0 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" /></svg> LITTLE STARS. BIG ADVENTURES.</span>
          <h1 className="home-hero-enter-1 text-[26px] font-bold leading-[1.08] tracking-normal text-[#ff5400] sm:text-[38px] tablet:text-[50px] laptop:text-[62px] desktop:text-[72px]">
            {hero.titleLineOne}
            <br />
            <span className="text-[#00b3ff]">{hero.titleLineTwo}</span>
            <br />
            <span className="text-[#ffc700]">{hero.titleLineThree}</span>
          </h1>

          <p className="home-hero-enter-2 mt-5 max-w-[180px] text-[12px] font-medium leading-[1.45] text-[#071B63] sm:text-[16px] tablet:max-w-[390px] tablet:text-[18px] laptop:mt-7 laptop:max-w-[520px] laptop:text-[21px] desktop:mt-8 desktop:max-w-[560px] desktop:text-[24px]">
            {hero.description}
          </p>

          <div className="home-hero-enter-3 mobile-hero-actions mt-5 flex flex-wrap gap-4 laptop:mt-8 desktop:mt-9">
            <a
              href={primaryHref}
              className="flex h-11 items-center gap-2 rounded-[24px] bg-[linear-gradient(135deg,#147dff,#35bdff)] px-4 text-[13px] font-medium text-white shadow-[0_14px_30px_rgba(20,125,255,0.24)] laptop:h-14 laptop:gap-3.5 laptop:rounded-[28px] laptop:px-7 laptop:text-[18px] desktop:h-16 desktop:gap-4 desktop:rounded-[32px] desktop:px-8 desktop:text-[20px]"
            >
              <span className="grid h-7 w-7 place-items-center rounded-full bg-white/20 laptop:h-8 laptop:w-8 desktop:h-9 desktop:w-9">
                <span className="ml-1 h-0 w-0 border-y-[6px] border-l-[9px] border-y-transparent border-l-white desktop:border-y-[7px] desktop:border-l-[11px]" />
              </span>
              <span>{hero.primaryLabel}</span>
            </a>
            <a
              href={secondaryHref}
              className="mobile-hero-secondary hidden h-14 items-center gap-3.5 rounded-[28px] bg-white/90 px-7 text-[18px] font-medium text-[#081944] shadow-[0_14px_30px_rgba(8,25,68,0.1)] laptop:flex desktop:h-16 desktop:gap-4 desktop:rounded-[32px] desktop:px-8 desktop:text-[20px]"
            >
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#eaf5ff] text-[#168dff] desktop:h-9 desktop:w-9">
                <span className="grid grid-cols-2 gap-1">
                  <span className="h-2 w-2 rounded-sm bg-current" />
                  <span className="h-2 w-2 rounded-sm bg-current" />
                  <span className="h-2 w-2 rounded-sm bg-current" />
                  <span className="h-2 w-2 rounded-sm bg-current" />
                </span>
              </span>
              {hero.secondaryLabel}
            </a>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={scrollToShortcuts}
        aria-label="Scroll down to explore"
        className="home-scroll-cue absolute bottom-6 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-[#d7e8fb] bg-white/88 px-4 py-2 text-[12px] font-semibold tracking-wide text-[#2a4575] shadow-[0_8px_22px_rgba(7,27,99,0.08)] backdrop-blur-md transition hover:border-[#147dff]/40 hover:text-[#0877ef] laptop:inline-flex"
      >
        <span>Scroll to explore</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="home-scroll-cue-icon size-4" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
    </section>
  );
}
