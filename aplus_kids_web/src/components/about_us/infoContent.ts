import defaults from "./infoDefaults.json";
import type { Accent, ProgrammeItem } from "./aboutUsData";

export const INFO_DRAFT_KEY = "aplus-admin-info-content";
export const INFO_PUBLISHED_KEY = "aplus-published-info-content";

type GalleryPhoto = Omit<(typeof defaults.community.campaignPhotos)[number], "tone"> & {
  tone: "blue" | "teal" | "coral" | "purple";
};
export type InfoContent = Omit<typeof defaults, "programmes" | "watch" | "projects" | "community" | "participation"> & {
  programmes: { copy: typeof defaults.programmes.copy; featured: ProgrammeItem[]; overview: ProgrammeItem[] };
  watch: Omit<typeof defaults.watch, "platforms"> & {
    platforms: Array<Omit<(typeof defaults.watch.platforms)[number], "accent"> & { accent: Accent }>;
  };
  projects: Omit<typeof defaults.projects, "items"> & {
    items: Array<Omit<(typeof defaults.projects.items)[number], "tone"> & { tone: GalleryPhoto["tone"] }>;
  };
  community: Omit<typeof defaults.community, "campaignPhotos" | "eventPhotos"> & {
    campaignPhotos: GalleryPhoto[]; eventPhotos: GalleryPhoto[];
  };
  participation: Omit<typeof defaults.participation, "items"> & {
    items: Array<Omit<(typeof defaults.participation.items)[number], "monthlyFormat"> & {
      monthlyFormat: "decimalK" | "commaInt" | "int";
    }>;
  };
};

export const defaultInfoContent = defaults as InfoContent;
export type InfoSection = Exclude<keyof InfoContent, "version" | "visibility">;
export const infoSections: Array<{ id: InfoSection; label: string; description: string; anchor: string }> = [
  { id: "hero", label: "Hero & introduction", description: "First impressions, channel details and action buttons.", anchor: "" },
  { id: "whoWeAre", label: "Who we are", description: "The illustrated channel introduction.", anchor: "who-we-are" },
  { id: "audience", label: "Who we serve", description: "Content pillars and the audience breakdown.", anchor: "who-we-serve" },
  { id: "participation", label: "Audience participation", description: "Daily and monthly contributions from your viewers.", anchor: "audience-participation" },
  { id: "community", label: "In the community", description: "Campaign reach, event attendance and photo galleries.", anchor: "in-the-community" },
  { id: "projects", label: "Projects with purpose", description: "Community initiatives, recognition and project photography.", anchor: "projects-with-purpose" },
  { id: "clients", label: "Our clients", description: "The heading above the existing interactive client logo collection.", anchor: "clients" },
  { id: "programmes", label: "Explore programmes", description: "Programme cards, descriptions, artwork, schedules and videos.", anchor: "programmes" },
  { id: "watch", label: "Watch & connect", description: "Viewing platforms, official links and studio contact details.", anchor: "where-to-watch" },
];

const categories = ["Education", "Entertainment", "Arts & Creativity", "Music & Talent", "Family", "Health & Wellbeing"];
export const infoFieldOptions: Record<string, string[]> = {
  accent: ["blue", "yellow", "orange", "purple"],
  tone: ["blue", "teal", "coral", "purple", "amber", "pink"],
  monthlyFormat: ["decimalK", "commaInt", "int"],
  group: ["Creative & Arts", "Music & Talent", "Talk & Lifestyle", "Discovery & Learning", "Family & Games", "Cinema, Culture & Toons"],
  audiences: ["Kids", "Teenagers", "Parents"], categories,
};

const urlField = /(?:href|url|image|artworkImage|secondaryImage|photo|src|logo|poster|settledPoster|videoWebm|videoMp4)$/i;
const optionalProgrammeFields = { artworkImage: "", secondaryImage: "", previewVideoUrl: "", runningTime: "", freshEpisodes: "", placement: "", airingSchedule: [""], trailerUrl: "", watchProgrammeUrl: "", ctaLabel: "", ctaHref: "", isOverviewOnly: false };
function fieldLabel(path: string) {
  const names: Record<string, string> = { numericPercent: "Audience share", targetK: "Reported reach", dailyTarget: "Daily contributions", monthlyTarget: "Monthly contributions", slices: "Audience groups", ctaHref: "Button link", ctaLabel: "Button label" };
  return path.split(".").slice(1).map((key, index) => index === 0 ? infoSections.find(section => section.id === key)?.label ?? key : /^\d+$/.test(key) ? `entry ${Number(key) + 1}` : names[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, first => first.toUpperCase())).join(" / ");
}
export function isInfoUrl(value: string, contact = false) {
  if (!value) return true;
  if (/\s|[\\\u0000-\u001f\u007f]/.test(value)) return false;
  if (value.startsWith("#") || (value.startsWith("/") && !value.startsWith("//"))) return true;
  try {
    const parsed = new URL(value);
    return ["http:", "https:", ...(contact ? ["tel:", "mailto:"] : [])].includes(parsed.protocol);
  } catch { return false; }
}

// Check against the authored content shape, including optional programme fields.
// Arrays use all examples so that one card's optional artwork is not required on every card.
function checkShape(value: unknown, examples: unknown[], path: string) {
  const sample = examples[0];
  if (Array.isArray(sample)) {
    if (!Array.isArray(value)) throw new Error(`${fieldLabel(path)} must be a list.`);
    const entries = examples.flatMap(example => example as unknown[]);
    value.forEach((entry, index) => checkShape(entry, entries, `${path}.${index}`));
    return;
  }
  if (sample && typeof sample === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${fieldLabel(path) || "Info page content"} is incomplete.`);
    const records = examples as Record<string, unknown>[];
    const record = value as Record<string, unknown>;
    const keys = new Set(records.flatMap(Object.keys));
    for (const key of keys) {
      const present = records.filter(example => key in example);
      if (!(key in record)) {
        if (present.length === records.length) throw new Error(`${fieldLabel(`${path}.${key}`)} is required.`);
        continue;
      }
      checkShape(record[key], present.map(example => example[key]), `${path}.${key}`);
    }
    if (/^Info\.programmes\.(featured|overview)\.\d+$/.test(path)) {
      for (const [key, example] of Object.entries(optionalProgrammeFields)) {
        if (key in record && !keys.has(key)) checkShape(record[key], [example], `${path}.${key}`);
      }
    }
    return;
  }
  if (typeof value !== typeof sample || (typeof value === "number" && (!Number.isFinite(value) || value < 0))) {
    throw new Error(`${fieldLabel(path)} has an invalid value.`);
  }
  const key = path.split(".").at(-1)!;
  if (typeof value === "string") {
    if (["id", "title", "name", "label"].includes(key) && !value.trim()) throw new Error(`${fieldLabel(path)} cannot be empty.`);
    if (["image", "photo", "src", "logo", "poster", "settledPoster"].includes(key) && !value) throw new Error(`${fieldLabel(path)}: choose an image.`);
    if (urlField.test(key) && !isInfoUrl(value, path.startsWith("Info.watch.contacts."))) {
      throw new Error(`${fieldLabel(path)}: enter a website URL or a path beginning with / or #.`);
    }
    const options = infoFieldOptions[key];
    if (options && !options.includes(value)) throw new Error(`${fieldLabel(path)} has an unsupported option.`);
    if (/\.(categories|audiences)\.\d+$/.test(path)) {
      const field = path.split(".").at(-2)!;
      if (!infoFieldOptions[field].includes(value)) throw new Error(`${fieldLabel(path)} has an unsupported option.`);
    }
    if (key === "tone" && /\.(campaignPhotos|eventPhotos|projects)\./.test(path) && !["blue", "teal", "coral", "purple"].includes(value)) {
      throw new Error(`${fieldLabel(path)} has an unsupported colour.`);
    }
  }
  if (typeof value === "number" && /(?:Width|Height|\.width|\.height)$/.test(path) && value <= 0) throw new Error(`${fieldLabel(path)} must be greater than zero.`);
}

export function parseInfoContent(input: unknown): InfoContent {
  const value = typeof input === "string" ? JSON.parse(input) as unknown : input;
  checkShape(value, [defaultInfoContent], "Info");
  const content = structuredClone(value) as InfoContent;
  if (content.version !== 1) throw new Error("This Info draft uses an unsupported version.");
  if (content.audience.pillars.length !== 12 || content.audience.slices.length !== 3) throw new Error("Keep the 12 content pillars and three audience groups.");
  if (Math.abs(content.audience.slices.reduce((sum, slice) => sum + slice.numericPercent, 0) - 100) > 0.001) throw new Error("The three audience percentages must add up to 100%.");
  let startAngle = 0;
  content.audience.slices.forEach(slice => {
    slice.startAngle = startAngle;
    slice.endAngle = startAngle += slice.numericPercent * 3.6;
    slice.percent = `${slice.numericPercent}%`;
  });
  for (const items of [content.audience.slices, content.programmes.featured, content.programmes.overview]) {
    if (new Set(items.map(item => item.id)).size !== items.length) throw new Error("Each entry must have a unique ID within its list.");
  }
  content.participation.items.forEach(item => {
    item.daily = `${item.dailyTarget.toLocaleString("en-US")}+`;
    item.monthly = item.monthlyFormat === "decimalK" ? `${item.monthlyTarget}K+` : `${item.monthlyTarget.toLocaleString("en-US")}+`;
  });
  for (const items of [content.community.campaigns, content.community.events]) {
    const maximum = Math.max(1, ...items.map(item => item.targetK));
    items.forEach(item => { item.value = `${item.targetK}K+`; item.pct = item.targetK / maximum * 100; });
  }
  content.community.campaigns.forEach(item => { item.hasDecimal = !Number.isInteger(item.targetK); });
  if (JSON.stringify(content).length > 200000) throw new Error("This page is too large to publish. Shorten the descriptions or remove unused entries.");
  return content;
}
