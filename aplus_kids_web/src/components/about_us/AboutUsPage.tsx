"use client";

import NextImage, { type ImageProps } from "next/image";
import { InfoContentProvider, useInfoContent } from "./InfoContentProvider";
import type { InfoContent } from "./infoContent";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { sitePath } from "@/utils/sitePath";
import { safeEmbedVideoUrl, safeHref } from "@/utils/safeUrl";
import {
  SOCIAL_PLATFORMS,
  SocialPlatformLogo,
  type SocialPlatformKey,
} from "@/components/layout/SocialPlatformIcons";
import {
  type Accent,
  type ProgrammeFilterCategory,
  type ProgrammeItem,
} from "./aboutUsData";
import styles from "./AboutUsPage.module.css";
import { InfoMotionProvider, useInfoMotion } from "./InfoMotion";
import { animateInfoProgress } from "./infoAnimation";
import { getClientLogoLayout } from "./clientNetworkLayout";

function Image(props: ImageProps) {
  const dynamic = typeof props.src === "string" && /^(https?:|\/api\/)/.test(props.src);
  return <NextImage {...props} unoptimized={dynamic || props.unoptimized} />;
}

const accentClass: Record<Accent, string> = {
  blue: styles.accentBlue,
  yellow: styles.accentYellow,
  orange: styles.accentOrange,
  purple: styles.accentPurple,
};

const programmeFilterOptions: ReadonlyArray<ProgrammeFilterCategory> = [
  "All Programmes",
  "Education",
  "Entertainment",
  "Arts & Creativity",
  "Music & Talent",
  "Family",
  "Health & Wellbeing",
];

const infoSectionForAnchor: Record<string, keyof InfoContent["visibility"]> = { "#who-we-are": "whoWeAre", "#who-we-serve": "audience", "#audience-participation": "participation", "#in-the-community": "community", "#projects-with-purpose": "projects", "#clients": "clients", "#programmes": "programmes", "#where-to-watch": "watch" };

const quickNavItems = [
  { href: "#who-we-are", label: "Who We Are" },
  { href: "#who-we-serve", label: "Who We Serve" },
  { href: "#audience-participation", label: "Participation" },
  { href: "#in-the-community", label: "In the Community" },
  { href: "#projects-with-purpose", label: "Projects With Purpose" },
  { href: "#clients", label: "Our Clients" },
  { href: "#programmes", label: "Explore Programmes" },
  { href: "#where-to-watch", label: "Watch & Connect" },
];

export interface GalleryPhotoItem {
  src: string;
  alt: string;
  width: number;
  height: number;
  title: string;
  subtitle: string;
  badge: string;
  description: string;
  tone: "blue" | "teal" | "coral" | "purple";
}

export interface PhotoGalleryGroup {
  id: string;
  eyebrow: string;
  groupTitle: string;
  photos: ReadonlyArray<GalleryPhotoItem>;
  initialIndex: number;
}

export default function AboutUsPage() {
  return <InfoContentProvider><InfoMotionProvider><AboutUsContent /></InfoMotionProvider></InfoContentProvider>;
}

function AboutUsContent() {
  const { programmes: { featured: featuredProgrammes, overview: overviewProgrammes }, visibility } = useInfoContent();
  const { enabled: motionEnabled, ready: motionReady } = useInfoMotion();
  const pageRef = useRef<HTMLElement | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [selectedProgramme, setSelectedProgramme] = useState<ProgrammeItem | null>(null);
  const [initialVideoMode, setInitialVideoMode] = useState<"none" | "trailer" | "programme">("none");
  const [isModalClosing, setIsModalClosing] = useState(false);

  const galleryTriggerRef = useRef<HTMLElement | null>(null);
  const galleryCloseTimerRef = useRef<number | null>(null);
  const [activeGallery, setActiveGallery] = useState<PhotoGalleryGroup | null>(null);
  const [isGalleryClosing, setIsGalleryClosing] = useState(false);

  const [programmeCategory, setProgrammeCategory] =
    useState<ProgrammeFilterCategory>("All Programmes");
  const [programmeSearch, setProgrammeSearch] = useState("");

  const openGalleryModal = useCallback(
    (gallery: PhotoGalleryGroup, triggerEl?: HTMLElement | null) => {
      if (!gallery.photos.length) return;
      if (galleryCloseTimerRef.current !== null) {
        window.clearTimeout(galleryCloseTimerRef.current);
        galleryCloseTimerRef.current = null;
      }
      if (triggerEl) {
        galleryTriggerRef.current = triggerEl;
      } else if (document.activeElement instanceof HTMLElement) {
        galleryTriggerRef.current = document.activeElement;
      }
      setIsGalleryClosing(false);
      setActiveGallery(gallery);
    },
    [],
  );

  const requestCloseGallery = useCallback(() => {
    const reduceMotion =
      !motionEnabled;

    if (reduceMotion) {
      setIsGalleryClosing(false);
      setActiveGallery(null);
      window.requestAnimationFrame(() => {
        galleryTriggerRef.current?.focus({ preventScroll: true });
      });
      return;
    }

    setIsGalleryClosing(true);
    if (galleryCloseTimerRef.current !== null) {
      window.clearTimeout(galleryCloseTimerRef.current);
    }
    galleryCloseTimerRef.current = window.setTimeout(() => {
      setActiveGallery(null);
      setIsGalleryClosing(false);
      galleryCloseTimerRef.current = null;
      window.requestAnimationFrame(() => {
        galleryTriggerRef.current?.focus({ preventScroll: true });
      });
    }, 210);
  }, [motionEnabled]);

  const openProgrammeModal = useCallback(
    (
      programme: ProgrammeItem,
      triggerEl?: HTMLElement | null,
      videoMode: "none" | "trailer" | "programme" = "none",
    ) => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (triggerEl) {
        lastTriggerRef.current = triggerEl;
      } else if (document.activeElement instanceof HTMLElement) {
        lastTriggerRef.current = document.activeElement;
      }
      setInitialVideoMode(videoMode);
      setIsModalClosing(false);
      setSelectedProgramme(programme);
    },
    [],
  );

  const requestCloseModal = useCallback(() => {
    const reduceMotion =
      !motionEnabled;

    if (reduceMotion) {
      setIsModalClosing(false);
      setSelectedProgramme(null);
      window.requestAnimationFrame(() => {
        lastTriggerRef.current?.focus({ preventScroll: true });
      });
      return;
    }

    setIsModalClosing(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setSelectedProgramme(null);
      setIsModalClosing(false);
      closeTimerRef.current = null;
      window.requestAnimationFrame(() => {
        lastTriggerRef.current?.focus({ preventScroll: true });
      });
    }, 190);
  }, [motionEnabled]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      if (galleryCloseTimerRef.current !== null) {
        window.clearTimeout(galleryCloseTimerRef.current);
      }
    };
  }, []);

  // Smooth bottom-to-top scroll reveal across all page content blocks.
  // Hidden styles only apply once `data-reveal-ready` is set after hydration.
  useEffect(() => {
    const page = pageRef.current;
    if (!page || !motionReady) return;

    const revealSelectors = [
      `.${styles.heroTitle}`,
      `.${styles.heroSub}`,
      `.${styles.heroQuote}`,
      `.${styles.heroBody}`,
      `.${styles.actions}`,
      `.${styles.heroArt}`,
      `.${styles.philosophyDashedBox}`,
      `.${styles.philosophyHeaderRow}`,
      `.${styles.philosophyHeadline}`,
      `.${styles.philosophyBody}`,
      `.${styles.ourApproachLabel}`,
      `.${styles.approachPillCard}`,
      `.${styles.watchConnectDashedBox}`,
      `.${styles.watchConnectHeading}`,
      `.${styles.watchConnectMarqueeViewport}`,
      `.${styles.whoWeAreStatBox}`,
      `.${styles.whoWeServeHeadRow} > *`,
      `.${styles.whoWeServeSubHeading}`,
      `.${styles.pillarsWheelRow}`,
      `.${styles.pillarsDotPillsGrid} > li`,
      `.${styles.targetPieInteractiveStage}`,
      `.${styles.targetLegendRow}`,
      `.${styles.participationHeaderRight} > *`,
      `.${styles.participationDashedCard}`,
      `.${styles.viewerDatabaseStrip}`,
      `.${styles.communitySlideHeader} > *`,
      `.${styles.campaignDashedBox}`,
      `.${styles.eventDashedBox}`,
      `.${styles.communityBoxHead}`,
      `.${styles.communityBarRow}`,
      `.${styles.communityGalleryTriggerRow}`,
      `.${styles.purposeHeader} > *`,
      `.${styles.purposeDashedCard}`,
      `.${styles.purposeBannerPill}`,
      `.${styles.purposeCardTitle}`,
      `.${styles.purposeCardBody}`,
      `.${styles.purposeCardFooter}`,
      `.${styles.purposePhotoTriggerBtn}`,
      `.${styles.clientNetworkHeader} > *`,
      `.${styles.clientNetworkDashedBox}`,
      `.${styles.sectionHeading} > *`,
      `.${styles.programmeToolbar}`,
      `.${styles.programmeGridItem}`,
      `.${styles.alsoHeader} > *`,
      `.${styles.overviewChipGrid} > li`,
      `.${styles.platformCard}`,
      `.${styles.contactCard}`,
      `.${styles.closing}`,
      `.${styles.closing} > *`,
      "[data-about-reveal]",
    ].join(", ");

    const elements = Array.from(page.querySelectorAll<HTMLElement>(revealSelectors));
    elements.forEach((el) => {
      el.setAttribute("data-about-reveal", "");
      el.removeAttribute("data-revealed");
      el.removeAttribute("data-reveal-done");
    });

    const reduceMotion = !motionEnabled;

    if (reduceMotion) {
      elements.forEach((element) => {
        element.setAttribute("data-revealed", "true");
        element.setAttribute("data-reveal-done", "true");
      });
      page.setAttribute("data-reveal-ready", "true");
      return;
    }

    const doneTimers = new Map<HTMLElement, number>();

    const clearDoneTimer = (el: HTMLElement) => {
      const prev = doneTimers.get(el);
      if (prev !== undefined) {
        window.clearTimeout(prev);
        doneTimers.delete(el);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entering: IntersectionObserverEntry[] = [];
        const viewportH = window.innerHeight || document.documentElement.clientHeight;

        entries.forEach((entry) => {
          const target = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            entering.push(entry);
          } else if (entry.boundingClientRect.top >= viewportH * 0.94) {
            // Reset when element goes below the bottom of the viewport so scrolling down replays smoothly
            clearDoneTimer(target);
            target.style.setProperty("--reveal-delay", "0ms");
            target.removeAttribute("data-reveal-done");
            target.removeAttribute("data-revealed");
          }
        });

        if (entering.length > 0) {
          entering.sort(
            (a, b) =>
              a.boundingClientRect.top - b.boundingClientRect.top ||
              a.boundingClientRect.left - b.boundingClientRect.left,
          );

          entering.forEach((entry, idx) => {
            const target = entry.target as HTMLElement;
            if (target.getAttribute("data-revealed") === "true") return;

            const delayMs = Math.min(idx * 55, 275);
            target.style.setProperty("--reveal-delay", `${delayMs}ms`);
            target.removeAttribute("data-reveal-done");
            target.setAttribute("data-revealed", "true");

            clearDoneTimer(target);
            const timerId = window.setTimeout(() => {
              target.setAttribute("data-reveal-done", "true");
              target.style.setProperty("--reveal-delay", "0ms");
              doneTimers.delete(target);
            }, 940 + delayMs);
            doneTimers.set(target, timerId);
          });
        }
      },
      { rootMargin: "0px 0px -5% 0px", threshold: 0 },
    );

    page.setAttribute("data-reveal-ready", "true");
    elements.forEach((element) => observer.observe(element));

    return () => {
      observer.disconnect();
      doneTimers.forEach((timerId) => window.clearTimeout(timerId));
      doneTimers.clear();
    };
  }, [programmeCategory, programmeSearch, motionEnabled, motionReady]);

  function findPublishedProgramme(name: string) {
    const normalized = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!normalized) return undefined;
    const allProgrammes = [...featuredProgrammes, ...overviewProgrammes];
    return (
      allProgrammes.find(
        (item) => item.name.toLowerCase().replace(/[^a-z0-9]/g, "") === normalized,
      ) ??
      allProgrammes.find((item) => {
        const candidate = item.name.toLowerCase().replace(/[^a-z0-9]/g, "");
        return candidate.includes(normalized) || normalized.includes(candidate);
      })
    );
  }

  function handleInspectProgrammeByName(name: string) {
    const match = findPublishedProgramme(name);
    if (match) {
      openProgrammeModal(match);
    }
  }

  return (
    <main ref={pageRef} className={styles.page} data-info-motion={motionEnabled ? "full" : "reduced"}>
      {visibility.whoWeAre ? <WhoWeAre /> : null}
      <Hero />
      <QuickJumpBar />
      {visibility.audience ? <WhoWeServe onSelectProgramme={handleInspectProgrammeByName} /> : null}
      {visibility.participation ? <AudienceParticipation /> : null}
      {visibility.community ? <InTheCommunity onOpenGallery={openGalleryModal} /> : null}
      {visibility.projects ? <ProjectsWithPurpose onOpenGallery={openGalleryModal} /> : null}
      {visibility.clients ? <ClientNetwork /> : null}
      {visibility.programmes ? <Programmes
        activeCategory={programmeCategory}
        onCategoryChange={setProgrammeCategory}
        searchQuery={programmeSearch}
        onSearchChange={setProgrammeSearch}
        onSelectProgramme={openProgrammeModal}
      /> : null}
      {visibility.watch ? <WhereToWatch /> : null}

      {selectedProgramme ? (
        <ProgrammeModal
          key={`${selectedProgramme.id}-${initialVideoMode}`}
          programme={selectedProgramme}
          initialVideoMode={initialVideoMode}
          isClosing={isModalClosing}
          onClose={requestCloseModal}
        />
      ) : null}

      {activeGallery ? (
        <PhotoGalleryModal
          key={`${activeGallery.id}-${activeGallery.initialIndex}`}
          gallery={activeGallery}
          isClosing={isGalleryClosing}
          onClose={requestCloseGallery}
        />
      ) : null}
    </main>
  );
}

/* ---------------------------------- Hero --------------------------------- */

function Hero() {
  const { hero, audience } = useInfoContent();
  const brand = hero;
  const { enabled: motionEnabled, toggle: toggleMotion } = useInfoMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (!motionEnabled) {
      stageRef.current?.style.setProperty("--mx", "0");
      stageRef.current?.style.setProperty("--my", "0");
    }
    return () => window.cancelAnimationFrame(rafRef.current);
  }, [motionEnabled]);

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!motionEnabled) return;
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
    const ny = ((event.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;

    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = window.requestAnimationFrame(() => {
      stage.style.setProperty("--mx", nx.toFixed(3));
      stage.style.setProperty("--my", ny.toFixed(3));
    });
  }

  function handlePointerLeave() {
    const stage = stageRef.current;
    if (!stage) return;
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    stage.style.setProperty("--mx", "0");
    stage.style.setProperty("--my", "0");
  }

  return (
    <section id="about-intro" className={styles.hero} aria-labelledby="about-title">
      <div className={styles.heroGlowYellow} aria-hidden="true" />

      <div className={styles.heroGrid}>
        <div className={styles.heroText}>
          <h1 id="about-title" className={styles.heroTitle}>
            {hero.title}{" "}
            <span className={styles.highlight}>{hero.highlightedTitle}</span>
          </h1>
          <p className={styles.heroSub}>{brand.positioning}</p>

          <div className={`${styles.actions} ${styles.heroActions}`}>
            <a className={styles.button} href={safeHref(hero.primaryHref, "#programmes")}>
              {hero.primaryLabel}
            </a>
            <a className={styles.ghostButton} href={safeHref(hero.secondaryHref, "#who-we-are")}>
              {hero.secondaryLabel}
            </a>
            <a className={styles.ghostButton} href={safeHref(hero.watchHref, "#where-to-watch")}>
              {hero.watchLabel}
            </a>
            <button
              type="button"
              className={`${styles.ghostButton} ${styles.motionToggleButton}`}
              onClick={toggleMotion}
              aria-pressed={motionEnabled}
            >
              {motionEnabled ? "Pause animations" : "Play animations"}
            </button>
          </div>
        </div>

        <div
          ref={stageRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className={styles.heroArt}
        >
          <span className={styles.heroBacking} aria-hidden="true" />
          <span className={styles.heroBackingSecondary} aria-hidden="true" />

          <div className={styles.heroImage}>
            <Image
              src={sitePath(hero.image)}
              alt={hero.imageAlt}
              fill
              priority
              sizes="(min-width: 1024px) 48vw, 94vw"
              className={styles.heroPicture}
            />
            <div className={styles.heroImageOverlay} aria-hidden="true" />
          </div>

          <div className={`${styles.floatingBadge} ${styles.floatingTopLeft}`}>
            <span className={styles.floatingDot} aria-hidden="true" />
            <div>
              <p className={styles.floatingLabel}>{hero.broadcastLabel}</p>
              <p className={styles.floatingValue}>{hero.broadcastValue}</p>
            </div>
          </div>

          <div className={`${styles.floatingBadge} ${styles.floatingBottomLeft}`}>
            <span className={styles.floatingEmoji} aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </span>
            <div>
              <p className={styles.floatingLabel}>{hero.audienceLabel}</p>
              <p className={styles.floatingValue}>{audience.slices.map(slice => `${slice.numericPercent}% ${slice.name}`).join(" · ")}</p>
            </div>
          </div>

          <div className={`${styles.floatingBadge} ${styles.floatingBottomRight}`}>
            <span className={styles.floatingEmoji} aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
                <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
                <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
                <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
                <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.75 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9Z" />
              </svg>
            </span>
            <div>
              <p className={styles.floatingLabel}>{hero.participationLabel}</p>
              <p className={styles.floatingValue}>{hero.participationValue}</p>
            </div>
          </div>
        </div>
      </div>

    </section>
  );
}

/* ---------------------------- Quick Jump Nav ----------------------------- */

function QuickJumpBar() {
  const { visibility } = useInfoContent();
  const { enabled, toggle } = useInfoMotion();
  const barRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = barRef.current;
    const page = bar?.closest("main");
    if (!bar || !page) return;
    const updateHeight = () => page.style.setProperty("--info-section-bar-height", `${bar.getBoundingClientRect().height}px`);
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      page.style.removeProperty("--info-section-bar-height");
    };
  }, []);
  return (
    <nav ref={barRef} className={styles.quickJumpWrap} aria-label="Info page sections">
      <div className={styles.quickJumpInner}>
        <button type="button" className={styles.quickJumpLink} onClick={toggle} aria-pressed={enabled} aria-label={enabled ? "Pause Info page animations" : "Play Info page animations"}>
          Animations {enabled ? "on" : "off"}
        </button>
        <span className={styles.quickJumpTag}>On this page:</span>
        <ul className={styles.quickJumpList}>
          {quickNavItems.filter(item => visibility[infoSectionForAnchor[item.href]]).map((item) => (
            <li key={item.href}>
              <a className={styles.quickJumpLink} href={safeHref(item.href)}>
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}

/* -------- Section 2: WHO WE ARE — Interactive Noise to A+ Logo Canvas ----- */

const WHO_WE_ARE_LOGO_SRC = "/images/about_us/profile/aplus-tv-full-logo.webp";

type NoiseLogoParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  r: number;
  g: number;
  b: number;
  paletteIndex: number;
  size: number;
  delay: number;
  blastDelay: number;
  phase: number;
  energy: number;
  isAmbient: boolean;
  driftVx: number;
  driftVy: number;
};

type ShockwaveRing = {
  x: number;
  y: number;
  born: number;
  duration: number;
  maxScale: number;
  rgb: readonly [number, number, number];
  lineWidth: number;
};

type BlastSpark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  length: number;
  rgb: readonly [number, number, number];
};

const STATIC_NOISE_DARK: ReadonlyArray<readonly [number, number, number]> = [
  [255, 255, 255],
  [208, 232, 255],
  [19, 168, 223],
  [255, 210, 63],
  [241, 90, 36],
  [179, 184, 243],
];

const STATIC_NOISE_LIGHT: ReadonlyArray<readonly [number, number, number]> = [
  [9, 165, 222],
  [15, 98, 214],
  [241, 90, 36],
  [234, 168, 0],
  [118, 92, 224],
  [100, 116, 139],
];

function WhoWeAre() {
  const { whoWeAre, hero, audience } = useInfoContent();
  const { enabled: motionEnabled, ready: motionReady } = useInfoMotion();
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasTriggeredRef = useRef(false);

  useEffect(() => {
    if (!motionReady) return;
    if (typeof window === "undefined") return;

    const el = sectionRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;
    hasTriggeredRef.current = false;

    const readIsDark = () =>
      typeof document !== "undefined" &&
      document.documentElement.getAttribute("data-theme") === "dark" &&
      document.documentElement.getAttribute("data-admin-route") !== "true";

    let isDark = readIsDark();
    let animRaf = 0;
    let isSectionVisible = false;
    let sectionRatio = 0;
    let visibilityOpacity = 0;
    let animStartTime = 0;
    let sectionH = 0;
    let bleedY = 0;
    let canvasW = 0;
    let canvasH = 0;
    let logoImage: HTMLImageElement | null = null;
    let particles: NoiseLogoParticle[] = [];
    let activeShockwaves: ShockwaveRing[] = [];
    let blastSparks: BlastSpark[] = [];

    const blast = {
      active: false,
      born: 0,
      x: 0,
      y: 0,
    };

    const pointer = {
      active: false,
      x: -9999,
      y: -9999,
      vx: 0,
      vy: 0,
      lastX: -9999,
      lastY: -9999,
    };

    const drag = {
      active: false,
      pointerId: -1,
      grabX: 0,
      grabY: 0,
      stretchStartTime: 0,
      maxStretch: 320,
      stretchX: 0,
      stretchY: 0,
      stretchDist: 0,
      tension: 0,
      movedEnough: false,
      snappedUntil: 0,
      bounceUntil: 0,
      autoReleased: false,
    };

    const setStretchingAttr = (stretching: boolean) => {
      if (stretching) {
        el.setAttribute("data-stretching", "true");
      } else {
        el.removeAttribute("data-stretching");
      }
    };

    const triggerSupernovaBlast = (now: number) => {
      const pid = drag.pointerId;
      const blastX = (pointer.x + canvasW * 0.5) * 0.5;
      const blastY = (pointer.y + canvasH * 0.5) * 0.5;

      drag.active = false;
      drag.pointerId = -1;
      drag.stretchStartTime = 0;
      drag.stretchX = 0;
      drag.stretchY = 0;
      drag.stretchDist = 0;
      drag.tension = 0;
      drag.movedEnough = false;
      drag.autoReleased = true;
      drag.snappedUntil = now + 2200;
      drag.bounceUntil = now + 2850;
      setStretchingAttr(false);

      if (pid >= 0 && typeof el.releasePointerCapture === "function") {
        try {
          el.releasePointerCapture(pid);
        } catch {
          // Pointer already released
        }
      }

      blast.active = true;
      blast.born = now;
      blast.x = blastX;
      blast.y = blastY;

      // Triple staggered brand-colored shockwave rings
      activeShockwaves.push(
        { x: blastX, y: blastY, born: now, duration: 760, maxScale: 0.72, rgb: [19, 168, 223], lineWidth: 2.8 },
        { x: blastX, y: blastY, born: now + 75, duration: 840, maxScale: 0.86, rgb: [255, 200, 35], lineWidth: 2.2 },
        { x: blastX, y: blastY, born: now + 150, duration: 920, maxScale: 0.98, rgb: [241, 90, 36], lineWidth: 1.8 },
      );
      if (activeShockwaves.length > 8) {
        activeShockwaves = activeShockwaves.slice(-8);
      }

      // Luminous radial firework spark streaks
      const sparkPalette = isDark ? STATIC_NOISE_DARK : STATIC_NOISE_LIGHT;
      for (let s = 0; s < 42; s++) {
        const angle = (s / 42) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const speed = 10 + Math.random() * 18;
        blastSparks.push({
          x: blastX + Math.cos(angle) * (6 + Math.random() * 24),
          y: blastY + Math.sin(angle) * (6 + Math.random() * 24),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          born: now,
          life: 480 + Math.random() * 340,
          length: 14 + Math.random() * 24,
          rgb: sparkPalette[s % sparkPalette.length],
        });
      }

      // Explosively scatter every logo particle outward with spiral energy before magnetic re-assembly
      const cx = canvasW * 0.5;
      const cy = canvasH * 0.5;
      const maxDist = Math.hypot(cx, cy) || 1;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const dx = p.x - blastX;
        const dy = p.y - blastY;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = dx / dist;
        const ny = dy / dist;

        if (p.isAmbient) {
          const push = 9 + Math.random() * 14;
          p.vx += nx * push;
          p.vy += ny * push;
          continue;
        }

        const blastSpeed = 16 + Math.random() * 26;
        const swirl = (Math.random() - 0.5) * 10;
        p.vx = nx * blastSpeed - ny * swirl + (Math.random() - 0.5) * 8;
        p.vy = ny * blastSpeed + nx * swirl + (Math.random() - 0.5) * 8;
        p.energy = 1;
        const radial = Math.hypot(p.tx - cx, p.ty - cy) / maxDist;
        p.blastDelay = 0.56 + radial * 0.36 + Math.random() * 0.26;
      }
    };

    const releaseStretch = (autoSnapped: boolean) => {
      if (!drag.active) return;
      const sx = drag.stretchX;
      const sy = drag.stretchY;
      const dist = drag.stretchDist;
      const tension = drag.tension;
      const grabX = drag.grabX;
      const grabY = drag.grabY;
      const pid = drag.pointerId;
      const wasDrag = drag.movedEnough || autoSnapped;

      drag.active = false;
      drag.pointerId = -1;
      drag.stretchStartTime = 0;
      drag.stretchX = 0;
      drag.stretchY = 0;
      drag.stretchDist = 0;
      drag.tension = 0;
      drag.movedEnough = false;
      drag.autoReleased = autoSnapped;
      setStretchingAttr(false);

      if (pid >= 0 && typeof el.releasePointerCapture === "function") {
        try {
          el.releasePointerCapture(pid);
        } catch {
          // Pointer already released
        }
      }

      if (!wasDrag) {
        // Quick tap / click without stretching -> playful radial burst
        const burstRadius = Math.max(150, Math.min(320, Math.min(canvasW, canvasH) * 0.42));
        const burstRadiusSq = burstRadius * burstRadius;
        activeShockwaves.push({
          x: grabX,
          y: grabY,
          born: performance.now(),
          duration: 620,
          maxScale: 0.36,
          rgb: isDark ? [125, 211, 252] : [14, 165, 233],
          lineWidth: 1.6,
        });
        if (activeShockwaves.length > 6) activeShockwaves.shift();

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const dx = p.x - grabX;
          const dy = p.y - grabY;
          const distSq = dx * dx + dy * dy;
          if (distSq < burstRadiusSq && distSq > 0.01) {
            const d = Math.sqrt(distSq);
            const falloff = 1 - d / burstRadius;
            const kick = falloff * (16 + Math.random() * 14);
            p.vx += (dx / d) * kick + (Math.random() - 0.5) * 6;
            p.vy += (dy / d) * kick + (Math.random() - 0.5) * 6;
            p.energy = Math.min(1, p.energy + falloff * 1.15);
          }
        }
        return;
      }

      // Elastic slingshot snap-back with lively jelly bounce!
      const now = performance.now();
      drag.bounceUntil = now + (autoSnapped ? 1550 : 950 + tension * 450);
      if (autoSnapped) {
        drag.snappedUntil = now + 380;
        activeShockwaves.push({
          x: pointer.x,
          y: pointer.y,
          born: now,
          duration: 640,
          maxScale: 0.42,
          rgb: isDark ? [125, 211, 252] : [14, 165, 233],
          lineWidth: 2,
        });
        if (activeShockwaves.length > 6) activeShockwaves.shift();
      }

      const grabRadius = Math.max(200, Math.min(canvasW, sectionH || canvasH) * 0.54);
      const invDist = dist > 0.01 ? 1 / dist : 0;
      const pullDirX = sx * invDist;
      const pullDirY = sy * invDist;
      const recoilStrength = (autoSnapped ? 0.34 : 0.22) * (0.55 + tension * 0.65);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.isAmbient) continue;
        const distFromGrab = Math.hypot(p.tx - grabX, p.ty - grabY);
        const influence = 0.3 + 0.7 * Math.exp(-(distFromGrab * distFromGrab) / (2 * grabRadius * grabRadius));
        const jitter = autoSnapped ? 5.5 : 2.5;
        p.vx += (-sx * recoilStrength - pullDirX * (autoSnapped ? 8.5 : 3.2)) * influence + (Math.random() - 0.5) * jitter;
        p.vy += (-sy * recoilStrength - pullDirY * (autoSnapped ? 8.5 : 3.2)) * influence + (Math.random() - 0.5) * jitter;
        p.energy = Math.min(1, p.energy + (autoSnapped ? 0.92 : tension * 0.55) * influence);
      }
    };

    const spawnOrganicPoint = () => {
      const cx = canvasW * 0.5;
      const cy = canvasH * 0.5;
      const visibleH = sectionH || canvasH;
      const angle = Math.random() * Math.PI * 2;
      // Soft radial bell falloff with organic angular wobble (eliminates any rectangular box edge)
      const r = Math.pow(Math.random(), 0.72);
      const wobble = 0.82 + 0.34 * Math.sin(angle * 3 + r * 4.2);
      const rx = canvasW * 0.45;
      const ry = visibleH * 0.62;
      const x = cx + Math.cos(angle) * rx * r * wobble + (Math.random() - 0.5) * 44;
      const y = cy + Math.sin(angle) * ry * r * wobble + (Math.random() - 0.5) * 44;
      return {
        x: Math.max(8, Math.min(canvasW - 8, x)),
        y: Math.max(8, Math.min(canvasH - 8, y)),
      };
    };

    const scatterParticlesToNoise = () => {
      if (canvasW <= 0 || canvasH <= 0) return;
      const cx = canvasW * 0.5;
      const cy = canvasH * 0.5;
      const maxDist = Math.hypot(cx, (sectionH || canvasH) * 0.5) || 1;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const pt = spawnOrganicPoint();
        p.x = pt.x;
        p.y = pt.y;
        p.vx = (Math.random() - 0.5) * 10;
        p.vy = (Math.random() - 0.5) * 10;
        p.energy = 1;
        if (!p.isAmbient) {
          const radial = Math.hypot(p.tx - cx, p.ty - cy) / maxDist;
          p.delay = 0.22 + radial * 0.38 + Math.random() * 0.32;
        }
      }
    };

    const buildParticlesFromLogo = (settled: boolean) => {
      if (canvasW <= 0 || canvasH <= 0) return;
      const next: NoiseLogoParticle[] = [];
      const visibleH = sectionH || canvasH;
      const cx = canvasW * 0.5;
      const cy = canvasH * 0.5;
      const maxDist = Math.hypot(cx, visibleH * 0.5) || 1;

      if (logoImage && logoImage.naturalWidth > 0 && logoImage.naturalHeight > 0 && typeof document !== "undefined") {
        const imgAspect = logoImage.naturalWidth / logoImage.naturalHeight;
        const maxLogoW = canvasW >= 1024 ? Math.min(canvasW * 0.72, 860) : Math.min(canvasW * 0.88, 580);
        const maxLogoH = visibleH * 0.62;
        let logoW = maxLogoW;
        let logoH = logoW / imgAspect;
        if (logoH > maxLogoH) {
          logoH = maxLogoH;
          logoW = logoH * imgAspect;
        }

        const offscreen = document.createElement("canvas");
        const sampleW = Math.max(80, Math.round(logoW));
        const sampleH = Math.max(40, Math.round(logoH));
        offscreen.width = sampleW;
        offscreen.height = sampleH;
        const offCtx = offscreen.getContext("2d", { willReadFrequently: true });

        if (offCtx) {
          offCtx.clearRect(0, 0, sampleW, sampleH);
          offCtx.drawImage(logoImage, 0, 0, sampleW, sampleH);
          let imageData: ImageData | null = null;
          try {
            imageData = offCtx.getImageData(0, 0, sampleW, sampleH);
          } catch {
            imageData = null;
          }

          if (imageData) {
            const { data } = imageData;
            const targetCount = canvasW >= 1024 ? 2800 : canvasW >= 640 ? 2000 : 1450;
            const estimatedOpaque = sampleW * sampleH * 0.36;
            const step = Math.max(3, Math.min(7, Math.round(Math.sqrt(estimatedOpaque / targetCount))));
            const offsetX = (canvasW - sampleW) * 0.5;
            const offsetY = (canvasH - sampleH) * 0.5;
            const baseRadius = Math.max(1.5, Math.min(2.85, step * 0.44));

            for (let y = 0; y < sampleH; y += step) {
              for (let x = 0; x < sampleW; x += step) {
                const idx = (y * sampleW + x) * 4;
                const alpha = data[idx + 3];
                if (alpha < 90) continue;

                const tx = offsetX + x + (Math.random() - 0.5) * 0.85;
                const ty = offsetY + y + (Math.random() - 0.5) * 0.85;
                const radial = Math.hypot(tx - cx, ty - cy) / maxDist;
                const pt = settled ? { x: tx, y: ty } : spawnOrganicPoint();

                next.push({
                  x: pt.x,
                  y: pt.y,
                  vx: settled ? 0 : (Math.random() - 0.5) * 10,
                  vy: settled ? 0 : (Math.random() - 0.5) * 10,
                  tx,
                  ty,
                  r: data[idx],
                  g: data[idx + 1],
                  b: data[idx + 2],
                  paletteIndex: (x + y) % STATIC_NOISE_DARK.length,
                  size: baseRadius * (0.86 + Math.random() * 0.3),
                  delay: 0.22 + radial * 0.38 + Math.random() * 0.32,
                  blastDelay: 0,
                  phase: Math.random() * Math.PI * 2,
                  energy: settled ? 0 : 1,
                  isAmbient: false,
                  driftVx: 0,
                  driftVy: 0,
                });
              }
            }
          }
        }
      }

      // Ambient dust is now handled seamlessly site-wide by AmbientCursorBackground;
      // keep a tiny set only as a fallback when offscreen logo sampling is unavailable (e.g., SSR/tests).
      if (next.length === 0) {
        const fallbackCount = settled ? 24 : 36;
        for (let i = 0; i < fallbackCount; i++) {
          const ax = Math.random() * canvasW;
          const ay = Math.random() * canvasH;
          next.push({
            x: ax,
            y: ay,
            vx: 0,
            vy: 0,
            tx: ax,
            ty: ay,
            r: 0,
            g: 0,
            b: 0,
            paletteIndex: i % STATIC_NOISE_DARK.length,
            size: 0.95 + Math.random() * 1.4,
            delay: 0,
            blastDelay: 0,
            phase: Math.random() * Math.PI * 2,
            energy: 0.5,
            isAmbient: true,
            driftVx: (Math.random() - 0.5) * 0.38,
            driftVy: (Math.random() - 0.5) * 0.38,
          });
        }
      }

      particles = next;
    };

    const drawStaticSettledFrame = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx || canvasW <= 0 || canvasH <= 0) return;
      const dpr = canvas.width / canvasW;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvasW, canvasH);

      const palette = isDark ? STATIC_NOISE_DARK : STATIC_NOISE_LIGHT;
      const aura = ctx.createRadialGradient(
        canvasW * 0.5,
        canvasH * 0.5,
        10,
        canvasW * 0.5,
        canvasH * 0.5,
        Math.min(canvasW, sectionH || canvasH) * 0.48,
      );
      aura.addColorStop(0, isDark ? "rgba(19, 168, 223, 0.12)" : "rgba(19, 168, 223, 0.08)");
      aura.addColorStop(0.55, isDark ? "rgba(241, 90, 36, 0.04)" : "rgba(255, 210, 63, 0.05)");
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, canvasW, canvasH);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.isAmbient) {
          const col = palette[p.paletteIndex];
          ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${isDark ? 0.24 : 0.32})`;
        } else {
          const lr = isDark ? Math.min(255, Math.round(p.r * 1.05 + 5)) : p.r;
          const lg = isDark ? Math.min(255, Math.round(p.g * 1.05 + 5)) : p.g;
          const lb = isDark ? Math.min(255, Math.round(p.b * 1.05 + 5)) : p.b;
          ctx.fillStyle = `rgba(${lr},${lg},${lb},0.96)`;
        }
        ctx.beginPath();
        ctx.arc(p.tx, p.ty, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const syncCanvasSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = el.getBoundingClientRect();
      const nextW = Math.max(1, Math.round(rect.width));
      const nextSectionH = Math.max(1, Math.round(rect.height));
      const nextBleedY = Math.round(nextSectionH * 0.22);
      const nextH = nextSectionH + nextBleedY * 2;
      if (nextW !== canvasW || nextH !== canvasH) {
        sectionH = nextSectionH;
        bleedY = nextBleedY;
        canvasW = nextW;
        canvasH = nextH;
        canvas.width = Math.round(nextW * dpr);
        canvas.height = Math.round(nextH * dpr);
        buildParticlesFromLogo(!motionEnabled || hasTriggeredRef.current);
        if (!motionEnabled) {
          drawStaticSettledFrame();
        }
      }
    };

    const startNoiseAssembly = () => {
      if (hasTriggeredRef.current) return;
      hasTriggeredRef.current = true;
      animStartTime = performance.now();
      if (isSectionVisible && !animRaf) {
        lastTime = performance.now();
        animRaf = window.requestAnimationFrame(renderFrame);
      }
    };

    const handleThemeChange = () => {
      isDark = readIsDark();
      if (!motionEnabled) {
        drawStaticSettledFrame();
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === "aplus-theme" || event.key === "aplus-watch-theme") {
        handleThemeChange();
      }
    };

    const updatePointerFromEvent = (event: globalThis.PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const nextX = event.clientX - rect.left;
      const nextY = event.clientY - rect.top + bleedY;
      if (pointer.active) {
        pointer.vx = Math.max(-36, Math.min(36, nextX - pointer.lastX));
        pointer.vy = Math.max(-36, Math.min(36, nextY - pointer.lastY));
      } else {
        pointer.vx = 0;
        pointer.vy = 0;
      }
      pointer.active = true;
      pointer.x = nextX;
      pointer.y = nextY;
      pointer.lastX = nextX;
      pointer.lastY = nextY;
    };

    const handlePointerMove = (event: globalThis.PointerEvent) => {
      updatePointerFromEvent(event);
      if (drag.active && (drag.pointerId < 0 || event.pointerId === drag.pointerId)) {
        drag.stretchX = pointer.x - drag.grabX;
        drag.stretchY = pointer.y - drag.grabY;
        drag.stretchDist = Math.hypot(drag.stretchX, drag.stretchY);
        if (drag.stretchDist >= 10) {
          if (!drag.movedEnough) {
            drag.stretchStartTime = performance.now();
          }
          drag.movedEnough = true;
        }
        drag.tension = Math.min(1, drag.stretchDist / Math.max(1, drag.maxStretch));

        // Automatically release and bounce back once the random stretch limit is reached
        if (drag.stretchDist >= drag.maxStretch) {
          releaseStretch(true);
        }
      }
    };

    const handlePointerDown = (event: globalThis.PointerEvent) => {
      if (event.button !== undefined && event.button !== 0) return;
      const target = event.target as { closest?: (selector: string) => unknown } | null;
      if (target && typeof target.closest === "function" && target.closest("button, a")) return;
      if (blast.active && performance.now() - blast.born < 1800) return;
      updatePointerFromEvent(event);

      // Generous random stretch limit rolled fresh on every grab (scaled naturally to viewport)
      const minDim = Math.min(canvasW || 800, sectionH || canvasH || 600);
      const baseLimit = Math.max(175, Math.min(340, minDim * 0.44));
      const randomLimit = Math.round(baseLimit * (0.82 + Math.random() * 0.68));

      drag.active = true;
      drag.pointerId = event.pointerId ?? -1;
      drag.grabX = pointer.x;
      drag.grabY = pointer.y;
      drag.stretchStartTime = 0;
      drag.maxStretch = randomLimit;
      drag.stretchX = 0;
      drag.stretchY = 0;
      drag.stretchDist = 0;
      drag.tension = 0;
      drag.movedEnough = false;
      drag.autoReleased = false;
      setStretchingAttr(true);

      if (drag.pointerId >= 0 && typeof el.setPointerCapture === "function") {
        try {
          el.setPointerCapture(drag.pointerId);
        } catch {
          // Ignore capture errors on synthetic events
        }
      }
    };

    const handlePointerUp = (event: globalThis.PointerEvent) => {
      if (!drag.active) return;
      if (drag.pointerId >= 0 && event.pointerId !== drag.pointerId) return;
      updatePointerFromEvent(event);
      releaseStretch(false);
    };

    const handlePointerLeave = () => {
      if (drag.active) {
        releaseStretch(false);
      }
      pointer.active = false;
      pointer.vx = 0;
      pointer.vy = 0;
    };

    syncCanvasSize();
    window.addEventListener("resize", syncCanvasSize, { passive: true });
    window.addEventListener("aplus-theme-changed", handleThemeChange);
    window.addEventListener("aplus-watch-theme-changed", handleThemeChange);
    window.addEventListener("storage", handleStorage);

    // Load exact A+ Plus TV logo image for pixel-accurate particle targets
    let imageCancelled = false;
    if (typeof window.Image === "function") {
      const img = new window.Image();
      img.decoding = "async";
      img.onload = () => {
        if (imageCancelled) return;
        logoImage = img;
        buildParticlesFromLogo(!motionEnabled);
        if (!motionEnabled) {
          drawStaticSettledFrame();
        } else if (hasTriggeredRef.current) {
          animStartTime = performance.now();
        }
      };
      img.src = sitePath(WHO_WE_ARE_LOGO_SRC);
    }

    let lastTime = performance.now();

    const renderFrame = (now: number) => {
      if (!isSectionVisible) {
        animRaf = 0;
        return;
      }

      const dt = Math.min(48, Math.max(8, now - lastTime));
      lastTime = now;
      const dtNorm = dt / 16.667;
      const t = now * 0.001;
      const elapsed = hasTriggeredRef.current ? (now - animStartTime) * 0.001 : 0;

      const ctx = canvas.getContext("2d");
      if (ctx && canvasW > 0 && canvasH > 0) {
        const dpr = canvas.width / canvasW;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, canvasW, canvasH);

        const palette = isDark ? STATIC_NOISE_DARK : STATIC_NOISE_LIGHT;
        const visibleH = sectionH || canvasH;
        const minDim = Math.min(canvasW, visibleH);
        const cursorRadius = Math.max(85, Math.min(148, minDim * 0.2));
        const cursorRadiusSq = cursorRadius * cursorRadius;
        const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
        const targetVisibility = hasTriggeredRef.current
          ? 1
          : Math.min(1, Math.max(0.16, sectionRatio / 0.14));
        visibilityOpacity += (targetVisibility - visibilityOpacity) * Math.min(1, 0.1 * dtNorm);

        // Soft brand backdrop glow adapted for both white (light) and midnight (dark)
        const logoGlowStrength =
          (hasTriggeredRef.current
            ? Math.max(0, Math.min(1, (elapsed - 0.5) / 1.35))
            : 0.08) * visibilityOpacity;
        if (logoGlowStrength > 0.01) {
          const glow = ctx.createRadialGradient(
            canvasW * 0.5,
            canvasH * 0.5,
            10,
            canvasW * 0.5,
            canvasH * 0.5,
            minDim * 0.52,
          );
          if (isDark) {
            glow.addColorStop(0, `rgba(19, 168, 223, ${(0.12 * logoGlowStrength).toFixed(4)})`);
            glow.addColorStop(0.5, `rgba(241, 90, 36, ${(0.045 * logoGlowStrength).toFixed(4)})`);
          } else {
            glow.addColorStop(0, `rgba(19, 168, 223, ${(0.08 * logoGlowStrength).toFixed(4)})`);
            glow.addColorStop(0.55, `rgba(255, 210, 63, ${(0.055 * logoGlowStrength).toFixed(4)})`);
          }
          glow.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = glow;
          ctx.fillRect(0, 0, canvasW, canvasH);
        }

        // Subtle cursor aura light
        if (pointer.active) {
          const cGlow = ctx.createRadialGradient(
            pointer.x,
            pointer.y,
            0,
            pointer.x,
            pointer.y,
            cursorRadius * 1.15,
          );
          cGlow.addColorStop(0, isDark ? "rgba(125, 211, 252, 0.11)" : "rgba(14, 165, 233, 0.09)");
          cGlow.addColorStop(0.55, isDark ? "rgba(255, 210, 63, 0.035)" : "rgba(241, 90, 36, 0.035)");
          cGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = cGlow;
          ctx.fillRect(
            pointer.x - cursorRadius * 1.15,
            pointer.y - cursorRadius * 1.15,
            cursorRadius * 2.3,
            cursorRadius * 2.3,
          );
        }

        // Brief analog TV-static glitch streaks during the chaotic noise opening phase
        if (hasTriggeredRef.current && elapsed < 1.15) {
          const noiseFade = Math.max(0, 1 - elapsed / 1.15);
          const streakCount = Math.ceil(6 * noiseFade);
          for (let s = 0; s < streakCount; s++) {
            const sy = bleedY + (0.18 + Math.random() * 0.64) * visibleH;
            const sw = (0.14 + Math.random() * 0.45) * canvasW;
            const sx = Math.random() * (canvasW - sw);
            const col = palette[Math.floor(Math.random() * palette.length)];
            const streakAlpha = (isDark ? 0.18 : 0.22) * noiseFade * visibilityOpacity;
            ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${streakAlpha.toFixed(3)})`;
            ctx.fillRect(sx, sy, sw, 1 + Math.random() * 1.8);
          }
        }

        // Check 4-second overcharge hold while actively stretching -> dramatic supernova blast!
        let overcharge = 0;
        if (drag.active && drag.movedEnough && drag.stretchStartTime > 0) {
          const heldMs = now - drag.stretchStartTime;
          if (heldMs >= 4000) {
            triggerSupernovaBlast(now);
          } else {
            overcharge = Math.max(0, Math.min(1, (heldMs - 1000) / 3000));
          }
        }

        const blastElapsed = blast.active ? (now - blast.born) * 0.001 : -1;
        if (blast.active && blastElapsed > 2.95) {
          blast.active = false;
        }

        // Brief radial supernova flash bloom right at blast moment
        if (blast.active && blastElapsed >= 0 && blastElapsed < 0.45) {
          const flashFade = Math.pow(1 - blastElapsed / 0.45, 2);
          const flashR = minDim * (0.28 + blastElapsed * 1.1);
          const flash = ctx.createRadialGradient(blast.x, blast.y, 0, blast.x, blast.y, flashR);
          if (isDark) {
            flash.addColorStop(0, `rgba(255, 255, 255, ${(0.55 * flashFade).toFixed(3)})`);
            flash.addColorStop(0.32, `rgba(255, 210, 63, ${(0.34 * flashFade).toFixed(3)})`);
            flash.addColorStop(0.68, `rgba(19, 168, 223, ${(0.18 * flashFade).toFixed(3)})`);
          } else {
            flash.addColorStop(0, `rgba(255, 210, 63, ${(0.42 * flashFade).toFixed(3)})`);
            flash.addColorStop(0.4, `rgba(241, 90, 36, ${(0.22 * flashFade).toFixed(3)})`);
            flash.addColorStop(0.75, `rgba(19, 168, 223, ${(0.14 * flashFade).toFixed(3)})`);
          }
          flash.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = flash;
          ctx.beginPath();
          ctx.arc(blast.x, blast.y, flashR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Expanding click, snap, and triple supernova shockwave rings
        if (activeShockwaves.length > 0) {
          activeShockwaves = activeShockwaves.filter((wave) => now - wave.born < wave.duration);
          for (let w = 0; w < activeShockwaves.length; w++) {
            const wave = activeShockwaves[w];
            const age = now - wave.born;
            if (age < 0) continue;
            const prog = age / wave.duration;
            const easedProg = 1 - Math.pow(1 - prog, 2.2);
            const r = 18 + easedProg * minDim * wave.maxScale;
            const alpha = (1 - prog) * (isDark ? 0.44 : 0.48);
            ctx.strokeStyle = `rgba(${wave.rgb[0]},${wave.rgb[1]},${wave.rgb[2]},${alpha.toFixed(3)})`;
            ctx.lineWidth = Math.max(0.8, wave.lineWidth * (1 - prog * 0.55));
            ctx.beginPath();
            ctx.arc(wave.x, wave.y, r, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // Firework motion-trail spark streaks flying outward during blast
        if (blastSparks.length > 0) {
          blastSparks = blastSparks.filter((spark) => now - spark.born < spark.life);
          const sparkDrag = Math.pow(0.93, dtNorm);
          for (let s = 0; s < blastSparks.length; s++) {
            const sp = blastSparks[s];
            const prog = (now - sp.born) / sp.life;
            sp.x += sp.vx * dtNorm;
            sp.y += sp.vy * dtNorm;
            sp.vx *= sparkDrag;
            sp.vy *= sparkDrag;
            const speed = Math.hypot(sp.vx, sp.vy) || 1;
            const tailLen = sp.length * (1 - prog * 0.65);
            const tx = sp.x - (sp.vx / speed) * tailLen;
            const ty = sp.y - (sp.vy / speed) * tailLen;
            ctx.strokeStyle = `rgba(${sp.rgb[0]},${sp.rgb[1]},${sp.rgb[2]},${((1 - prog) * 0.85).toFixed(3)})`;
            ctx.lineWidth = Math.max(1, 2.4 * (1 - prog));
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(sp.x, sp.y);
            ctx.stroke();
          }
        }

        // Elastic tension halo + escalating 4-second charge ring while stretching
        if (drag.active && drag.stretchDist > 10) {
          const energyLevel = Math.max(drag.tension, overcharge);
          const haloR = 64 + energyLevel * 68;
          const tGlow = ctx.createRadialGradient(pointer.x, pointer.y, 4, pointer.x, pointer.y, haloR);
          const haloAlpha = (0.08 + energyLevel * 0.18).toFixed(3);
          const hotColor =
            overcharge > 0.65 || drag.tension > 0.78
              ? `rgba(241, 90, 36, ${haloAlpha})`
              : overcharge > 0.28
                ? `rgba(255, 200, 35, ${haloAlpha})`
                : `rgba(19, 168, 223, ${haloAlpha})`;
          tGlow.addColorStop(0, hotColor);
          tGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = tGlow;
          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, haloR, 0, Math.PI * 2);
          ctx.fill();

          if (overcharge > 0.02) {
            const pulse = 1 + Math.sin(t * (10 + overcharge * 18)) * 0.06 * overcharge;
            const ringR = (22 + overcharge * 14) * pulse;
            const ringRgb =
              overcharge > 0.68 ? "241, 90, 36" : overcharge > 0.34 ? "245, 184, 0" : "19, 168, 223";
            ctx.strokeStyle = `rgba(${ringRgb}, ${(0.28 + overcharge * 0.52).toFixed(3)})`;
            ctx.lineWidth = 2.2 + overcharge * 1.4;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.arc(
              pointer.x,
              pointer.y,
              ringR,
              -Math.PI * 0.5,
              -Math.PI * 0.5 + Math.PI * 2 * overcharge,
            );
            ctx.stroke();
          }
        }

        const isBouncing = now < drag.bounceUntil;
        const bounceRatio = isBouncing ? Math.max(0, (drag.bounceUntil - now) / 1400) : 0;
        const damping = Math.pow(isBouncing ? 0.895 : 0.84, dtNorm);
        const grabRadius = Math.max(200, minDim * 0.54);
        const grabRadiusTwoSq = 2 * grabRadius * grabRadius;
        const pullLen = drag.stretchDist;
        const pullUx = pullLen > 0.01 ? drag.stretchX / pullLen : 0;
        const pullUy = pullLen > 0.01 ? drag.stretchY / pullLen : 0;
        // Rubbery ease-out displacement curve with longer playful stretch
        const rubberGain = drag.active ? 0.96 - drag.tension * 0.14 : 0;
        const tensionTremor = drag.active && drag.tension > 0.64 ? (drag.tension - 0.64) * 11 : 0;
        const chargeTremor = drag.active && overcharge > 0.1 ? overcharge * overcharge * 11.5 : 0;
        const highTensionTremor = tensionTremor + chargeTremor;

        // Update and draw all noise + logo particles
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const noiseRgb = palette[p.paletteIndex];

          if (p.isAmbient) {
            p.x += (p.driftVx + p.vx + Math.sin(t * 0.9 + p.phase) * 0.25) * dtNorm;
            p.y += (p.driftVy + p.vy + Math.cos(t * 0.8 + p.phase) * 0.25) * dtNorm;
            p.vx *= Math.pow(0.92, dtNorm);
            p.vy *= Math.pow(0.92, dtNorm);

            if (p.x < -8) p.x = canvasW + 8;
            else if (p.x > canvasW + 8) p.x = -8;
            if (p.y < -8) p.y = canvasH + 8;
            else if (p.y > canvasH + 8) p.y = -8;

            if (pointer.active) {
              const dx = p.x - pointer.x;
              const dy = p.y - pointer.y;
              const distSq = dx * dx + dy * dy;
              if (distSq < cursorRadiusSq && distSq > 0.01) {
                const dist = Math.sqrt(distSq);
                const falloff = 1 - dist / cursorRadius;
                p.vx += ((dx / dist) * 1.4 + pointer.vx * 0.08) * falloff * dtNorm;
                p.vy += ((dy / dist) * 1.4 + pointer.vy * 0.08) * falloff * dtNorm;
              }
            }

            const twinkle = (isDark ? 0.14 : 0.2) + (isDark ? 0.34 : 0.36) * (0.5 + 0.5 * Math.sin(t * 2.1 + p.phase));
            const noiseBoost = elapsed < 1.1 ? (1 - elapsed / 1.1) * 0.38 : 0;
            ctx.fillStyle = `rgba(${noiseRgb[0]},${noiseRgb[1]},${noiseRgb[2]},${Math.min(0.85, twinkle + noiseBoost).toFixed(3)})`;
            const s = p.size * 1.8;
            ctx.fillRect(p.x - p.size * 0.9, p.y - p.size * 0.9, s, s);
            continue;
          }

          if (!hasTriggeredRef.current || elapsed < p.delay) {
            p.vx += (Math.random() - 0.5) * 3.8 * dtNorm;
            p.vy += (Math.random() - 0.5) * 3.8 * dtNorm;
            // Soft elliptical cloud containment keeps an organic borderless nebula shape (zero horizontal line)
            const nxCloud = (p.x - canvasW * 0.5) / Math.max(1, canvasW * 0.45);
            const nyCloud = (p.y - canvasH * 0.5) / Math.max(1, visibleH * 0.6);
            const normSq = nxCloud * nxCloud + nyCloud * nyCloud;
            if (normSq > 0.85) {
              const pull = (normSq - 0.85) * 0.018 * dtNorm;
              p.vx -= (p.x - canvasW * 0.5) * pull;
              p.vy -= (p.y - canvasH * 0.5) * pull;
            }
            p.vx *= Math.pow(0.86, dtNorm);
            p.vy *= Math.pow(0.86, dtNorm);
            p.x += p.vx * dtNorm;
            p.y += p.vy * dtNorm;
            p.energy = 1;
          } else if (blast.active && blastElapsed < p.blastDelay) {
            // Supernova explosion coast: particles scatter outward dramatically and shimmer like stardust
            const blastDrag = Math.pow(0.945, dtNorm);
            p.vx = p.vx * blastDrag + (Math.random() - 0.5) * 0.7 * dtNorm;
            p.vy = p.vy * blastDrag + (Math.random() - 0.5) * 0.7 * dtNorm;
            p.x += p.vx * dtNorm;
            p.y += p.vy * dtNorm;
            // Soft elastic edge reflection so every particle stays visible on stage
            if (p.x < 8) {
              p.x = 8;
              p.vx = Math.abs(p.vx) * 0.65;
            } else if (p.x > canvasW - 8) {
              p.x = canvasW - 8;
              p.vx = -Math.abs(p.vx) * 0.65;
            }
            if (p.y < 8) {
              p.y = 8;
              p.vy = Math.abs(p.vy) * 0.65;
            } else if (p.y > canvasH - 8) {
              p.y = canvasH - 8;
              p.vy = -Math.abs(p.vy) * 0.65;
            }
            p.energy = 1;
          } else {
            const rawLock = Math.min(1, (elapsed - p.delay) / 1.35);
            const lock = rawLock * rawLock * (3 - 2 * rawLock);
            const rawBlastLock = blast.active ? Math.min(1, (blastElapsed - p.blastDelay) / 1.35) : 1;
            const blastLock = rawBlastLock * rawBlastLock * (3 - 2 * rawBlastLock);

            let homeX = p.tx + Math.sin(t * 2.3 + p.phase) * 0.55;
            let homeY = p.ty + Math.cos(t * 2.0 + p.phase) * 0.55;

            // Elastic mouse-stretch deformation (taffy pull + perpendicular volume pinch + near-limit/overcharge tremor)
            if (drag.active && pullLen > 2) {
              const gdx = p.tx - drag.grabX;
              const gdy = p.ty - drag.grabY;
              const gDistSq = gdx * gdx + gdy * gdy;
              const influence = 0.28 + 0.72 * Math.exp(-gDistSq / grabRadiusTwoSq);

              const perpX = -pullUy;
              const perpY = pullUx;
              const perpProj = gdx * perpX + gdy * perpY;
              const pinch = -perpProj * drag.tension * 0.15 * influence;

              homeX += drag.stretchX * rubberGain * influence + perpX * pinch;
              homeY += drag.stretchY * rubberGain * influence + perpY * pinch;

              if (highTensionTremor > 0) {
                const vibeWeight = Math.min(1, influence + overcharge * 0.55);
                homeX += Math.sin(t * 52 + p.phase) * highTensionTremor * vibeWeight;
                homeY += Math.cos(t * 48 + p.phase * 1.3) * highTensionTremor * vibeWeight;
              }
            }

            const dxHome = homeX - p.x;
            const dyHome = homeY - p.y;

            const baseSpring = blast.active
              ? 0.036 + blastLock * 0.115
              : isBouncing
                ? 0.145 + bounceRatio * 0.045
                : 0.042 + lock * 0.088;
            const spring = (drag.active ? 0.19 : baseSpring) * dtNorm;
            p.vx += dxHome * spring;
            p.vy += dyHome * spring;

            if (rawLock < 0.88 && !drag.active && !blast.active) {
              const swirlStrength = (1 - rawLock) * 0.022 * dtNorm;
              p.vx += -dyHome * swirlStrength;
              p.vy += dxHome * swirlStrength;
            } else if (blast.active && rawBlastLock < 0.9) {
              // Spiral galaxy vortex swirling all blasted particles smoothly back into the A+ logo
              const vortex = (1 - rawBlastLock) * 0.032 * dtNorm;
              p.vx += -dyHome * vortex;
              p.vy += dxHome * vortex;
            }

            // Preserve original cursor hover ripple whenever not actively stretching or right after snap/blast
            if (pointer.active && !drag.active && now > drag.snappedUntil) {
              const dx = p.x - pointer.x;
              const dy = p.y - pointer.y;
              const distSq = dx * dx + dy * dy;
              if (distSq < cursorRadiusSq && distSq > 0.01) {
                const dist = Math.sqrt(distSq);
                const falloff = 1 - dist / cursorRadius;
                const push = falloff * falloff * (5.6 + Math.min(pointerSpeed * 0.24, 8.5)) * dtNorm;
                const nx = dx / dist;
                const ny = dy / dist;
                p.vx += nx * push - ny * falloff * 1.45 * dtNorm + pointer.vx * falloff * 0.24;
                p.vy += ny * push + nx * falloff * 1.45 * dtNorm + pointer.vy * falloff * 0.24;
                p.energy = Math.min(1, p.energy + falloff * 0.85);
              }
            }

            const particleDamping = blast.active && rawBlastLock < 0.85 ? Math.pow(0.86, dtNorm) : damping;
            p.vx *= particleDamping;
            p.vy *= particleDamping;
            p.x += p.vx * dtNorm;
            p.y += p.vy * dtNorm;

            const distFromHome = Math.hypot(p.tx - p.x, p.ty - p.y);
            const stretchEnergy = drag.active ? Math.max(drag.tension * 0.55, overcharge * 0.88) : 0;
            const targetEnergy = Math.min(1, Math.max(distFromHome / 115, stretchEnergy));
            p.energy += (targetEnergy - p.energy) * Math.min(1, 0.14 * dtNorm);
          }

          const baseR = isDark ? Math.min(255, Math.round(p.r * 1.05 + 5)) : p.r;
          const baseG = isDark ? Math.min(255, Math.round(p.g * 1.05 + 5)) : p.g;
          const baseB = isDark ? Math.min(255, Math.round(p.b * 1.05 + 5)) : p.b;

          const e = p.energy;
          const cr = Math.round(baseR + (noiseRgb[0] - baseR) * e * 0.72);
          const cg = Math.round(baseG + (noiseRgb[1] - baseG) * e * 0.72);
          const cb = Math.round(baseB + (noiseRgb[2] - baseB) * e * 0.72);
          const baseAlpha = e > 0.65 ? 0.58 + Math.random() * 0.42 : 0.92 + (1 - e) * 0.08;
          const alpha = baseAlpha * visibilityOpacity;
          const drawRadius = p.size * (1 + e * 0.34);

          ctx.fillStyle = `rgba(${cr},${cg},${cb},${alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, drawRadius, 0, Math.PI * 2);
          ctx.fill();
        }

        pointer.vx *= 0.82;
        pointer.vy *= 0.82;
      }

      animRaf = window.requestAnimationFrame(renderFrame);
    };

    const reduceMotion = !motionEnabled;
    if (reduceMotion) {
      hasTriggeredRef.current = true;
      buildParticlesFromLogo(true);
      drawStaticSettledFrame();
      return () => {
        imageCancelled = true;
        window.removeEventListener("resize", syncCanvasSize);
        window.removeEventListener("aplus-theme-changed", handleThemeChange);
        window.removeEventListener("aplus-watch-theme-changed", handleThemeChange);
        window.removeEventListener("storage", handleStorage);
      };
    }

    el.addEventListener("pointermove", handlePointerMove, { passive: true });
    el.addEventListener("pointerdown", handlePointerDown, { passive: true });
    el.addEventListener("pointerup", handlePointerUp, { passive: true });
    el.addEventListener("pointerleave", handlePointerLeave, { passive: true });
    el.addEventListener("pointercancel", handlePointerLeave, { passive: true });

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isSectionVisible = entry.isIntersecting;
        sectionRatio = entry.intersectionRatio;
        if (!entry.isIntersecting) {
          hasTriggeredRef.current = false;
          visibilityOpacity = 0;
          if (drag.active) releaseStretch(false);
          pointer.active = false;
          scatterParticlesToNoise();
          if (animRaf) {
            window.cancelAnimationFrame(animRaf);
            animRaf = 0;
          }
          return;
        }
        syncCanvasSize();
        if (!animRaf) {
          lastTime = performance.now();
          animRaf = window.requestAnimationFrame(renderFrame);
        }
        if (entry.intersectionRatio >= 0.12) {
          startNoiseAssembly();
        }
      },
      { threshold: [0, 0.04, 0.08, 0.12, 0.18, 0.25] },
    );

    observer.observe(el);

    return () => {
      imageCancelled = true;
      setStretchingAttr(false);
      el.removeEventListener("pointermove", handlePointerMove);
      el.removeEventListener("pointerdown", handlePointerDown);
      el.removeEventListener("pointerup", handlePointerUp);
      el.removeEventListener("pointerleave", handlePointerLeave);
      el.removeEventListener("pointercancel", handlePointerLeave);
      window.removeEventListener("resize", syncCanvasSize);
      window.removeEventListener("aplus-theme-changed", handleThemeChange);
      window.removeEventListener("aplus-watch-theme-changed", handleThemeChange);
      window.removeEventListener("storage", handleStorage);
      if (animRaf) window.cancelAnimationFrame(animRaf);
      observer.disconnect();
    };
  }, [motionEnabled, motionReady]);

  return (
    <section
      id="who-we-are"
      ref={sectionRef}
      className={`${styles.section} ${styles.whoWeAreSection}`}
      aria-labelledby="who-we-are-title"
    >
      {/* Interactive Cursor-Sensitive TV Noise -> A+ Plus TV Logo Canvas */}
      <canvas
        ref={canvasRef}
        className={styles.whoWeAreAmbientCanvas}
        role="img"
        aria-label="Interactive particle animation forming the A Plus TV logo"
      />

      {/* Visually hidden semantics for screen readers & SEO only (zero visible text overlay) */}
      <div className={styles.srOnly}>
        <p>Who We Are</p>
        <h2 id="who-we-are-title">{whoWeAre.title}</h2>
      </div>

      {/* Bottom highlight pills + scroll-down indicator */}
      <div className={styles.logoHeroBottomDock}>
        <ul className={`${styles.facts} ${styles.logoHeroFacts}`} aria-label="A+ TV at a glance">
          <li className={`${styles.fact} ${styles.accentYellow}`}>Since {hero.since}</li>
          <li className={`${styles.fact} ${styles.accentBlue}`}>{hero.channel}</li>
          <li className={`${styles.fact} ${styles.accentPurple}`}>{hero.stream}</li>
          <li className={`${styles.fact} ${styles.accentOrange}`}>{audience.pillars.length} Content Pillars</li>
        </ul>

        <button
          type="button"
          className={styles.heroScrollCue}
          aria-label="Scroll down to introduction"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => {
            const nextSection = document.getElementById("about-intro");
            nextSection?.scrollIntoView({
              behavior: motionEnabled ? "smooth" : "auto",
              block: "start",
            });
          }}
        >
          <svg
            className={styles.heroScrollCueIcon}
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m6 7 6 6 6-6" />
            <path d="m6 13 6 6 6-6" />
          </svg>
        </button>
      </div>
    </section>
  );
}

/* ----------------------------- Shared Heading ---------------------------- */

function SectionHeading({
  eyebrow,
  title,
  body,
  id,
}: {
  eyebrow: string;
  title: string;
  body?: string;
  id: string;
}) {
  return (
    <div className={styles.sectionHeading}>
      <p className={styles.eyebrow}>{eyebrow}</p>
      <h2 id={id} className={styles.sectionTitle}>
        {title}
      </h2>
      {body ? <p className={styles.sectionBody}>{body}</p> : null}
    </div>
  );
}

/* ------- Section 3: WHO WE SERVE — Made for children, teens & parents. ---- */





function buildPieSliceGeometry(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
  popOffset = 10,
) {
  const safeEndDeg = Math.max(startDeg, Math.min(startDeg + 359.99, endDeg));
  const startRad = ((startDeg - 90) * Math.PI) / 180;
  const endRad = ((safeEndDeg - 90) * Math.PI) / 180;
  const midRad = (((startDeg + safeEndDeg) / 2 - 90) * Math.PI) / 180;

  const x1 = cx + r * Math.cos(startRad);
  const y1 = cy + r * Math.sin(startRad);
  const x2 = cx + r * Math.cos(endRad);
  const y2 = cy + r * Math.sin(endRad);
  const largeArc = safeEndDeg - startDeg > 180 ? 1 : 0;

  const d = [
    `M ${cx.toFixed(2)} ${cy.toFixed(2)}`,
    `L ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    "Z",
  ].join(" ");

  const dx = popOffset * Math.cos(midRad);
  const dy = popOffset * Math.sin(midRad);
  const labelX = cx + r * 0.6 * Math.cos(midRad);
  const labelY = cy + r * 0.6 * Math.sin(midRad);

  return { d, dx, dy, labelX, labelY };
}

function buildSweepClipPath(cx: number, cy: number, r: number, sweepDeg: number): string {
  if (sweepDeg <= 0.05) {
    return "M 0 0 Z";
  }
  const topX = cx;
  const topY = cy - r;

  if (sweepDeg <= 180) {
    const endRad = ((sweepDeg - 90) * Math.PI) / 180;
    const endX = cx + r * Math.cos(endRad);
    const endY = cy + r * Math.sin(endRad);
    return `M ${cx} ${cy} L ${topX} ${topY} A ${r} ${r} 0 0 1 ${endX.toFixed(2)} ${endY.toFixed(2)} Z`;
  }

  const clamped = Math.min(360, sweepDeg);
  const botX = cx;
  const botY = cy + r;
  const endRad = ((clamped - 90) * Math.PI) / 180;
  const endX = cx + r * Math.cos(endRad);
  const endY = cy + r * Math.sin(endRad);
  return `M ${cx} ${cy} L ${topX} ${topY} A ${r} ${r} 0 0 1 ${botX} ${botY} A ${r} ${r} 0 0 1 ${endX.toFixed(2)} ${endY.toFixed(2)} Z`;
}

function WhoWeServe({
  onSelectProgramme,
}: {
  onSelectProgramme: (name: string) => void;
}) {
  const { audience, programmes } = useInfoContent();
  const { pillars: whoWeServePillars, slices: targetAudienceSlices } = audience;
  const [hoveredPillarIndex, setHoveredPillarIndex] = useState<number | null>(null);
  const [pinnedPillarIndex, setPinnedPillarIndex] = useState<number | null>(null);
  const [activeAudienceId, setActiveAudienceId] = useState<string | null>(null);

  const chartsGridRef = useRef<HTMLDivElement | null>(null);
  const pillarsClipPathRef = useRef<SVGPathElement | null>(null);
  const pillarsGroupRef = useRef<SVGGElement | null>(null);
  const audienceClipPathRef = useRef<SVGPathElement | null>(null);
  const audienceGroupRef = useRef<SVGGElement | null>(null);
  const legendPctRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const sliceLabelRefs = useRef<Array<SVGTextElement | null>>([]);

  const { enabled: motionEnabled, ready: motionReady } = useInfoMotion();

  useEffect(() => {
    if (!motionReady) return;
    const el = chartsGridRef.current;
    if (!el) return;

    const applyVisualProgress = (progress: number) => {
      const p = Math.max(0, Math.min(1, progress));
      const sweepDeg = p * 360;
      const scaleBloom = 0.94 + 0.06 * p;

      if (pillarsClipPathRef.current) {
        pillarsClipPathRef.current.setAttribute(
          "d",
          buildSweepClipPath(110, 110, 108, sweepDeg),
        );
      }
      if (pillarsGroupRef.current) {
        pillarsGroupRef.current.style.transform = `scale(${scaleBloom.toFixed(4)})`;
        pillarsGroupRef.current.style.opacity = Math.min(1, p * 3.2).toFixed(3);
      }

      if (audienceClipPathRef.current) {
        audienceClipPathRef.current.setAttribute(
          "d",
          buildSweepClipPath(120, 120, 116, sweepDeg),
        );
      }
      if (audienceGroupRef.current) {
        audienceGroupRef.current.style.transform = `scale(${scaleBloom.toFixed(4)})`;
        audienceGroupRef.current.style.opacity = Math.min(1, p * 3.2).toFixed(3);
      }

      for (let i = 0; i < targetAudienceSlices.length; i++) {
        const targetVal = targetAudienceSlices[i].numericPercent;
        const text = p === 1 ? `${targetVal}%` : `${Math.round(targetVal * p)}%`;
        const legendSpan = legendPctRefs.current[i];
        if (legendSpan && legendSpan.textContent !== text) {
          legendSpan.textContent = text;
        }
        const svgText = sliceLabelRefs.current[i];
        if (svgText && svgText.textContent !== text) {
          svgText.textContent = text;
        }
      }
    };

    return animateInfoProgress(el, applyVisualProgress, motionEnabled, 2400);
  }, [motionEnabled, motionReady, targetAudienceSlices]);

  const activePillarIndex = hoveredPillarIndex ?? pinnedPillarIndex;
  const activePillar =
    activePillarIndex !== null ? whoWeServePillars[activePillarIndex] : null;
  const activePillarHasModal = (() => {
    if (!activePillar?.prog) return false;
    const normalized = activePillar.prog.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!normalized) return false;
    const all = [...programmes.featured, ...programmes.overview];
    return all.some((item) => {
      const candidate = item.name.toLowerCase().replace(/[^a-z0-9]/g, "");
      return candidate === normalized || candidate.includes(normalized) || normalized.includes(candidate);
    });
  })();
  const activeAudience =
    targetAudienceSlices.find((item) => item.id === activeAudienceId) ?? null;

  const handlePillarClick = (index: number) => {
    setPinnedPillarIndex((prev) => (prev === index ? null : index));
    setHoveredPillarIndex(null);
  };

  const handlePillarMouseLeave = () => {
    setHoveredPillarIndex(null);
  };

  return (
    <section
      id="who-we-serve"
      className={`${styles.section} ${styles.whoWeServeSection}`}
      aria-labelledby="who-we-serve-title"
    >
      <div className={styles.sectionInner}>
        <div className={styles.whoWeServeShowcase}>
          <div className={styles.whoWeServeContentCol}>
            {/* Header row: A+ Logo + WHO WE SERVE + Title */}
            <div className={styles.whoWeServeHeadRow}>
              <div className={styles.whoWeServeBrandBlock}>
                <Image
                  src={sitePath("/images/about_us/profile/aplus-tv-full-logo.webp")}
                  alt="A+ Plus TV logo"
                  width={185}
                  height={80}
                  className={styles.profileSlideLogo}
                />
                <p className={styles.profileSlideEyebrow}>WHO WE SERVE</p>
              </div>
              <h2 id="who-we-serve-title" className={styles.profileSlideTitle}>
                {audience.title}
              </h2>
            </div>

            {/* Two sub-columns: 12 CONTENT PILLARS & TARGET AUDIENCE */}
            <div ref={chartsGridRef} className={styles.whoWeServeChartsGrid}>
              {/* Left: 12 CONTENT PILLARS Interactive SVG Pie + Info Card */}
              <div className={styles.pillarsChartCol}>
                <h3 className={styles.whoWeServeSubHeading}>
                  12 CONTENT PILLARS
                </h3>

                <div className={styles.pillarsWheelRow}>
                  <div
                    className={styles.interactivePieWrap}
                    onMouseLeave={handlePillarMouseLeave}
                  >
                    <svg
                      viewBox="0 0 220 220"
                      className={styles.pillarsSvgWheel}
                      role="img"
                      aria-label="Interactive 12 content pillars pie chart"
                    >
                      <defs>
                        <clipPath id="pillars-sweep-clip">
                          <path
                            ref={pillarsClipPathRef}
                            d={buildSweepClipPath(110, 110, 108, 360)}
                          />
                        </clipPath>
                      </defs>

                      {/* Empty base wheel track before/during color sweep */}
                      <circle
                        cx="110"
                        cy="110"
                        r="90"
                        fill="var(--info-pie-track, #eaf5fc)"
                        stroke="var(--info-pie-border, #d5ecfa)"
                        strokeWidth="1.5"
                      />

                      <g
                        ref={pillarsGroupRef}
                        clipPath="url(#pillars-sweep-clip)"
                        style={{
                          transformOrigin: "110px 110px",
                          willChange: "transform, opacity",
                        }}
                      >
                        {whoWeServePillars.map((pillar, idx) => {
                          const startDeg = idx * 30;
                          const endDeg = (idx + 1) * 30;
                          const { d, dx, dy } = buildPieSliceGeometry(
                            110,
                            110,
                            90,
                            startDeg,
                            endDeg,
                            11,
                          );
                          const isActive = activePillarIndex === idx;
                          const isDimmed =
                            activePillarIndex !== null && !isActive;

                          return (
                            <path
                              key={pillar.label}
                              d={d}
                              fill={pillar.color}
                              stroke="var(--info-pie-divider, #ffffff)"
                              strokeWidth={isActive ? 2.2 : 1.2}
                              className={`${styles.interactiveSlice} ${
                                isActive ? styles.interactiveSliceActive : ""
                              } ${isDimmed ? styles.interactiveSliceDimmed : ""}`}
                              style={{
                                transform: isActive
                                  ? `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) scale(1.05)`
                                  : "translate(0px, 0px) scale(1)",
                              }}
                              onMouseEnter={() => setHoveredPillarIndex(idx)}
                              onFocus={() => setHoveredPillarIndex(idx)}
                              onBlur={() => setHoveredPillarIndex(null)}
                              onClick={() => handlePillarClick(idx)}
                              onKeyDown={(event) => {
                                if (event.key === "Enter" || event.key === " ") {
                                  event.preventDefault();
                                  handlePillarClick(idx);
                                }
                              }}
                              tabIndex={0}
                              role="button"
                              aria-pressed={pinnedPillarIndex === idx}
                              aria-controls="pillar-details"
                              aria-label={`${pillar.label}: ${pillar.share} of content pillars — ${pillar.details}`}
                            />
                          );
                        })}
                      </g>
                    </svg>
                  </div>

                  {/* Dynamic Pillar Popup Card or Default Ecosystem Description */}
                  <div id="pillar-details" className={styles.pillarsInfoSlot} aria-live="polite" aria-atomic="true">
                    {activePillar ? (
                      <div className={styles.chartHoverPopupCard}>
                        <div className={styles.chartPopupTopRow}>
                          <span
                            className={styles.chartPopupDot}
                            style={{ backgroundColor: activePillar.color }}
                            aria-hidden="true"
                          />
                          <span
                            className={styles.chartPopupPercent}
                            style={{ color: activePillar.color }}
                          >
                            {activePillar.share}
                          </span>
                          <span className={styles.chartPopupBadge}>
                            Pillar {String((activePillarIndex ?? 0) + 1).padStart(2, "0")}/12
                          </span>
                        </div>
                        <h4 className={styles.chartPopupTitle}>
                          {activePillar.label}
                        </h4>
                        <p className={styles.chartPopupDesc}>
                          {activePillar.details}
                        </p>
                        {activePillarHasModal ? (
                          <button
                            type="button"
                            onClick={() => onSelectProgramme(activePillar.prog)}
                            className={styles.chartPopupAction}
                          >
                            Featured: {activePillar.prog} ↗
                          </button>
                        ) : (
                          <span className={styles.chartPopupAction}>
                            Featured: {activePillar.prog}
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className={styles.pillarsWheelCaption}>
                        A balanced creative ecosystem spanning curiosity, skills,
                        wellbeing and family life.
                        <span className={styles.chartHintSub}>
                          <span className={styles.chartHintDesktop}>Hover or click any slice to inspect pillar details</span>
                          <span className={styles.chartHintMobile}>Tap a slice or label to see details</span>
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <ul
                  className={styles.pillarsDotPillsGrid}
                  onMouseLeave={handlePillarMouseLeave}
                >
                  {whoWeServePillars.map((pillar, idx) => {
                    const isActive = activePillarIndex === idx;
                    return (
                      <li key={pillar.label}>
                        <button
                          type="button"
                          onMouseEnter={() => setHoveredPillarIndex(idx)}
                          onFocus={() => setHoveredPillarIndex(idx)}
                          onBlur={() => setHoveredPillarIndex(null)}
                          onClick={() => handlePillarClick(idx)}
                          aria-pressed={pinnedPillarIndex === idx}
                          aria-controls="pillar-details"
                          className={`${styles.pillarDotPill} ${
                            styles[`pillarTone_${pillar.tone}`]
                          } ${isActive ? styles.pillarDotPillActive : ""}`}
                          title={`Inspect ${pillar.label} — ${pillar.prog}`}
                        >
                          <span className={styles.pillarDot} aria-hidden="true" />
                          <span>{pillar.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Right: TARGET AUDIENCE Interactive SVG Pie + Floating Details Popup + Legend */}
              <div
                className={styles.targetAudienceChartCol}
                onMouseLeave={() => setActiveAudienceId(null)}
              >
                <h3 className={styles.whoWeServeSubHeading}>TARGET AUDIENCE</h3>

                <div className={styles.targetPieInteractiveStage}>
                  <svg
                    viewBox="0 0 240 240"
                    className={styles.targetAudienceSvgPie}
                    role="img"
                    aria-label="Interactive target audience pie chart: 50% Kids, 30% Teenagers, 20% Parents"
                  >
                    <defs>
                      <clipPath id="audience-sweep-clip">
                        <path
                          ref={audienceClipPathRef}
                          d={buildSweepClipPath(120, 120, 116, 360)}
                        />
                      </clipPath>
                    </defs>

                    {/* Empty base circle before/during color sweep */}
                    <circle
                      cx="120"
                      cy="120"
                      r="98"
                      fill="var(--info-pie-track, #eaf5fc)"
                      stroke="var(--info-pie-border, #d5ecfa)"
                      strokeWidth="1.5"
                    />

                    <g
                      ref={audienceGroupRef}
                      clipPath="url(#audience-sweep-clip)"
                      style={{
                        transformOrigin: "120px 120px",
                        willChange: "transform, opacity",
                      }}
                    >
                      {targetAudienceSlices.map((slice, idx) => {
                        const { d, dx, dy, labelX, labelY } =
                          buildPieSliceGeometry(
                            120,
                            120,
                            98,
                            slice.startAngle,
                            slice.endAngle,
                            12,
                          );
                        const isActive = activeAudienceId === slice.id;
                        const isDimmed =
                          activeAudienceId !== null && !isActive;

                        return (
                          <g
                            key={slice.id}
                            className={`${styles.interactiveSliceGroup} ${
                              isActive ? styles.interactiveSliceActive : ""
                            } ${isDimmed ? styles.interactiveSliceDimmed : ""}`}
                            style={{
                              transform: isActive
                                ? `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) scale(1.05)`
                                : "translate(0px, 0px) scale(1)",
                            }}
                            onMouseEnter={() => setActiveAudienceId(slice.id)}
                            onFocus={() => setActiveAudienceId(slice.id)}
                            onClick={() =>
                              setActiveAudienceId((prev) =>
                                prev === slice.id ? null : slice.id,
                              )
                            }
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                setActiveAudienceId((prev) =>
                                  prev === slice.id ? null : slice.id,
                                );
                              }
                            }}
                            tabIndex={0}
                            role="button"
                            aria-pressed={isActive}
                            aria-label={`${slice.percent} ${slice.name} — ${slice.details}`}
                          >
                            <path
                              d={d}
                              fill={slice.color}
                              stroke="var(--info-pie-divider, #ffffff)"
                              strokeWidth={isActive ? 2.6 : 1.5}
                              className={styles.interactiveSlice}
                            />
                            <text
                              ref={(el) => {
                                sliceLabelRefs.current[idx] = el;
                              }}
                              x={labelX}
                              y={labelY}
                              textAnchor="middle"
                              dominantBaseline="central"
                              className={`${styles.sliceSvgLabel} ${
                                isActive ? styles.sliceSvgLabelVisible : ""
                              }`}
                            >
                              {slice.percent}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  </svg>
                </div>

                <div className={styles.targetAudienceBottomRow}>
                  <ul className={styles.targetAudienceLegend}>
                    {targetAudienceSlices.map((slice, idx) => {
                      const isActive = activeAudienceId === slice.id;
                      return (
                        <li
                          key={slice.id}
                          role="button"
                          tabIndex={0}
                          aria-pressed={isActive}
                          className={`${styles.targetLegendRow} ${
                            isActive ? styles.targetLegendRowActive : ""
                          }`}
                          onMouseEnter={() => setActiveAudienceId(slice.id)}
                          onFocus={() => setActiveAudienceId(slice.id)}
                          onClick={() =>
                            setActiveAudienceId((prev) =>
                              prev === slice.id ? null : slice.id,
                            )
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setActiveAudienceId((prev) =>
                                prev === slice.id ? null : slice.id,
                              );
                            }
                          }}
                        >
                          <span
                            className={styles.targetLegendDot}
                            style={{ backgroundColor: slice.color }}
                            aria-hidden="true"
                          />
                          <span
                            ref={(el) => {
                              legendPctRefs.current[idx] = el;
                            }}
                            className={styles.targetLegendPct}
                            style={{ color: slice.color }}
                          >
                            {slice.percent}
                          </span>
                          <span className={styles.targetLegendName}>
                            {slice.name}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Right-side Popup Card when hovering any Target Audience slice or legend row */}
                  <div className={styles.targetSlicePopupSlot} aria-live="polite">
                    {activeAudience ? (
                      <div
                        key={activeAudience.id}
                        className={styles.targetSliceFloatingPopup}
                        role="status"
                      >
                        <div className={styles.chartPopupTopRow}>
                          <span
                            className={styles.chartPopupDot}
                            style={{ backgroundColor: activeAudience.color }}
                            aria-hidden="true"
                          />
                          <span
                            className={styles.chartPopupPercent}
                            style={{ color: activeAudience.color }}
                          >
                            {activeAudience.percent}
                          </span>
                          <span className={styles.chartPopupAudienceName}>
                            {activeAudience.name}
                          </span>
                        </div>
                        <p className={styles.chartPopupTagline}>
                          {activeAudience.tagline}
                        </p>
                        <p className={styles.chartPopupDesc}>
                          {activeAudience.details}
                        </p>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------- Audience participation --------------------------- */



function formatParticipationMonthly(
  target: number,
  format: "decimalK" | "commaInt" | "int",
  progress: number,
): string {
  const val = target * progress;
  if (format === "decimalK") {
    return `${val.toFixed(1)}K+`;
  }
  if (format === "commaInt") {
    return `${Math.round(val).toLocaleString("en-US")}+`;
  }
  return `${Math.round(val)}+`;
}

function AudienceParticipation() {
  const { participation } = useInfoContent();
  const participationCardsData = participation.items;
  const gridRef = useRef<HTMLDivElement | null>(null);
  const dailyRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const monthlyRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const viewerDbCountRef = useRef<HTMLSpanElement | null>(null);

  const { enabled: motionEnabled, ready: motionReady } = useInfoMotion();

  useEffect(() => {
    if (!motionReady) return;
    const el = gridRef.current;
    if (!el) return;

    const applyProgress = (progress: number) => {
      const p = Math.max(0, Math.min(1, progress));
      for (let i = 0; i < participationCardsData.length; i++) {
        const card = participationCardsData[i];
        const dailySpan = dailyRefs.current[i];
        if (dailySpan) {
          const dailyText = p === 1 ? card.daily : `${Math.round(card.dailyTarget * p)}+`;
          if (dailySpan.textContent !== dailyText) {
            dailySpan.textContent = dailyText;
          }
        }
        const monthlySpan = monthlyRefs.current[i];
        if (monthlySpan) {
          const monthlyText = p === 1 ? card.monthly : formatParticipationMonthly(
            card.monthlyTarget,
            card.monthlyFormat,
            p,
          );
          if (monthlySpan.textContent !== monthlyText) {
            monthlySpan.textContent = monthlyText;
          }
        }
      }

      if (viewerDbCountRef.current) {
        const dbText = `${Math.round(100 * p)}K+`;
        if (viewerDbCountRef.current.textContent !== dbText) {
          viewerDbCountRef.current.textContent = dbText;
        }
      }
    };

    return animateInfoProgress(el, applyProgress, motionEnabled, 2300);
  }, [motionEnabled, motionReady, participationCardsData]);

  return (
    <section
      id="audience-participation"
      className={`${styles.section} ${styles.participationSection}`}
      aria-labelledby="participation-title"
    >
      <div className={styles.sectionInner}>
        <div className={styles.participationShowcase}>
          <div ref={gridRef} className={styles.participationContentCol}>
            <div className={styles.participationHeaderRight}>
              <Image
                src={sitePath("/images/about_us/profile/aplus-tv-full-logo.webp")}
                alt="A+ Plus TV logo"
                width={185}
                height={80}
                className={styles.profileSlideLogo}
              />
              <p className={styles.profileSlideEyebrow}>AUDIENCE PARTICIPATION</p>
              <h2 id="participation-title" className={styles.profileSlideTitle}>
                {participation.title}
              </h2>
              <p className={styles.profileSlideSub}>
                {participation.body}
              </p>
            </div>

            <div className={styles.participationDashedGrid}>
              {participationCardsData.map((card, idx) => (
                <article key={card.title} className={styles.participationDashedCard}>
                  <div className={styles.participationCardTopRow}>
                    <span
                      className={`${styles.participationCircleIcon} ${styles[`circleTone_${card.tone}`]}`}
                      aria-hidden="true"
                    >
                      {card.icon}
                    </span>
                    <div>
                      <h3 className={styles.participationCardHeading}>
                        {card.title}
                      </h3>
                      <p className={styles.participationCardSub}>
                        {card.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className={styles.participationMetricsPair}>
                    <div className={styles.participationMetricCol}>
                      <span
                        ref={(el) => {
                          dailyRefs.current[idx] = el;
                        }}
                        className={`${styles.participationMetricNum} ${styles[`metricTone_${card.tone}`]}`}
                      >
                        {card.daily}
                      </span>
                      <span className={styles.participationMetricCap}>DAILY</span>
                    </div>
                    <span
                      className={styles.participationMetricSep}
                      aria-hidden="true"
                    />
                    <div className={styles.participationMetricCol}>
                      <span
                        ref={(el) => {
                          monthlyRefs.current[idx] = el;
                        }}
                        className={`${styles.participationMetricNum} ${styles[`metricTone_${card.tone}`]}`}
                      >
                        {card.monthly}
                      </span>
                      <span className={styles.participationMetricCap}>
                        MONTHLY
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className={styles.viewerDatabaseStrip}>
              <span className={styles.viewerDatabaseIcon} aria-hidden="true">
                👥
              </span>
              <span
                ref={viewerDbCountRef}
                className={styles.viewerDatabaseCount}
              >
                100K+
              </span>
              <span className={styles.viewerDatabaseLabel}>
                CHANNEL VIEWER DATABASE
              </span>
              <span className={styles.viewerDatabaseNote}>
                Channel-reported records of participating viewers
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------- In the community ---------------------------- */









function InTheCommunity({
  onOpenGallery,
}: {
  onOpenGallery: (
    gallery: PhotoGalleryGroup,
    triggerEl?: HTMLElement | null,
  ) => void;
}) {
  const { community } = useInfoContent();
  const { campaigns: communityCampaignBars, events: communityEventBars, campaignPhotos: communityCampaignPhotos, eventPhotos: communityEventPhotos } = community;
  const mainGridRef = useRef<HTMLDivElement | null>(null);
  const campaignFillRefs = useRef<Array<HTMLDivElement | null>>([]);
  const campaignValRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const eventFillRefs = useRef<Array<HTMLDivElement | null>>([]);
  const eventValRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const { enabled: motionEnabled, ready: motionReady } = useInfoMotion();

  useEffect(() => {
    if (!motionReady) return;
    const el = mainGridRef.current;
    if (!el) return;

    const applyProgress = (progress: number) => {
      const p = Math.max(0, Math.min(1, progress));

      for (let i = 0; i < communityCampaignBars.length; i++) {
        const item = communityCampaignBars[i];
        const fillEl = campaignFillRefs.current[i];
        if (fillEl) {
          fillEl.style.width = `${(item.pct * p).toFixed(2)}%`;
        }
        const valEl = campaignValRefs.current[i];
        if (valEl) {
          const text = p === 1 ? item.value : item.hasDecimal
            ? `${(item.targetK * p).toFixed(1)}K+`
            : `${Math.round(item.targetK * p)}K+`;
          if (valEl.textContent !== text) {
            valEl.textContent = text;
          }
        }
      }

      for (let i = 0; i < communityEventBars.length; i++) {
        const item = communityEventBars[i];
        const fillEl = eventFillRefs.current[i];
        if (fillEl) {
          fillEl.style.width = `${(item.pct * p).toFixed(2)}%`;
        }
        const valEl = eventValRefs.current[i];
        if (valEl) {
          const text = p === 1 ? item.value : `${Math.round(item.targetK * p)}K+`;
          if (valEl.textContent !== text) {
            valEl.textContent = text;
          }
        }
      }
    };

    return animateInfoProgress(el, applyProgress, motionEnabled, 2300);
  }, [motionEnabled, motionReady, communityCampaignBars, communityEventBars]);

  return (
    <section
      id="in-the-community"
      className={styles.section}
      aria-labelledby="community-slide-title"
    >
      <div className={styles.sectionInner}>
        <div className={styles.communityShowcase}>
          {/* Header */}
          <div className={styles.communitySlideHeader}>
            <div className={styles.whoWeServeBrandBlock}>
              <Image
                src={sitePath("/images/about_us/profile/aplus-tv-full-logo.webp")}
                alt="A+ Plus TV logo"
                width={185}
                height={80}
                className={styles.profileSlideLogo}
              />
              <p className={styles.profileSlideEyebrow}>IN THE COMMUNITY</p>
            </div>
            <div className={styles.communityTitleBlock}>
              <h2 id="community-slide-title" className={styles.profileSlideTitle}>
                {community.title}
              </h2>
              <p className={styles.profileSlideSub}>
                {community.body}
              </p>
            </div>
          </div>

          {/* Two-column layout: Campaign Reach (left) & Event Footfalls (right) */}
          <div ref={mainGridRef} className={styles.communityMainGrid}>
            {/* Left column: Campaign Reach + Popup Trigger */}
            <div className={styles.communityCol}>
              <article className={styles.campaignDashedBox}>
                <div>
                  <div className={styles.communityBoxHead}>
                    <span
                      className={`${styles.participationCircleIcon} ${styles.circleTone_blue}`}
                      aria-hidden="true"
                    >
                      📢
                    </span>
                    <h3 className={styles.communityBoxTitle}>CAMPAIGN REACH</h3>
                  </div>

                  <ul className={styles.communityBarsList}>
                    {communityCampaignBars.map((item, idx) => (
                      <li key={item.name} className={styles.communityBarRow}>
                        <div className={styles.communityBarTop}>
                          <span className={styles.communityBarName}>{item.name}</span>
                          <span className={styles.communityBarMeta}>{item.duration}</span>
                        </div>
                        <div className={styles.communityBarTrackRow}>
                          <div className={styles.communityBarTrack} aria-hidden="true">
                            <div
                              ref={(el) => {
                                campaignFillRefs.current[idx] = el;
                              }}
                              className={`${styles.communityBarFill} ${styles[`fillTone_${item.tone}`]}`}
                              style={{ width: `${item.pct}%` }}
                            />
                          </div>
                          <span
                            ref={(el) => {
                              campaignValRefs.current[idx] = el;
                            }}
                            className={`${styles.communityBarVal} ${styles[`metricTone_${item.tone}`]}`}
                          >
                            {item.value}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className={styles.communityGalleryTriggerRow}>
                  <button
                    type="button"
                    onClick={(event) =>
                      onOpenGallery(
                        {
                          id: "community-campaigns",
                          eyebrow: "IN THE COMMUNITY · CAMPAIGN REACH",
                          groupTitle: "Participation Campaign Highlights",
                          photos: communityCampaignPhotos,
                          initialIndex: 0,
                        },
                        event.currentTarget,
                      )
                    }
                    disabled={!communityCampaignPhotos.length}
                    className={`${styles.photoPopupTriggerBtn} ${styles.triggerTone_blue}`}
                  >
                    <span className={styles.triggerThumbStack} aria-hidden="true">
                      {communityCampaignPhotos.map((photo) => (
                        <span key={photo.src} className={styles.triggerThumbItem}>
                          <Image
                            src={sitePath(photo.src)}
                            alt=""
                            width={48}
                            height={36}
                            className={styles.triggerThumbImg}
                          />
                        </span>
                      ))}
                    </span>
                    <span className={styles.triggerBtnTextCol}>
                      <span className={styles.triggerBtnTitle}>
                        View Campaign Photos
                      </span>
                      <span className={styles.triggerBtnSub}>
                        {communityCampaignPhotos.length ? `${communityCampaignPhotos.length} campaign winner highlights` : "No campaign photos yet"}
                      </span>
                    </span>
                    <span className={styles.triggerBtnActionPill} aria-hidden="true">
                      <span>Open Gallery</span>
                      <span className={styles.triggerBtnArrow}>↗</span>
                    </span>
                  </button>
                </div>
              </article>
            </div>

            {/* Right column: Event Footfalls + Popup Trigger */}
            <div className={styles.communityCol}>
              <article className={styles.eventDashedBox}>
                <div>
                  <div className={styles.communityBoxHead}>
                    <span
                      className={`${styles.participationCircleIcon} ${styles.circleTone_teal}`}
                      aria-hidden="true"
                    >
                      🎪
                    </span>
                    <h3 className={styles.communityBoxTitle}>EVENT FOOTFALLS</h3>
                  </div>

                  <ul className={styles.communityBarsList}>
                    {communityEventBars.map((item, idx) => (
                      <li key={item.label} className={styles.communityBarRow}>
                        <div className={styles.communityBarTop}>
                          <span className={styles.communityBarName}>{item.label}</span>
                          <span className={styles.communityBarMeta}>{item.venue}</span>
                        </div>
                        <div className={styles.communityBarTrackRow}>
                          <div className={styles.communityBarTrack} aria-hidden="true">
                            <div
                              ref={(el) => {
                                eventFillRefs.current[idx] = el;
                              }}
                              className={`${styles.communityBarFill} ${styles[`fillTone_${item.tone}`]}`}
                              style={{ width: `${item.pct}%` }}
                            />
                          </div>
                          <span
                            ref={(el) => {
                              eventValRefs.current[idx] = el;
                            }}
                            className={`${styles.communityBarVal} ${styles[`metricTone_${item.tone}`]}`}
                          >
                            {item.value}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className={styles.communityGalleryTriggerRow}>
                  <button
                    type="button"
                    onClick={(event) =>
                      onOpenGallery(
                        {
                          id: "community-events",
                          eyebrow: "IN THE COMMUNITY · EVENT FOOTFALLS",
                          groupTitle: "In-Person Festival & Event Moments",
                          photos: communityEventPhotos,
                          initialIndex: 0,
                        },
                        event.currentTarget,
                      )
                    }
                    disabled={!communityEventPhotos.length}
                    className={`${styles.photoPopupTriggerBtn} ${styles.triggerTone_teal}`}
                  >
                    <span className={styles.triggerThumbStack} aria-hidden="true">
                      {communityEventPhotos.map((photo) => (
                        <span key={photo.src} className={styles.triggerThumbItem}>
                          <Image
                            src={sitePath(photo.src)}
                            alt=""
                            width={48}
                            height={36}
                            className={styles.triggerThumbImg}
                          />
                        </span>
                      ))}
                    </span>
                    <span className={styles.triggerBtnTextCol}>
                      <span className={styles.triggerBtnTitle}>
                        View Event Photos
                      </span>
                      <span className={styles.triggerBtnSub}>
                        {communityEventPhotos.length ? `${communityEventPhotos.length} festival moments` : "No event photos yet"}
                      </span>
                    </span>
                    <span className={styles.triggerBtnActionPill} aria-hidden="true">
                      <span>Open Gallery</span>
                      <span className={styles.triggerBtnArrow}>↗</span>
                    </span>
                  </button>
                </div>
              </article>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---- Section 6: PROJECTS WITH PURPOSE — We turn media into meaningful impact. ---- */





function PurposeProjectCard({
  proj,
  idx,
  isExpanded,
  onExpand,
  onOpenGallery,
}: {
  proj: InfoContent["projects"]["items"][number];
  idx: number;
  isExpanded: boolean;
  onExpand: () => void;
  onOpenGallery: (
    gallery: PhotoGalleryGroup,
    triggerEl?: HTMLElement | null,
  ) => void;
}) {
  const { projects: { items: purposeProjectsData } } = useInfoContent();
  const purposeGalleryPhotos: ReadonlyArray<GalleryPhotoItem> = purposeProjectsData.map(
  (proj) => ({
    src: proj.photo,
    alt: proj.photoAlt,
    width: proj.photoWidth,
    height: proj.photoHeight,
    title: proj.title,
    subtitle: `${proj.date} · ${proj.category}`,
    badge: proj.recognition,
    description: proj.body,
    tone: proj.tone,
  }),
);
  const { enabled: motionEnabled } = useInfoMotion();
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (!motionEnabled) {
      cardRef.current?.style.setProperty("--rx", "0deg");
      cardRef.current?.style.setProperty("--ry", "0deg");
    }
    return () => window.cancelAnimationFrame(rafRef.current);
  }, [motionEnabled]);

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== "mouse") return;
    const card = cardRef.current;
    if (!card) return;
    if (!motionEnabled) return;

    const rect = card.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
    const ny = (event.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;

    const rotateX = (-ny * 6.5).toFixed(2);
    const rotateY = (nx * 6.5).toFixed(2);
    const glowX = ((nx + 0.5) * 100).toFixed(1);
    const glowY = ((ny + 0.5) * 100).toFixed(1);

    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = window.requestAnimationFrame(() => {
      card.style.setProperty("--rx", `${rotateX}deg`);
      card.style.setProperty("--ry", `${rotateY}deg`);
      card.style.setProperty("--gx", `${glowX}%`);
      card.style.setProperty("--gy", `${glowY}%`);
    });
  }

  function handlePointerLeave() {
    const card = cardRef.current;
    if (!card) return;
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    card.style.setProperty("--rx", "0deg");
    card.style.setProperty("--ry", "0deg");
  }

  return (
    <div className={styles.purposeColumn}>
      {/* Invisible sizer ensures all 3 cards in the row share the exact same resting height */}
      <div className={styles.purposeCardSizer} aria-hidden="true">
        <p className={styles.purposeCardTitle}>{proj.title}</p>
        <div className={styles.purposeAwardBox}>
          <span className={styles.purposeAwardIcon}>{proj.recognitionIcon}</span>
          <span className={styles.purposeAwardTitle}>{proj.recognition}</span>
        </div>
      </div>

      <button
        ref={cardRef}
        type="button"
        onClick={(event) => {
          if (!window.matchMedia("(min-width: 64rem)").matches && !isExpanded) {
            onExpand();
            return;
          }
          onOpenGallery(
            {
              id: "purpose-projects",
              eyebrow: `PROJECTS WITH PURPOSE · ${proj.category}`,
              groupTitle: "Meaningful Impact Initiatives",
              photos: purposeGalleryPhotos,
              initialIndex: idx,
            },
            event.currentTarget,
          );
        }}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        data-expanded={isExpanded}
        aria-expanded={isExpanded}
        aria-controls={`purpose-project-details-${idx}`}
        aria-haspopup="dialog"
        aria-label={`${proj.title} — ${proj.recognition}`}
        className={`${styles.purposeDashedCard} ${styles[`purposeBorder_${proj.tone}`]}`}
      >
        <span className={styles.programmeCardGlow} aria-hidden="true" />

        {/* Highlighted Project Title */}
        <h3 className={styles.purposeCardTitle}>{proj.title}</h3>

        {/* Highlighted Award / Recognition Badge */}
        <div
          className={`${styles.purposeAwardBox} ${styles[`purposeAward_${proj.tone}`]}`}
        >
          <span className={styles.purposeAwardIcon} aria-hidden="true">
            {proj.recognitionIcon}
          </span>
          <span className={styles.purposeAwardTitle}>{proj.recognition}</span>
        </div>

        {/* Expandable Description & Footer on Hover (Programme Card Effect) */}
        <div id={`purpose-project-details-${idx}`} className={styles.purposeDetailsReveal}>
          <div className={styles.programmeRevealInner}>
            <p className={styles.purposeCardBody}>{proj.body}</p>

            <div className={styles.programmeCardFooter}>
              <span className={styles.purposeFooterHint}>
                Community Initiative
              </span>
              <span className={styles.exploreIndicator} aria-hidden="true">
                <span className={styles.exploreIndicatorText}>
                  View Project Photo
                </span>
                <span className={styles.exploreIndicatorArrow}>→</span>
              </span>
            </div>
          </div>
        </div>
      </button>
    </div>
  );
}

function ProjectsWithPurpose({
  onOpenGallery,
}: {
  onOpenGallery: (
    gallery: PhotoGalleryGroup,
    triggerEl?: HTMLElement | null,
  ) => void;
}) {
  const { projects } = useInfoContent();
  const purposeProjectsData = projects.items;
  const [expandedProjectIndex, setExpandedProjectIndex] = useState<number | null>(null);
  return (
    <section
      id="projects-with-purpose"
      className={`${styles.section} ${styles.purposeSection}`}
      aria-labelledby="purpose-slide-title"
    >
      <div className={styles.sectionInner}>
        <div className={styles.purposeShowcase}>
          <div className={styles.purposeHeader}>
            <Image
              src={sitePath("/images/about_us/profile/aplus-tv-full-logo.webp")}
              alt="A+ Plus TV logo"
              width={185}
              height={80}
              className={styles.profileSlideLogo}
            />
            <p className={styles.profileSlideEyebrow}>PROJECTS WITH PURPOSE</p>
            <h2 id="purpose-slide-title" className={styles.profileSlideTitle}>
              {projects.title}
            </h2>
            <p className={styles.profileSlideSub}>
              {projects.body}
            </p>
          </div>

          <div className={styles.purposeColumnsGrid}>
            {purposeProjectsData.map((proj, idx) => (
              <PurposeProjectCard
                key={proj.title}
                proj={proj}
                idx={idx}
                isExpanded={expandedProjectIndex === idx}
                onExpand={() => setExpandedProjectIndex(idx)}
                onOpenGallery={onOpenGallery}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------- Section 4: Programmes ------------------------- */

function Programmes({
  activeCategory,
  onCategoryChange,
  searchQuery,
  onSearchChange,
  onSelectProgramme,
}: {
  activeCategory: ProgrammeFilterCategory;
  onCategoryChange: (category: ProgrammeFilterCategory) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSelectProgramme: (
    programme: ProgrammeItem,
    triggerEl?: HTMLElement | null,
    videoMode?: "none" | "trailer" | "programme",
  ) => void;
}) {
  const { programmes: { copy: programmeCopy, featured: featuredProgrammes, overview: overviewProgrammes } } = useInfoContent();
  const [expandedProgrammeId, setExpandedProgrammeId] = useState<string | null>(null);
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const categoryCounts = useMemo(() => {
    const counts: Record<ProgrammeFilterCategory, number> = {
      "All Programmes": featuredProgrammes.length,
      Education: 0,
      Entertainment: 0,
      "Arts & Creativity": 0,
      "Music & Talent": 0,
      Family: 0,
      "Health & Wellbeing": 0,
    };
    featuredProgrammes.forEach((programme) => {
      programme.categories.forEach((cat) => {
        counts[cat] += 1;
      });
    });
    return counts;
  }, [featuredProgrammes]);

  const filteredProgrammes = useMemo(() => {
    return featuredProgrammes.filter((programme) => {
      const matchesCategory =
        activeCategory === "All Programmes" ||
        programme.categories.includes(activeCategory);
      const matchesQuery =
        !normalizedQuery ||
        programme.name.toLowerCase().includes(normalizedQuery) ||
        programme.genre.toLowerCase().includes(normalizedQuery) ||
        programme.targetAudience.toLowerCase().includes(normalizedQuery) ||
        programme.synopsis.toLowerCase().includes(normalizedQuery);
      return matchesCategory && matchesQuery;
    });
  }, [activeCategory, normalizedQuery, featuredProgrammes]);

  const filteredOverviewProgrammes = useMemo(() => {
    return overviewProgrammes.filter((programme) => {
      const matchesCategory =
        activeCategory === "All Programmes" ||
        programme.categories.includes(activeCategory);
      const matchesQuery =
        !normalizedQuery ||
        programme.name.toLowerCase().includes(normalizedQuery) ||
        programme.genre.toLowerCase().includes(normalizedQuery);
      return matchesCategory && matchesQuery;
    });
  }, [activeCategory, normalizedQuery, overviewProgrammes]);

  return (
    <section
      id="programmes"
      className={`${styles.section} ${styles.sectionTint}`}
      aria-labelledby="programmes-title"
    >
      <div className={styles.sectionInner}>
        <SectionHeading
          id="programmes-title"
          eyebrow={programmeCopy.eyebrow}
          title={programmeCopy.title}
          body={programmeCopy.body}
        />

        <div className={styles.programmeToolbar} data-about-reveal>
          <div
            className={styles.filterPills}
            role="group"
            aria-label="Filter programmes by category"
          >
            {programmeFilterOptions.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => onCategoryChange(category)}
                aria-pressed={activeCategory === category}
                className={`${styles.filterPill} ${
                  activeCategory === category ? styles.filterPillActive : ""
                }`}
              >
                <span>{category}</span>
                <span className={styles.filterPillCount} aria-hidden="true">
                  {categoryCounts[category]}
                </span>
              </button>
            ))}
          </div>

          <div className={styles.searchWrap}>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search programmes, genres or ages..."
              aria-label="Search programmes"
              className={styles.searchInput}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className={styles.searchClear}
                aria-label="Clear search"
              >
                Clear
              </button>
            ) : null}
          </div>
        </div>

        {filteredProgrammes.length === 0 ? (
          <div className={styles.emptyState}>
            <p className={styles.emptyTitle}>
              No programmes match &ldquo;{searchQuery || activeCategory}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => {
                onCategoryChange("All Programmes");
                onSearchChange("");
              }}
              className={styles.ghostButton}
            >
              Reset filters
            </button>
          </div>
        ) : (
          <ul className={styles.programmeGrid}>
            {filteredProgrammes.map((programme) => (
              <ProgrammeCard
                key={programme.id}
                programme={programme}
                isExpanded={expandedProgrammeId === programme.id}
                onExpand={() => setExpandedProgrammeId(programme.id)}
                onSelect={onSelectProgramme}
              />
            ))}
          </ul>
        )}

        {filteredOverviewProgrammes.length > 0 ? (
          <div className={styles.alsoOn}>
            <div className={styles.alsoHeader}>
              <div>
                <h3 className={styles.alsoTitle}>{programmeCopy.alsoTitle}</h3>
                <p className={styles.alsoSubtitle}>{programmeCopy.alsoSubtitle}</p>
              </div>
              <Link href="/watch" className={styles.alsoWatchLink}>
                Check daily broadcast times on Watch page →
              </Link>
            </div>
            <ul className={styles.overviewChipGrid}>
              {filteredOverviewProgrammes.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={(event) => onSelectProgramme(item, event.currentTarget)}
                    className={`${styles.overviewCardBtn} ${accentClass[item.accent]}`}
                  >
                    <span className={styles.overviewCardEmoji} aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className={styles.overviewCardBody}>
                      <span className={styles.overviewCardName}>{item.name}</span>
                      <span className={styles.overviewCardMeta}>
                        {item.categories[0]} · View details →
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/* --------------------- Interactive 3D Programme Card --------------------- */

function ProgrammeCard({
  programme,
  isExpanded,
  onExpand,
  onSelect,
}: {
  programme: ProgrammeItem;
  isExpanded: boolean;
  onExpand: () => void;
  onSelect: (
    programme: ProgrammeItem,
    triggerEl?: HTMLElement | null,
    videoMode?: "none" | "trailer" | "programme",
  ) => void;
}) {
  const { enabled: motionEnabled } = useInfoMotion();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number>(0);
  const [isVideoActive, setIsVideoActive] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!motionEnabled) {
      video?.pause();
      cardRef.current?.style.setProperty("--rx", "0deg");
      cardRef.current?.style.setProperty("--ry", "0deg");
    }
    return () => {
      window.cancelAnimationFrame(rafRef.current);
      video?.pause();
    };
  }, [motionEnabled]);

  useEffect(() => {
    if (!isExpanded && !window.matchMedia("(min-width: 64rem)").matches) {
      videoRef.current?.pause();
      if (videoRef.current) videoRef.current.currentTime = 0;
    }
  }, [isExpanded]);

  function startHoverVideo() {
    if (!motionEnabled || !programme.previewVideoUrl) return;
    setIsVideoActive(true);
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
  }

  function stopHoverVideo() {
    setIsVideoActive(false);
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.currentTime = 0;
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const card = cardRef.current;
    if (!card) return;
    if (!motionEnabled) return;

    const rect = card.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
    const ny = (event.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;

    const rotateX = (-ny * 6.5).toFixed(2);
    const rotateY = (nx * 6.5).toFixed(2);
    const glowX = ((nx + 0.5) * 100).toFixed(1);
    const glowY = ((ny + 0.5) * 100).toFixed(1);

    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = window.requestAnimationFrame(() => {
      card.style.setProperty("--rx", `${rotateX}deg`);
      card.style.setProperty("--ry", `${rotateY}deg`);
      card.style.setProperty("--gx", `${glowX}%`);
      card.style.setProperty("--gy", `${glowY}%`);
    });
  }

  function handlePointerLeave() {
    stopHoverVideo();
    const card = cardRef.current;
    if (!card) return;
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    card.style.setProperty("--rx", "0deg");
    card.style.setProperty("--ry", "0deg");
  }

  return (
    <li className={styles.programmeGridItem}>
      {/* Invisible layout sizer so the grid row stays at compact (photo + title) height when a card expands on hover */}
      <div className={styles.programmeCardSizer} aria-hidden="true">
        <div className={styles.programmeArtworkWrap} />
        <div className={styles.programmeCardBody}>
          <p className={styles.programmeName}>{programme.name}</p>
        </div>
      </div>

      <div
        ref={cardRef}
        onMouseEnter={startHoverVideo}
        onMouseLeave={stopHoverVideo}
        onFocus={startHoverVideo}
        onBlur={stopHoverVideo}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        role="group"
        aria-label={programme.name}
        data-expanded={isExpanded}
        className={`${styles.programmeCard} ${accentClass[programme.accent]}`}
      >
        <button
          type="button"
          className={styles.programmeCardSelect}
          aria-expanded={isExpanded}
          aria-controls={`programme-details-${programme.id}`}
          aria-label={`${programme.name} — ${programme.genre}. Preview programme details`}
          onClick={(event) => {
            if (!window.matchMedia("(min-width: 64rem)").matches) {
              onExpand();
              startHoverVideo();
              return;
            }
            stopHoverVideo();
            onSelect(programme, event.currentTarget);
          }}
        />
        <span className={styles.programmeCardGlow} aria-hidden="true" />

        <div className={styles.programmeArtworkWrap}>
          {programme.artworkImage ? (
            <Image
              src={sitePath(programme.artworkImage)}
              alt={`${programme.name} original programme artwork`}
              width={512}
              height={288}
              sizes="(min-width: 1312px) 23vw, (min-width: 992px) 30vw, (min-width: 608px) 46vw, 94vw"
              className={styles.programmeArtworkImg}
            />
          ) : (
            <div className={styles.programmeFallbackBanner}>
              <span className={styles.programmeInitial}>{programme.monogram}</span>
            </div>
          )}

          {programme.previewVideoUrl ? (
            <video
              ref={videoRef}
              src={sitePath(programme.previewVideoUrl)}
              onPause={() => setIsVideoActive(false)}
              muted
              loop
              playsInline
              preload="none"
              aria-hidden="true"
              className={`${styles.programmeHoverVideo} ${
                isVideoActive ? styles.programmeHoverVideoActive : ""
              }`}
            />
          ) : null}

          <div className={styles.programmeArtworkOverlay} aria-hidden="true" />

          <span className={styles.programmeCategoryPill}>
            {programme.categories[0]}
          </span>

          {programme.trailerUrl || programme.watchProgrammeUrl ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                stopHoverVideo();
                onSelect(
                  programme,
                  event.currentTarget,
                  programme.trailerUrl ? "trailer" : "programme",
                );
              }}
              className={styles.programmeVideoBadge}
              aria-label={`Play ${programme.name} video`}
            >
              ▶ Play Video
            </button>
          ) : null}
        </div>

        <div className={styles.programmeCardBody}>
          <div className={styles.programmeGenreReveal}>
            <div className={styles.programmeRevealInner}>
              <p className={styles.programmeGenreLabel}>{programme.genre}</p>
            </div>
          </div>

          <h3 className={styles.programmeName}>{programme.name}</h3>

          <div id={`programme-details-${programme.id}`} className={styles.programmeDetailsReveal}>
            <div className={styles.programmeRevealInner}>
              <p className={styles.programmeText}>{programme.shortDescription}</p>

              <div className={styles.programmeCardFooter}>
                <div className={styles.programmeMetaPills}>
                  {programme.runningTime ? (
                    <span className={styles.programmeMetaTag}>
                      ⏱ {programme.runningTime.replace(" (provisional)", "")}
                    </span>
                  ) : null}
                  {programme.freshEpisodes ? (
                    <span className={styles.programmeMetaTag}>
                      📅 {programme.freshEpisodes}
                    </span>
                  ) : null}
                </div>

                <button
                  type="button"
                  className={`${styles.exploreIndicator} ${styles.programmeExploreButton}`}
                  tabIndex={isExpanded ? 0 : -1}
                  aria-haspopup="dialog"
                  aria-label={`Explore ${programme.name}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    stopHoverVideo();
                    onSelect(programme, event.currentTarget);
                  }}
                >
                  <span className={styles.exploreIndicatorText}>
                    Explore Programme
                  </span>
                  <span className={styles.exploreIndicatorArrow}>→</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}

/* ---------------------- Programme Synopsis Modal ------------------------- */

function toEmbedVideoUrl(rawUrl: string): string | null {
  const embedUrl = safeEmbedVideoUrl(rawUrl);
  if (!embedUrl) return null;
  if (embedUrl.startsWith("https://www.youtube-nocookie.com/embed/")) {
    return `${embedUrl}&autoplay=1`;
  }
  return embedUrl;
}

function ProgrammeModal({
  programme,
  initialVideoMode = "none",
  isClosing,
  onClose,
}: {
  programme: ProgrammeItem;
  initialVideoMode?: "none" | "trailer" | "programme";
  isClosing: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [activeMediaView, setActiveMediaView] = useState<"artwork" | "scene">("artwork");
  const [activeVideoMode, setActiveVideoMode] = useState<"none" | "trailer" | "programme">(
    initialVideoMode,
  );

  const playInlineVideo = (mode: "trailer" | "programme") => {
    setActiveVideoMode(mode);
    scrollBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const activeVideoRawUrl =
    activeVideoMode === "trailer"
      ? programme.trailerUrl
      : activeVideoMode === "programme"
        ? programme.watchProgrammeUrl
        : undefined;
  const activeEmbedUrl = activeVideoRawUrl ? toEmbedVideoUrl(activeVideoRawUrl) : null;
  const hasAnyVideo = Boolean(programme.trailerUrl || programme.watchProgrammeUrl);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const hasSecondaryImage = Boolean(programme.secondaryImage);

  return (
    <div
      className={`${styles.modalBackdrop} ${
        isClosing ? styles.modalBackdropClosing : ""
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="programme-modal-title"
      aria-describedby="programme-modal-synopsis"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`${styles.modalCard} ${accentClass[programme.accent]} ${
          isClosing ? styles.modalCardClosing : ""
        }`}
      >
        <div ref={scrollBodyRef} className={styles.modalScrollBody}>
          {/* Top Modal Header */}
          <div className={styles.modalHeader}>
          <div className={styles.modalHeaderMeta}>
            <div className={styles.modalBadgeRow}>
              <span className={styles.modalGenreBadge}>{programme.genre}</span>
              {programme.categories.map((cat) => (
                <span key={cat} className={styles.modalCategoryChip}>
                  {cat}
                </span>
              ))}
            </div>
            <h2 id="programme-modal-title" className={styles.modalTitle}>
              {programme.name}
            </h2>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close programme details"
            className={styles.modalClose}
          >
            ×
          </button>
        </div>

        {/* Visual Banner / Inline Video Player & Original Artwork Showcase */}
        {programme.artworkImage || hasAnyVideo ? (
          <div className={styles.modalShowcase}>
            {hasAnyVideo ? (
              <div
                className={styles.modalMediaModeBar}
                role="tablist"
                aria-label="Programme media view"
              >
                {programme.artworkImage ? (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeVideoMode === "none"}
                    onClick={() => setActiveVideoMode("none")}
                    className={`${styles.modalMediaModeBtn} ${
                      activeVideoMode === "none" ? styles.modalMediaModeBtnActive : ""
                    }`}
                  >
                    🖼️ Programme Photos
                  </button>
                ) : null}
                {programme.trailerUrl ? (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeVideoMode === "trailer"}
                    onClick={() => setActiveVideoMode("trailer")}
                    className={`${styles.modalMediaModeBtn} ${
                      activeVideoMode === "trailer" ? styles.modalMediaModeBtnActive : ""
                    }`}
                  >
                    ▶ Watch Trailer
                  </button>
                ) : null}
                {programme.watchProgrammeUrl ? (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeVideoMode === "programme"}
                    onClick={() => setActiveVideoMode("programme")}
                    className={`${styles.modalMediaModeBtn} ${
                      activeVideoMode === "programme" ? styles.modalMediaModeBtnActive : ""
                    }`}
                  >
                    📺 Watch Programme
                  </button>
                ) : null}
              </div>
            ) : null}

            {activeEmbedUrl ? (
              <div className={styles.modalVideoStage}>
                <div className={styles.modalVideoFrame}>
                  <iframe
                    key={activeEmbedUrl}
                    src={activeEmbedUrl}
                    title={`${programme.name} — ${
                      activeVideoMode === "trailer" ? "Programme Trailer" : "Programme Video"
                    }`}
                    className={styles.modalVideoIframe}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                  />
                </div>
                <div className={styles.modalVideoCaptionBar}>
                  <span className={styles.modalMediaCaption}>
                    {activeVideoMode === "trailer"
                      ? `Playing ${programme.name} — Official Trailer`
                      : `Playing ${programme.name} — Programme Episode Preview`}
                  </span>
                  {programme.artworkImage ? (
                    <button
                      type="button"
                      onClick={() => setActiveVideoMode("none")}
                      className={styles.modalBackToPhotosBtn}
                    >
                      ← Back to Photos
                    </button>
                  ) : null}
                </div>
              </div>
            ) : programme.artworkImage ? (
              <>
                <div
                  className={`${styles.modalShowcaseGrid} ${
                    hasSecondaryImage ? styles.modalShowcaseDual : styles.modalShowcaseSingle
                  }`}
                >
                  <figure
                    className={`${styles.modalMediaFigure} ${
                      activeMediaView === "artwork" ? styles.modalMediaActive : ""
                    }`}
                  >
                    <div className={styles.modalImageFrame}>
                      <Image
                        src={sitePath(programme.artworkImage)}
                        alt={`${programme.name} official programme logo and artwork`}
                        width={640}
                        height={360}
                        sizes="(min-width: 768px) 440px, 92vw"
                        className={styles.modalArtworkImg}
                      />
                      {hasAnyVideo ? (
                        <button
                          type="button"
                          onClick={() =>
                            playInlineVideo(
                              programme.trailerUrl ? "trailer" : "programme",
                            )
                          }
                          className={styles.modalArtworkPlayOverlay}
                          aria-label={`Play ${programme.name} video`}
                        >
                          <span className={styles.modalArtworkPlayCircle} aria-hidden="true">
                            ▶
                          </span>
                          <span className={styles.modalArtworkPlayLabel}>
                            {programme.trailerUrl ? "Play Trailer" : "Play Programme"}
                          </span>
                        </button>
                      ) : null}
                    </div>
                    <figcaption className={styles.modalMediaCaption}>
                      Original Programme Artwork
                    </figcaption>
                  </figure>

                  {programme.secondaryImage ? (
                    <figure
                      className={`${styles.modalMediaFigure} ${
                        activeMediaView === "scene" ? styles.modalMediaActive : ""
                      }`}
                    >
                      <div className={styles.modalImageFrame}>
                        <Image
                          src={sitePath(programme.secondaryImage)}
                          alt={`${programme.name} studio and programme preview`}
                          width={640}
                          height={360}
                          sizes="(min-width: 768px) 440px, 92vw"
                          className={styles.modalArtworkImg}
                        />
                      </div>
                      <figcaption className={styles.modalMediaCaption}>
                        Programme Studio &amp; Scene Preview
                      </figcaption>
                    </figure>
                  ) : null}
                </div>

                {hasSecondaryImage ? (
                  <div className={styles.modalMobileMediaTabs} role="group" aria-label="Switch programme image">
                    <button
                      type="button"
                      onClick={() => setActiveMediaView("artwork")}
                      aria-pressed={activeMediaView === "artwork"}
                      className={`${styles.modalMediaTab} ${
                        activeMediaView === "artwork" ? styles.modalMediaTabActive : ""
                      }`}
                    >
                      Programme Logo
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveMediaView("scene")}
                      aria-pressed={activeMediaView === "scene"}
                      className={`${styles.modalMediaTab} ${
                        activeMediaView === "scene" ? styles.modalMediaTabActive : ""
                      }`}
                    >
                      Studio Preview
                    </button>
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        ) : (
          <div className={styles.modalOverviewBanner}>
            <span className={styles.modalOverviewEmoji} aria-hidden="true">
              {programme.icon}
            </span>
            <div>
              <p className={styles.modalOverviewTag}>
                A+ TV 2026 Concept Proposal · Overview Entry
              </p>
              <p className={styles.modalOverviewSub}>
                Listed in the Page 2 programme line-up (“One Channel. Endless Possibilities.”)
              </p>
            </div>
          </div>
        )}

        {/* Two-Column Content Body */}
        <div className={styles.modalTwoColumn}>
          {/* Left Column: Full Synopsis & Verified Action Buttons */}
          <div className={styles.modalMainCol}>
            <h3 className={styles.modalSectionLabel}>Programme Synopsis</h3>
            <p id="programme-modal-synopsis" className={styles.modalSynopsis}>
              {programme.synopsis}
            </p>

            <div className={styles.modalAudienceRow}>
              <span className={styles.modalAudienceTitle}>Designed for:</span>
              {programme.audiences.map((aud) => (
                <span key={aud} className={styles.categoryAudienceTag}>
                  {aud}
                </span>
              ))}
            </div>

            <div className={styles.modalActionsBlock}>
              {programme.trailerUrl ? (
                <button
                  type="button"
                  onClick={() => playInlineVideo("trailer")}
                  className={
                    activeVideoMode === "trailer"
                      ? styles.modalPrimaryActionBtn
                      : styles.modalPrimaryActionBtn
                  }
                >
                  <span aria-hidden="true">▶</span>{" "}
                  {activeVideoMode === "trailer" ? "Playing Trailer" : "Watch Trailer"}
                </button>
              ) : null}

              {programme.watchProgrammeUrl ? (
                <button
                  type="button"
                  onClick={() => playInlineVideo("programme")}
                  className={
                    programme.trailerUrl && activeVideoMode !== "programme"
                      ? styles.modalSecondaryActionBtn
                      : styles.modalPrimaryActionBtn
                  }
                >
                  <span aria-hidden="true">📺</span>{" "}
                  {activeVideoMode === "programme"
                    ? "Playing Programme"
                    : "Watch Programme"}
                </button>
              ) : null}

              {programme.ctaHref ? (
                <Link
                  href={safeHref(programme.ctaHref)}
                  className={styles.modalSecondaryActionBtn}
                  onClick={onClose}
                >
                  {programme.ctaLabel ?? "Participate"} →
                </Link>
              ) : null}

              <Link
                href="/watch"
                className={styles.modalGhostActionLink}
                onClick={onClose}
              >
                View Live Broadcast Guide →
              </Link>
            </div>
          </div>

          {/* Right Column: Structured Metadata & Readable Airing Schedule */}
          <div className={styles.modalSideCol}>
            <div className={styles.modalSpecsCard}>
              <h3 className={styles.modalSectionLabel}>Programme Details</h3>
              <dl className={styles.modalSpecsList}>
                <div className={`${styles.modalSpecRow} ${styles.modalSpecRowFull}`}>
                  <dt>Target Audience</dt>
                  <dd>{programme.targetAudience}</dd>
                </div>
                <div className={`${styles.modalSpecRow} ${styles.modalSpecRowFull}`}>
                  <dt>Genre</dt>
                  <dd>{programme.genre}</dd>
                </div>
                {programme.runningTime ? (
                  <div
                    className={`${styles.modalSpecRow} ${
                      !programme.freshEpisodes ? styles.modalSpecRowFull : ""
                    }`}
                  >
                    <dt>Running Time</dt>
                    <dd>{programme.runningTime}</dd>
                  </div>
                ) : null}
                {programme.freshEpisodes ? (
                  <div
                    className={`${styles.modalSpecRow} ${
                      !programme.runningTime ? styles.modalSpecRowFull : ""
                    }`}
                  >
                    <dt>Fresh Episodes</dt>
                    <dd>{programme.freshEpisodes}</dd>
                  </div>
                ) : null}
                {programme.placement ? (
                  <div className={`${styles.modalSpecRow} ${styles.modalSpecRowFull}`}>
                    <dt>Programme Airing Placement</dt>
                    <dd>{programme.placement}</dd>
                  </div>
                ) : null}
              </dl>
            </div>

            {programme.airingSchedule && programme.airingSchedule.length > 0 ? (
              <div className={styles.modalScheduleCard}>
                <div className={styles.modalScheduleHead}>
                  <h3 className={styles.modalSectionLabel}>Airing Schedule</h3>
                  <span className={styles.modalProposalBadge}>2026 Proposal</span>
                </div>
                <ul className={styles.modalScheduleList}>
                  {programme.airingSchedule.map((slot) => {
                    const parts = slot.split("·").map((part) => part.trim());
                    const dayPart = parts[0] ?? slot;
                    const timePart = parts.slice(1).join(" · ");
                    return (
                      <li key={slot} className={styles.modalScheduleItem}>
                        <span className={styles.modalScheduleDay}>{dayPart}</span>
                        {timePart ? (
                          <span className={styles.modalScheduleTime}>{timePart}</span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                <p className={styles.modalScheduleDisclaimer}>
                  Proposed slots from the A+ TV 2026 Concept Proposal. Visit our{" "}
                  <Link href="/watch" onClick={onClose}>
                    Watch page
                  </Link>{" "}
                  for today&apos;s live schedule on Dialog TV Channel 48 &amp; Dialog Play.
                </p>
              </div>
            ) : (
              <div className={styles.modalScheduleCard}>
                <h3 className={styles.modalSectionLabel}>Broadcast Availability</h3>
                <p className={styles.modalScheduleDisclaimer}>
                  Check our{" "}
                  <Link href="/watch" onClick={onClose}>
                    Watch page
                  </Link>{" "}
                  for live daily broadcast times on Dialog TV Channel 48 and Dialog Play.
                </p>
              </div>
            )}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------- Smooth Photo Gallery Lightbox Modal --------------- */

function PhotoGalleryModal({
  gallery,
  isClosing,
  onClose,
}: {
  gallery: PhotoGalleryGroup;
  isClosing: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const [currentIndex, setCurrentIndex] = useState<number>(() =>
    Math.max(0, Math.min(gallery.photos.length - 1, gallery.initialIndex)),
  );
  const [transitionDir, setTransitionDir] = useState<"next" | "prev" | "fade">("fade");

  const totalPhotos = gallery.photos.length;
  const activePhoto = gallery.photos[currentIndex] ?? gallery.photos[0];

  const goPrev = useCallback(() => {
    if (totalPhotos <= 1) return;
    setTransitionDir("prev");
    setCurrentIndex((prev) => (prev - 1 + totalPhotos) % totalPhotos);
  }, [totalPhotos]);

  const goNext = useCallback(() => {
    if (totalPhotos <= 1) return;
    setTransitionDir("next");
    setCurrentIndex((prev) => (prev + 1) % totalPhotos);
  }, [totalPhotos]);

  const selectIndex = useCallback(
    (index: number) => {
      if (index === currentIndex) return;
      setTransitionDir(index > currentIndex ? "next" : "prev");
      setCurrentIndex(index);
    },
    [currentIndex],
  );

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
        return;
      }
      if (event.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [goNext, goPrev, onClose]);

  if (!activePhoto) return null;

  return (
    <div
      className={`${styles.galleryModalBackdrop} ${
        isClosing ? styles.galleryModalBackdropClosing : ""
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="gallery-modal-title"
      aria-describedby="gallery-modal-desc"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`${styles.galleryModalCard} ${
          isClosing ? styles.galleryModalCardClosing : ""
        }`}
      >
        <div className={styles.galleryModalScroll}>
          {/* Top Header */}
          <div className={styles.galleryModalHeader}>
            <div className={styles.galleryModalHeadMeta}>
              <div className={styles.galleryModalEyebrowRow}>
                <span className={styles.galleryModalEyebrow}>
                  {gallery.eyebrow}
                </span>
                <span className={styles.galleryModalCounter}>
                  {currentIndex + 1} / {totalPhotos}
                </span>
              </div>
              <h2 id="gallery-modal-title" className={styles.galleryModalTitle}>
                {activePhoto.title}
              </h2>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close photo gallery"
              className={styles.modalClose}
            >
              ×
            </button>
          </div>

          {/* Interactive Cinema Photo Stage */}
          <div
            className={styles.galleryStageFrame}
            onTouchStart={(e) => {
              touchStartXRef.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              const startX = touchStartXRef.current;
              touchStartXRef.current = null;
              if (startX === null) return;
              const endX = e.changedTouches[0]?.clientX ?? startX;
              const deltaX = endX - startX;
              if (Math.abs(deltaX) > 42) {
                if (deltaX < 0) goNext();
                else goPrev();
              }
            }}
          >
            {/* Ambient blurred backdrop matching active photo */}
            <div
              key={`ambient-${activePhoto.src}`}
              className={styles.galleryStageAmbient}
              style={{
                backgroundImage: `url("${sitePath(activePhoto.src)}")`,
              }}
              aria-hidden="true"
            />

            {/* Main Crisp Photo with directional spring transition */}
            <div
              key={activePhoto.src}
              className={`${styles.galleryStageMainWrap} ${
                transitionDir === "next"
                  ? styles.galleryStageAnimNext
                  : transitionDir === "prev"
                    ? styles.galleryStageAnimPrev
                    : styles.galleryStageAnimFade
              }`}
            >
              <Image
                src={sitePath(activePhoto.src)}
                alt={activePhoto.alt}
                width={activePhoto.width}
                height={activePhoto.height}
                sizes="(min-width: 960px) 780px, 94vw"
                className={styles.galleryStageMainImg}
              />
            </div>

            {totalPhotos > 1 ? (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous photo"
                  className={`${styles.galleryNavBtn} ${styles.galleryNavPrev}`}
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next photo"
                  className={`${styles.galleryNavBtn} ${styles.galleryNavNext}`}
                >
                  ›
                </button>
              </>
            ) : null}
          </div>

          {/* Photo Caption & Details Bar */}
          <div className={styles.galleryCaptionCard}>
            <div className={styles.galleryCaptionTopRow}>
              <span className={styles.galleryCaptionSub}>
                {activePhoto.subtitle}
              </span>
              <span
                className={`${styles.galleryCaptionBadge} ${styles[`galleryBadge_${activePhoto.tone}`]}`}
              >
                {activePhoto.badge}
              </span>
            </div>
            <p id="gallery-modal-desc" className={styles.galleryCaptionDesc}>
              {activePhoto.description}
            </p>
          </div>

          {/* Interactive Thumbnail Strip */}
          {totalPhotos > 1 ? (
            <div
              className={styles.galleryThumbStrip}
              role="tablist"
              aria-label="Gallery photos"
            >
              {gallery.photos.map((photo, idx) => {
                const isActive = idx === currentIndex;
                return (
                  <button
                    key={photo.src}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => selectIndex(idx)}
                    className={`${styles.galleryThumbBtn} ${
                      isActive ? styles.galleryThumbBtnActive : ""
                    }`}
                  >
                    <span className={styles.galleryThumbPreview}>
                      <Image
                        src={sitePath(photo.src)}
                        alt=""
                        width={96}
                        height={64}
                        className={styles.galleryThumbImg}
                      />
                    </span>
                    <span className={styles.galleryThumbMeta}>
                      <span className={styles.galleryThumbIndex}>
                        0{idx + 1}
                      </span>
                      <span className={styles.galleryThumbTitle}>
                        {photo.title}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* --------------------- Section 7: Client Network ------------------------- */

const CLIENT_WALL_WIDTH = 1280;
const CLIENT_WALL_HEIGHT = 616;

/**
 * Segmented [x, y, width, height] bounding boxes (in 1280×616 canvas space)
 * for all 73 client brand logos on client-network-logos.webp.
 */
const CLIENT_LOGO_BOXES: ReadonlyArray<readonly [number, number, number, number]> = [
  [982, 5, 71, 51],
  [867, 12, 111, 32],
  [688, 39, 82, 61],
  [448, 40, 82, 88],
  [888, 44, 79, 71],
  [530, 52, 131, 75],
  [781, 56, 85, 62],
  [24, 59, 156, 84],
  [202, 62, 97, 98],
  [331, 62, 95, 62],
  [1006, 98, 106, 54],
  [662, 109, 122, 51],
  [785, 126, 95, 89],
  [397, 128, 95, 83],
  [1097, 142, 112, 37],
  [496, 144, 120, 64],
  [0, 151, 116, 90],
  [998, 156, 93, 53],
  [134, 166, 98, 97],
  [256, 171, 136, 72],
  [634, 173, 145, 86],
  [1147, 216, 108, 57],
  [905, 220, 103, 68],
  [775, 229, 126, 59],
  [348, 231, 149, 45],
  [1012, 231, 97, 57],
  [685, 258, 83, 87],
  [24, 260, 143, 64],
  [173, 267, 89, 85],
  [272, 287, 108, 34],
  [1083, 291, 66, 61],
  [1155, 292, 77, 52],
  [771, 295, 91, 81],
  [415, 297, 108, 71],
  [877, 305, 67, 48],
  [945, 319, 104, 42],
  [10, 330, 137, 72],
  [311, 342, 96, 82],
  [1020, 351, 78, 65],
  [585, 353, 108, 65],
  [882, 360, 82, 40],
  [1148, 361, 97, 66],
  [183, 364, 114, 76],
  [413, 374, 100, 70],
  [896, 406, 99, 53],
  [44, 409, 136, 55],
  [508, 422, 137, 50],
  [1022, 426, 97, 39],
  [659, 439, 115, 55],
  [1122, 443, 145, 53],
  [271, 446, 112, 34],
  [899, 472, 89, 31],
  [1019, 479, 80, 43],
  [907, 512, 93, 46],
  [1141, 512, 109, 34],
  [760, 516, 131, 66],
  [1061, 554, 103, 49],
  [942, 565, 72, 47],
  [1092, 11, 76, 69],
  [1012, 60, 94, 42],
  [904, 128, 58, 56],
  [883, 184, 93, 32],
  [504, 228, 118, 58],
  [527, 288, 129, 58],
  [710, 384, 160, 50],
  [812, 433, 78, 71],
  [109, 466, 123, 60],
  [208, 497, 100, 79],
  [412, 452, 102, 94],
  [514, 491, 166, 55],
  [307, 548, 205, 68],
  [521, 548, 91, 68],
  [655, 536, 97, 78],
];

const CLIENT_LOGO_DATA = (() => {
  // Organic, non-boxy random cloud distribution of all 73 client brand positions
  const rows = [7, 10, 12, 13, 12, 11, 8]; // sums to 73
  const totalW = 1160;
  const totalH = 490;
  const rowWidths = [0.6, 0.84, 0.96, 1.02, 0.95, 0.85, 0.64];
  const rowXShift = [-22, 26, -18, 12, 22, -20, 15];
  const points: Array<{ x: number; y: number }> = [];

  let ptIdx = 0;
  rows.forEach((count, rIdx) => {
    const baseY = -totalH * 0.5 + (rIdx / (rows.length - 1)) * totalH;
    const rw = totalW * rowWidths[rIdx];
    for (let c = 0; c < count; c++) {
      const u = count > 1 ? c / (count - 1) : 0.5;
      const baseX = -rw * 0.5 + u * rw + rowXShift[rIdx];
      const archY =
        Math.sin(u * Math.PI) * (rIdx < 3 ? 18 : rIdx > 3 ? -18 : 6);
      const jx =
        Math.sin(ptIdx * 2.39996 + rIdx * 1.7) * 26 +
        Math.cos(c * 1.9 + rIdx * 3.1) * 14;
      const jy = Math.cos(ptIdx * 2.39996 + c * 2.3) * 24 + archY;
      points.push({ x: baseX + jx, y: baseY + jy });
      ptIdx++;
    }
  });

  // Deterministic relaxation pass so logos scatter organically without ever overlapping
  for (let iter = 0; iter < 30; iter++) {
    for (let i = 0; i < points.length; i++) {
      let fx = 0;
      let fy = 0;
      for (let j = 0; j < points.length; j++) {
        if (i === j) continue;
        const dx = points[i].x - points[j].x;
        const dy = points[i].y - points[j].y;
        const nx = dx / 108;
        const ny = dy / 75;
        const d = Math.hypot(nx, ny);
        if (d < 1.05 && d > 0.0001) {
          const push = (1.05 - d) * 0.35;
          fx += (nx / d) * push * 108;
          fy += (ny / d) * push * 75;
        }
      }
      points[i].x = Math.max(-585, Math.min(585, points[i].x + fx));
      points[i].y = Math.max(-258, Math.min(258, points[i].y + fy));
    }
  }

  let meanX = 0;
  let meanY = 0;
  for (let i = 0; i < points.length; i++) {
    meanX += points[i].x;
    meanY += points[i].y;
  }
  meanX /= points.length;
  meanY /= points.length;
  for (let i = 0; i < points.length; i++) {
    points[i].x -= meanX;
    points[i].y -= meanY;
  }

  const availablePts = points.map((p, i) => ({ ...p, pIdx: i }));
  const logos = CLIENT_LOGO_BOXES.map(([x, y, w, h], idx) => ({
    idx,
    origX: x + w * 0.5 - 640,
    origY: y + h * 0.5 - 308,
    x,
    y,
    w,
    h,
  }));

  // Match from center outwards so prominent center brands stay near center
  logos.sort(
    (a, b) => Math.hypot(a.origX, a.origY) - Math.hypot(b.origX, b.origY),
  );

  const assignments: Array<{
    relX: number;
    relY: number;
    normW: number;
    normH: number;
    bgPosX: number;
    bgPosY: number;
    bgSizeX: number;
    bgSizeY: number;
  }> = [];

  logos.forEach((logo) => {
    let bestDist = Infinity;
    let bestIdx = -1;
    availablePts.forEach((pt, i) => {
      const d = Math.hypot(logo.origX * 0.95 - pt.x, logo.origY * 0.85 - pt.y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    });

    const chosenPt = availablePts.splice(bestIdx, 1)[0];
    const span = Math.hypot(logo.w, logo.h * 1.25);
    const factor = Math.max(0.48, Math.min(0.85, Math.pow(75 / span, 0.75)));
    const normW = Math.round(logo.w * factor * 10) / 10;
    const normH = Math.round(logo.h * factor * 10) / 10;

    const bgSizeX = (CLIENT_WALL_WIDTH / logo.w) * 100;
    const bgSizeY = (CLIENT_WALL_HEIGHT / logo.h) * 100;
    const bgPosX =
      CLIENT_WALL_WIDTH > logo.w
        ? (logo.x / (CLIENT_WALL_WIDTH - logo.w)) * 100
        : 0;
    const bgPosY =
      CLIENT_WALL_HEIGHT > logo.h
        ? (logo.y / (CLIENT_WALL_HEIGHT - logo.h)) * 100
        : 0;

    assignments[logo.idx] = {
      relX: Math.round(chosenPt.x * 10) / 10,
      relY: Math.round(chosenPt.y * 10) / 10,
      normW,
      normH,
      bgPosX: Math.round(bgPosX * 1000) / 1000,
      bgPosY: Math.round(bgPosY * 1000) / 1000,
      bgSizeX: Math.round(bgSizeX * 1000) / 1000,
      bgSizeY: Math.round(bgSizeY * 1000) / 1000,
    };
  });

  return assignments;
})();

function ClientNetwork() {
  const { clients } = useInfoContent();
  const { enabled: motionEnabled, ready: motionReady } = useInfoMotion();
  const boardRef = useRef<HTMLDivElement | null>(null);
  const tileRefs = useRef<Array<HTMLDivElement | null>>([]);
  const renderFnRef = useRef<((now: number) => void) | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const ballStateRef = useRef({
    ballX: 0,
    ballY: 0,
    vx: 0,
    vy: 0,
    targetX: 0,
    targetY: 0,
    isHovering: false,
    boardW: 1000,
    boardH: 500,
    boardLeft: 0,
    boardTop: 0,
    radius: 235,
    lastTime: 0,
    isVisible: true,
    rafId: 0 as number,
    ripplePhase: 0,
    jiggleEnergy: 0,
    smoothJiggle: 0,
    lastVibeTime: 0,
    baseX: new Float32Array(73),
    baseY: new Float32Array(73),
    activeTiles: new Uint8Array(73),
    smoothDx: new Float32Array(73),
    smoothDy: new Float32Array(73),
    smoothZ: new Float32Array(73),
    smoothScaleX: new Float32Array(73),
    smoothScaleY: new Float32Array(73),
    smoothTiltX: new Float32Array(73),
    smoothTiltY: new Float32Array(73),
    smoothDome: new Float32Array(73),
  });

  const clientWallSpriteUrl = sitePath("/images/about_us/profile/client-network-logos.webp");

  useEffect(() => {
  renderFnRef.current = (now: number) => {
    const state = ballStateRef.current;
    const rawDt = state.lastTime > 0 ? (now - state.lastTime) * 0.001 : 1 / 60;
    state.lastTime = now;
    const dt = Math.max(0.004, Math.min(0.033, rawDt));

    const prefersReducedMotion =
      !motionEnabled;

    if (!prefersReducedMotion) {
      let tx = state.targetX;
      let ty = state.targetY;

      if (!state.isHovering) {
        const ambientT = now * 0.0007;
        tx = Math.sin(ambientT * 0.85) * (state.boardW * 0.14);
        ty = Math.cos(ambientT * 0.65) * (state.boardH * 0.12);
      }

      // Elastic water-droplet / gel spring physics: smooth glide with squishy jelly rebound
      const tension = state.isHovering ? 210 : 52;
      const damping = state.isHovering ? 15.5 : 13.0;

      const ax = (tx - state.ballX) * tension - state.vx * damping;
      const ay = (ty - state.ballY) * tension - state.vy * damping;

      state.vx += ax * dt;
      state.vy += ay * dt;
      state.ballX += state.vx * dt;
      state.ballY += state.vy * dt;

      const speed = Math.hypot(state.vx, state.vy);
      // Smooth water-droplet surface tension energy ("බිරික් බිරික්" gel vibration)
      state.jiggleEnergy = Math.min(
        1.15,
        state.jiggleEnergy * Math.exp(-3.2 * dt) + (speed / 420) * dt * 13.5,
      );
      const jiggleAlpha = 1 - Math.exp(-14.0 * dt);
      state.smoothJiggle += (state.jiggleEnergy - state.smoothJiggle) * jiggleAlpha;
      state.ripplePhase += (speed * 0.026 + 11.5) * dt;

      // Haptic micro-tick on supported mobile/trackpad devices when rolling over logos
      if (
        typeof navigator !== "undefined" &&
        navigator.vibrate &&
        state.isHovering &&
        speed > 140 &&
        now - state.lastVibeTime > 70
      ) {
        for (let i = 0; i < CLIENT_LOGO_DATA.length; i++) {
          const cdx = state.baseX[i] - state.ballX;
          const cdy = state.baseY[i] - state.ballY;
          if (cdx * cdx + cdy * cdy < 28 * 28) {
            try {
              navigator.vibrate(8);
            } catch {
              // ignore
            }
            state.lastVibeTime = now;
            break;
          }
        }
      }
    }

    const speed = Math.hypot(state.vx, state.vy);
    const speedRatio = Math.min(1, speed / 520);
    const jiggle = Math.max(speedRatio * 0.85, state.smoothJiggle);
    // Smooth tactile jelly/water-droplet vibration pulse ("බිරික් බිරික් ගාන වයිබ්රේශන් එක")
    const jellyPulse = Math.sin(state.ripplePhase) * jiggle * 8.5;

    const R = state.radius + jellyPulse * 0.45;
    const maxZ = 96; // 3D ball height
    const maxScale = 0.42; // outer sphere magnification
    const centerExtraScale = 0.44; // stronger spherical apex pop for the logo right under the cursor (total ~1.86x)
    const maxTilt = 32; // smooth 32° 3D spherical curvature tilt
    const active = state.activeTiles;
    const tileAlpha = Math.min(1, 1 - Math.exp(-18.0 * dt));

    for (let i = 0; i < CLIENT_LOGO_DATA.length; i++) {
      const el = tileRefs.current[i];
      if (!el) continue;

      const baseX = state.baseX[i];
      const baseY = state.baseY[i];

      const dx = baseX - state.ballX;
      const dy = baseY - state.ballY;
      const dist = Math.hypot(dx, dy);

      let tDx = 0;
      let tDy = 0;
      let tZ = 0;
      let tScaleXDelta = 0;
      let tScaleYDelta = 0;
      let tTiltX = 0;
      let tTiltY = 0;
      let tDome = 0;

      if (dist < R && !prefersReducedMotion) {
        active[i] = 1;
        const u = dist / R; // 0 at peak, 1 at edge
        // C2-smooth 3D hemispherical dome profile
        const cosDome = 0.5 * (1 + Math.cos(Math.PI * u));
        const sphereCap = Math.sqrt(Math.max(0, 1 - u * u * 0.92));
        const dome = sphereCap * Math.pow(cosDome, 0.95);
        tDome = dome;

        // C2-smooth spherical crown right under the cursor (zero cliff at edge for butter-smooth entry/exit)
        const innerU = Math.min(1, u / 0.46);
        const centerCos = 0.5 * (1 + Math.cos(Math.PI * innerU));
        const centerCrown = centerCos * centerCos;

        // Propagating water-droplet / gel ripple wave ("බිරික් බිරික්" surface vibration)
        const rippleWave =
          Math.sin(state.ripplePhase - u * Math.PI * 3.4) * jiggle * 8.0 * (1 - 0.5 * u);
        tZ = maxZ * dome + 58 * centerCrown + rippleWave;
        const baseScaleDelta =
          maxScale * dome +
          centerExtraScale * centerCrown +
          (rippleWave / maxZ) * 0.18;

        // Water-droplet elastic gel squish (anisotropic surface tension oscillation)
        const gelSquish =
          Math.sin(state.ripplePhase * 1.15 - u * Math.PI * 2.0) *
          jiggle *
          0.068 *
          (dome + 0.55 * centerCrown);
        const baseScale = 1.0 + baseScaleDelta;
        tScaleXDelta = baseScale * (1 + gelSquish) - 1.0;
        tScaleYDelta = baseScale * (1 - gelSquish) - 1.0;

        // Smooth C-infinity spherical radial expansion + upward apex lift (-Y) for the cursor logo
        const invD = dist > 0.001 ? 1 / dist : 0;
        const radialPush = (15 * Math.sin(Math.PI * u) + 8 * Math.sin(Math.PI * innerU)) * dome;
        const apexLiftY = -18.5 * centerCrown - 5.5 * dome;
        tDx = dx * invD * radialPush;
        tDy = dy * invD * radialPush + apexLiftY;

        // Smooth C-infinity 3D spherical curvature tilt + crown 3D arch + liquid wobble tilt at the apex
        const slope = Math.sin(Math.PI * u) * Math.pow(dome, 0.35);
        const crownArchX = 8.5 * centerCrown;
        const wobbleTiltX = Math.cos(state.ripplePhase) * jiggle * 6.5 * centerCrown;
        const wobbleTiltY = Math.sin(state.ripplePhase) * jiggle * 6.5 * centerCrown;
        tTiltX = -(dy * invD) * maxTilt * slope + crownArchX + wobbleTiltX;
        tTiltY = (dx * invD) * maxTilt * slope + wobbleTiltY;
      }

      if (active[i]) {
        const sDx = (state.smoothDx[i] += (tDx - state.smoothDx[i]) * tileAlpha);
        const sDy = (state.smoothDy[i] += (tDy - state.smoothDy[i]) * tileAlpha);
        const sZ = (state.smoothZ[i] += (tZ - state.smoothZ[i]) * tileAlpha);
        const sScaleXDelta = (state.smoothScaleX[i] += (tScaleXDelta - state.smoothScaleX[i]) * tileAlpha);
        const sScaleYDelta = (state.smoothScaleY[i] += (tScaleYDelta - state.smoothScaleY[i]) * tileAlpha);
        const sTiltX = (state.smoothTiltX[i] += (tTiltX - state.smoothTiltX[i]) * tileAlpha);
        const sTiltY = (state.smoothTiltY[i] += (tTiltY - state.smoothTiltY[i]) * tileAlpha);
        const sDome = (state.smoothDome[i] += (tDome - state.smoothDome[i]) * tileAlpha);

        if (
          dist >= R &&
          sDome < 0.003 &&
          Math.abs(sZ) < 0.15 &&
          Math.abs(sDx) < 0.1 &&
          Math.abs(sDy) < 0.1
        ) {
          active[i] = 0;
          state.smoothDx[i] = 0;
          state.smoothDy[i] = 0;
          state.smoothZ[i] = 0;
          state.smoothScaleX[i] = 0;
          state.smoothScaleY[i] = 0;
          state.smoothTiltX[i] = 0;
          state.smoothTiltY[i] = 0;
          state.smoothDome[i] = 0;
          el.style.transform = `translate3d(${baseX.toFixed(1)}px, ${baseY.toFixed(1)}px, 0px) scale3d(1, 1, 1)`;
          el.style.zIndex = "100";
          el.style.opacity = "0.92";
        } else {
          const posX = baseX + sDx;
          const posY = baseY + sDy;
          const scaleX = 1.0 + sScaleXDelta;
          const scaleY = 1.0 + sScaleYDelta;
          el.style.transform = `translate3d(${posX.toFixed(2)}px, ${posY.toFixed(2)}px, ${sZ.toFixed(2)}px) perspective(360px) rotateX(${sTiltX.toFixed(2)}deg) rotateY(${sTiltY.toFixed(2)}deg) scale3d(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)}, 1)`;
          el.style.zIndex = String(100 + Math.round(sDome * 85 + (sZ / 150) * 60));
          el.style.opacity = (0.92 + 0.08 * sDome).toFixed(3);
        }
      }
    }

    if (state.isVisible && !prefersReducedMotion) {
      state.rafId = window.requestAnimationFrame((t) => renderFnRef.current?.(t));
    } else {
      state.rafId = 0;
    }
  };

    return () => { renderFnRef.current = null; };
  }, [motionEnabled]);

  useEffect(() => {
    if (!motionReady) return;
    const state = ballStateRef.current;
    const board = boardRef.current;
    if (!board) return;

    if (state.rafId) {
      window.cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }

    const prefersReducedMotion =
      !motionEnabled;

    const updateGeometry = () => {
      const rect = board.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      state.boardW = rect.width;
      state.boardH = rect.height;
      state.boardLeft = rect.left + window.scrollX;
      state.boardTop = rect.top + window.scrollY;
      const layout = getClientLogoLayout(
        CLIENT_LOGO_DATA,
        rect.width,
        rect.height,
        !window.matchMedia("(min-width: 64rem)").matches,
      );
      state.radius = layout.radius;
      state.activeTiles.fill(0);
      state.smoothDx.fill(0);
      state.smoothDy.fill(0);
      state.smoothZ.fill(0);
      state.smoothScaleX.fill(0);
      state.smoothScaleY.fill(0);
      state.smoothTiltX.fill(0);
      state.smoothTiltY.fill(0);
      state.smoothDome.fill(0);

      layout.tiles.forEach((tile, index) => {
        state.baseX[index] = tile.x;
        state.baseY[index] = tile.y;
        const element = tileRefs.current[index];
        if (!element) return;
        element.style.width = `${tile.width.toFixed(2)}px`;
        element.style.height = `${tile.height.toFixed(2)}px`;
        element.style.marginLeft = `${(-tile.width / 2).toFixed(2)}px`;
        element.style.marginTop = `${(-tile.height / 2).toFixed(2)}px`;
        element.style.transform = `translate3d(${tile.x.toFixed(2)}px, ${tile.y.toFixed(2)}px, 0px) scale3d(1, 1, 1)`;
        element.style.zIndex = "100";
        element.style.opacity = "0.92";
      });
    };

    updateGeometry();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(updateGeometry);
      resizeObserver.observe(board);
    } else if (typeof window !== "undefined") {
      window.addEventListener("resize", updateGeometry);
    }

    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        state.isVisible = entry.isIntersecting;
        if (state.isVisible && !state.rafId && !prefersReducedMotion) {
          state.lastTime = performance.now();
          state.rafId = window.requestAnimationFrame((t) => renderFnRef.current?.(t));
        } else if (!state.isVisible && state.rafId) {
          window.cancelAnimationFrame(state.rafId);
          state.rafId = 0;
        }
      },
      { threshold: 0.05 },
    );

    visibilityObserver.observe(board);
    state.lastTime = performance.now();
    renderFnRef.current?.(state.lastTime);

    return () => {
      visibilityObserver.disconnect();
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else if (typeof window !== "undefined") {
        window.removeEventListener("resize", updateGeometry);
      }
      if (state.rafId) {
        window.cancelAnimationFrame(state.rafId);
        state.rafId = 0;
      }
    };
  }, [motionEnabled, motionReady]);

  const handleGlobePointer = (
    clientX: number,
    clientY: number,
    phase: "enter" | "move" | "leave",
  ) => {
    const state = ballStateRef.current;

    if (phase === "leave") {
      state.isHovering = false;
      return;
    }

    if (!motionEnabled) return;
    if (phase === "enter") {
      const rect = boardRef.current?.getBoundingClientRect();
      if (rect) {
        state.boardLeft = rect.left + window.scrollX;
        state.boardTop = rect.top + window.scrollY;
      }
    }

    const left = state.boardLeft - window.scrollX;
    const top = state.boardTop - window.scrollY;

    state.isHovering = true;
    state.targetX = Math.max(-state.boardW / 2, Math.min(state.boardW / 2, clientX - left - state.boardW / 2));
    state.targetY = Math.max(-state.boardH / 2, Math.min(state.boardH / 2, clientY - top - state.boardH / 2));
  };

  const finishGlobeDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" && activePointerIdRef.current !== event.pointerId) return;
    activePointerIdRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    handleGlobePointer(0, 0, "leave");
  };

  return (
    <section
      id="clients"
      className={styles.section}
      aria-labelledby="clients-title"
    >
      <div className={styles.sectionInner}>
        <div className={styles.clientNetworkShowcase}>
          <div className={styles.clientNetworkHeader}>
            <Image
              src={sitePath("/images/about_us/profile/aplus-tv-full-logo.webp")}
              alt="A+ Plus TV logo"
              width={210}
              height={90}
              className={styles.clientNetworkBrandLogo}
            />
            <div className={styles.clientNetworkTitleWrap}>
              <p className={styles.clientNetworkEyebrow}>{clients.eyebrow}</p>
              <h2 id="clients-title" className={styles.clientNetworkTitle}>
                {clients.title}
              </h2>
            </div>
            <span className={styles.clientGlobeHintPill} aria-hidden="true">
              <span className={styles.clientGlobeHintMouse}>✨ Move cursor over the logos to interact</span>
              <span className={styles.clientGlobeHintTouch}>✨ Drag your finger over the logos to interact</span>
            </span>
          </div>

          <div
            className={styles.clientNetworkDashedBox}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") handleGlobePointer(event.clientX, event.clientY, "enter");
            }}
            onPointerDown={(event) => {
              if (!event.isPrimary || !motionEnabled) return;
              if (event.pointerType !== "mouse") {
                activePointerIdRef.current = event.pointerId;
                event.currentTarget.setPointerCapture(event.pointerId);
              }
              handleGlobePointer(event.clientX, event.clientY, "enter");
            }}
            onPointerMove={(event) => {
              if (event.pointerType === "mouse" || activePointerIdRef.current === event.pointerId) {
                handleGlobePointer(event.clientX, event.clientY, "move");
              }
            }}
            onPointerUp={finishGlobeDrag}
            onPointerCancel={finishGlobeDrag}
            onLostPointerCapture={finishGlobeDrag}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") handleGlobePointer(0, 0, "leave");
            }}
          >
            <div
              ref={boardRef}
              className={styles.clientNetworkBoard}
              role="img"
              aria-label="Interactive 3D ball showcase of 73 client brands who partnered with A+ Plus TV including Nestlé, Unilever, Dialog, CBL, Keells, Fonterra, Cargills, Anchor, Milo, Lifebuoy, Sunlight, Prima, Maliban, HNB, Sri Lanka Insurance, Union Assurance, Hemas and more"
            >
              {/* 73 individually segmented client logo tiles mapped across the cloth */}
              {CLIENT_LOGO_DATA.map((item, index) => (
                <div
                  key={`${item.relX}-${item.relY}`}
                  ref={(el) => {
                    tileRefs.current[index] = el;
                  }}
                  className={styles.clientLogoTile}
                  style={{
                    width: `calc(${item.normW}px * var(--board-logo-scale, 0.82))`,
                    height: `calc(${item.normH}px * var(--board-logo-scale, 0.82))`,
                    marginLeft: `calc(${item.normW * -0.5}px * var(--board-logo-scale, 0.82))`,
                    marginTop: `calc(${item.normH * -0.5}px * var(--board-logo-scale, 0.82))`,
                    transform: `translate3d(${item.relX.toFixed(1)}px, ${item.relY.toFixed(1)}px, 0px)`,
                    backgroundImage: `url("${clientWallSpriteUrl}")`,
                    backgroundSize: `${item.bgSizeX.toFixed(4)}% ${item.bgSizeY.toFixed(4)}%`,
                    backgroundPosition: `${item.bgPosX.toFixed(4)}% ${item.bgPosY.toFixed(4)}%`,
                  }}
                />
              ))}

              {/* Accessible & fallback full image for screen readers / reduced motion */}
              <Image
                src={clientWallSpriteUrl}
                alt="Client brands who partnered with A+ Plus TV"
                width={CLIENT_WALL_WIDTH}
                height={CLIENT_WALL_HEIGHT}
                sizes="(min-width: 1280px) 1200px, 95vw"
                className={styles.clientNetworkFallbackImg}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------- Section 8: Where to Watch & Connect --------------- */

type WatchConnectTile = {
  id: string;
  name: string;
  type: string;
  detail: string;
  description: string;
  accent: Accent;
  href: string;
  socialKey?: SocialPlatformKey;
  logo?: string;
  logoWidth?: number;
  logoHeight?: number;
};

const SOCIAL_PLATFORM_DETAILS: Record<
  SocialPlatformKey,
  { accent: Accent; detail: string; description: string }
> = {
  youtube: {
    accent: "orange",
    detail: "Official YouTube Channel",
    description: "Watch programme highlights, full stories, songs, rhymes, and Shorts on YouTube.",
  },
  facebook: {
    accent: "blue",
    detail: "Official Facebook Page",
    description: "Follow daily updates, show schedules, Kids Champ features, and community announcements.",
  },
  tiktok: {
    accent: "purple",
    detail: "Official TikTok",
    description: "Enjoy fun short-form clips, behind-the-scenes studio moments, and trending kids highlights.",
  },
  instagram: {
    accent: "orange",
    detail: "Official Instagram",
    description: "Explore colourful show artwork, event photo albums, reels, and daily studio stories.",
  },
  linkedin: {
    accent: "blue",
    detail: "Official LinkedIn",
    description: "Connect with A+ Kids TV for brand partnerships, collaborations, and channel milestones.",
  },
  threads: {
    accent: "purple",
    detail: "Official Threads",
    description: "Join quick channel updates, show conversations, and family community highlights on Threads.",
  },
  whatsapp: {
    accent: "blue",
    detail: "Official WhatsApp",
    description: "Connect with A+ Kids TV on WhatsApp for birthday wishes, Kids Champ, and channel updates.",
  },
};

function detectWatchSocialKey(entry: {
  type?: string;
  name?: string;
  href?: string;
  linkLabel?: string;
  id?: string;
}): SocialPlatformKey | undefined {
  const probe = `${entry.linkLabel || ""} ${entry.id || ""} ${entry.type || ""} ${entry.name || ""} ${entry.href || ""}`.toLowerCase();
  if (probe.includes("youtube") || probe.includes("youtu.be")) return "youtube";
  if (probe.includes("facebook") || probe.includes("fb.com")) return "facebook";
  if (probe.includes("tiktok")) return "tiktok";
  if (probe.includes("instagram") || probe.includes("instagr.am")) return "instagram";
  if (probe.includes("linkedin")) return "linkedin";
  if (probe.includes("threads")) return "threads";
  if (probe.includes("whatsapp") || probe.includes("wa.me")) return "whatsapp";
  return undefined;
}

function resolvePlatformLink(rawUrl: string | undefined): string {
  const cleaned = safeHref(rawUrl ?? "", "", { allowContact: true });
  if (!cleaned) return "";
  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      const isGenericSocialRoot =
        /(?:^|\.)(facebook\.com|tiktok\.com|instagram\.com|linkedin\.com|threads\.net)$/i.test(parsed.hostname)
        && (parsed.pathname === "/" || parsed.pathname === "")
        && !parsed.search
        && !parsed.hash;
      if (isGenericSocialRoot) return "";
    } catch {
      return "";
    }
  }
  return cleaned;
}

function resolveFooterApiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (configured) return configured;
  if (typeof window !== "undefined") {
    if (process.env.NEXT_PUBLIC_API_SAME_ORIGIN === "true") return window.location.origin;
    const hostname = window.location.hostname;
    const localOrPrivate =
      hostname === "localhost"
      || hostname === "127.0.0.1"
      || hostname === "::1"
      || /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(hostname);
    if (localOrPrivate) return `http://${hostname.includes(":") ? `[${hostname}]` : hostname}:8081`;
    return window.location.origin;
  }
  return "http://localhost:8081";
}

type PublishedFooterSocialItem = {
  id: string;
  section: string;
  title: string;
  description: string;
  linkLabel: string;
  linkUrl: string;
  active: boolean;
};

function WhereToWatch() {
  const { watch: { copy: watchCopy, platforms, contacts: studioContacts } } = useInfoContent();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [footerSocials, setFooterSocials] = useState<PublishedFooterSocialItem[]>([]);

  useEffect(() => {
    let active = true;
    async function loadFooterSocials() {
      try {
        const res = await fetch(
          `${resolveFooterApiBase()}/api/v1/site-content/aplus-published-footer-content`,
          { cache: "no-store", signal: AbortSignal.timeout(8000) },
        );
        if (!active || !res.ok) return;
        const body = (await res.json()) as { payload?: string };
        if (!body?.payload) return;
        const parsed = JSON.parse(body.payload);
        if (!Array.isArray(parsed)) return;
        const socials = parsed.filter(
          (item): item is PublishedFooterSocialItem =>
            Boolean(item)
            && typeof item === "object"
            && typeof item.section === "string"
            && item.section.toLowerCase() === "social"
            && typeof item.linkUrl === "string",
        );
        if (active) setFooterSocials(socials);
      } catch {
        // Keep defaults if footer content has not been published yet.
      }
    }
    void loadFooterSocials();
    const onPublished = () => void loadFooterSocials();
    window.addEventListener("aplus-content-published", onPublished);
    return () => {
      active = false;
      window.removeEventListener("aplus-content-published", onPublished);
    };
  }, []);

  const tiles = useMemo<WatchConnectTile[]>(() => {
    const footerByKey = new Map<SocialPlatformKey, PublishedFooterSocialItem>();
    footerSocials.forEach((item) => {
      const key = detectWatchSocialKey(item);
      if (key && !footerByKey.has(key)) {
        footerByKey.set(key, item);
      }
    });

    const representedSocials = new Set<SocialPlatformKey>();
    const combined: WatchConnectTile[] = platforms.map((platform, index) => {
      const socialKey = detectWatchSocialKey({
        type: platform.type,
        name: platform.name,
        href: platform.href,
      });
      if (socialKey) representedSocials.add(socialKey);
      const footerMatch = socialKey ? footerByKey.get(socialKey) : undefined;
      const directHref = resolvePlatformLink(platform.href);
      const syncedHref =
        directHref
        || (footerMatch?.active ? resolvePlatformLink(footerMatch.linkUrl) : "");

      return {
        id: `platform-${index}-${platform.name}`,
        name: platform.name,
        type: platform.type || (socialKey ? SOCIAL_PLATFORMS.find((p) => p.key === socialKey)?.name ?? "Social" : "Platform"),
        detail: platform.detail || (socialKey ? SOCIAL_PLATFORM_DETAILS[socialKey].detail : ""),
        description: platform.description || (socialKey ? SOCIAL_PLATFORM_DETAILS[socialKey].description : ""),
        accent: platform.accent,
        href: syncedHref,
        socialKey,
        logo: platform.logo,
        logoWidth: platform.logoWidth,
        logoHeight: platform.logoHeight,
      };
    });

    SOCIAL_PLATFORMS.forEach((meta) => {
      if (representedSocials.has(meta.key)) return;
      const footerMatch = footerByKey.get(meta.key);
      const fallbackUrl = meta.key === "youtube" || meta.key === "whatsapp" ? meta.defaultUrl : "";
      const rawUrl = footerMatch
        ? footerMatch.active
          ? footerMatch.linkUrl
          : ""
        : fallbackUrl;
      const details = SOCIAL_PLATFORM_DETAILS[meta.key];
      combined.push({
        id: `social-platform-${meta.key}`,
        name: meta.name,
        type: "Social Media",
        detail: footerMatch?.title?.trim() || details.detail,
        description: details.description,
        accent: details.accent,
        href: resolvePlatformLink(rawUrl),
        socialKey: meta.key,
      });
    });

    return combined;
  }, [platforms, footerSocials]);

  const selectedTile = tiles.find((tile) => tile.id === selectedId) ?? null;

  function openTileLink(href: string) {
    if (!href) return;
    if (/^https?:\/\//i.test(href)) {
      window.open(href, "_blank", "noopener,noreferrer");
    } else if (/^(?:tel:|mailto:)/i.test(href)) {
      window.location.assign(href);
    } else {
      window.location.assign(sitePath(href));
    }
  }

  function handleTileClick(tile: WatchConnectTile) {
    if (selectedId === tile.id) {
      // Second tap on the active icon: open its link if configured; otherwise stay right here.
      if (tile.href) {
        openTileLink(tile.href);
      }
      return;
    }
    setSelectedId(tile.id);
  }

  return (
    <section
      id="where-to-watch"
      className={styles.section}
      aria-labelledby="watch-title"
    >
      <div className={styles.sectionInner}>
        <SectionHeading
          id="watch-title"
          eyebrow={watchCopy.eyebrow}
          title={watchCopy.title}
          body={watchCopy.body}
        />

        <div className={styles.platformIconShowcase}>
          <div className={styles.platformIconGrid} role="group" aria-label="Watch and social media platforms">
            {tiles.map((tile) => {
              const isSelected = selectedId === tile.id;
              return (
                <button
                  key={tile.id}
                  type="button"
                  data-selected={isSelected ? "true" : undefined}
                  aria-pressed={isSelected}
                  aria-expanded={isSelected}
                  aria-label={
                    isSelected
                      ? tile.href
                        ? `${tile.name} selected — tap again to open`
                        : `${tile.name} details shown`
                      : `Show details for ${tile.name}`
                  }
                  title={tile.name}
                  onClick={() => handleTileClick(tile)}
                  className={`${styles.platformIconTile} ${accentClass[tile.accent]}`}
                  data-about-reveal
                >
                  {tile.socialKey ? (
                    <span className={styles.platformIconSvgWrap} aria-hidden="true">
                      <SocialPlatformLogo platform={tile.socialKey} size={34} />
                    </span>
                  ) : (
                    <span className={styles.platformIconImgWrap} aria-hidden="true">
                      <Image
                        src={sitePath(tile.logo || "/images/about_us/profile/aplus-logo-official.webp")}
                        alt=""
                        width={tile.logoWidth || 256}
                        height={tile.logoHeight || 256}
                        unoptimized
                        className={styles.platformLogoImg}
                      />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {selectedTile ? (
            <article
              key={selectedTile.id}
              className={`${styles.platformDetailPanel} ${accentClass[selectedTile.accent]}`}
              aria-live="polite"
            >
              <div className={styles.platformDetailTop}>
                <div className={styles.platformDetailHead}>
                  <span
                    className={
                      selectedTile.socialKey
                        ? styles.platformDetailIconSvg
                        : styles.platformDetailIconImg
                    }
                    aria-hidden="true"
                  >
                    {selectedTile.socialKey ? (
                      <SocialPlatformLogo platform={selectedTile.socialKey} size={30} />
                    ) : (
                      <Image
                        src={sitePath(selectedTile.logo || "/images/about_us/profile/aplus-logo-official.webp")}
                        alt=""
                        width={selectedTile.logoWidth || 256}
                        height={selectedTile.logoHeight || 256}
                        unoptimized
                        className={styles.platformLogoImg}
                      />
                    )}
                  </span>
                  <div className={styles.platformDetailTitles}>
                    {selectedTile.type ? (
                      <span className={styles.platformType}>{selectedTile.type}</span>
                    ) : null}
                    <h3 className={styles.platformDetailName}>{selectedTile.name}</h3>
                    {selectedTile.detail ? (
                      <p className={styles.platformDetailSub}>{selectedTile.detail}</p>
                    ) : null}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  aria-label="Close platform details"
                  className={styles.platformDetailClose}
                >
                  ×
                </button>
              </div>

              {selectedTile.description ? (
                <p className={styles.platformDetailDesc}>{selectedTile.description}</p>
              ) : null}

              <div className={styles.platformDetailFooter}>
                {selectedTile.href ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openTileLink(selectedTile.href)}
                      className={styles.platformDetailOpenBtn}
                    >
                      <span>{/^https?:\/\//i.test(selectedTile.href) ? "Open channel" : "Open"}</span>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M5 12h14" />
                        <path d="m13 6 6 6-6 6" />
                      </svg>
                    </button>
                    <span className={styles.platformDetailHint}>Tap the icon again to open</span>
                  </>
                ) : (
                  <span className={styles.platformDetailNoLink}>Official A+ Kids TV platform</span>
                )}
              </div>
            </article>
          ) : (
            <p className={styles.platformTapHint}>
              Tap any icon to view details · tap again to open
            </p>
          )}
        </div>

        {watchCopy.cta ? <div className={`${styles.actions} ${styles.watchCtaRow}`}><Link href="/watch" className={styles.button}>{watchCopy.cta}</Link></div> : null}

        <div id="contact" className={styles.contactStrip} style={{ scrollMarginTop: "7rem" }}>
          {studioContacts.map((contact) => {
            const contactHref = safeHref(contact.href, "", { allowContact: true });
            const isMap = contact.label === "Studio Location" || /^https?:\/\//i.test(contactHref);
            return (
              <a
                key={contact.label}
                href={contactHref || undefined}
                target={contactHref && isMap ? "_blank" : undefined}
                rel={contactHref && isMap ? "noopener noreferrer" : undefined}
                onClick={(event) => {
                  if (!contactHref) event.preventDefault();
                }}
                className={styles.contactCard}
              >
                <span className={styles.contactIcon} aria-hidden="true">
                  {contact.icon}
                </span>
                <div>
                  <p className={styles.contactLabel}>{contact.label}</p>
                  <p className={styles.contactValue}>{contact.value}</p>
                </div>
              </a>
            );
          })}
        </div>

      </div>
    </section>
  );
}
