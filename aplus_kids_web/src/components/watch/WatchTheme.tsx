"use client";

import { useCallback, useEffect, useState } from "react";

export type WatchThemeMode = "light" | "dark";
const PRIMARY_STORAGE_KEY = "aplus-theme";
const LEGACY_STORAGE_KEY = "aplus-watch-theme";
const PRIMARY_EVENT_NAME = "aplus-theme-changed";
const LEGACY_EVENT_NAME = "aplus-watch-theme-changed";

function readStoredTheme(): WatchThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const saved =
      window.localStorage.getItem(PRIMARY_STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // Storage unavailable
  }
  return "light";
}

function applyRootTheme(next: WatchThemeMode) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", next);
  document.documentElement.setAttribute("data-watch-theme", next);
}

export function useWatchTheme() {
  const [theme, setThemeState] = useState<WatchThemeMode>("light");

  useEffect(() => {
    const sync = () => {
      const next = readStoredTheme();
      setThemeState(next);
      applyRootTheme(next);
    };
    const timer = window.setTimeout(sync, 0);
    const onStorage = (e: StorageEvent) => {
      if (e.key === PRIMARY_STORAGE_KEY || e.key === LEGACY_STORAGE_KEY) sync();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(PRIMARY_EVENT_NAME, sync);
    window.addEventListener(LEGACY_EVENT_NAME, sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(PRIMARY_EVENT_NAME, sync);
      window.removeEventListener(LEGACY_EVENT_NAME, sync);
    };
  }, []);

  const setTheme = useCallback((next: WatchThemeMode) => {
    setThemeState(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(PRIMARY_STORAGE_KEY, next);
        window.localStorage.setItem(LEGACY_STORAGE_KEY, next);
      } catch {
        // Ignore quota errors
      }
      applyRootTheme(next);
      window.dispatchEvent(new Event(PRIMARY_EVENT_NAME));
      window.dispatchEvent(new Event(LEGACY_EVENT_NAME));
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [setTheme, theme]);

  return { theme, setTheme, toggleTheme };
}

export function WatchThemeToggle({
  theme,
  onToggle,
  className = "",
}: {
  theme: WatchThemeMode;
  onToggle: () => void;
  className?: string;
}) {
  const isDark = theme === "dark";
  return (
    <button
      type="button"
      onClick={onToggle}
      className={className}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={isDark}
      title={isDark ? "Light mode" : "Dark mode"}
    >
      {isDark ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      )}
      <span>{isDark ? "Light" : "Dark"}</span>
    </button>
  );
}
