export type AboutLanguage = "en" | "si";

export type Accent = "blue" | "yellow" | "orange" | "purple";

export type AudienceGroup = "Kids" | "Teenagers" | "Parents";

export type ProgrammeGroup =
  | "Creative & Arts"
  | "Music & Talent"
  | "Talk & Lifestyle"
  | "Discovery & Learning"
  | "Family & Games"
  | "Cinema, Culture & Toons";

export type ProgrammeFilterCategory =
  | "All Programmes"
  | "Education"
  | "Entertainment"
  | "Arts & Creativity"
  | "Music & Talent"
  | "Family"
  | "Health & Wellbeing";

/* -------------------------------------------------------------------------- */
/* Brand facts (source: A+ TV 2026 Channel Profile & Concept Proposal)        */
/* -------------------------------------------------------------------------- */

export const brand = {
  name: "A+ TV",
  since: "2017",
  headline: "Where Entertainment Brings Families Together.",
  positioning: "Reimagined for Kids, Teenagers & Parents.",
  quote: "“We use the TV as a way to gather the whole family in one spot.”",
  tagline: "Where Entertainment Brings Families Together.",
  channel: "Dialog TV · Channel 48",
  stream: "Dialog Play",
  website: "apluskidstv.lk",
  youtubeHandle: "@Apluskidstvofficial",
  youtubeUrl: "https://www.youtube.com/@Apluskidstvofficial",
} as const;

export const heroStats: ReadonlyArray<{
  value: string;
  label: string;
  detail: string;
  accent: Accent;
}> = [
  {
    value: "2017",
    label: "Year Established",
    detail: "Sri Lanka's dedicated home for young viewers",
    accent: "yellow",
  },
  {
    value: "1.7M",
    label: "Reported Viewers",
    detail: "Island-wide family audience reach",
    accent: "blue",
  },
  {
    value: "Ch 48",
    label: "Dialog TV & Play",
    detail: "24/7 broadcast & live streaming",
    accent: "orange",
  },
  {
    value: "100K+",
    label: "Viewer Database",
    detail: "Channel-reported participating viewers",
    accent: "purple",
  },
];

/* -------------------------------------------------------------------------- */
/* Section 3: What we bring — the 12 content pillars                          */
/* -------------------------------------------------------------------------- */

export const bringCopy = {
  eyebrow: "12 Content Pillars · One Channel, Endless Possibilities",
  title: "A balanced creative ecosystem for curiosity, skills & family life",
  body: "A+ TV brings entertainment, learning, creative activities, culture, exploration and family participation together in one place, so children, teenagers and parents can each find something that sparks their interest.",
} as const;

export type ContentCategory = {
  id: string;
  name: string;
  icon: string;
  accent: Accent;
  summary: string;
  audiences: ReadonlyArray<AudienceGroup>;
  relatedProgrammes: ReadonlyArray<string>;
};

export const contentCategories: ReadonlyArray<ContentCategory> = [
  {
    id: "education",
    name: "Education",
    icon: "🎓",
    accent: "blue",
    summary: "Early literacy, numbers, general knowledge and school-friendly learning that turns curiosity into understanding.",
    audiences: ["Kids", "Teenagers"],
    relatedProgrammes: ["Rhyme Doo", "Magic Passport", "Yanna Hithena Iskole", "Art Plus"],
  },
  {
    id: "entertainment",
    name: "Entertainment",
    icon: "🎬",
    accent: "yellow",
    summary: "Talk shows, music, cinema spotlights and joyful variety shows made for shared family viewing.",
    audiences: ["Kids", "Teenagers", "Parents"],
    relatedProgrammes: ["Little Icon", "Jam Room", "Maya Lokaya", "Uncle Toy"],
  },
  {
    id: "art-craft",
    name: "Art & craft",
    icon: "🎨",
    accent: "orange",
    summary: "Step-by-step drawing, colouring, shading and hands-on craft projects that inspire children to create.",
    audiences: ["Kids"],
    relatedProgrammes: ["Kids Champ", "Art Plus", "Crafty Girls"],
  },
  {
    id: "tech-egames",
    name: "Technology & e-games",
    icon: "🎮",
    accent: "purple",
    summary: "Exploring digital creativity, video game culture and modern interests that resonate with growing viewers.",
    audiences: ["Teenagers", "Kids"],
    relatedProgrammes: ["Maya Lokaya", "Magic Passport"],
  },
  {
    id: "sports-exercise",
    name: "Sports & exercise",
    icon: "⚽",
    accent: "blue",
    summary: "Active school games, outdoor energy, teamwork challenges and healthy physical play.",
    audiences: ["Kids", "Teenagers"],
    relatedProgrammes: ["Yanna Hithena Iskole", "Game Show with Mr. World & Uncle Toy"],
  },
  {
    id: "family-games",
    name: "Family game shows",
    icon: "🎲",
    accent: "yellow",
    summary: "Interactive rounds and friendly competition where children and parents team up on screen.",
    audiences: ["Kids", "Teenagers", "Parents"],
    relatedProgrammes: ["Game Show with Mr. World & Uncle Toy", "Yanna Hithena Iskole"],
  },
  {
    id: "health-wellbeing",
    name: "Health & mental wellbeing",
    icon: "💚",
    accent: "orange",
    summary: "Paediatric health, child development, autism awareness, speech therapy and everyday emotional wellbeing.",
    audiences: ["Parents", "Kids", "Teenagers"],
    relatedProgrammes: ["Amma Dannawada", "Kids Studio"],
  },
  {
    id: "animals-nature",
    name: "Animals & nature",
    icon: "🌿",
    accent: "purple",
    summary: "Natural wonders, outdoor destinations and wildlife discoveries from Sri Lanka and around the globe.",
    audiences: ["Kids", "Teenagers", "Parents"],
    relatedProgrammes: ["Magic Passport", "Yanna Hithena Than"],
  },
  {
    id: "lifestyle-culture",
    name: "Lifestyle & culture",
    icon: "🪔",
    accent: "blue",
    summary: "Sri Lankan folk traditions, baking, family travel destinations, fashion and positive daily habits.",
    audiences: ["Kids", "Teenagers", "Parents"],
    relatedProgrammes: ["Ayubowewa", "Bake With Mario", "Kids Fashion", "Yanna Hithena Than"],
  },
  {
    id: "leadership",
    name: "Leadership & entrepreneurship",
    icon: "🚀",
    accent: "yellow",
    summary: "Inspiring life stories, confidence-building conversations and role models who motivate young dreamers.",
    audiences: ["Teenagers", "Kids", "Parents"],
    relatedProgrammes: ["Lokkange Podi Kale", "Little Icon", "Kids Studio"],
  },
  {
    id: "quick-learning",
    name: "Quick learning",
    icon: "💡",
    accent: "orange",
    summary: "Bite-sized discoveries, practical tips, toy demonstrations and play-based edutainment.",
    audiences: ["Kids", "Teenagers"],
    relatedProgrammes: ["Uncle Toy", "Magic Passport", "Rhyme Doo"],
  },
  {
    id: "stories-teledrama",
    name: "Stories & teledrama",
    icon: "📖",
    accent: "purple",
    summary: "Animated adventures, imaginative storytelling and family drama series with heart and positive values.",
    audiences: ["Kids", "Teenagers", "Parents"],
    relatedProgrammes: ["Plus Toon", "Maya Lokaya"],
  },
];

/* -------------------------------------------------------------------------- */
/* Section 4: Programmes (Verified from 2026 Concept Proposal)                */
/* -------------------------------------------------------------------------- */

export const programmeCopy = {
  eyebrow: "A+ TV 2026 Programme Line-up",
  title: "Explore Our Programmes",
  body: "Discover a world of creativity, learning, talent and family entertainment.",
  alsoTitle: "Additional Programmes in the 2026 Overview",
  alsoSubtitle:
    "Listed in the 2026 Concept Proposal programme overview (Page 2). Click any card to view its verified proposal entry.",
} as const;

export type ProgrammeItem = {
  id: string;
  name: string;
  monogram: string;
  icon: string;
  artworkImage?: string;
  secondaryImage?: string;
  previewVideoUrl?: string;
  group: ProgrammeGroup;
  categories: ReadonlyArray<Exclude<ProgrammeFilterCategory, "All Programmes">>;
  genre: string;
  targetAudience: string;
  audiences: ReadonlyArray<AudienceGroup>;
  runningTime?: string;
  freshEpisodes?: string;
  placement?: string;
  airingSchedule?: ReadonlyArray<string>;
  shortDescription: string;
  synopsis: string;
  accent: Accent;
  trailerUrl?: string;
  watchProgrammeUrl?: string;
  ctaLabel?: string;
  ctaHref?: string;
  isOverviewOnly?: boolean;
};

export const featuredProgrammes: ReadonlyArray<ProgrammeItem> = [
  {
    id: "little-icon",
    name: "Little Icon",
    monogram: "LI",
    icon: "🌟",
    artworkImage: "/images/about_us/programmes/little-icon-artwork.webp",
    secondaryImage: "/images/about_us/programmes/little-icon-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/little-icon.mp4",
    group: "Talk & Lifestyle",
    categories: ["Entertainment", "Family"],
    genre: "Children's Talk Show / Entertainment",
    targetAudience: "Children aged 4–13 years and families",
    audiences: ["Kids", "Parents"],
    runningTime: "30 minutes (provisional)",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Friday · 8.00 AM & 5.30 PM",
      "Saturday · 8.00 AM",
      "Monday · 1.30 PM",
    ],
    shortDescription:
      "Expressive young personalities sharing stories, experiences and special abilities.",
    synopsis:
      "Little Icon is an entertaining children's talk show featuring talented and expressive young personalities sharing their stories, experiences, and special abilities. Through humorous interviews, spontaneous conversations, and talent demonstrations, the programme celebrates children's confidence, creativity, and unique potential.",
    accent: "blue",
    trailerUrl:
      "https://drive.google.com/file/d/1mgcMeJ9CD4IZtvtnkFHUHjAIkFLP7SUt/view?usp=sharing",
    watchProgrammeUrl:
      "https://drive.google.com/file/d/15ffr4RyZACE8TDpX3eSfhNfWx_Z2IICP/view?usp=sharing",
  },
  {
    id: "jam-room",
    name: "Jam Room",
    monogram: "JR",
    icon: "🎸",
    artworkImage: "/images/about_us/programmes/jam-room-artwork.webp",
    secondaryImage: "/images/about_us/programmes/jam-room-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/jam-room.mp4",
    group: "Music & Talent",
    categories: ["Music & Talent", "Entertainment"],
    genre: "Music / Talent Showcase / Entertainment",
    targetAudience:
      "Children and teenagers aged 6–17 years, music enthusiasts, and families",
    audiences: ["Kids", "Teenagers", "Parents"],
    runningTime: "30 minutes (provisional)",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Thursday · 8.00 AM & 5.30 PM",
      "Friday · 1.30 PM",
      "Sunday · 8.00 AM",
    ],
    shortDescription:
      "Interactive music showcase celebrating instrumental performances submitted by young viewers.",
    synopsis:
      "Jam Room is an interactive music entertainment programme showcasing instrumental performances submitted by talented young viewers. Through entertaining reactions, reviews, and engaging discussions, the programme celebrates emerging musicians while encouraging creativity, confidence, and audience participation.",
    accent: "purple",
    watchProgrammeUrl:
      "https://drive.google.com/file/d/1y7ORd0u3jlw9PEd1HF0_muindI3ewRz2/view?usp=drive_link",
  },
  {
    id: "bake-with-mario",
    name: "Bake With Mario",
    monogram: "BM",
    icon: "🧁",
    artworkImage: "/images/about_us/programmes/bake-with-mario-artwork.webp",
    secondaryImage: "/images/about_us/programmes/bake-with-mario-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/bake-with-mario.mp4",
    group: "Talk & Lifestyle",
    categories: ["Entertainment", "Family"],
    genre: "Children's Talk Show / Entertainment",
    targetAudience: "Children aged 4–13 years and families",
    audiences: ["Kids", "Teenagers", "Parents"],
    runningTime: "30 minutes (provisional)",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Wednesday · 8.00 AM & 5.30 PM",
      "Thursday · 1.30 PM",
      "Saturday · 8.00 PM",
    ],
    shortDescription:
      "Practical baking demonstrations, creative recipes and fun with professional baker Mario.",
    synopsis:
      "Bake with Mario is an entertaining baking programme featuring professional baker Mario, a host, and two Gen Z participants. Combining practical baking demonstrations, professional tips, creative recipes, and humorous interactions, the programme makes baking enjoyable and accessible to young audiences and families.",
    accent: "orange",
  },
  {
    id: "amma-dannawada",
    name: "Amma Dannawada",
    monogram: "AD",
    icon: "🩺",
    artworkImage: "/images/about_us/programmes/amma-dannawada-artwork.webp",
    secondaryImage: "/images/about_us/programmes/amma-dannawada-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/amma-dannawada.mp4",
    group: "Talk & Lifestyle",
    categories: ["Health & Wellbeing", "Education", "Family"],
    genre: "Health & Wellness / Educational Talk Show",
    targetAudience: "Parents, caregivers, and children",
    audiences: ["Parents", "Kids"],
    runningTime: "30 minutes (provisional)",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Friday · 7.00 AM & 8.30 PM",
      "Sunday · 1.00 PM",
      "Monday · 2.30 PM",
    ],
    shortDescription:
      "Family health programme exploring child development, paediatric care, autism and everyday wellness.",
    synopsis:
      "Amma Dannawada is a family health programme exploring child development, paediatric healthcare, autism, speech therapy, and everyday wellness. Featuring separate adult-hosted and child-hosted formats, the programme provides informative discussions and practical health awareness for parents and children.",
    accent: "blue",
  },
  {
    id: "game-show-mr-world-uncle-toy",
    name: "Game Show with Mr. World & Uncle Toy",
    monogram: "GS",
    icon: "🎲",
    artworkImage:
      "/images/about_us/programmes/game-show-mr-world-uncle-toy-artwork.webp",
    secondaryImage:
      "/images/about_us/programmes/game-show-mr-world-uncle-toy-scene.webp",
    previewVideoUrl:
      "/videos/about_us/programmes/game-show-mr-world-uncle-toy.mp4",
    group: "Family & Games",
    categories: ["Family", "Entertainment"],
    genre: "Family Game Show / Entertainment",
    targetAudience: "Children aged 6–16 years and families",
    audiences: ["Kids", "Teenagers", "Parents"],
    runningTime: "30 minutes (provisional)",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Wednesday · 7.00 AM & 8.30 PM",
      "Thursday · 2.30 PM",
      "Saturday · 8.30 PM",
    ],
    shortDescription:
      "Children and parents competing together in interactive rounds and friendly challenges.",
    synopsis:
      "Game Show With Mr. World & Uncle Toy is an exciting family game show hosted by Mr. World and Uncle Toy, featuring children and parents competing in entertaining challenges. Through interactive rounds, friendly competition, and humorous moments, the programme promotes teamwork, family bonding, and enjoyable entertainment.",
    accent: "yellow",
  },
  {
    id: "yanna-hithena-than",
    name: "Yanna Hithena Than",
    monogram: "YT",
    icon: "🗺️",
    artworkImage: "/images/about_us/programmes/yanna-hithena-than-artwork.webp",
    secondaryImage: "/images/about_us/programmes/yanna-hithena-than-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/yanna-hithena-than.mp4",
    group: "Family & Games",
    categories: ["Family", "Entertainment"],
    genre: "Family Travel / Lifestyle",
    targetAudience: "Families with children aged 3–17 years",
    audiences: ["Kids", "Teenagers", "Parents"],
    runningTime: "60 minutes",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Tuesday · 8.30 AM & 7.30 PM",
      "Wednesday · 4.30 PM",
      "Saturday · 2.30 PM",
      "Sunday · 9.00 PM",
    ],
    shortDescription:
      "Family travel guide exploring child-friendly parks, hotels, play areas and attractions.",
    synopsis:
      "Yanna Hithena Than is a family travel programme that explores child-friendly destinations, including parks, hotels, play areas, and recreational attractions. It highlights activities, facilities, dining options, and special offers to help families discover enjoyable places to visit.",
    accent: "blue",
  },
  {
    id: "yanna-hithena-iskole",
    name: "Yanna Hithena Iskole",
    monogram: "YI",
    icon: "🏫",
    artworkImage: "/images/about_us/programmes/yanna-hithena-iskole-artwork.webp",
    secondaryImage: "/images/about_us/programmes/yanna-hithena-iskole-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/yanna-hithena-iskole.mp4",
    group: "Family & Games",
    categories: ["Education", "Music & Talent", "Entertainment"],
    genre: "School Entertainment / Talent Showcase",
    targetAudience:
      "Preschool and primary school children aged 3–10 years, parents, and teachers",
    audiences: ["Kids", "Parents"],
    runningTime: "60 minutes",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Monday · 8.30 AM & 7.30 PM",
      "Tuesday · 4.30 PM",
      "Saturday · 8.30 AM",
    ],
    shortDescription:
      "School-based games, interactive activities and student talent showcases from across the island.",
    synopsis:
      "Yanna Hithena Iskole is a school-based entertainment programme featuring exciting games, interactive activities, student performances, and talent showcases from preschools and primary schools. It celebrates children's abilities while encouraging confidence, teamwork, and school participation.",
    accent: "purple",
  },
  {
    id: "uncle-toy",
    name: "Uncle Toy",
    monogram: "UT",
    icon: "🧸",
    artworkImage: "/images/about_us/programmes/uncle-toy-artwork.webp",
    secondaryImage: "/images/about_us/programmes/uncle-toy-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/uncle-toy.mp4",
    group: "Discovery & Learning",
    categories: ["Education", "Entertainment", "Family"],
    genre: "Toy Reviews / Play-Based Edutainment",
    targetAudience: "Children aged 3–12 years and families",
    audiences: ["Kids", "Parents"],
    runningTime: "30 minutes",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Friday · 7.30 AM & 9.00 PM",
      "Sunday · 1.30 PM",
      "Monday · 1.00 PM",
    ],
    shortDescription:
      "Toy demonstrations, imaginative games and store explorations with Uncle Toy and Aunty Toy.",
    synopsis:
      "Uncle Toy is an entertaining children's programme featuring toy demonstrations, imaginative games, creative activities, and learning through play. The programme also introduces Aunty Toy, a new character who visits toy stores, explores new products, and presents exciting toy reviews.",
    accent: "yellow",
    trailerUrl:
      "https://drive.google.com/file/d/10pvdOjl78XTuqYYcnx0LqpcJogqt4Irf/view?usp=drive_link",
    watchProgrammeUrl: "https://www.youtube.com/watch?v=AuECsoil4fI",
  },
  {
    id: "kids-fashion",
    name: "Kids Fashion",
    monogram: "KF",
    icon: "👗",
    artworkImage: "/images/about_us/programmes/kids-fashion-artwork.webp",
    secondaryImage: "/images/about_us/programmes/kids-fashion-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/kids-fashion.mp4",
    group: "Talk & Lifestyle",
    categories: ["Arts & Creativity", "Family"],
    genre: "Fashion / Lifestyle",
    targetAudience: "Children aged 6–14 years and parents",
    audiences: ["Kids", "Teenagers", "Parents"],
    runningTime: "30 minutes",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Thursday · 7.30 AM & 9.00 PM",
      "Friday · 1.00 PM",
      "Sunday · 7.30 AM",
    ],
    shortDescription:
      "Children's styling ideas, personal grooming, good manners and confidence development.",
    synopsis:
      "Kids Fashion explores children's fashion trends, styling ideas, and personal grooming while promoting confidence and individuality. The programme also highlights good manners, healthy habits, and positive behaviour, combining fashion entertainment with personality development.",
    accent: "orange",
    trailerUrl:
      "https://drive.google.com/file/d/1o9cmyNeslNVrhbapnklytm3CYBZwMGGK/view?usp=drive_link",
    watchProgrammeUrl: "https://www.youtube.com/watch?v=Usmsag-rmI4",
  },
  {
    id: "lokkange-podi-kale",
    name: "Lokkange Podi Kale",
    monogram: "LP",
    icon: "🎙️",
    artworkImage: "/images/about_us/programmes/lokkange-podi-kale-artwork.webp",
    secondaryImage: "/images/about_us/programmes/lokkange-podi-kale-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/lokkange-podi-kale.mp4",
    group: "Talk & Lifestyle",
    categories: ["Education", "Family"],
    genre: "Talk Show / Inspirational",
    targetAudience: "Children, teenagers, and families",
    audiences: ["Kids", "Teenagers", "Parents"],
    runningTime: "30 minutes",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Wednesday · 7.30 AM & 9.00 PM",
      "Thursday · 1.00 PM",
      "Saturday · 7.30 PM",
    ],
    shortDescription:
      "Prominent Sri Lankan personalities share childhood memories and journeys to success.",
    synopsis:
      "Lokkange Podi Kale is an inspirational talk show where prominent Sri Lankan personalities share childhood memories, personal experiences, challenges, and their journeys to success. Through entertaining conversations, the programme delivers valuable life lessons and motivates young viewers to pursue their dreams.",
    accent: "yellow",
    trailerUrl:
      "https://drive.google.com/file/d/1b-QuDs8JrXOQzQCkmNionE527ERd5Sf-/view?usp=drive_link",
  },
  {
    id: "crafty-girls",
    name: "Crafty Girls",
    monogram: "CG",
    icon: "✂️",
    artworkImage: "/images/about_us/programmes/crafty-girls-artwork.webp",
    secondaryImage: "/images/about_us/programmes/crafty-girls-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/crafty-girls.mp4",
    group: "Creative & Arts",
    categories: ["Arts & Creativity", "Education"],
    genre: "Arts & Crafts / Edutainment",
    targetAudience: "Children aged 6–13 years",
    audiences: ["Kids"],
    runningTime: "30 minutes",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Thursday · 7.00 AM & 8.30 PM",
      "Friday · 2.30 PM",
      "Sunday · 7.00 AM",
    ],
    shortDescription:
      "Hands-on DIY projects and step-by-step craft demonstrations with a host and child participant.",
    synopsis:
      "Crafty Girls is an arts and crafts programme featuring a host and child participant creating exciting projects through simple, step-by-step demonstrations. It combines creativity with learning, helping children develop artistic skills, imagination.",
    accent: "purple",
  },
  {
    id: "art-plus",
    name: "Art Plus",
    monogram: "AP",
    icon: "🎨",
    artworkImage: "/images/about_us/programmes/art-plus-artwork.webp",
    secondaryImage: "/images/about_us/programmes/art-plus-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/art-plus.mp4",
    group: "Creative & Arts",
    categories: ["Arts & Creativity", "Education"],
    genre: "Creative Arts / Education",
    targetAudience: "Children aged 4–12 years",
    audiences: ["Kids"],
    runningTime: "30 minutes",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Tuesday · 7.00 AM & 8.30 PM",
      "Wednesday · 2.30 PM",
      "Saturday · 1.00 PM",
      "Sunday · 8.30 PM",
    ],
    shortDescription:
      "Guided drawing, colouring, shading and creative techniques for young artists.",
    synopsis:
      "Art Plus is an interactive art programme where a host guides a child through drawing, colouring, shading, and other creative techniques. Through easy-to-follow activities, the programme encourages artistic expression, imagination, and confidence among young viewers.",
    accent: "yellow",
    watchProgrammeUrl: "https://www.youtube.com/watch?v=vL_RQSZ0zHM",
  },
  {
    id: "maya-lokaya",
    name: "Maya Lokaya",
    monogram: "ML",
    icon: "🎞️",
    artworkImage: "/images/about_us/programmes/maya-lokaya-artwork.webp",
    secondaryImage: "/images/about_us/programmes/maya-lokaya-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/maya-lokaya.mp4",
    group: "Cinema, Culture & Toons",
    categories: ["Entertainment", "Family"],
    genre: "Movies / Entertainment",
    targetAudience: "Children, teenagers, and families",
    audiences: ["Kids", "Teenagers", "Parents"],
    runningTime: "60 minutes",
    freshEpisodes: "2 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Wednesday · 8.30 AM & 7.30 PM",
      "Thursday · 4.30 PM",
      "Friday · 8.30 AM & 7.30 PM",
      "Saturday · 9.00 PM",
      "Sunday · 2.30 PM",
      "Monday · 4.30 PM",
    ],
    shortDescription:
      "Movie reviews, behind-the-scenes stories, film songs and related video games.",
    synopsis:
      "Maya Lokaya explores the exciting world of children's cinema through movie reviews, behind-the-scenes stories, memorable film songs, characters, and related video games. The programme offers an entertaining cinematic experience for children and families while encouraging creativity and imagination.",
    accent: "purple",
    trailerUrl:
      "https://drive.google.com/file/d/1BEvdFPOuGn99nLsjtT3uUQ-UEYa9Vg3-/view?usp=drive_link",
    watchProgrammeUrl:
      "https://drive.google.com/file/d/1uZ3GKN9uUoRtK3LDY_tZes6u8kWjsQBm/view?usp=drive_link",
  },
  {
    id: "ayubowewa",
    name: "Ayubowewa",
    monogram: "AY",
    icon: "🥁",
    artworkImage: "/images/about_us/programmes/ayubowewa-artwork.webp",
    secondaryImage: "/images/about_us/programmes/ayubowewa-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/ayubowewa.mp4",
    group: "Cinema, Culture & Toons",
    categories: ["Music & Talent", "Family", "Education"],
    genre: "Cultural / Traditional Music",
    targetAudience: "Children, teenagers, and families",
    audiences: ["Kids", "Teenagers", "Parents"],
    runningTime: "30 minutes",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Monday · 7.00 AM & 8.30 PM",
      "Tuesday · 2.30 PM",
      "Saturday · 7.00 AM",
    ],
    shortDescription:
      "Sri Lanka's rich cultural heritage and folk performances by Ranwala Balakaya.",
    synopsis:
      "Ayubowewa introduces children and families to Sri Lanka's rich cultural heritage through traditional music and folk performances by Ranwala Balakaya. The programme celebrates local traditions, authentic rhythms, and cultural values while encouraging appreciation of Sri Lankan identity.",
    accent: "orange",
    watchProgrammeUrl:
      "https://drive.google.com/file/d/1hkhJXWjOwym6FzwQWv3JgjnAfeiGw6XN/view?usp=drive_link",
  },
  {
    id: "kids-champ",
    name: "Kids Champ",
    monogram: "KC",
    icon: "🏆",
    artworkImage: "/images/about_us/programmes/kids-champ-artwork.webp",
    secondaryImage: "/images/about_us/programmes/kids-champ-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/kids-champ.mp4",
    group: "Creative & Arts",
    categories: ["Arts & Creativity", "Music & Talent", "Family"],
    genre: "Arts / Talent Showcase",
    targetAudience: "Children aged 4–14 years and parents",
    audiences: ["Kids", "Parents"],
    runningTime: "30 minutes",
    freshEpisodes: "5 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Wednesday · 9:00 AM | 9:00 PM",
      "Thursday · 3:00 PM",
    ],
    shortDescription:
      "Showcasing drawings, paintings and handicrafts submitted by young viewers across Sri Lanka.",
    synopsis:
      "Kids Champ celebrates children's creativity by showcasing drawings, paintings, and handicrafts submitted by young viewers across Sri Lanka. Featuring more than 100 artworks per episode, the programme provides a platform to recognise artistic talent and inspire creative expression.",
    accent: "orange",
    watchProgrammeUrl: "https://www.youtube.com/watch?v=BwoIa0v9Yts",
    ctaLabel: "Submit Artwork to Kids Champ",
    ctaHref: "/kids-champ",
  },
  {
    id: "kids-studio",
    name: "Kids Studio",
    monogram: "KS",
    icon: "🎵",
    artworkImage: "/images/about_us/programmes/kids-studio-artwork.webp",
    secondaryImage: "/images/about_us/programmes/kids-studio-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/kids-studio.mp4",
    group: "Music & Talent",
    categories: ["Music & Talent", "Education"],
    genre: "Music / Edutainment",
    targetAudience: "Children aged 5–14 years",
    audiences: ["Kids", "Teenagers"],
    runningTime: "60 minutes",
    freshEpisodes: "1 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: [
      "Wednesday · 9:00 AM | 9:00 PM",
      "Thursday · 3:00 PM",
    ],
    shortDescription:
      "Sinhala songs, international music and popular soundtracks paired with inspiring life lessons.",
    synopsis:
      "Kids Studio is a vibrant music programme featuring Sinhala songs, international music, and popular movie soundtracks. Alongside musical entertainment, it shares general knowledge, inspiring messages, and valuable life lessons that encourage positive personal development.",
    accent: "blue",
  },
  {
    id: "rhyme-doo",
    name: "Rhyme Doo",
    monogram: "RD",
    icon: "🎶",
    artworkImage: "/images/about_us/programmes/rhyme-doo-artwork.webp",
    secondaryImage: "/images/about_us/programmes/rhyme-doo-scene.webp",
    previewVideoUrl: "/videos/about_us/programmes/rhyme-doo.mp4",
    group: "Music & Talent",
    categories: ["Education", "Music & Talent"],
    genre: "Preschool Edutainment / Music",
    targetAudience: "Children aged 3–8 years",
    audiences: ["Kids"],
    runningTime: "60 minutes",
    freshEpisodes: "5 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: ["Daily · 6:00 AM | 12:00 PM | 6:00 PM"],
    shortDescription:
      "Nursery rhymes, numbers, letters, kindness and early language development through music.",
    synopsis:
      "Rhyme Doo is a fun-filled educational programme that brings nursery rhymes to life through music and interactive activities. It introduces children to numbers, letters, hygiene, kindness, and positive habits while encouraging early learning, creativity, and language development.",
    accent: "yellow",
    watchProgrammeUrl: "https://www.youtube.com/watch?v=XKCPXEZ0f4s",
  },
  {
    id: "magic-passport",
    name: "Magic Passport",
    monogram: "MP",
    icon: "🌍",
    artworkImage: "/images/about_us/programmes/magic-passport-artwork.webp",
    previewVideoUrl: "/videos/about_us/programmes/magic-passport.mp4",
    group: "Discovery & Learning",
    categories: ["Education", "Entertainment"],
    genre: "Educational / Exploration / Discovery",
    targetAudience: "Children and teenagers aged 6–15 years",
    audiences: ["Kids", "Teenagers"],
    runningTime: "60 minutes",
    freshEpisodes: "5 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: ["Daily · 7:30 AM | 1:30 PM | 7:30 PM"],
    shortDescription:
      "An exciting journey around the world exploring cultures, scientific discoveries and natural wonders.",
    synopsis:
      "Magic Passport takes young viewers on an exciting journey around the world, exploring fascinating cultures, extraordinary talents, scientific discoveries, natural wonders, and global lifestyles. The programme combines entertainment with education to inspire curiosity, imagination, and global awareness.",
    accent: "blue",
  },
  {
    id: "plus-toon",
    name: "Plus Toon",
    monogram: "PT",
    icon: "📺",
    artworkImage: "/images/about_us/programmes/plus-toon-artwork.webp",
    previewVideoUrl: "/videos/about_us/programmes/plus-toon.mp4",
    group: "Cinema, Culture & Toons",
    categories: ["Entertainment"],
    genre: "Animation / Cartoon Entertainment",
    targetAudience: "Children aged 3–12 years",
    audiences: ["Kids"],
    runningTime: "30 minutes",
    freshEpisodes: "3 per week",
    placement: "1 fresh airing | 3 repeats",
    airingSchedule: ["Daily · 7:30 AM | 1:30 PM | 7:30 PM"],
    shortDescription:
      "Vibrant cartoon programming belt featuring animated adventures, humour and positive values.",
    synopsis:
      "Plus Toon is a vibrant cartoon programming belt featuring a diverse collection of entertaining animated series for children. With colourful characters, exciting adventures, humour, and imaginative storytelling, Plus Toon delivers fun-filled entertainment while promoting creativity, friendship, and positive values among young viewers.",
    accent: "purple",
  },
];

/**
 * Additional programmes listed in the 2026 Concept Proposal Overview (Page 2)
 * without dedicated individual synopsis pages. Preserved with verified overview
 * metadata only so visitors can inspect them without fabricated details.
 */
export const overviewProgrammes: ReadonlyArray<ProgrammeItem> = [
  {
    id: "a-plus-mission",
    name: "A Plus Mission",
    monogram: "AM",
    icon: "🚀",
    group: "Discovery & Learning",
    categories: ["Entertainment", "Family"],
    genre: "2026 Concept Proposal Line-up",
    targetAudience: "Children, teenagers, and families",
    audiences: ["Kids", "Teenagers", "Parents"],
    shortDescription:
      "Featured in the A+ TV 2026 Concept Proposal programme overview (“One Channel. Endless Possibilities.”).",
    synopsis:
      "A Plus Mission is listed in the official A+ TV 2026 Concept Proposal programme overview on Page 2 (“One Channel. Endless Possibilities.”) and in the 24/7 programming schedule overview on Page 3. Detailed episode synopses and final broadcast assets are not yet published in the proposal.",
    accent: "blue",
    isOverviewOnly: true,
  },
  {
    id: "next-battle",
    name: "Next Battle",
    monogram: "NB",
    icon: "⚡",
    group: "Family & Games",
    categories: ["Entertainment"],
    genre: "2026 Concept Proposal Line-up",
    targetAudience: "Children, teenagers, and families",
    audiences: ["Kids", "Teenagers"],
    shortDescription:
      "Featured in the A+ TV 2026 Concept Proposal programme overview (“One Channel. Endless Possibilities.”).",
    synopsis:
      "Next Battle is listed in the official A+ TV 2026 Concept Proposal programme overview on Page 2 (“One Channel. Endless Possibilities.”) and in the 24/7 programming schedule overview on Page 3. Detailed episode synopses and final broadcast assets are not yet published in the proposal.",
    accent: "orange",
    isOverviewOnly: true,
  },
  {
    id: "kids-drama-inhouse",
    name: "Kids Drama - Inhouse",
    monogram: "KD",
    icon: "🎭",
    group: "Cinema, Culture & Toons",
    categories: ["Entertainment", "Family"],
    genre: "Stories & Teledrama · 2026 Line-up",
    targetAudience: "Children, teenagers, and families",
    audiences: ["Kids", "Teenagers", "Parents"],
    shortDescription:
      "In-house children's drama production listed in the A+ TV 2026 Concept Proposal overview.",
    synopsis:
      "Kids Drama - Inhouse is listed in the official A+ TV 2026 Concept Proposal programme overview on Page 2 under the channel's Stories & Teledrama line-up. Detailed episode synopses and final broadcast assets are not yet published in the proposal.",
    accent: "purple",
    isOverviewOnly: true,
  },
  {
    id: "kids-drama-out",
    name: "Kids Drama - Out",
    monogram: "KO",
    icon: "🎬",
    group: "Cinema, Culture & Toons",
    categories: ["Entertainment", "Family"],
    genre: "Stories & Teledrama · 2026 Line-up",
    targetAudience: "Children, teenagers, and families",
    audiences: ["Kids", "Teenagers", "Parents"],
    shortDescription:
      "External/acquired children's drama series listed in the A+ TV 2026 Concept Proposal overview.",
    synopsis:
      "Kids Drama - Out is listed in the official A+ TV 2026 Concept Proposal programme overview on Page 2 under the channel's Stories & Teledrama line-up. Detailed episode synopses and final broadcast assets are not yet published in the proposal.",
    accent: "yellow",
    isOverviewOnly: true,
  },
  {
    id: "kids-friendly-places",
    name: "Kids Friendly Places",
    monogram: "KP",
    icon: "🏞️",
    group: "Family & Games",
    categories: ["Family", "Entertainment"],
    genre: "Family Travel / Lifestyle · 2026 Line-up",
    targetAudience: "Families with children",
    audiences: ["Kids", "Teenagers", "Parents"],
    shortDescription:
      "Listed in the A+ TV 2026 Concept Proposal overview alongside family travel programming (Yanna Hithena Than).",
    synopsis:
      "Kids Friendly Places is listed in the official A+ TV 2026 Concept Proposal programme overview on Page 2 (“One Channel. Endless Possibilities.”). For full family travel synopsis details, see Yanna Hithena Than in the main gallery above.",
    accent: "blue",
    isOverviewOnly: true,
  },
  {
    id: "back-to-back",
    name: "Back To Back",
    monogram: "BB",
    icon: "🔁",
    group: "Cinema, Culture & Toons",
    categories: ["Entertainment"],
    genre: "2026 Concept Proposal Line-up",
    targetAudience: "Children, teenagers, and families",
    audiences: ["Kids", "Teenagers", "Parents"],
    shortDescription:
      "Back-to-back programming belt listed in the A+ TV 2026 Concept Proposal overview and schedule grid.",
    synopsis:
      "Back To Back is listed in the official A+ TV 2026 Concept Proposal programme overview on Page 2 and in the 24/7 programming schedule overview on Page 3. Detailed episode synopses and final broadcast assets are not yet published in the proposal.",
    accent: "orange",
    isOverviewOnly: true,
  },
  {
    id: "baby-relaxtition",
    name: "Baby Relaxtition",
    monogram: "BR",
    icon: "🌙",
    group: "Talk & Lifestyle",
    categories: ["Health & Wellbeing", "Family"],
    genre: "Early Childhood & Relaxation · 2026 Line-up",
    targetAudience: "Babies, toddlers, and parents",
    audiences: ["Kids", "Parents"],
    shortDescription:
      "Calming early-childhood programming belt listed in the A+ TV 2026 Concept Proposal overview.",
    synopsis:
      "Baby Relaxtition (original proposal spelling preserved) is listed in the official A+ TV 2026 Concept Proposal programme overview on Page 2 and in the 24/7 programming schedule overview on Page 3. Detailed episode synopses and final broadcast assets are not yet published in the proposal.",
    accent: "purple",
    isOverviewOnly: true,
  },
];

/** Additional line-up titles named in page 2 of the 2026 Concept Proposal. */
export const otherProgrammes: readonly string[] = overviewProgrammes.map(
  (item) => item.name,
);

/* -------------------------------------------------------------------------- */
/* Section 5: Channel Philosophy, Audience & Advantage (2026 Channel Profile) */
/* -------------------------------------------------------------------------- */

export const audienceCopy = {
  eyebrow: "Who We Are & Who We Serve",
  title: "Excellence is our baseline. Made for children, teens & parents.",
  body: "We understand how kids think and how teenagers grow. Our programmes empower parents with the awareness and tools to support their children's development.",
} as const;

export const audiences: ReadonlyArray<{
  step: string;
  title: string;
  subtitle: string;
  share: number;
  body: string;
  accent: Accent;
  icon: string;
}> = [
  {
    step: "01",
    title: "Children",
    subtitle: "Understand how children think",
    share: 50,
    body: "Where A+ TV began in 2017, and still its heart: stories, rhymes, art and play-based edutainment that spark natural curiosity and confidence.",
    accent: "blue",
    icon: "🧒",
  },
  {
    step: "02",
    title: "Teenagers",
    subtitle: "Respect change and growth",
    share: 30,
    body: "Programmes shaped for evolving interests—from music showcases, cinema and technology to sports, leadership and inspirational role models.",
    accent: "orange",
    icon: "🎧",
  },
  {
    step: "03",
    title: "Parents & Families",
    subtitle: "Build stronger family connections",
    share: 20,
    body: "Shared family game shows, paediatric health & wellness guidance, cultural heritage and travel ideas the whole household can enjoy together.",
    accent: "yellow",
    icon: "👨‍👩‍👧",
  },
];

export const advantageColumns: ReadonlyArray<{
  eyebrow: string;
  title: string;
  subtitle: string;
  accent: Accent;
  points: ReadonlyArray<{ heading: string; text: string }>;
}> = [
  {
    eyebrow: "Why A Plus TV?",
    title: "One trusted world. Multiple touchpoints.",
    subtitle: "A quality-led platform connecting viewers, families, communities and brand partners.",
    accent: "blue",
    points: [
      {
        heading: "Audience evolution",
        text: "Children + teenagers + families united under one refreshed identity.",
      },
      {
        heading: "Content standards",
        text: "Age-aware editorial quality, wellbeing and parent-focused guidance.",
      },
      {
        heading: "Beyond the screen",
        text: "Community creations, national art campaigns and live cultural events.",
      },
      {
        heading: "Partner possibilities",
        text: "Campaigns, talent initiatives, events and integrated storytelling.",
      },
    ],
  },
  {
    eyebrow: "Content With Care",
    title: "A quality-first commitment to every generation.",
    subtitle: "Every programme is crafted with editorial responsibility and developmental care.",
    accent: "orange",
    points: [
      {
        heading: "Age-conscious programmes",
        text: "Stories and learning carefully shaped around children and teenagers.",
      },
      {
        heading: "Mental & emotional wellbeing",
        text: "Supportive, thoughtful treatment of child development and wellbeing.",
      },
      {
        heading: "Support for parents",
        text: "Practical guidance that helps families engage meaningfully with young viewers.",
      },
      {
        heading: "Consistent quality",
        text: "Strong editorial, presentation and visual production standards.",
      },
    ],
  },
];

/* -------------------------------------------------------------------------- */
/* Section 6: Audience Participation, Community & Flagship Initiatives        */
/* -------------------------------------------------------------------------- */

export const impactCopy = {
  eyebrow: "Audience Participation & Community Impact",
  title: "Our viewers are part of the story",
  body: "Daily contributions turn channel viewing into active involvement and creative expression—backed by island-wide campaigns, live family events and purposeful CSR initiatives.",
} as const;

export const participationStats: ReadonlyArray<{
  title: string;
  subtitle: string;
  daily: string;
  monthly: string;
  icon: string;
  accent: Accent;
  ctaLabel?: string;
  ctaHref?: string;
}> = [
  {
    title: "Drawing Submissions",
    subtitle: "Creative expression on Kids Champ",
    daily: "150+",
    monthly: "4.5K+",
    icon: "🎨",
    accent: "blue",
    ctaLabel: "Submit Drawing",
    ctaHref: "/kids-champ",
  },
  {
    title: "Birthday Wishes",
    subtitle: "Moments that matter on TV",
    daily: "40+",
    monthly: "1,500+",
    icon: "🎂",
    accent: "orange",
    ctaLabel: "Send Birthday Wish",
    ctaHref: "/birthdays",
  },
  {
    title: "Dangakara Podda",
    subtitle: "Kids' funny videos",
    daily: "25+",
    monthly: "750+",
    icon: "😄",
    accent: "purple",
  },
  {
    title: "Jam Room",
    subtitle: "Young talent showcase",
    daily: "15+",
    monthly: "500+",
    icon: "🎸",
    accent: "yellow",
  },
];

export const flagshipInitiatives: ReadonlyArray<{
  category: string;
  title: string;
  date: string;
  recognition: string;
  description: string;
  accent: Accent;
  icon: string;
}> = [
  {
    category: "CSR / Children",
    title: "Punchi Munata Hinawak",
    date: "July 2024",
    recognition: "2025 · Gold, Project Management Excellence",
    description:
      "A child-centred initiative that brings joy, encouragement and positive experiences to children through purposeful media engagement and community activation.",
    accent: "orange",
    icon: "🌟",
  },
  {
    category: "CSR / Community",
    title: "Hithawathkama",
    date: "Mar 2023",
    recognition: "Empathy translated into community action",
    description:
      "A Plus TV and Channel One's compassionate initiative to support underserved communities, raise awareness of hardship and inspire young people to take part in practical acts of kindness.",
    accent: "blue",
    icon: "🤝",
  },
  {
    category: "Education / Development",
    title: "A Plus Little Communicator",
    date: "Mar 2023",
    recognition: "2023 Gold & 2024 Silver · Project Awards",
    description:
      "Builds children's speaking confidence, creativity, active listening, leadership and social awareness through communication-led learning and opportunities for meaningful self-expression.",
    accent: "purple",
    icon: "🎙️",
  },
];

export const campaignReach: ReadonlyArray<{
  name: string;
  duration: string;
  reach: string;
  percent: number;
  accent: Accent;
}> = [
  { name: "Sisumaga Plus Art", duration: "1 month", reach: "5K+", percent: 46, accent: "blue" },
  { name: "Jango Art", duration: "1 month", reach: "7K+", percent: 64, accent: "yellow" },
  { name: "Atlas Sparx Pastel Art", duration: "1 month", reach: "6.5K+", percent: 59, accent: "purple" },
  { name: "Baby Cheramy Art", duration: "3 months", reach: "11K+", percent: 100, accent: "orange" },
];

export const eventFootfalls: ReadonlyArray<{
  year: string;
  event: string;
  venue: string;
  attendance: string;
  percent: number;
  accent: Accent;
}> = [
  { year: "2023", event: "Kolambagama", venue: "Waters Edge", attendance: "8K+", percent: 38, accent: "blue" },
  { year: "2023", event: "Kids Land", venue: "Excel World", attendance: "7K+", percent: 33, accent: "purple" },
  { year: "2024", event: "Kolambagama", venue: "Waters Edge", attendance: "15K+", percent: 71, accent: "yellow" },
  { year: "2025", event: "Kolambagama", venue: "Waters Edge", attendance: "20K+", percent: 95, accent: "blue" },
  { year: "2026", event: "Kolambagama", venue: "Viharamahadevi Park", attendance: "21K+", percent: 100, accent: "orange" },
];

/* -------------------------------------------------------------------------- */
/* Section 7: Where to Watch & Connect                                        */
/* -------------------------------------------------------------------------- */

export const watchCopy = {
  eyebrow: "Where to Watch & Connect",
  title: "Find A+ TV on your screen and online",
  body: "Watch 24/7 on television or stream on the go, and connect with the A+ TV community across our official digital channels.",
  cta: "Go to the Watch page",
} as const;

export const platforms: ReadonlyArray<{
  type: string;
  name: string;
  detail: string;
  description: string;
  accent: Accent;
  icon: string;
  logo: string;
  logoWidth: number;
  logoHeight: number;
  href?: string;
}> = [
  {
    type: "Television",
    name: "Dialog TV",
    detail: "Channel 48",
    description: "Island-wide 24/7 satellite television broadcast for the whole family.",
    accent: "blue",
    icon: "📺",
    logo: "/images/about_us/profile/dialog-television-official.webp",
    logoWidth: 957,
    logoHeight: 622,
    href: "/watch",
  },
  {
    type: "Streaming",
    name: "Dialog Play",
    detail: "Live & On-Demand",
    description: "Stream A+ TV anywhere on mobile, tablet or web via Dialog Play.",
    accent: "yellow",
    icon: "▶️",
    logo: "/images/about_us/profile/dialog-play-official.webp",
    logoWidth: 310,
    logoHeight: 295,
    href: "/watch",
  },
  {
    type: "YouTube",
    name: "@Apluskidstvofficial",
    detail: "Official YouTube Channel",
    description: "Watch programme highlights, stories, educational clips, rhymes and trailers.",
    accent: "orange",
    icon: "🎬",
    logo: "/images/about_us/profile/youtube-official.webp",
    logoWidth: 360,
    logoHeight: 254,
    href: "https://www.youtube.com/channel/UCeK7UyzG2P2Rd7Db91dfDEQ",
  },
  {
    type: "Digital & Social",
    name: "apluskidstv.lk",
    detail: "Facebook · Instagram · TikTok",
    description: "Participate in Kids Champ, send Birthday Wishes and join community events.",
    accent: "purple",
    icon: "🌐",
    logo: "/images/about_us/profile/aplus-logo-official.webp",
    logoWidth: 886,
    logoHeight: 286,
    href: "/kids-zone",
  },
];

export const studioContacts: ReadonlyArray<{
  label: string;
  value: string;
  href: string;
  icon: string;
}> = [
  {
    label: "Phone",
    value: "076 821 2266",
    href: "tel:0768212266",
    icon: "📞",
  },
  {
    label: "Email",
    value: "apluskidstvinfo@gmail.com",
    href: "mailto:apluskidstvinfo@gmail.com",
    icon: "✉️",
  },
  {
    label: "Studio Location",
    value: "61/27, Parakum Mawatha, Pannipitiya",
    href: "https://maps.google.com/?q=61/27+Parakum+Mawatha+Pannipitiya",
    icon: "📍",
  },
];

