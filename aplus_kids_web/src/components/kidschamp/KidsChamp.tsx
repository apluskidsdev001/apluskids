"use client";

import { DragEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import LocationFields from "@/components/location/LocationFields";
import { countries, getCountryCode } from "@/utils/countries";
import { apiFetch, hasStoredSession, resolveApiBaseUrl } from "@/utils/auth";
import { sitePath } from "@/utils/sitePath";

type Child = { publicId: string; fullName: string; dateOfBirth: string };
type Profile = { accountHolderName: string; email: string; phone: string; children: Child[] };
type Submission = {
  id: string;
  trackingCode: string;
  childName: string;
  workTitle?: string;
  reviewStatus: "SUBMITTED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED";
  rejectionReason?: string;
  telecastStatus: string;
  telecastDate?: string;
  alternateTelecastDate?: string;
  submittedAt: string;
  photoAvailable: boolean;
};
type Language = "en" | "si" | "ta";
type CategoryValue = "Drawing" | "Painting" | "Handcraft";
type UploadPolicy = { maxFileSizeMb: number; allowedFileTypes: string; minimumAge: number; maximumAge: number };

function resolvePhotoMime(file: File): "image/jpeg" | "image/png" | "" {
  const type = (file.type || "").trim().toLowerCase();
  if (type === "image/jpeg" || type === "image/jpg") return "image/jpeg";
  if (type === "image/png") return "image/png";
  if (!type) {
    if (/\.jpe?g$/i.test(file.name)) return "image/jpeg";
    if (/\.png$/i.test(file.name)) return "image/png";
  }
  return "";
}

function colomboTodayIso(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function calculateAgeYears(dobIso: string, todayIso: string): number | null {
  const dobMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobIso.trim());
  const todayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayIso.trim());
  if (!dobMatch || !todayMatch) return null;
  const [, dy, dm, dd] = dobMatch.map(Number);
  const [, ty, tm, td] = todayMatch.map(Number);
  if (dobIso > todayIso) return -1;
  let age = ty - dy;
  if (tm < dm || (tm === dm && td < dd)) age -= 1;
  return age;
}

const copyByLang = {
  en: {
    title: "Kids Champ",
    subtitle: "Share your child's artwork for a chance to shine on A+ Kids TV.",
    tabSubmit: "Submit Artwork",
    tabTrack: "Track Status",
    stepArtwork: "Artwork & Photo",
    stepArtworkHint: "Upload one clear, bright photo of your child's creation.",
    stepDetails: "Child & Parent Details",
    stepDetailsHint: "Tell us who created this masterpiece so we can credit and contact you.",
    stepConsent: "Parent Permission",
    categoryLabel: "Artwork category",
    categories: { Drawing: "Drawing", Painting: "Painting", Handcraft: "Handcraft" },
    uploadTitle: "Drop your artwork photo here, or tap to choose",
    uploadCta: "Choose Photo",
    uploadChange: "Change Photo",
    uploadRemove: "Remove",
    uploadTip: "Use good lighting and keep the whole artwork inside the frame.",
    titleLabel: "Creation title",
    titlePlaceholder: "e.g., Rainbow Castle, Happy Elephant",
    aboutLabel: "About this creation",
    aboutPlaceholder: "Share a short note about what inspired this creation...",
    optional: "Optional",
    useProfile: "Use saved child profile",
    enterManual: "Enter details manually",
    childProfile: "Select child profile",
    childName: "Child's full name",
    dob: "Date of birth",
    parentName: "Parent / guardian name",
    phone: "Mobile number",
    phoneHint: "Local or international format (e.g., 077 123 4567)",
    email: "Email address",
    country: "Country",
    consent: "I am the parent or legal guardian and allow A+ Kids to review and broadcast this creation.",
    whatsappConsent: "Send me Kids Champ review and telecast updates on WhatsApp (optional).",
    submit: "Send Creation",
    sending: "Uploading creation...",
    successHeading: "Creation submitted!",
    successSub: "Keep this private tracking code to follow your review and TV telecast status:",
    copyCode: "Copy code",
    copied: "Copied!",
    trackNow: "Track status now",
    submitAnother: "Submit another",
    trackHeading: "Track Your Submission",
    trackIntro: "Enter your private tracking code to see live review and telecast updates.",
    codeLabel: "Tracking code",
    lookup: "Check Status",
    checking: "Checking...",
    liveUpdates: "Live updates active",
  },
  si: {
    title: "Kids Champ",
    subtitle: "ඔබේ දරුවාගේ නිර්මාණය A+ Kids TV හරහා පෙන්වීමට මෙතැනින් එවන්න.",
    tabSubmit: "නිර්මාණය යවන්න",
    tabTrack: "තත්ත්වය බලන්න",
    stepArtwork: "නිර්මාණය සහ ඡායාරූපය",
    stepArtworkHint: "දරුවාගේ නිර්මාණයේ පැහැදිලි එක් ඡායාරූපයක් එක් කරන්න.",
    stepDetails: "දරුවාගේ සහ දෙමාපියන්ගේ විස්තර",
    stepDetailsHint: "නිර්මාණය හඳුනා ගැනීමට සහ ඔබව සම්බන්ධ කර ගැනීමට විස්තර ඇතුළත් කරන්න.",
    stepConsent: "දෙමාපිය අවසරය",
    categoryLabel: "නිර්මාණ වර්ගය",
    categories: { Drawing: "චිත්‍ර (Drawing)", Painting: "පින්තාරු (Painting)", Handcraft: "අත්කම් (Handcraft)" },
    uploadTitle: "ඡායාරූපය මෙහි ඇද දමන්න හෝ තෝරා ගැනීමට ඔබන්න",
    uploadCta: "ඡායාරූපය තෝරන්න",
    uploadChange: "ඡායාරූපය මාරු කරන්න",
    uploadRemove: "ඉවත් කරන්න",
    uploadTip: "හොඳ ආලෝකයක් යටතේ සම්පූර්ණ නිර්මාණය පැහැදිලිව පෙනෙන සේ ගන්න.",
    titleLabel: "නිර්මාණයේ නම",
    titlePlaceholder: "උදා: දේදුන්න, මගේ ගම",
    aboutLabel: "නිර්මාණය ගැන කෙටි විස්තරයක්",
    aboutPlaceholder: "මෙම නිර්මාණය ගැන කෙටි සටහනක් එක් කරන්න...",
    optional: "අත්‍යවශ්‍ය නොවේ",
    useProfile: "සුරැකි දරුවාගේ ගිණුම",
    enterManual: "විස්තර අතින් ඇතුළත් කරන්න",
    childProfile: "දරුවා තෝරන්න",
    childName: "දරුවාගේ සම්පූර්ණ නම",
    dob: "උපන් දිනය",
    parentName: "දෙමාපිය / භාරකරුගේ නම",
    phone: "ජංගම දුරකථන අංකය",
    phoneHint: "දේශීය හෝ ජාත්‍යන්තර අංකය (උදා: 077 123 4567)",
    email: "විද්‍යුත් තැපෑල",
    country: "රට",
    consent: "මම දෙමාපියෙකු හෝ නීත්‍යානුකූල භාරකරුවෙකු වන අතර මෙම නිර්මාණය පරීක්ෂා කිරීමට සහ විකාශය කිරීමට A+ Kids වෙත අවසර දෙමි.",
    whatsappConsent: "Kids Champ තත්ත්වය සහ විකාශන දැනුම්දීම් WhatsApp මගින් ලබා ගැනීමට කැමැත්තෙමි (අත්‍යවශ්‍ය නොවේ).",
    submit: "නිර්මාණය යවන්න",
    sending: "යවමින් පවතී...",
    successHeading: "නිර්මාණය සාර්ථකව ලැබුණා!",
    successSub: "නිර්මාණයේ තත්ත්වය පරීක්ෂා කිරීමට මෙම පෞද්ගලික Tracking Code එක සුරකින්න:",
    copyCode: "කේතය පිටපත් කරන්න",
    copied: "පිටපත් කළා!",
    trackNow: "දැන් තත්ත්වය බලන්න",
    submitAnother: "තවත් නිර්මාණයක් යවන්න",
    trackHeading: "යොමු කළ නිර්මාණය බලන්න",
    trackIntro: "ඔබේ Tracking Code එක ඇතුළත් කර සජීවී තත්ත්වය බලන්න.",
    codeLabel: "Tracking code",
    lookup: "තත්ත්වය බලන්න",
    checking: "පරීක්ෂා කරමින්...",
    liveUpdates: "සජීවී යාවත්කාලීන සක්‍රීයයි",
  },
  ta: {
    title: "Kids Champ",
    subtitle: "A+ Kids TV-யில் ஒளிபரப்ப உங்கள் குழந்தையின் படைப்பைப் பகிருங்கள்.",
    tabSubmit: "படைப்பை அனுப்பவும்",
    tabTrack: "நிலையைப் பார்க்கவும்",
    stepArtwork: "படைப்பு மற்றும் புகைப்படம்",
    stepArtworkHint: "உங்கள் குழந்தையின் படைப்பின் தெளிவான ஒரு புகைப்படத்தைப் பதிவேற்றவும்.",
    stepDetails: "குழந்தை மற்றும் பெற்றோர் விவரங்கள்",
    stepDetailsHint: "படைப்பை அடையாளம் காணவும் உங்களைத் தொடர்பு கொள்ளவும் விவரங்களை உள்ளிடவும்.",
    stepConsent: "பெற்றோர் அனுமதி",
    categoryLabel: "படைப்பு வகை",
    categories: { Drawing: "வரைதல் (Drawing)", Painting: "ஓவியம் (Painting)", Handcraft: "கைவினை (Handcraft)" },
    uploadTitle: "புகைப்படத்தை இங்கே இழுத்து விடவும் அல்லது தேர்வு செய்யத் தட்டவும்",
    uploadCta: "புகைப்படத்தைத் தேர்ந்தெடு",
    uploadChange: "மாற்று",
    uploadRemove: "அகற்று",
    uploadTip: "நல்ல வெளிச்சத்தில் முழு படைப்பும் தெளிவாகத் தெரியும்படி படம் எடுக்கவும்.",
    titleLabel: "படைப்பின் தலைப்பு",
    titlePlaceholder: "எ.கா: வானவில் கோட்டை",
    aboutLabel: "இந்தப் படைப்பைப் பற்றி",
    aboutPlaceholder: "இந்தப் படைப்பைப் பற்றிய சிறிய குறிப்பு...",
    optional: "விருப்பமானது",
    useProfile: "சேமித்த குழந்தை விவரம்",
    enterManual: "விவரங்களை உள்ளிடவும்",
    childProfile: "குழந்தையைத் தேர்ந்தெடு",
    childName: "குழந்தையின் முழுப் பெயர்",
    dob: "பிறந்த தேதி",
    parentName: "பெற்றோர் / பாதுகாவலர் பெயர்",
    phone: "கைபேசி எண்",
    phoneHint: "உள்ளூர் அல்லது சர்வதேச வடிவம் (எ.கா: 077 123 4567)",
    email: "மின்னஞ்சல்",
    country: "நாடு",
    consent: "நான் பெற்றோர் அல்லது சட்டப்பூர்வ பாதுகாவலர்; இந்தப் படைப்பை மதிப்பாய்வு செய்து ஒளிபரப்ப A+ Kids-க்கு அனுமதி அளிக்கிறேன்.",
    whatsappConsent: "WhatsApp மூலம் Kids Champ நிலை மற்றும் ஒளிபரப்பு அறிவிப்புகளைப் பெற சம்மதிக்கிறேன் (விருப்பமானது).",
    submit: "படைப்பை அனுப்பவும்",
    sending: "அனுப்பப்படுகிறது...",
    successHeading: "படைப்பு வெற்றிகரமாக அனுப்பப்பட்டது!",
    successSub: "மதிப்பாய்வு மற்றும் ஒளிபரப்பு நிலையை அறிய இந்தக் குறியீட்டைச் சேமிக்கவும்:",
    copyCode: "குறியீட்டை நகலெடு",
    copied: "நகலெடுக்கப்பட்டது!",
    trackNow: "நிலையைப் பார்",
    submitAnother: "மற்றொரு படைப்பை அனுப்பு",
    trackHeading: "சமர்ப்பிப்பைக் கண்காணிக்கவும்",
    trackIntro: "நேரடி மதிப்பாய்வு மற்றும் ஒளிபரப்பு நிலையை அறிய Tracking Code-ஐ உள்ளிடவும்.",
    codeLabel: "Tracking code",
    lookup: "நிலையைப் பார்க்கவும்",
    checking: "சரிபார்க்கிறது...",
    liveUpdates: "நேரடி புதுப்பிப்பு செயலில் உள்ளது",
  },
} as const;

const fieldClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#0b8ed8] focus:ring-4 focus:ring-[#13a8df]/15";

const statusNames: Record<string, string> = {
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under review",
  APPROVED: "Approved",
  REJECTED: "Not approved",
  NOT_SELECTED: "Awaiting telecast selection",
  SELECTED: "Selected for telecast",
  SCHEDULED: "Telecast scheduled",
  TELECASTED: "Telecasted",
  CANCELLED: "Telecast cancelled",
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function CategoryIcon({ value, active }: { value: CategoryValue; active: boolean }) {
  const colorClass = active ? "text-[#0877ef]" : "text-slate-500";
  if (value === "Drawing") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-5 ${colorClass}`} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    );
  }
  if (value === "Painting") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-5 ${colorClass}`} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2a10 10 0 0 0 0 20c1.6 0 2.5-1 2.5-2.2 0-.6-.2-1.1-.6-1.5-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.3A4.3 4.3 0 0 0 22 10.7C22 5.9 17.5 2 12 2Z" />
        <circle cx="7.5" cy="10.5" r="1" fill="currentColor" />
        <circle cx="10.5" cy="7" r="1" fill="currentColor" />
        <circle cx="15" cy="7.5" r="1" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-5 ${colorClass}`} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M20 4 8.12 15.88" />
      <path d="M14.47 14.48 20 20" />
      <path d="M8.12 8.12 12 12" />
    </svg>
  );
}

function StatusCard({ item, liveLabel }: { item: Submission; liveLabel: string }) {
  const isRejected = item.reviewStatus === "REJECTED";
  const telecastDone = item.telecastStatus === "TELECASTED";
  const telecastScheduled = item.telecastStatus === "SCHEDULED" || item.telecastStatus === "SELECTED" || telecastDone;

  const activeStage = isRejected
    ? 1
    : telecastDone
      ? 4
      : telecastScheduled
        ? 3
        : item.reviewStatus === "APPROVED"
          ? 2
          : item.reviewStatus === "UNDER_REVIEW"
            ? 1
            : 0;

  const steps = [
    { label: "Submitted", done: activeStage >= 0 },
    { label: "Under Review", done: activeStage >= 1 },
    { label: isRejected ? "Not Approved" : "Approved", done: activeStage >= 2 || isRejected, danger: isRejected },
    { label: telecastDone ? "Telecasted" : "TV Telecast", done: activeStage >= 3 && !isRejected },
  ];

  const badgeTone = isRejected
    ? "bg-red-50 text-red-700 border-red-200"
    : item.reviewStatus === "APPROVED"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : "bg-sky-50 text-[#0877ef] border-sky-200";

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-base font-bold text-[#071B63]">{item.childName || "Submission status"}</p>
          {item.workTitle ? <p className="mt-0.5 text-sm text-slate-600">{item.workTitle}</p> : null}
          <p className="mt-1 inline-flex items-center gap-2 font-mono text-xs font-semibold text-slate-500">
            <span>{item.trackingCode}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-sans text-[11px] font-medium text-emerald-700">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              {liveLabel}
            </span>
          </p>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-bold ${badgeTone}`}>
          {statusNames[item.reviewStatus] || item.reviewStatus}
        </span>
      </div>

      <ol className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {steps.map((step, index) => (
          <li
            key={step.label}
            className={`rounded-xl border px-3 py-2.5 text-xs ${
              step.danger
                ? "border-red-200 bg-red-50/80 text-red-700"
                : step.done
                  ? "border-sky-200 bg-[#f0f8ff] text-[#071B63]"
                  : "border-slate-100 bg-slate-50/70 text-slate-400"
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                  step.danger
                    ? "bg-red-500 text-white"
                    : step.done
                      ? "bg-[#0b8ed8] text-white"
                      : "bg-slate-200 text-slate-500"
                }`}
              >
                {index + 1}
              </span>
              <span className="font-semibold leading-tight">{step.label}</span>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-5 grid gap-2 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-700 sm:grid-cols-2">
        <div>
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">Telecast Status</span>
          <span className="font-semibold text-[#071B63]">{statusNames[item.telecastStatus] || item.telecastStatus}</span>
        </div>
        {item.telecastDate ? (
          <div>
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">Telecast Date</span>
            <span className="font-semibold text-[#071B63]">{item.telecastDate}</span>
          </div>
        ) : null}
        {item.alternateTelecastDate ? (
          <div>
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">Alternative Date</span>
            <span className="font-medium text-slate-700">{item.alternateTelecastDate}</span>
          </div>
        ) : null}
      </div>

      {item.rejectionReason ? (
        <p className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          <strong className="font-semibold">Reason:</strong> {item.rejectionReason}
        </p>
      ) : null}
    </article>
  );
}

export default function KidsChamp() {
  const [language, setLanguage] = useState<Language>("en");
  const [activeTab, setActiveTab] = useState<"submit" | "track">("submit");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [childId, setChildId] = useState("");
  const [detailsMode, setDetailsMode] = useState<"profile" | "manual">("manual");
  const [category, setCategory] = useState<CategoryValue>("Drawing");
  const [country, setCountry] = useState("Sri Lanka");
  const [locationKey, setLocationKey] = useState(0);
  const [todayIso, setTodayIso] = useState("");
  const [descriptionLen, setDescriptionLen] = useState(0);

  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>("");
  const [photoError, setPhotoError] = useState("");
  const [dragging, setDragging] = useState(false);

  const [result, setResult] = useState<Submission | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [tracking, setTracking] = useState("");
  const [activeTrackingCode, setActiveTrackingCode] = useState("");
  const [trackResult, setTrackResult] = useState<Submission | null>(null);
  const [error, setError] = useState("");
  const [trackingError, setTrackingError] = useState("");
  const [busy, setBusy] = useState(false);
  const [trackBusy, setTrackBusy] = useState(false);
  const [liveVersion, setLiveVersion] = useState(0);
  const [uploadPolicy, setUploadPolicy] = useState<UploadPolicy>({
    maxFileSizeMb: 8,
    allowedFileTypes: "JPG, JPEG, PNG",
    minimumAge: 0,
    maximumAge: 17,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string>("");
  const successRef = useRef<HTMLDivElement | null>(null);
  const copy = copyByLang[language];

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTodayIso(colomboTodayIso());
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = "";
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`${resolveApiBaseUrl()}/api/v1/kids-champ/upload-policy`)
      .then(async (response) => {
        if (!response.ok) return;
        const policy = (await response.json()) as Partial<UploadPolicy>;
        const maximum = Number(policy.maxFileSizeMb);
        const rawMinAge = Number(policy.minimumAge);
        const rawMaxAge = Number(policy.maximumAge);
        const validAgeRange =
          Number.isInteger(rawMinAge) &&
          Number.isInteger(rawMaxAge) &&
          rawMinAge >= 0 &&
          rawMaxAge <= 17 &&
          rawMinAge <= rawMaxAge;
        if (active && Number.isInteger(maximum) && maximum >= 1 && maximum <= 50) {
          setUploadPolicy({
            maxFileSizeMb: maximum,
            allowedFileTypes: policy.allowedFileTypes || "JPG, JPEG, PNG",
            minimumAge: validAgeRange ? rawMinAge : 0,
            maximumAge: validAgeRange ? rawMaxAge : 17,
          });
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hasStoredSession()) return;
    let active = true;
    apiFetch("/api/v1/profile")
      .then(async (response) => {
        if (!active || !response.ok) return;
        const data = (await response.json()) as Profile;
        if (!active) return;
        setProfile(data);
        setChildId(data.children[0]?.publicId || "");
        setDetailsMode(data.children.length ? "profile" : "manual");
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let retryTimer: number | undefined;
    let retryDelay = 1_000;
    const connect = async () => {
      if (controller.signal.aborted) return;
      try {
        const response = await fetch(`${resolveApiBaseUrl()}/api/v1/kids-champ/events`, {
          signal: controller.signal,
        });
        if (response.ok && response.body) {
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          try {
            while (!controller.signal.aborted) {
              const { value, done } = await reader.read();
              if (done) break;
              retryDelay = 1_000;
              buffer = `${buffer}${decoder.decode(value, { stream: true })}`.replaceAll("\r\n", "\n");
              const events = buffer.split("\n\n");
              buffer = events.pop() ?? "";
              if (events.some((event) => /(^|\n)event:\s*update(?:\n|$)/.test(event))) {
                setLiveVersion((v) => v + 1);
              }
            }
          } finally {
            reader.releaseLock();
          }
        }
      } catch {
        /* Live refresh reconnects quietly; form actions show their own errors. */
      }
      if (controller.signal.aborted) return;
      const delay = retryDelay;
      retryDelay = Math.min(retryDelay * 2, 15_000);
      retryTimer = window.setTimeout(() => void connect(), delay);
    };
    void connect();
    return () => {
      controller.abort();
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, []);

  useEffect(() => {
    if (!liveVersion || !activeTrackingCode) return;
    let active = true;
    fetch(`${resolveApiBaseUrl()}/api/v1/kids-champ/track/${encodeURIComponent(activeTrackingCode)}`)
      .then(async (response) => {
        if (active && response.ok) setTrackResult(await response.json());
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [liveVersion, activeTrackingCode]);

  const countryCode = useMemo(() => getCountryCode(country), [country]);
  const selectedChildProfile = useMemo(
    () => profile?.children.find((child) => child.publicId === childId) ?? null,
    [profile, childId],
  );
  const selectedChildAge = useMemo(
    () => (selectedChildProfile && todayIso ? calculateAgeYears(selectedChildProfile.dateOfBirth, todayIso) : null),
    [selectedChildProfile, todayIso],
  );
  const selectedChildOutOfRange =
    selectedChildAge !== null &&
    (selectedChildAge < 0 || selectedChildAge < uploadPolicy.minimumAge || selectedChildAge > uploadPolicy.maximumAge);

  function clearPhotoPreview() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = "";
    }
    setSelectedPhoto(null);
    setPhotoPreviewUrl("");
  }

  function pickPhoto(file: File | null) {
    setPhotoError("");
    setError("");
    if (!file) {
      clearPhotoPreview();
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (!resolvePhotoMime(file)) {
      setPhotoError("Please select a JPEG or PNG image file.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size > uploadPolicy.maxFileSizeMb * 1024 * 1024) {
      setPhotoError(`This photo is ${formatFileSize(file.size)}. Maximum allowed size is ${uploadPolicy.maxFileSizeMb} MB.`);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    previewUrlRef.current = nextUrl;
    setSelectedPhoto(file);
    setPhotoPreviewUrl(nextUrl);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files?.[0] ?? null;
    if (dropped) pickPhoto(dropped);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPhotoError("");
    setResult(null);
    setBusy(true);

    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const photo = selectedPhoto ?? (form.get("photo") as File | null);
    const usingProfile = Boolean(profile) && detailsMode === "profile";

    if (!photo || photo.size === 0) {
      setPhotoError("Please upload one photo of the artwork.");
      setError("Please add your artwork photo above before sending.");
      setBusy(false);
      return;
    }
    if (photo.size > uploadPolicy.maxFileSizeMb * 1024 * 1024) {
      setPhotoError(`The photo must be ${uploadPolicy.maxFileSizeMb} MB or smaller.`);
      setBusy(false);
      return;
    }
    const resolvedMime = resolvePhotoMime(photo);
    if (!resolvedMime) {
      setPhotoError("Please use a JPEG or PNG photo.");
      setBusy(false);
      return;
    }
    const effectiveToday = todayIso || colomboTodayIso();
    const dobToValidate = usingProfile
      ? selectedChildProfile?.dateOfBirth || ""
      : String(form.get("dateOfBirth") || "");
    const computedAge = dobToValidate ? calculateAgeYears(dobToValidate, effectiveToday) : null;
    if (computedAge !== null) {
      if (computedAge < 0) {
        setError("Date of birth cannot be in the future.");
        setBusy(false);
        return;
      }
      if (computedAge < uploadPolicy.minimumAge || computedAge > uploadPolicy.maximumAge) {
        setError(
          `Child must be between ${uploadPolicy.minimumAge} and ${uploadPolicy.maximumAge} years old to submit to Kids Champ.`,
        );
        setBusy(false);
        return;
      }
    }
    if (!usingProfile && !countryCode) {
      setError("Please choose a valid country from the suggestions.");
      setBusy(false);
      return;
    }

    const uploadFile =
      photo.type === resolvedMime ? photo : new File([photo], photo.name, { type: resolvedMime });
    form.set("photo", uploadFile);
    form.set("category", category);

    if (usingProfile) {
      form.set("childId", childId);
      form.set("manualDetails", "false");
    } else {
      form.delete("childId");
      form.set("countryCode", countryCode);
      form.set("manualDetails", "true");
    }

    try {
      const response = usingProfile && hasStoredSession()
        ? await apiFetch("/api/v1/kids-champ/submissions", { method: "POST", body: form })
        : await fetch(`${resolveApiBaseUrl()}/api/v1/kids-champ/submissions`, {
            method: "POST",
            body: form,
          });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.message || "The submission could not be sent.");
      const created = body as Submission;
      setResult(created);
      setCopiedCode(false);
      formElement.reset();
      clearPhotoPreview();
      setCategory("Drawing");
      setDescriptionLen(0);
      setCountry("Sri Lanka");
      setLocationKey((current) => current + 1);
      window.setTimeout(() => {
        successRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The submission could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  async function runTrackingLookup(rawCode: string) {
    setTrackingError("");
    setTrackResult(null);
    const code = rawCode.trim().toUpperCase();
    if (!code) return;
    setTrackBusy(true);
    try {
      const response = await fetch(`${resolveApiBaseUrl()}/api/v1/kids-champ/track/${encodeURIComponent(code)}`);
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.message || "Tracking code not found.");
      setActiveTrackingCode(code);
      setTrackResult(body as Submission);
    } catch (reason) {
      setActiveTrackingCode("");
      setTrackingError(reason instanceof Error ? reason.message : "Tracking code not found.");
    } finally {
      setTrackBusy(false);
    }
  }

  function handleLookupSubmit(event: FormEvent) {
    event.preventDefault();
    void runTrackingLookup(tracking);
  }

  function handleCopyCode(code: string) {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(code).then(() => {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2200);
    });
  }

  function openTrackerForCode(code: string) {
    setTracking(code);
    setActiveTab("track");
    void runTrackingLookup(code);
  }

  return (
    <main className="kidschamp-studio min-h-screen bg-[radial-gradient(circle_at_0%_0%,rgba(255,233,155,0.42),transparent_42%),radial-gradient(circle_at_100%_8%,rgba(19,168,223,0.16),transparent_44%),#f5fbff] px-3 pb-14 pt-28 text-slate-800 sm:px-6 sm:pt-32">
      <div className="mx-auto max-w-4xl">
        {/* Top studio header card */}
        <header className="rounded-[26px] border border-[#dcecf9] bg-white/95 p-4 shadow-[0_14px_40px_rgba(16,39,93,0.08)] backdrop-blur sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => history.back()}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[#eef7ff] text-[#071B63] transition hover:-translate-x-0.5 hover:bg-[#dceeff]"
                aria-label="Go back"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>

              <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#fff8dc] p-1.5 shadow-inner">
                <Image
                  src={sitePath("/icons/shortcuts/KidsChamp.png")}
                  alt=""
                  width={40}
                  height={40}
                  className="size-9 object-contain"
                />
              </div>

              <div className="min-w-0">
                <h1 className="truncate text-lg font-extrabold tracking-tight text-[#071B63] sm:text-2xl">
                  {copy.title}
                </h1>
                <p className="mt-0.5 text-xs font-medium text-slate-500 sm:text-sm">
                  {copy.subtitle}
                </p>
              </div>
            </div>

            <a
              href="tel:0768212266"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-[#d7e9fa] bg-[#f4faff] px-3.5 text-xs font-bold text-[#071B63] transition hover:bg-[#e5f3ff]"
              aria-label="Call A Plus Kids support"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 text-[#0b8ed8]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2.1Z" />
              </svg>
              <span className="hidden sm:inline">076 821 2266</span>
            </a>
          </div>

          {/* Language selector + Submit/Track tab bar */}
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#eef6fd] p-1 sm:w-auto sm:min-w-[300px]">
              <button
                type="button"
                onClick={() => setActiveTab("submit")}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
                  activeTab === "submit"
                    ? "bg-[#0b8ed8] text-white shadow-sm"
                    : "text-[#35527a] hover:bg-white/70"
                }`}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                {copy.tabSubmit}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("track")}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${
                  activeTab === "track"
                    ? "bg-[#071B63] text-white shadow-sm"
                    : "text-[#35527a] hover:bg-white/70"
                }`}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                {copy.tabTrack}
              </button>
            </div>

            <div data-kc-segment="true" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 sm:w-auto">
              {(["en", "si", "ta"] as Language[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  data-active={language === lang ? "true" : undefined}
                  onClick={() => setLanguage(lang)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    language === lang
                      ? "bg-white text-[#071B63] shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {lang === "en" ? "English" : lang === "si" ? "සිංහල" : "தமிழ்"}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* Success confirmation card */}
        {result && activeTab === "submit" ? (
          <div
            ref={successRef}
            data-kc-success="true"
            className="mt-5 rounded-[24px] border border-emerald-200 bg-[linear-gradient(135deg,#ecfdf5,#f0fdf9)] p-5 shadow-sm sm:p-6"
          >
            <div className="flex items-start gap-3.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-emerald-500 text-white shadow-sm">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-extrabold text-emerald-950">{copy.successHeading}</h2>
                <p className="mt-1 text-sm text-emerald-800">{copy.successSub}</p>

                <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-200 bg-white p-3.5">
                  <code className="select-all font-mono text-lg font-extrabold tracking-wider text-[#071B63] sm:text-xl">
                    {result.trackingCode}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(result.trackingCode)}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-[#eef7ff] px-3.5 py-2 text-xs font-bold text-[#0877ef] transition hover:bg-[#dceeff]"
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                    </svg>
                    {copiedCode ? copy.copied : copy.copyCode}
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => openTrackerForCode(result.trackingCode)}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#071B63] px-4 text-xs font-bold text-white transition hover:bg-[#13328a]"
                  >
                    {copy.trackNow}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResult(null)}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 text-xs font-bold text-emerald-900 transition hover:bg-emerald-50"
                  >
                    {copy.submitAnother}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* TAB 1: Submit Artwork Form */}
        {activeTab === "submit" ? (
          <form onSubmit={submit} className="mt-5 space-y-5">
            {/* Step 1: Artwork Upload & Category */}
            <section className="rounded-[24px] border border-[#dcecf9] bg-white p-5 shadow-[0_10px_30px_rgba(16,39,93,0.05)] sm:p-6">
              <div className="flex items-start gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#0b8ed8] text-sm font-extrabold text-white">
                  1
                </span>
                <div>
                  <h2 className="text-base font-extrabold text-[#071B63] sm:text-lg">{copy.stepArtwork}</h2>
                  <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{copy.stepArtworkHint}</p>
                </div>
              </div>

              {/* Hidden actual file input + Drag & Drop visual dropzone */}
              <input
                ref={fileInputRef}
                name="photo"
                type="file"
                accept="image/jpeg,image/png"
                className="sr-only"
                onChange={(event) => pickPhoto(event.target.files?.[0] ?? null)}
              />

              <div className="mt-5">
                {selectedPhoto && photoPreviewUrl ? (
                  <div className="overflow-hidden rounded-2xl border-2 border-[#bfe3fa] bg-[#f7fbff]">
                    <div className="relative aspect-[16/10] w-full bg-[radial-gradient(#d8e9f7_1px,transparent_1px)] [background-size:16px_16px]">
                      <Image
                        src={photoPreviewUrl}
                        alt={selectedPhoto.name}
                        fill
                        unoptimized
                        className="object-contain p-3"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e1effb] bg-white px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#071B63]">{selectedPhoto.name}</p>
                        <p className="mt-0.5 text-xs font-medium text-emerald-700">
                          {formatFileSize(selectedPhoto.size)} · Ready to send
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="rounded-xl border border-[#cde4f8] bg-[#f1f8ff] px-3.5 py-2 text-xs font-bold text-[#0877ef] transition hover:bg-[#e1f1ff]"
                        >
                          {copy.uploadChange}
                        </button>
                        <button
                          type="button"
                          onClick={() => pickPhoto(null)}
                          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100"
                        >
                          {copy.uploadRemove}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={handleDrop}
                    className={`group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-9 text-center transition ${
                      dragging
                        ? "border-[#0877ef] bg-[#e9f5ff] scale-[1.005]"
                        : photoError
                          ? "border-red-300 bg-red-50/40 hover:border-red-400"
                          : "border-[#b5d9f6] bg-[#f5fbff] hover:border-[#0b8ed8] hover:bg-[#edf7ff]"
                    }`}
                  >
                    <span className="grid size-14 place-items-center rounded-2xl bg-white text-[#0b8ed8] shadow-sm transition group-hover:scale-105">
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="17 8 12 3 7 8" />
                        <line x1="12" y1="3" x2="12" y2="15" />
                      </svg>
                    </span>
                    <p className="mt-3.5 text-sm font-bold text-[#071B63] sm:text-base">
                      {copy.uploadTitle}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {uploadPolicy.allowedFileTypes} · Max {uploadPolicy.maxFileSizeMb} MB
                    </p>
                    <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#0b8ed8] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition group-hover:bg-[#0877ef]">
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                        <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                        <circle cx="9" cy="9" r="2" />
                        <path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
                      </svg>
                      {copy.uploadCta}
                    </span>
                    <p className="mt-3 text-[11px] text-slate-400">{copy.uploadTip}</p>
                  </div>
                )}

                {photoError ? (
                  <p role="alert" className="mt-2.5 flex items-center gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="8" x2="12" y2="12" />
                      <line x1="12" y1="16" x2="12.01" y2="16" />
                    </svg>
                    {photoError}
                  </p>
                ) : null}
              </div>

              {/* Visual 3-card Artwork Category Selector */}
              <div className="mt-5">
                <span className="block text-xs font-bold text-slate-700">{copy.categoryLabel}</span>
                <input type="hidden" name="category" value={category} />
                <div className="mt-2 grid grid-cols-3 gap-2.5">
                  {(["Drawing", "Painting", "Handcraft"] as CategoryValue[]).map((item) => {
                    const active = category === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setCategory(item)}
                        aria-pressed={active}
                        className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-2 py-3 text-center text-xs font-bold transition sm:flex-row sm:gap-2.5 sm:px-4 sm:py-3 sm:text-sm ${
                          active
                            ? "border-[#0b8ed8] bg-[#eef8ff] text-[#071B63] shadow-sm"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        <CategoryIcon value={item} active={active} />
                        <span>{copy.categories[item]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Title + Description */}
              <div className="mt-4 grid gap-4">
                <label className="block text-xs font-bold text-slate-700">
                  <span className="flex items-center justify-between">
                    <span>{copy.titleLabel}</span>
                    <span className="font-normal text-slate-400">{copy.optional}</span>
                  </span>
                  <input
                    name="workTitle"
                    className={`${fieldClass} mt-1.5`}
                    placeholder={copy.titlePlaceholder}
                    maxLength={160}
                  />
                </label>

                <label className="block text-xs font-bold text-slate-700">
                  <span className="flex items-center justify-between">
                    <span>{copy.aboutLabel}</span>
                    <span className="font-normal text-slate-400">
                      {copy.optional} · {descriptionLen}/1000
                    </span>
                  </span>
                  <textarea
                    name="workDescription"
                    maxLength={1000}
                    rows={3}
                    placeholder={copy.aboutPlaceholder}
                    onChange={(event) => setDescriptionLen(event.target.value.length)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#0b8ed8] focus:ring-4 focus:ring-[#13a8df]/15"
                  />
                </label>
              </div>
            </section>

            {/* Step 2: Child & Parent Details */}
            <section className="rounded-[24px] border border-[#dcecf9] bg-white p-5 shadow-[0_10px_30px_rgba(16,39,93,0.05)] sm:p-6">
              <div className="flex items-start gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#0b8ed8] text-sm font-extrabold text-white">
                  2
                </span>
                <div>
                  <h2 className="text-base font-extrabold text-[#071B63] sm:text-lg">{copy.stepDetails}</h2>
                  <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{copy.stepDetailsHint}</p>
                </div>
              </div>

              {profile ? (
                <div data-kc-segment="true" className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">
                  <button
                    type="button"
                    data-active={detailsMode === "profile" ? "true" : undefined}
                    onClick={() => setDetailsMode("profile")}
                    disabled={!profile.children.length}
                    className={`rounded-xl px-3 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm ${
                      detailsMode === "profile"
                        ? "bg-white text-[#0877ef] shadow-sm"
                        : "text-slate-600 hover:text-slate-800"
                    }`}
                  >
                    {copy.useProfile}
                  </button>
                  <button
                    type="button"
                    data-active={detailsMode === "manual" ? "true" : undefined}
                    onClick={() => setDetailsMode("manual")}
                    className={`rounded-xl px-3 py-2 text-xs font-bold transition sm:text-sm ${
                      detailsMode === "manual"
                        ? "bg-white text-[#0877ef] shadow-sm"
                        : "text-slate-600 hover:text-slate-800"
                    }`}
                  >
                    {copy.enterManual}
                  </button>
                </div>
              ) : null}

              {profile && detailsMode === "profile" && profile.children.length ? (
                <div className="mt-4">
                  <label className="block text-xs font-bold text-slate-700">
                    {copy.childProfile}
                    <select
                      name="childId"
                      value={childId}
                      onChange={(event) => setChildId(event.target.value)}
                      className={`${fieldClass} mt-1.5`}
                      required
                    >
                      {profile.children.map((child) => (
                        <option key={child.publicId} value={child.publicId}>
                          {child.fullName}
                        </option>
                      ))}
                    </select>
                  </label>
                  {selectedChildOutOfRange && selectedChildProfile ? (
                    <p className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-5 text-amber-900">
                      {selectedChildAge !== null && selectedChildAge < 0
                        ? `${selectedChildProfile.fullName}'s saved date of birth is in the future.`
                        : `${selectedChildProfile.fullName} is ${selectedChildAge} years old. Kids Champ accepts ages ${uploadPolicy.minimumAge}–${uploadPolicy.maximumAge} years.`}{" "}
                      Update the date of birth in Profile or switch to <strong>{copy.enterManual}</strong>.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {profile && !profile.children.length ? (
                <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  No child profile is saved yet. Enter the details below, or{" "}
                  <a href={sitePath("/profile/")} className="font-bold underline">
                    add a child profile
                  </a>
                  .
                </div>
              ) : null}

              {!profile || detailsMode === "manual" ? (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-slate-700">
                    {copy.childName}
                    <input name="childName" className={`${fieldClass} mt-1.5`} required maxLength={120} />
                  </label>

                  <label className="block text-xs font-bold text-slate-700">
                    {copy.dob}
                    <input
                      name="dateOfBirth"
                      type="date"
                      className={`${fieldClass} mt-1.5`}
                      required
                      max={todayIso || undefined}
                    />
                    <span className="mt-1 block text-[11px] font-normal text-slate-400">
                      Ages {uploadPolicy.minimumAge}–{uploadPolicy.maximumAge} years
                    </span>
                  </label>

                  <label className="block text-xs font-bold text-slate-700">
                    {copy.parentName}
                    <input name="parentName" className={`${fieldClass} mt-1.5`} required maxLength={120} />
                  </label>

                  <label className="block text-xs font-bold text-slate-700">
                    {copy.phone}
                    <input
                      name="phone"
                      type="tel"
                      inputMode="tel"
                      className={`${fieldClass} mt-1.5`}
                      placeholder="077 123 4567"
                      required
                    />
                    <span className="mt-1 block text-[11px] font-normal text-slate-400">{copy.phoneHint}</span>
                  </label>

                  <label className="block text-xs font-bold text-slate-700">
                    <span className="flex items-center justify-between">
                      <span>{copy.email}</span>
                      <span className="font-normal text-slate-400">{copy.optional}</span>
                    </span>
                    <input name="email" type="email" className={`${fieldClass} mt-1.5`} maxLength={254} />
                  </label>

                  <label className="block text-xs font-bold text-slate-700">
                    {copy.country}
                    <input
                      value={country}
                      onChange={(event) => setCountry(event.target.value)}
                      list="kc-countries"
                      className={`${fieldClass} mt-1.5`}
                      required
                    />
                    <datalist id="kc-countries">
                      {countries.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </datalist>
                  </label>

                  <LocationFields key={locationKey} countryCode={countryCode || ""} className={fieldClass} />
                </div>
              ) : null}
            </section>

            {/* Step 3: Consent & Submit */}
            <section className="rounded-[24px] border border-[#dcecf9] bg-white p-5 shadow-[0_10px_30px_rgba(16,39,93,0.05)] sm:p-6">
              <div className="flex items-center gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#0b8ed8] text-sm font-extrabold text-white">
                  3
                </span>
                <h2 className="text-base font-extrabold text-[#071B63] sm:text-lg">{copy.stepConsent}</h2>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#d6ebfc] bg-[#f3f9ff] p-4 text-xs leading-5 text-slate-700 transition hover:border-[#9cd0f8]">
                  <input
                    name="consent"
                    value="true"
                    type="checkbox"
                    required
                    className="mt-0.5 size-4 shrink-0 accent-[#0877ef]"
                  />
                  <span>{copy.consent}</span>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-emerald-200/80 bg-[#f3fff8] p-4 text-xs leading-5 text-slate-700 transition hover:border-emerald-300">
                  <input
                    name="whatsappConsent"
                    value="true"
                    type="checkbox"
                    className="mt-0.5 size-4 shrink-0 accent-emerald-600"
                  />
                  <span>{copy.whatsappConsent}</span>
                </label>
              </div>

              {error ? (
                <p role="alert" className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-red-700">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={busy || (Boolean(profile) && detailsMode === "profile" && !childId)}
                className="mt-5 flex h-12 w-full items-center justify-center gap-2.5 rounded-2xl bg-[linear-gradient(135deg,#0877ef,#13a8df)] px-6 text-sm font-extrabold text-white shadow-[0_14px_28px_rgba(8,119,239,0.26)] transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:h-13 sm:text-base"
              >
                {busy ? (
                  <>
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 animate-spin" fill="none">
                      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
                      <path d="M22 12a10 10 0 0 1-10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                    </svg>
                    {copy.sending}
                  </>
                ) : (
                  <>
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m22 2-7 20-4-9-9-4Z" />
                      <path d="M22 2 11 13" />
                    </svg>
                    {copy.submit}
                  </>
                )}
              </button>
            </section>
          </form>
        ) : (
          /* TAB 2: Track Submission */
          <section className="mt-5 space-y-4">
            <form
              onSubmit={handleLookupSubmit}
              className="rounded-[24px] border border-[#dcecf9] bg-white p-5 shadow-[0_10px_30px_rgba(16,39,93,0.05)] sm:p-6"
            >
              <h2 className="text-lg font-extrabold text-[#071B63]">{copy.trackHeading}</h2>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">{copy.trackIntro}</p>

              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                <label className="block flex-1 text-xs font-bold text-slate-700">
                  {copy.codeLabel}
                  <input
                    value={tracking}
                    onChange={(event) => setTracking(event.target.value.toUpperCase())}
                    className={`${fieldClass} mt-1.5 font-mono uppercase tracking-wide`}
                    placeholder="KC-2026-XXXXXXXXXX"
                    required
                  />
                </label>

                <button
                  type="submit"
                  disabled={trackBusy}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#071B63] px-6 text-sm font-bold text-white transition hover:bg-[#13328a] active:scale-[0.99] disabled:opacity-60"
                >
                  {trackBusy ? copy.checking : copy.lookup}
                </button>
              </div>

              {trackingError ? (
                <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {trackingError}
                </p>
              ) : null}
            </form>

            {trackResult ? <StatusCard item={trackResult} liveLabel={copy.liveUpdates} /> : null}
          </section>
        )}
      </div>
    </main>
  );
}
