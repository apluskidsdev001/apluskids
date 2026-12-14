"use client";

import { useRef } from "react";

export default function ScheduleDragHandle({ id, day, title, onMove, onDragChange }: {
  id: string;
  day: string;
  title: string;
  onMove: (source: string, target: string) => void;
  onDragChange: (source: string | null, target: string | null) => void;
}) {
  const active = useRef(false);
  const target = useRef<string | null>(null);
  function reset() {
    active.current = false;
    target.current = null;
    onDragChange(null, null);
  }
  return <button type="button" aria-label={`Drag to reorder ${title}`} title="Drag onto another slot to reorder"
    className="grid size-9 shrink-0 touch-none select-none place-items-center rounded-lg border border-[#DCE4ED] text-[#718096] hover:border-[#2488F4] hover:bg-[#EDF6FF] hover:text-[#0877EF] focus-visible:outline-2 focus-visible:outline-[#2488F4] cursor-grab active:cursor-grabbing"
    onPointerDown={event => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.focus();
      event.currentTarget.setPointerCapture(event.pointerId);
      active.current = true;
      target.current = id;
      onDragChange(id, id);
    }}
    onPointerMove={event => {
      if (!active.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-schedule-id]");
      target.current = row?.dataset.scheduleDay === day ? row.dataset.scheduleId ?? null : null;
      onDragChange(id, target.current);
      if (event.clientY < 80) window.scrollBy(0, -16);
      else if (event.clientY > window.innerHeight - 80) window.scrollBy(0, 16);
    }}
    onPointerUp={event => {
      if (!active.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
      if (target.current && target.current !== id) onMove(id, target.current);
      reset();
      event.currentTarget.releasePointerCapture(event.pointerId);
    }}
    onPointerCancel={reset}
    onLostPointerCapture={reset}
    onKeyDown={event => { if (event.key === "Escape") reset(); }}>
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor"><circle cx="8" cy="5" r="2" /><circle cx="16" cy="5" r="2" /><circle cx="8" cy="12" r="2" /><circle cx="16" cy="12" r="2" /><circle cx="8" cy="19" r="2" /><circle cx="16" cy="19" r="2" /></svg>
  </button>;
}
