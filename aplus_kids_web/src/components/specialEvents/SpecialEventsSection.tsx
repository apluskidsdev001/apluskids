"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import { resolveApiBaseUrl } from "@/utils/auth";
import ContentLoadError from "@/components/admin/ContentLoadError";
import SpecialEventCard from "./SpecialEventCard";
import SpecialEventPopup from "./SpecialEventPopup";

export type SpecialEvent = { id: string; name: string; date: string; place: string; youtubeUrl?: string; description?: string; guests: string[]; contact?: string; coverUrl?: string; active: boolean; displayOrder?: number };
export function displayEventDate(value: string) { const date = new Date(`${value.slice(0, 10)}T12:00:00`); return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); }
function publicUrl(value?: string) { return value?.startsWith("/api/") ? `${resolveApiBaseUrl()}${value}` : value; }

export default function SpecialEventsSection() {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [events, setEvents] = useState<SpecialEvent[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [activeEvent, setActiveEvent] = useState<SpecialEvent>();
  useEffect(() => { const controller = new AbortController(); fetch(`${resolveApiBaseUrl()}/api/v1/special-events`, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) }).then(async (response) => { if (!response.ok) throw new Error(); const data = await response.json() as SpecialEvent[]; setError(false); setLoading(false); setEvents(data.map((event) => ({ ...event, coverUrl: publicUrl(event.coverUrl), youtubeUrl: publicUrl(event.youtubeUrl) }))); }).catch(() => { if (!controller.signal.aborted) { setError(true); setLoading(false); } }); return () => controller.abort(); }, [attempt]);
  const visibleEvents = events.filter((event) => event.active);
  function scroll(direction: "left" | "right") { scrollerRef.current?.scrollBy({ left: direction === "left" ? -640 : 640, behavior: "smooth" }); }
  if (error) return <ContentLoadError message="Unable to load special events from the server. Please try again." retry={() => setAttempt(value => value + 1)} />;
  if (loading) return <p role="status" className="p-8">Loading special events...</p>;
  if (!visibleEvents.length) return <p role="status" className="p-8">No special events have been published yet.</p>;
  return <section className="mobile-content-section w-full bg-white px-5 py-6 md:px-8 md:py-7"><div className="mx-auto max-w-[1720px]"><div data-scroll-reveal="slide-right" className="mb-5 flex items-center justify-between md:mb-6"><h2 className="text-[20px] font-bold leading-none text-[#071B63] md:text-[28px]"><span className="md:hidden">Events</span><span className="hidden md:inline">Special Events</span></h2><span className="text-[12px] font-medium text-[#67809F] tablet:text-[14px]">Watch, learn and join the fun</span></div><div className="relative"><button type="button" aria-label="Previous special events" onClick={() => scroll("left")} className="absolute left-1 top-[52px] z-10 hidden h-11 w-11 place-items-center rounded-full border border-white/80 bg-white/75 text-[#071B63] shadow-[0_10px_24px_rgba(7,27,99,0.1)] backdrop-blur-md md:grid">&lt;</button><div ref={scrollerRef} data-focus-strip data-focus-mode="layout" data-focus-kind="media" className="-mx-5 flex snap-x items-end gap-3 overflow-x-auto overflow-y-hidden px-5 scroll-px-5 scroll-smooth pb-5 [scrollbar-width:none] tablet:-mx-8 tablet:gap-5 tablet:px-8 tablet:scroll-px-8 laptop:gap-6 desktop:gap-7 monitor:gap-8 [&::-webkit-scrollbar]:hidden">{visibleEvents.map((event, index) => <div key={event.id} data-focus-item data-scroll-reveal="pop" style={{ "--reveal-delay": `${index * 60}ms` } as CSSProperties} className="snap-start"><SpecialEventCard name={event.name} date={displayEventDate(event.date)} place={event.place} youtubeUrl={event.youtubeUrl} coverUrl={event.coverUrl} onClick={() => setActiveEvent(event)} /></div>)}</div><button type="button" aria-label="Next special events" onClick={() => scroll("right")} className="absolute right-1 top-[52px] z-10 hidden h-11 w-11 place-items-center rounded-full border border-white/80 bg-white/75 text-[#071B63] shadow-[0_10px_24px_rgba(7,27,99,0.1)] backdrop-blur-md md:grid">&gt;</button></div></div>{activeEvent ? <SpecialEventPopup event={{ ...activeEvent, date: displayEventDate(activeEvent.date), description: activeEvent.description || "", contact: activeEvent.contact || "", youtubeUrl: activeEvent.youtubeUrl || "" }} onClose={() => setActiveEvent(undefined)} /> : null}</section>;
}
