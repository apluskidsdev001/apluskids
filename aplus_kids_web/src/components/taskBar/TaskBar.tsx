"use client";

import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { sitePath } from "@/utils/sitePath";

function AccountLoading() {
  return <p role="status" className="px-8 py-16 text-center text-sm text-slate-600">Opening your account...</p>;
}
const ProfileDashboard = dynamic(() => import("@/components/profile/ProfileDashboard"), { loading: AccountLoading });
const LoginPage = dynamic(() => import("@/components/auth/LoginPage"), { loading: AccountLoading });
const RegisterPage = dynamic(() => import("@/components/auth/RegisterPage"), { loading: AccountLoading });

import { tabs, actions } from "./navigationItems";
import { useHeaderNavigation } from "./useHeaderNavigation";

const overflowPriority = ["profile", "live", "search", "info", "market", "kids-zone", "watch"];
const allDesktopItems = [...tabs, ...actions];

const searchItems = [
  { title: "Home", description: "A Plus Kids home, live activities and highlights", href: "/", section: "Page" },
  { title: "Watch", description: "Programmes, videos and TV schedule", href: "/watch", section: "Watch" },
  { title: "Kids Zone", description: "Games, activities and creative fun", href: "/kids-zone", section: "Kids Zone" },
  { title: "Kids Champ", description: "Submit and track a child’s creation", href: "/kids-champ", section: "Kids Champ" },
  { title: "Market", description: "Explore the A Plus Kids market", href: "/market", section: "Market" },
  { title: "About A Plus Kids", description: "Our story, mission and impact", href: "/about-us", section: "Info" },
  { title: "Info", description: "Learn more about A Plus Kids", href: "/info", section: "Info" },
];

function isActivePath(pathname: string, href: string) {
  if (href === "/") {
    return pathname === "/";
  }
  if (href === "/info") {
    return pathname === "/info" || pathname === "/about-us" || pathname.startsWith("/about-us/");
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

function staticPageHref(href: string) {
  return sitePath(href === "/" ? "/" : `${href}/`);
}

function TaskIcon({
  src,
  alt,
  className = "h-8 w-8",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  return (
    <Image
      src={sitePath(src)}
      alt={alt}
      width={48}
      height={48}
      className={`${className} object-contain`}
    />
  );
}

function Logo() {
  return (
    <Image
      src={sitePath("/icons/taskBar/a-plus-tv.png")}
      alt="A Plus Kids"
      width={148}
      height={74}
      priority
      className="h-[74px] w-[148px] object-contain"
    />
  );
}

function getOverflowKeys(width: number) {
  if (width === 0) {
    return [];
  }

  if (width < 960) {
    return allDesktopItems.map((item) => item.key);
  }

  if (width < 1260) {
    return overflowPriority.slice(0, 4);
  }

  if (width < 1330) {
    return overflowPriority.slice(0, 4);
  }

  if (width < 1410) {
    return overflowPriority.slice(0, 3);
  }

  if (width < 1500) {
    return overflowPriority.slice(0, 2);
  }

  return [];
}

export default function TaskBar() {
  const pathname = usePathname();
  const isHiddenPath =
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/kids-zone/play" ||
    pathname.startsWith("/kids-zone/play/");
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [signedInName, setSignedInName] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [authView, setAuthView] = useState<"login" | "register">("login");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [navWidth, setNavWidth] = useState(0);
  const [isTaskBarVisible, setIsTaskBarVisible] = useState(true);
  const [siteTheme, setSiteTheme] = useState<"light" | "dark">("light");
  const navRef = useRef<HTMLElement>(null);
  const desktopHeaderRef = useRef<HTMLElement>(null);
  const mobileHeaderRef = useRef<HTMLElement>(null);
  const desktopMenuRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const searchPanelRef = useRef<HTMLElement>(null);

  const { configuration, ready } = useHeaderNavigation();
  const enabledItems = configuration.flatMap(setting => {
    const item = allDesktopItems.find(item => item.key === setting.id);
    return item ? [item] : [];
  });
  const enabledKeys = enabledItems.map(item => item.key);
  const configuredTabs = enabledItems.flatMap(item => {
    const tab = tabs.find(tab => tab.key === item.key);
    return tab ? [tab] : [];
  });
  const mobileActionItems = actions.filter(
    (item) => item.key !== "live" && enabledKeys.includes(item.key),
  );
  const needsMobileMenu = configuredTabs.length > 4 || mobileActionItems.length > 0;
  const mobileTabs = configuredTabs.slice(0, needsMobileMenu ? 3 : 4);
  const mobileMenuItems = [...configuredTabs.slice(mobileTabs.length), ...mobileActionItems];
  const overflowKeys = getOverflowKeys(navWidth);
  const visibleTabs = configuredTabs.filter((tab) => !overflowKeys.includes(tab.key));
  const visibleActions = actions.filter((action) => enabledKeys.includes(action.key) && !overflowKeys.includes(action.key));
  const overflowItems = enabledItems.filter((item) => overflowKeys.includes(item.key));
  const menuIsActive = overflowItems.some((item) => isActivePath(pathname, item.href));
  const mobileMenuIsActive = !mobileTabs.some(tab => isActivePath(pathname, tab.href)) && mobileMenuItems.some((item) =>
    isActivePath(pathname, item.href)
  );
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const searchResults = normalizedSearchQuery ? searchItems.filter((item) => `${item.title} ${item.description} ${item.section}`.toLowerCase().includes(normalizedSearchQuery)).slice(0, 6) : [];

  useEffect(() => {
    const nav = navRef.current;

    if (!nav) {
      return;
    }

    const observedNav = nav;

    function updateNavWidth() {
      setNavWidth(observedNav.getBoundingClientRect().width);
    }

    updateNavWidth();

    const resizeObserver = new ResizeObserver(updateNavWidth);
    resizeObserver.observe(observedNav);

    return () => resizeObserver.disconnect();
  }, [ready, isHiddenPath]);

  useEffect(() => {
    const readSignedInUser = () => {
      const rawUser = window.localStorage.getItem("aplus-current-user")
        || window.sessionStorage.getItem("aplus-current-user");
      if (!rawUser) {
        setSignedInName("");
        return;
      }
      try {
        const user = JSON.parse(rawUser) as { accountHolderName?: string };
        setSignedInName(user.accountHolderName?.trim() || "");
      } catch {
        setSignedInName("");
      }
    };
    readSignedInUser();
    window.addEventListener("storage", readSignedInUser);
    window.addEventListener("aplus:user-updated", readSignedInUser);
    window.addEventListener("aplus-auth-changed", readSignedInUser);
    window.addEventListener("aplus-auth-cleared", readSignedInUser);
    return () => {
      window.removeEventListener("storage", readSignedInUser);
      window.removeEventListener("aplus:user-updated", readSignedInUser);
      window.removeEventListener("aplus-auth-changed", readSignedInUser);
      window.removeEventListener("aplus-auth-cleared", readSignedInUser);
    };
  }, []);

  useEffect(() => {
    if (!profileOpen && !authOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("dialog[open]")) {
        setProfileOpen(false);
        setAuthOpen(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [profileOpen, authOpen]);

  useEffect(() => {
    let previousScrollY = window.scrollY;

    const updateTaskBarVisibility = () => {
      const currentScrollY = window.scrollY;

      if (currentScrollY <= 0 || currentScrollY < previousScrollY) {
        setIsTaskBarVisible(true);
      } else if (currentScrollY > previousScrollY) {
        setIsTaskBarVisible(false);
        setMenuOpen(false);
        setMobileMenuOpen(false);
        setSearchOpen(false);
      }

      previousScrollY = currentScrollY;
    };

    window.addEventListener("scroll", updateTaskBarVisibility, { passive: true });
    return () => window.removeEventListener("scroll", updateTaskBarVisibility);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const updateHeaderOffset = () => {
      const desktop = window.matchMedia("(min-width: 64rem)").matches;
      const header = desktop ? desktopHeaderRef.current : mobileHeaderRef.current;
      const height = header && isTaskBarVisible
        ? header.getBoundingClientRect().height : 0;
      root.style.setProperty("--site-header-offset", `${height}px`);
    };
    updateHeaderOffset();
    const observer = new ResizeObserver(updateHeaderOffset);
    if (desktopHeaderRef.current) observer.observe(desktopHeaderRef.current);
    if (mobileHeaderRef.current) observer.observe(mobileHeaderRef.current);
    window.addEventListener("resize", updateHeaderOffset, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateHeaderOffset);
      root.style.removeProperty("--site-header-offset");
    };
  }, [ready, isHiddenPath, isTaskBarVisible]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSearchOpen(false);
        setMobileMenuOpen(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  useEffect(() => {
    if (!menuOpen && !mobileMenuOpen && !searchOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (menuOpen && desktopMenuRef.current && !desktopMenuRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (mobileMenuOpen && mobileMenuRef.current && !mobileMenuRef.current.contains(target)) {
        setMobileMenuOpen(false);
      }
      if (
        searchOpen
        && searchPanelRef.current
        && !searchPanelRef.current.contains(target)
        && !(target instanceof Element && target.closest('[data-search-toggle="true"]'))
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [menuOpen, mobileMenuOpen, searchOpen]);

  useEffect(() => {
    const readTheme = (): "light" | "dark" => {
      try {
        const stored =
          window.localStorage.getItem("aplus-theme") ||
          window.localStorage.getItem("aplus-watch-theme");
        if (stored === "dark" || stored === "light") return stored;
      } catch {
        // Storage unavailable
      }
      return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    };
    const syncTheme = () => {
      const next = readTheme();
      setSiteTheme(next);
      if (!isHiddenPath) {
        document.documentElement.setAttribute("data-theme", next);
        document.documentElement.setAttribute("data-watch-theme", next);
      }
    };
    const initTimer = window.setTimeout(syncTheme, 0);
    const onStorage = (event: StorageEvent) => {
      if (event.key === "aplus-theme" || event.key === "aplus-watch-theme") syncTheme();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("aplus-theme-changed", syncTheme);
    window.addEventListener("aplus-watch-theme-changed", syncTheme);
    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("aplus-theme-changed", syncTheme);
      window.removeEventListener("aplus-watch-theme-changed", syncTheme);
    };
  }, [isHiddenPath]);

  function toggleSiteTheme() {
    const next: "light" | "dark" = siteTheme === "dark" ? "light" : "dark";
    setSiteTheme(next);
    try {
      window.localStorage.setItem("aplus-theme", next);
      window.localStorage.setItem("aplus-watch-theme", next);
    } catch {
      // Ignore storage quota issues
    }
    document.documentElement.setAttribute("data-theme", next);
    document.documentElement.setAttribute("data-watch-theme", next);
    window.dispatchEvent(new Event("aplus-theme-changed"));
    window.dispatchEvent(new Event("aplus-watch-theme-changed"));
  }

  function openAuthentication(view: "login" | "register" = "login") {
    setAuthView(view);
    setAuthOpen(true);
    setMenuOpen(false);
    setMobileMenuOpen(false);
  }

  if (isHiddenPath) {
    return null;
  }

  return (
    <>
    <header
      ref={desktopHeaderRef}
      className={`fixed left-0 right-0 top-0 z-50 hidden bg-transparent px-5 py-4 transition-transform duration-300 ease-out laptop:block desktop:px-8 ${
        isTaskBarVisible ? "translate-y-0" : "-translate-y-[calc(100%+1rem)]"
      }`}
    >
      <div className="relative mx-auto max-w-[1840px]">
        <div className="site-desktop-nav-glow pointer-events-none absolute -inset-x-3 -bottom-6 top-5 rounded-[38px] bg-[linear-gradient(180deg,rgba(163,220,255,0.34),rgba(87,190,255,0.16)_58%,rgba(87,190,255,0))] blur-2xl" />
        <nav
          ref={navRef}
          className="site-desktop-nav relative flex h-[92px] items-center gap-4 overflow-visible rounded-[30px] border border-white/65 bg-white/38 px-8 shadow-[0_20px_54px_rgba(33,150,243,0.2),0_6px_20px_rgba(7,27,99,0.1),inset_0_1px_0_rgba(255,255,255,0.95),inset_0_-18px_34px_rgba(117,197,255,0.14)] backdrop-blur-2xl backdrop-saturate-150 desktop:px-12"
        >
          <div className="site-desktop-nav-sheen pointer-events-none absolute inset-0 overflow-hidden rounded-[30px]">
            <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.82)_0%,rgba(255,255,255,0.34)_34%,rgba(110,205,255,0.18)_68%,rgba(255,255,255,0.42)_100%)]" />
            <div className="absolute inset-x-6 top-2 h-9 rounded-full bg-white/55 blur-xl" />
            <div className="absolute -left-12 top-1/2 h-28 w-56 -translate-y-1/2 rounded-full bg-[#7fd6ff]/20 blur-3xl" />
            <div className="absolute -right-10 top-1/2 h-24 w-64 -translate-y-1/2 rounded-full bg-white/35 blur-3xl" />
          </div>
        <Link
          href="/"
          aria-label="A Plus Kids home"
          className="relative z-10 mr-8 flex shrink-0 items-center desktop:mr-24"
        >
          <Logo />
        </Link>

        <div className="relative z-10 flex flex-1 items-center justify-center gap-3 desktop:gap-4">
          {visibleTabs.map((tab) => {
            const active = isActivePath(pathname, tab.href);

            return (
              <Link
                key={tab.href}
                href={tab.href}
                onClick={() => {
                  if (tab.href === "/watch") {
                    window.dispatchEvent(new Event("aplus-watch-reset"));
                  }
                }}
                className={`site-nav-tab group relative flex h-14 ${tab.slotSize} shrink-0 items-center justify-center gap-3 overflow-hidden rounded-[28px] border text-[15px] font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_8px_20px_rgba(33,150,243,0.08)] backdrop-blur-xl backdrop-saturate-150 transition-all duration-300 ${
                  active
                    ? "site-nav-tab-active border-white/40 bg-white/20 text-white"
                    : "border-white/55 bg-white/36 text-[#081944] hover:border-white/80 hover:bg-white/52 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_10px_24px_rgba(33,150,243,0.14)]"
                }`}
              >
                <span className="site-nav-glass pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.72),rgba(255,255,255,0.18)_52%,rgba(122,208,255,0.16))]" />
                <span className="site-nav-glass pointer-events-none absolute inset-x-4 top-1 h-5 rounded-full bg-white/45 blur-md" />
                {active ? (
                  <span className="absolute inset-0 rounded-[28px] bg-[linear-gradient(135deg,rgba(15,124,255,0.92),rgba(53,189,255,0.86))] liquid-tab" />
                ) : null}
                <span className="relative z-10">
                  <TaskIcon src={tab.icon} alt="" />
                </span>
                <span className="relative z-10">{tab.label}</span>
              </Link>
            );
          })}
        </div>

        <div className="relative z-10 ml-6 flex shrink-0 items-center gap-3 desktop:ml-16 desktop:gap-4">
          <button
            type="button"
            onClick={toggleSiteTheme}
            aria-label={siteTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-pressed={siteTheme === "dark"}
            title={siteTheme === "dark" ? "Light mode" : "Dark mode"}
            className="site-nav-action site-theme-toggle relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full border border-white/55 bg-white/36 text-[#081944] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_20px_rgba(33,150,243,0.1)] backdrop-blur-xl transition-all hover:border-white/80 hover:bg-white/54"
          >
            <span className="site-nav-glass pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.68),rgba(255,255,255,0.16)_58%,rgba(122,208,255,0.18))]" />
            {siteTheme === "dark" ? (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="relative z-10 h-6 w-6 text-[#ffd23f]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="relative z-10 h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>

          {visibleActions.map((action) => {
            if (action.key === "search") {
              return <button key={action.key} type="button" data-search-toggle="true" onClick={() => { setSearchQuery(""); setSearchOpen((open) => !open); }} aria-label="Search A Plus Kids" aria-haspopup="dialog" aria-expanded={searchOpen} className="site-nav-action relative grid h-14 w-14 place-items-center overflow-hidden rounded-full border border-white/55 bg-white/36 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_20px_rgba(33,150,243,0.1)] backdrop-blur-xl transition-all hover:border-white/80 hover:bg-white/54"><span className="site-nav-glass pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.68),rgba(255,255,255,0.16)_58%,rgba(122,208,255,0.18))]" /><TaskIcon src={action.icon} alt="" className="relative z-10 h-7 w-7" /></button>;
            }
            if (action.key === "profile") {
              return (
                <button
                  key={action.key}
                  type="button"
                  onClick={() => signedInName ? setProfileOpen(true) : openAuthentication("login")}
                  aria-label={signedInName ? `Open ${signedInName}'s profile` : "Login or sign up"}
                  aria-haspopup={signedInName ? "dialog" : undefined}
                  className={`site-nav-action relative flex h-14 min-w-14 max-w-[190px] items-center justify-center gap-2 overflow-hidden rounded-full border px-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_20px_rgba(33,150,243,0.1)] backdrop-blur-xl backdrop-saturate-150 transition-all ${profileOpen ? "border-white/45 bg-[#0877ef]/82" : "border-white/55 bg-white/36 hover:border-white/80 hover:bg-white/54"}`}
                >
                  <span className="site-nav-glass pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.68),rgba(255,255,255,0.16)_58%,rgba(122,208,255,0.18))]" />
                  <TaskIcon src={action.icon} alt="" className="relative z-10 h-9 w-9" />
                  <span className={`site-nav-action-label relative z-10 truncate pr-1 text-sm font-semibold ${profileOpen ? "text-white" : "text-[#081944]"}`}>{signedInName || "Login / Sign up"}</span>
                </button>
              );
            }
            if (action.type === "live") {
              return (
                <Link
                  key={action.key}
                  href={action.href}
                  className="site-nav-live relative flex h-14 shrink-0 items-center gap-3 overflow-hidden rounded-[28px] border border-white/50 bg-[#ffc736]/88 px-5 text-[15px] font-medium text-[#081944] shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_10px_22px_rgba(255,190,24,0.18)] backdrop-blur-xl backdrop-saturate-150 transition-all hover:bg-[#ffbd18]/92 desktop:px-7"
                >
                  <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.42),rgba(255,255,255,0.12)_48%,rgba(255,255,255,0.3))]" />
                  <span className="relative z-10 grid h-10 w-10 place-items-center rounded-2xl bg-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-md">
                    <TaskIcon
                      src={action.icon}
                      alt=""
                      className="h-8 w-8"
                    />
                  </span>
                  <span className="relative z-10">{action.label}</span>
                </Link>
              );
            }

            return (
              <Link
                key={action.key}
                href={action.href}
                aria-label={action.label}
                className={`site-nav-action relative grid h-14 w-14 place-items-center overflow-hidden rounded-full border shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_20px_rgba(33,150,243,0.1)] backdrop-blur-xl backdrop-saturate-150 transition-all ${
                  isActivePath(pathname, action.href)
                    ? "border-white/45 bg-[#0877ef]/82"
                    : "border-white/55 bg-white/36 hover:border-white/80 hover:bg-white/54"
                }`}
              >
                <span className="site-nav-glass pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.68),rgba(255,255,255,0.16)_58%,rgba(122,208,255,0.18))]" />
                <TaskIcon
                  src={action.icon}
                  alt=""
                  className={`relative z-10 ${
                    action.key === "profile"
                      ? "h-9 w-9"
                      : "h-7 w-7 opacity-50 hover:opacity-100"
                  }`}
                />
              </Link>
            );
          })}

          {overflowItems.length > 0 ? (
            <div ref={desktopMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={menuOpen}
                aria-label="Open menu"
                onClick={() => setMenuOpen((open) => !open)}
                className={`site-nav-action relative grid h-14 w-14 place-items-center overflow-hidden rounded-full border shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_20px_rgba(33,150,243,0.1)] backdrop-blur-xl backdrop-saturate-150 transition-all ${
                  menuIsActive || menuOpen
                    ? "border-white/45 bg-[#0877ef]/82 text-white"
                    : "border-white/55 bg-white/36 text-[#071B63] hover:border-white/80 hover:bg-white/54"
                }`}
              >
                <span className="site-nav-glass pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.68),rgba(255,255,255,0.16)_58%,rgba(122,208,255,0.18))]" />
                <span className="relative z-10 flex h-6 w-7 flex-col justify-center gap-1.5">
                  <span className="h-0.5 w-full rounded-full bg-current" />
                  <span className="h-0.5 w-full rounded-full bg-current" />
                  <span className="h-0.5 w-full rounded-full bg-current" />
                </span>
              </button>

              {menuOpen ? (
                <div className="site-nav-dropdown absolute right-0 top-[68px] w-[220px] overflow-hidden rounded-[24px] border border-white/70 bg-white/82 p-2 text-[#081944] shadow-[0_18px_44px_rgba(7,27,99,0.18)] backdrop-blur-2xl">
                  {overflowItems.map((item) => {
                    const active = isActivePath(pathname, item.href);

                    return (
                      <a
                        key={item.key}
                        href={staticPageHref(item.href)}
                        onClick={(event) => {
                          setMenuOpen(false);
                    if (item.key === "search") { event.preventDefault(); setSearchQuery(""); setSearchOpen(true); }
                    if (item.key === "profile") {
                            event.preventDefault();
                            if (signedInName) setProfileOpen(true);
                            else openAuthentication("login");
                          }
                        }}
                        className={`flex h-12 items-center gap-3 rounded-[18px] px-3 text-[14px] font-medium transition-colors ${
                          active
                            ? "bg-[#0877ef] text-white"
                            : "hover:bg-[#eaf6ff]"
                        }`}
                      >
                        <TaskIcon
                          src={item.icon}
                          alt=""
                          className="h-7 w-7"
                        />
                        <span>{item.key === "profile" ? (signedInName || "Login / Sign up") : item.label}</span>
                      </a>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        </nav>
      </div>
    </header>

    <header
      ref={mobileHeaderRef}
      className={`mobile-topbar pointer-events-none fixed left-0 right-0 top-0 z-50 bg-transparent transition-all duration-300 ease-out laptop:hidden ${
        isTaskBarVisible ? "translate-y-0 opacity-100" : "-translate-y-full opacity-0"
      }`}
    >
      <Link
        href="/"
        aria-label="A Plus Kids home"
        className="mobile-brand pointer-events-auto inline-flex items-center"
      >
        <Image
          src={sitePath("/icons/taskBar/a-plus-tv.png")}
          alt="A Plus Kids"
          width={88}
          height={36}
          priority
          className="mobile-brand-logo h-[34px] w-auto object-contain drop-shadow-[0_2px_10px_rgba(7,27,99,0.14)]"
        />
      </Link>
    </header>

    {enabledItems.length > 0 && <nav
      aria-label="Mobile navigation"
      className={`mobile-bottom-nav fixed inset-x-3 bottom-3 z-50 grid h-[72px] grid-flow-col auto-cols-fr items-center gap-1 rounded-[24px] border border-white/80 bg-white/94 px-2 shadow-[0_12px_34px_rgba(7,27,99,0.16)] backdrop-blur-xl transition-transform duration-300 ease-out laptop:hidden ${
        isTaskBarVisible ? "translate-y-0" : "translate-y-[calc(100%+1rem)]"
      }`}
    >
      {mobileTabs.map((tab) => {
        const active = isActivePath(pathname, tab.href);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            onClick={() => {
              setMobileMenuOpen(false);
              if (tab.href === "/watch") {
                window.dispatchEvent(new Event("aplus-watch-reset"));
              }
            }}
            className={`flex h-full min-w-0 flex-col items-center justify-center gap-1 rounded-[18px] px-1 text-[11px] font-medium ${
              active ? "bg-[#0877ef] text-white" : "text-[#081944]"
            }`}
          >
            <TaskIcon
              src={tab.icon}
              alt=""
              className={`h-6 w-6 ${active ? "" : "opacity-85"}`}
            />
            <span className="max-w-full truncate">{tab.label}</span>
          </Link>
        );
      })}

      {mobileMenuItems.length > 0 && <div ref={mobileMenuRef} className="relative flex h-full min-w-0 items-center justify-center">
        <button
          type="button"
          aria-expanded={mobileMenuOpen}
          aria-label="Open menu"
          onClick={() => setMobileMenuOpen((open) => !open)}
          className={`flex h-full w-full min-w-0 flex-col items-center justify-center gap-1 rounded-[18px] px-1 text-[11px] font-medium ${
            mobileMenuIsActive || mobileMenuOpen
              ? "bg-[#0877ef] text-white"
              : "text-[#081944]"
          }`}
        >
          <span className="flex h-6 w-6 flex-col justify-center gap-1.5">
            <span className="h-0.5 w-full rounded-full bg-current" />
            <span className="h-0.5 w-full rounded-full bg-current" />
            <span className="h-0.5 w-full rounded-full bg-current" />
          </span>
          <span className="max-w-full truncate">Menu</span>
        </button>

        {mobileMenuOpen ? (
          <div className="mobile-more-panel absolute bottom-[82px] right-0 w-[232px] overflow-hidden rounded-[22px] border border-white/75 bg-white/95 p-2 text-[#081944] shadow-[0_16px_38px_rgba(7,27,99,0.2)] backdrop-blur-2xl">
            {mobileMenuItems.map((item) => {
              const active = isActivePath(pathname, item.href);

              return (
                <a
                  key={`${item.href}-${item.label}`}
                  href={staticPageHref(item.href)}
                  onClick={(event) => {
                    setMobileMenuOpen(false);
                    if (item.key === "search") { event.preventDefault(); setSearchQuery(""); setSearchOpen(true); }
                    if (item.key === "profile") {
                      event.preventDefault();
                      if (signedInName) setProfileOpen(true);
                      else openAuthentication("login");
                    }
                  }}
                  className={`flex h-11 items-center gap-3 rounded-[16px] px-3 text-[13px] font-medium ${
                    active ? "bg-[#0877ef] text-white" : "hover:bg-[#eaf6ff]"
                  }`}
                >
                  {item.key === "search" ? (
                    <span className="grid h-6 w-6 shrink-0 place-items-center">
                      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="10.5" cy="10.5" r="6.5" />
                        <path d="m16 16 4.5 4.5" />
                      </svg>
                    </span>
                  ) : (
                    <TaskIcon src={item.icon} alt="" className="h-6 w-6" />
                  )}
                  <span className="truncate">{item.key === "profile" ? (signedInName || "Login / Sign up") : item.label}</span>
                </a>
              );
            })}
            <div className="my-1.5 h-px bg-slate-200/70" />
            <button
              type="button"
              onClick={toggleSiteTheme}
              aria-label={siteTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              aria-pressed={siteTheme === "dark"}
              className="mobile-menu-theme flex h-11 w-full items-center justify-between gap-3 rounded-[16px] px-3 text-[13px] font-medium hover:bg-[#eaf6ff]"
            >
              <span className="flex items-center gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center">
                  {siteTheme === "dark" ? (
                    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className="text-[#ffd23f]">
                      <circle cx="12" cy="12" r="4" />
                      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                    </svg>
                  ) : (
                    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                    </svg>
                  )}
                </span>
                <span>{siteTheme === "dark" ? "Light mode" : "Dark mode"}</span>
              </span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${siteTheme === "dark" ? "bg-[#ffd23f]/20 text-[#ffd23f]" : "bg-[#e8f2ff] text-[#0877ef]"}`}>
                {siteTheme === "dark" ? "ON" : "OFF"}
              </span>
            </button>
          </div>
        ) : null}
      </div>}
    </nav>}
    {searchOpen ? <section ref={searchPanelRef} className="fixed inset-x-4 bottom-[94px] z-[180] overflow-hidden rounded-[22px] border border-white/80 bg-white/95 shadow-[0_18px_46px_rgba(7,27,99,0.22)] backdrop-blur-2xl laptop:inset-x-auto laptop:bottom-auto laptop:right-8 laptop:top-[108px] laptop:w-[390px]" role="dialog" aria-label="Search A Plus Kids"><div className="flex items-center gap-3 border-b border-slate-100 p-3"><Image src={sitePath("/icons/taskBar/search.png")} alt="" width={28} height={28} className="size-6" /><input autoFocus value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Search A Plus Kids" className="min-w-0 flex-1 bg-transparent text-[15px] font-medium text-[#081944] outline-none placeholder:text-slate-400" /><button type="button" onClick={() => setSearchOpen(false)} className="grid size-8 place-items-center rounded-full bg-slate-100 text-lg text-slate-600 hover:bg-slate-200" aria-label="Close search">×</button></div>{normalizedSearchQuery ? <div className="max-h-[52vh] overflow-y-auto p-2">{searchResults.length ? searchResults.map((item) => <Link key={item.href} href={item.href} onClick={() => setSearchOpen(false)} className="block rounded-[15px] px-3 py-2.5 hover:bg-[#EDF8FF]"><span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#1685E8]">{item.section}</span><strong className="mt-0.5 block text-[14px] text-[#081944]">{item.title}</strong><span className="mt-0.5 block text-[12px] text-slate-500">{item.description}</span></Link>) : <p className="px-3 py-7 text-center text-sm text-slate-500">No matching content found.</p>}</div> : <div className="px-3 py-5 text-sm text-slate-400">Type to search A Plus Kids content.</div>}</section> : null}
    {profileOpen && (
      <div data-profile-modal-backdrop="true" className="fixed inset-0 z-[200] grid place-items-center bg-slate-950/35 p-2 backdrop-blur-md tablet:p-5" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setProfileOpen(false); }}>
        <section data-profile-modal="true" className="relative h-[96vh] w-full max-w-[1720px] overflow-hidden rounded-[24px] border border-white/80 bg-white shadow-[0_30px_100px_rgba(15,23,42,0.32)] tablet:h-[92vh] tablet:rounded-[30px]">
          <div className="absolute right-3 top-3 z-[210] flex items-center gap-3 tablet:right-5 tablet:top-5">
            <h1 id="profile-modal-title" className="sr-only">Family profile</h1>
            <button data-profile-modal-close="true" type="button" onClick={() => setProfileOpen(false)} aria-label="Close profile" className="grid size-11 place-items-center rounded-full border border-slate-200 bg-white/95 text-2xl font-medium text-slate-700 shadow-lg backdrop-blur hover:bg-blue-50 hover:text-[#0877ef]">
              ×
            </button>
          </div>
          <div data-profile-modal-scroll="true" className="h-full overflow-y-auto overscroll-contain">
            <ProfileDashboard modal onAuthExpired={() => { setProfileOpen(false); openAuthentication("login"); }} />
          </div>
        </section>
      </div>
    )}
    {authOpen && (
      <div className="fixed inset-0 z-[200] grid place-items-center bg-slate-950/35 p-2 backdrop-blur-md tablet:p-5" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false); }}>
        <section className={`relative max-h-[96vh] w-full overflow-hidden rounded-[24px] border border-white/80 bg-white shadow-[0_30px_100px_rgba(15,23,42,0.32)] tablet:max-h-[92vh] tablet:rounded-[30px] ${authView === "register" ? "max-w-[920px]" : "max-w-[600px]"}`}>
          <h1 id="auth-modal-title" className="sr-only">{authView === "login" ? "Login" : "Create account"}</h1>
          <button type="button" onClick={() => setAuthOpen(false)} aria-label="Close" className="absolute right-3 top-3 z-[210] grid size-11 place-items-center rounded-full border border-slate-200 bg-white/95 text-2xl font-medium text-slate-700 shadow-lg hover:bg-blue-50 hover:text-[#0877ef] tablet:right-5 tablet:top-5">×</button>
          <div className="max-h-[96vh] overflow-y-auto overscroll-contain tablet:max-h-[92vh]">
            {authView === "login" ? (
              <LoginPage embedded onCreateAccount={() => setAuthView("register")} onLoginSuccess={() => setAuthOpen(false)} />
            ) : (
              <RegisterPage embedded onLogin={() => setAuthView("login")} />
            )}
          </div>
        </section>
      </div>
    )}
    </>
  );
}
