"use client";

import Link from "next/link";
import { useState } from "react";

const sitePages = [
  { title: "Home", description: "A Plus Kids home, highlights, trailers, and TV schedule", href: "/", section: "Home" },
  { title: "Watch", description: "YouTube programmes, stories, shorts, trailers, and daily schedule", href: "/watch", section: "Watch" },
  { title: "Kids Zone", description: "Birthdays, Kids Champ creative showcase, and family events", href: "/kids-zone", section: "Kids Zone" },
  { title: "Kids Champ", description: "Submit drawings, paintings, or handcraft and track status", href: "/kids-champ", section: "Kids Champ" },
  { title: "Birthdays", description: "Send a birthday wish to be featured on A Plus Kids TV", href: "/birthdays", section: "Birthdays" },
  { title: "Market", description: "Explore the A Plus Kids market preview", href: "/market", section: "Market" },
  { title: "About A Plus Kids", description: "Our story, programmes, mission, and studio contact details", href: "/about-us", section: "Info" },
];

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? sitePages.filter((item) => `${item.title} ${item.description} ${item.section}`.toLowerCase().includes(needle))
    : sitePages;

  return (
    <main className="mx-auto min-h-[70vh] w-full max-w-4xl px-5 pb-20 pt-28 laptop:pt-36">
      <h1 className="text-3xl font-bold text-[#071B63] tablet:text-4xl">Search A Plus Kids</h1>
      <p className="mt-2 text-sm text-slate-600">Browse sections or search videos directly in the Watch library.</p>
      <label className="mt-6 block">
        <span className="sr-only">Search website sections</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search pages, Kids Champ, Birthdays, Watch..."
          className="h-13 w-full rounded-2xl border border-slate-200 bg-white px-4 text-sm text-slate-800 shadow-sm outline-none focus:border-[#0877ef] focus:ring-4 focus:ring-blue-100"
        />
      </label>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {matches.length ? matches.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-300 hover:bg-blue-50/40"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0877ef]">{item.section}</span>
            <h2 className="mt-1 text-base font-bold text-[#071B63]">{item.title}</h2>
            <p className="mt-1 text-xs leading-5 text-slate-600">{item.description}</p>
          </Link>
        )) : (
          <p role="status" className="col-span-full rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
            No matching pages found. Try searching in <Link href="/watch" className="font-semibold text-[#0877ef] underline">Watch</Link>.
          </p>
        )}
      </div>
    </main>
  );
}
