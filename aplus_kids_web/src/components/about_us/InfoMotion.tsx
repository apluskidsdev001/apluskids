"use client";

import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { waitForInfoPageReady } from "./infoAnimation";

const INFO_MOTION_SESSION_KEY = "aplus-info-motion-session";
const InfoMotionContext = createContext({ enabled: true, ready: false, toggle: () => {} });

function readMotionPreference() {
  try {
    const saved = window.sessionStorage.getItem(INFO_MOTION_SESSION_KEY);
    if (saved === "reduced") return false;
    if (saved === "full") return true;
  } catch {
    // Keep animations enabled by default on first load.
  }
  return true;
}

function subscribeMotionPreference(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === INFO_MOTION_SESSION_KEY || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("storage", onStorage);
  };
}

export function InfoMotionProvider({ children }: { children: ReactNode }) {
  const savedEnabled = useSyncExternalStore(subscribeMotionPreference, readMotionPreference, () => true);
  const [visitEnabled, setVisitEnabled] = useState<boolean | null>(null);
  const enabled = visitEnabled ?? savedEnabled;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    return waitForInfoPageReady(() => setReady(true));
  }, []);

  const toggle = useCallback(() => {
    const next = !enabled;
    setVisitEnabled(next);
    try {
      window.sessionStorage.setItem(INFO_MOTION_SESSION_KEY, next ? "full" : "reduced");
    } catch {
      // Keep the selected mode for this visit.
    }
  }, [enabled]);

  return <InfoMotionContext.Provider value={{ enabled, ready, toggle }}>{children}</InfoMotionContext.Provider>;
}

export function useInfoMotion() {
  return useContext(InfoMotionContext);
}
