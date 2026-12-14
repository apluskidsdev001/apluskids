"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { scheduleDayNames, type ScheduleDayName, type WeeklySchedule } from "@/components/admin/adminData";
import { todaySchedule, youtubeId } from "./watchModel";
import { playbackPath } from "./youtubeCatalog";
import styles from "./Watch.module.css";

export default function WatchSchedule({ schedule, channel, compact = true }: { schedule: WeeklySchedule; channel: string; compact?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);
  const [selectedDay, setSelectedDay] = useState<ScheduleDayName | null>(null);

  useEffect(() => {
    const sync = () => setNow(new Date());
    const init = window.setTimeout(sync, 0);
    const timer = window.setInterval(sync, 60000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(timer);
    };
  }, []);

  const today = now ? todaySchedule(schedule, now) : { day: "Monday" as ScheduleDayName, current: schedule.Monday?.[0], next: schedule.Monday?.[1] };
  const day = selectedDay ?? today.day;
  const currentVideoId = youtubeId(today.current?.youtubeUrl || "");

  function open() {
    const el = document.getElementById("watch-schedule") as HTMLDetailsElement | null;
    if (el) {
      el.open = true;
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <>
      {compact && (
        <section className={styles.todayStrip} aria-label="On television today">
          <div className={styles.todayTitle}>
            <strong>On television today<small>{channel}</small></strong>
          </div>
          {currentVideoId ? (
            <Link href={playbackPath(currentVideoId)} className={styles.todayProgramme}>
              <span>
                <span className={styles.nowLabel}>Now showing</span>
                <strong>{today.current?.title || "Our daily line-up"}</strong>
                <small>Watch on A Plus TV</small>
              </span>
            </Link>
          ) : (
            <button type="button" className={styles.todayProgramme} onClick={open}>
              <span>
                <span className={styles.nowLabel}>Now showing</span>
                <strong>{today.current?.title || "Our daily line-up"}</strong>
                <small>On television · view schedule</small>
              </span>
            </button>
          )}
          <button type="button" className={styles.todayProgramme} onClick={open}>
            <span>
              <span className={styles.nextLabel}>Up next</span>
              <strong>{today.next?.title || "Explore the TV schedule"}</strong>
              <small>{today.next ? `Today at ${today.next.time.replace(".", ":")}` : "Sri Lanka time"}</small>
            </span>
          </button>
          <button type="button" className={styles.scheduleLink} onClick={open}>Explore full TV schedule →</button>
        </section>
      )}
      <details id="watch-schedule" className={styles.fullSchedule}>
        <summary><span>Full TV schedule<small>{channel} · Sri Lanka time</small></span></summary>
        <div className={styles.scheduleBody}>
          <div className={styles.dayTabs} role="group" aria-label="Schedule day">
            {scheduleDayNames.map((item) => (
              <button type="button" key={item} aria-pressed={day === item} onClick={() => setSelectedDay(item)}>{item}</button>
            ))}
          </div>
          <div className={styles.scheduleRows}>
            {(schedule[day] || []).length ? (
              schedule[day].map((entry) => (
                <div className={styles.scheduleRow} key={entry.id}>
                  <time>{entry.time.replace(".", ":")}</time>
                  <strong>{entry.title}</strong>
                  {youtubeId(entry.youtubeUrl || "") ? (
                    <Link href={playbackPath(youtubeId(entry.youtubeUrl || ""))} className={styles.textLink}>Watch →</Link>
                  ) : (
                    <span>On TV</span>
                  )}
                </div>
              ))
            ) : (
              <p className={styles.scheduleEmpty}>No programmes scheduled for {day}.</p>
            )}
          </div>
        </div>
      </details>
    </>
  );
}
