"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { apiFetch, logout } from "@/utils/auth";
import { sitePath } from "@/utils/sitePath";
import AdminDialog from "./AdminDialog";
import AdminMobileNavigation from "./AdminMobileNavigation";
import { adminNavigation, isAdminRouteActive } from "./adminNavigation";

export default function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [access, setAccess] = useState<"checking" | "allowed" | "forbidden" | "error">("checking");
  const [connection, setConnection] = useState<"checking" | "online" | "offline">("checking");
  const [accessError, setAccessError] = useState("");
  const [connectionDetails,setConnectionDetails]=useState("Checking the Kids Champ API and database connection.");
  const [connectionPopup,setConnectionPopup]=useState(false);
  const [loggingOut,setLoggingOut]=useState(false);
  const currentPage = adminNavigation.find(item => isAdminRouteActive(pathname, item.href));
  const connectionLabel = connection === "online" ? "Database connected" : connection === "offline" ? "Database disconnected" : "Checking database";

  const checkConnection = useCallback(async () => {
    try {
      const response = await apiFetch("/api/v1/health");
      const body=await response.json().catch(()=>null) as {message?:string;status?:string}|null;
      const healthy = response.ok && body?.status === "UP";
      setConnection(healthy ? "online" : "offline");
      setConnectionDetails(healthy
        ? "The Kids Champ service and database are responding normally."
        : "The admin service is not ready. Some live actions may be unavailable. Please try the connection check again shortly.");
      if (response.ok) {
        const adminResponse = await apiFetch("/api/v1/admin/session");
        if (adminResponse.ok) {
          setAccess("allowed");
          setAccessError("");
        } else if (adminResponse.status === 401 || adminResponse.status === 403) {
          setAccess("forbidden");
          const returnPath = `${pathname}${typeof window !== "undefined" ? window.location.search : ""}`;
          router.replace(`/login?returnTo=${encodeURIComponent(returnPath)}`);
        } else {
          const adminBody = await adminResponse.json().catch(() => null) as { message?: string } | null;
          setAccess("error");
          setAccessError(adminBody?.message || `Unable to verify administrator session (HTTP ${adminResponse.status}). Please retry.`);
        }
      }
      return response.ok;
    } catch {
      setConnection("offline");
      setConnectionDetails("The admin service cannot be reached right now. Live changes are unavailable until the connection returns.");
      return false;
    }
  }, [pathname, router]);

  useEffect(() => {
    const initial = window.setTimeout(() => void checkConnection(), 0);
    const timer = window.setInterval(() => void checkConnection(), 60_000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [checkConnection]);

  async function handleLogout(){
    if(loggingOut)return;
    setLoggingOut(true);
    try{await logout();}
    catch{/* Local sign-out still completes when the API cannot be reached. */}
    finally{router.replace("/login");}
  }

  if (access === "checking" && connection === "offline") return <div role="alert" className="mx-auto my-28 max-w-xl rounded-xl border p-8 text-center"><h1 className="text-xl font-bold">Admin server unavailable</h1><p className="mt-3">{connectionDetails}</p><button type="button" className="mt-5 rounded bg-blue-600 px-5 py-3 text-white" onClick={() => void checkConnection()}>Try again</button></div>;

  if (access === "error") return <div role="alert" className="mx-auto my-28 max-w-xl rounded-xl border border-red-200 bg-white p-8 text-center shadow-sm"><h1 className="text-xl font-bold text-[#14264A]">Could not verify admin session</h1><p className="mt-3 text-sm text-slate-600">{accessError || "The admin service returned an unexpected error."}</p><button type="button" className="mt-5 rounded-lg bg-[#087BF1] px-5 py-2.5 text-sm font-semibold text-white" onClick={() => { setAccess("checking"); void checkConnection(); }}>Retry</button></div>;

  if (access === "checking") return <div role="status" className="grid min-h-screen place-items-center bg-[#F6F9FD] p-6 text-center text-[#14264A]">Checking administrator access…</div>;

  if (access === "forbidden") return <div className="grid min-h-screen place-items-center bg-[#F6F9FD] p-6 text-center"><div><h1 className="text-xl font-semibold text-[#14264A]">Administrator access required</h1><p className="mt-2 text-sm text-[#68758A]">Your account does not have permission to open this workspace.</p><Link href="/" className="mt-5 inline-flex rounded-lg bg-[#087BF1] px-4 py-2 text-sm font-semibold text-white">Return to website</Link></div></div>;

  return (
    <div data-admin-shell className="min-h-screen bg-[#F6F9FD] text-[#14264A]">
      <aside data-admin-sidebar className="group fixed inset-y-0 left-0 z-50 hidden w-[76px] flex-col overflow-hidden border-r border-[#E4EBF3] bg-white py-3 shadow-[5px_0_22px_rgba(19,60,115,.03)] transition-[width] duration-200 ease-out hover:w-[242px] focus-within:w-[242px] laptop:flex">
        <Link href="/admin" className="flex h-[52px] w-[242px] shrink-0 items-center gap-3 px-[17px]" aria-label="A Plus Kids admin home">
          <Image src={sitePath("/icons/taskBar/a-plus-tv.png")} alt="A Plus Kids" width={42} height={42} className="h-[42px] w-[42px] object-contain" priority />
          <span className="whitespace-nowrap text-[14px] font-bold text-[#14264A] opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">A Plus Kids TV</span>
        </Link>
        <span className="ml-[17px] mt-1 w-[220px] text-[9px] font-bold tracking-wide text-[#087BF1]">KIDS TV</span>
        <nav className="mt-7 flex min-h-0 w-[242px] flex-1 flex-col gap-2 overflow-y-auto px-3" aria-label="Admin navigation">
          {adminNavigation.map((item) => {
            const active = isAdminRouteActive(pathname, item.href);
            return <Link key={item.href} href={item.href} title={item.label} aria-label={item.label} aria-current={active ? "page" : undefined} className={`flex h-12 w-[216px] shrink-0 items-center gap-4 rounded-[12px] px-2.5 transition ${active ? "bg-gradient-to-r from-[#0789F9] to-[#0875E8] text-white shadow-[0_9px_19px_rgba(8,123,241,.28)]" : "text-[#50627E] hover:bg-[#EDF6FF] hover:text-[#087BF1]"}`}><span className="grid size-7 shrink-0 place-items-center"><Image src={sitePath(item.icon)} alt="" width={26} height={26} className={`size-[26px] object-contain ${active ? "brightness-0 invert" : ""}`} /></span><span className="whitespace-nowrap text-[13px] font-semibold opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">{item.label}</span></Link>;
          })}
        </nav>
        <div className="mt-auto flex w-[242px] shrink-0 gap-3 px-4 pb-2 pt-3">
          <a href={sitePath("/")} target="_blank" rel="noopener noreferrer" title="View public website" aria-label="View public website" className="grid size-10 shrink-0 place-items-center rounded-full text-[20px] text-[#50627E] hover:bg-[#EDF6FF] hover:text-[#087BF1]">↗</a><span className="my-auto whitespace-nowrap text-[12px] font-semibold text-[#5B6C85] opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">View public website</span>
        </div>
      </aside>

      <div className="laptop:pl-[76px]">
        <header data-admin-header className="sticky top-0 z-40 border-b border-[#E7EDF4] bg-white/95 px-3 py-3 backdrop-blur-xl tablet:px-7 laptop:px-8">
          <div className="mx-auto flex min-h-11 max-w-[1420px] items-center justify-between gap-2 tablet:gap-4">
            <div className="flex min-w-0 items-center gap-2 tablet:gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#E8F3FF] text-[12px] font-bold text-[#087BF1]">AD</span>
              <div className="min-w-0"><p className="truncate text-[13px] font-bold text-[#14264A]">{currentPage?.label || "Admin workspace"}</p><p className="text-[11px] text-[#8190A5]">Administrator</p></div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={() => {setConnectionPopup(true);void checkConnection();}} title="Open database connection details" aria-label={connectionLabel} className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-3 py-2 text-[11px] font-bold ${connection === "online" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : connection === "offline" ? "border-red-200 bg-red-50 text-red-700" : "border-amber-200 bg-amber-50 text-amber-700"}`} aria-live="polite"><span className={`size-2 shrink-0 rounded-full ${connection === "online" ? "bg-emerald-500" : connection === "offline" ? "bg-red-500" : "bg-amber-500"}`} /><span className="hidden tablet:inline">{connectionLabel}</span><span className="tablet:hidden">{connection === "online" ? "Connected" : connection === "offline" ? "Offline" : "Checking"}</span></button>
              <button type="button" onClick={() => void handleLogout()} disabled={loggingOut} aria-label={loggingOut ? "Logging out" : "Log out"} className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-wait disabled:opacity-60"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5H5v14h4M13 8l4 4-4 4M9 12h12" /></svg><span className="hidden tablet:inline">{loggingOut ? "Logging out…" : "Log out"}</span></button>
            </div>
          </div>
        </header>
        <main data-admin-content className="mx-auto max-w-[1420px] px-4 py-7 tablet:px-7 laptop:px-8 laptop:py-9">{children}</main>
        <AdminMobileNavigation pathname={pathname} />
        <AdminDialog open={connectionPopup} onClose={() => setConnectionPopup(false)} titleId="admin-connection-title">
          <div className="flex items-start justify-between gap-3"><div><p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#2488F4]">System connection</p><h2 id="admin-connection-title" className="mt-1 text-[19px] font-semibold">{connection === "checking" ? "Checking connection" : connectionLabel}</h2></div><button type="button" onClick={() => setConnectionPopup(false)} aria-label="Close connection details" className="admin-icon-button">×</button></div>
          <div className={`mt-5 rounded-[12px] border p-4 text-[13px] leading-6 ${connection === "online" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}>{connectionDetails}</div>
          {connection !== "online" && <div className="mt-4 rounded-[12px] bg-[#F7FAFE] p-4 text-[13px] leading-6 text-[#526178]"><p className="font-semibold text-[#263852]">What you can do</p><ul className="mt-2 list-disc space-y-1 pl-4"><li>Check your internet or local network connection.</li><li>Wait a moment, then run the connection check again.</li><li>Contact system support if the service stays unavailable.</li></ul></div>}
          <button type="button" onClick={() => void checkConnection()} className="mt-5 min-h-11 w-full rounded-[10px] bg-[#1689F7] px-4 text-[13px] font-semibold text-white">Check again</button>
        </AdminDialog>
      </div>
    </div>
  );
}
