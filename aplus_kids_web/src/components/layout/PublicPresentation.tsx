"use client";

import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import AmbientCursorBackground from "@/components/animations/AmbientCursorBackground";

/** Presentation scope only; admin routes never receive public mobile or public dark-mode styles. */
export default function PublicPresentation({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");

  useEffect(() => {
    const root = document.documentElement;
    if (isAdmin) {
      root.setAttribute("data-admin-route", "true");
      root.removeAttribute("data-theme");
      root.removeAttribute("data-watch-theme");
    } else {
      root.removeAttribute("data-admin-route");
      try {
        const saved =
          window.localStorage.getItem("aplus-theme") ||
          window.localStorage.getItem("aplus-watch-theme");
        const mode = saved === "dark" ? "dark" : "light";
        root.setAttribute("data-theme", mode);
        root.setAttribute("data-watch-theme", mode);
      } catch {
        // Storage unavailable
      }
    }
  }, [isAdmin]);

  return (
    <div
      data-public-site={isAdmin ? undefined : "true"}
      className={isAdmin ? "contents" : "public-mobile-site contents"}
    >
      {!isAdmin ? <AmbientCursorBackground /> : null}
      {children}
    </div>
  );
}
