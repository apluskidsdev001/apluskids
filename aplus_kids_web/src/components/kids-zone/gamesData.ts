export interface KidsZoneGameItem {
  slug: string;
  title: string;
  subtitle: string;
  missionLabel: string;
  badge: string;
  description: string;
  coverImage: string;
  embedPath: string;
  playRoute: string;
  tags: readonly string[];
  desktopControls: string;
  mobileControls: string;
}

export const KIDS_ZONE_GAMES: readonly KidsZoneGameItem[] = [
  {
    slug: "lumora",
    title: "LUMORA",
    subtitle: "The Forgotten Light",
    missionLabel: "Mission 01 · A New Beginning",
    badge: "Featured 3D Adventure",
    description:
      "Explore the magical twilight village of Willowbrook as Kiro, swim beneath the Silent Pond, awaken the Hidden Sanctuary, and rescue Lumi in our original 3D story adventure.",
    coverImage: "/games/lumora-cover.jpg",
    embedPath: "/games/lumora/index.html",
    playRoute: "/kids-zone/play/lumora/",
    tags: ["3D Adventure", "Desktop & Mobile", "Story Mode", "Free to Play"],
    desktopControls: "WASD Move · Mouse Look · Space Jump · F Interact · E/Q Swim · M Map",
    mobileControls: "Virtual Joystick · Touch Look · On-Screen Jump, Swim & Interact",
  },
];
