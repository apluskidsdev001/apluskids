"use client";

import ScrollRevealObserver from "../animations/ScrollRevealObserver";
import KidsZoneHero from "./sections/KidsZoneHero";
import AdvertisementBox from "../Advertisements/AdvertisementBox";
import PlayZoneSection from "./sections/PlayZoneSection";
import BirthdaySection from "./sections/BirthdaySection";
import KidsChampSection from "./sections/KidsChampSection";
import EventsSection from "./sections/EventsSection";

export default function KidsZonePage() {
  return (
    <main className="mobile-kids-zone bg-white text-black">
      <ScrollRevealObserver />
      <KidsZoneHero />
      <div className="relative z-30 bg-white">
        <AdvertisementBox slot="KIDS_ZONE_AFTER_HERO" />
      </div>

      <PlayZoneSection />
      <BirthdaySection />
      <KidsChampSection />
      <EventsSection />
    </main>
  );
}
