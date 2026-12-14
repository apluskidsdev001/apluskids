"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { sitePath } from "@/utils/sitePath";
import AdminDialog from "./AdminDialog";
import { adminNavigation, isAdminRouteActive, mobileAdminNavigation } from "./adminNavigation";

export default function AdminMobileNavigation({ pathname }: { pathname: string }) {
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const open = menuPath === pathname;
  const moreActive = !mobileAdminNavigation.some(item => isAdminRouteActive(pathname, item.href));

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => { if (desktop.matches) setMenuPath(null); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return <>
    <nav className="admin-mobile-bar laptop:hidden" aria-label="Mobile admin navigation">
      {mobileAdminNavigation.map(item => {
        const active = isAdminRouteActive(pathname, item.href);
        return <Link key={item.href} href={item.href} aria-label={item.label} aria-current={active ? "page" : undefined} className={`admin-mobile-tab ${active ? "admin-mobile-tab-active" : ""}`} onClick={() => setMenuPath(null)}>
          <span className="admin-mobile-tab-icon"><Image src={sitePath(item.icon)} alt="" width={24} height={24} /></span>
          <span>{item.mobileLabel}</span>
        </Link>;
      })}
      <button type="button" className={`admin-mobile-tab ${moreActive || open ? "admin-mobile-tab-active" : ""}`} aria-label="More admin pages" aria-haspopup="dialog" aria-expanded={open} aria-controls="admin-mobile-menu" onClick={() => setMenuPath(open ? null : pathname)}>
        <span className="admin-mobile-tab-icon"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="currentColor"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg></span>
        <span>More</span>
      </button>
    </nav>
    <AdminDialog open={open} onClose={() => setMenuPath(null)} titleId="admin-mobile-menu-title" className="admin-mobile-menu">
      <header className="admin-mobile-menu-header">
        <div><h2 id="admin-mobile-menu-title">Admin menu</h2><p>Choose a workspace</p></div>
        <button type="button" className="admin-icon-button" aria-label="Close admin menu" onClick={() => setMenuPath(null)}><span aria-hidden="true">×</span></button>
      </header>
      <nav id="admin-mobile-menu" className="admin-mobile-menu-links" aria-label="All admin pages">
        {adminNavigation.map(item => <Link key={item.href} href={item.href} aria-current={isAdminRouteActive(pathname, item.href) ? "page" : undefined} onClick={() => setMenuPath(null)}>
          <Image src={sitePath(item.icon)} alt="" width={28} height={28} /><span>{item.label}</span>
        </Link>)}
      </nav>
      <footer className="admin-mobile-menu-footer"><Link href="/" target="_blank" rel="noopener noreferrer" onClick={() => setMenuPath(null)}>View public website</Link></footer>
    </AdminDialog>
  </>;
}
