// In-memory rendering only: no backend, browser storage, YouTube requests or real credentials.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const require = createRequire(import.meta.url), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src"), modules = new Map();
const auth = { resolveApiBaseUrl: () => "http://test.invalid", getStoredCurrentUser: () => null, getStoredAccessToken: () => null, updateStoredCurrentUser: () => {}, apiFetch: () => { throw new Error("Network calls are forbidden in rendering tests"); } };
const mocks = {
  "next/image": ({ fill, priority, unoptimized, ...props }) => { void fill; void priority; void unoptimized; return React.createElement("img", props); },
  "next/link": ({ children, ...props }) => React.createElement("a", props, children),
  "next/navigation": { useRouter: () => ({ push: () => {} }) }, "next/dynamic": () => () => null,
  "@/utils/auth": auth, "@/utils/sitePath": { sitePath: value => value },
  "@/components/Advertisements/AdvertisementBox": () => null,
};
function load(file) {
  const resolved = path.resolve(root, file); if (modules.has(resolved)) return modules.get(resolved).exports;
  const module = { exports: {} }; modules.set(resolved, module);
  const output = ts.transpileModule(fs.readFileSync(resolved, "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  new Function("require", "module", "exports", output)(name => {
    if (name in mocks) return mocks[name];
    if (name.endsWith(".css")) return new Proxy({}, { get: (_, key) => key === "__esModule" ? false : String(key) });
    if (name.startsWith("@/") || name.startsWith(".")) {
      const base = name.startsWith("@/") ? path.resolve(root, name.slice(2)) : path.resolve(path.dirname(resolved), name);
      const target = [base, base + ".tsx", base + ".ts"].find(p => fs.existsSync(p)); if (!target) throw new Error("Missing test dependency: " + name); return load(path.relative(root, target));
    }
    return require(name);
  }, module, module.exports);
  return module.exports;
}
const { PublishedContentProvider } = load("components/admin/PublishedContentProvider.tsx");
const Watch = load("components/watch/Watch.tsx").default, Catalog = load("components/watch/CatalogWatch.tsx").default, Playback = load("components/watch/PlaybackPage.tsx").default, ShortsViewer = load("components/watch/ShortsViewer.tsx").default;
const { VideoRow, VideoEditor, formatAdminVideoViews } = load("components/admin/youtube/VideosPanel.tsx");
const model = load("components/watch/watchModel.ts"), catalogModel = load("components/watch/youtubeCatalog.ts");
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const copy = { pageTitle: "Our channel", pageDescription: "Introduction from the editor", programsTitle: "Our programmes", trailersTitle: "Our trailers", categoriesTitle: "Choose interests" };
const legacy = { id: "programme-1", title: "Published programme", youtubeUrl: "https://youtu.be/5U8KT4cPSe8", type: "Program", category: "Stories", active: true };
const content = (changes = {}) => ({ copy, categories: [{ id: "stories", name: "Stories", icon: "", active: true }], videos: [legacy], schedule: Object.fromEntries(days.map(day => [day, [{ id: day, time: "00.00", title: "Daily programme" }]])), ...changes });
function render(component, props = {}, values = content()) { const payload = Object.fromEntries(Object.entries(values).map(([key, value]) => ["aplus-published-watch-" + key, JSON.stringify(value)])); return renderToStaticMarkup(React.createElement(PublishedContentProvider, { content: payload }, React.createElement(component, props))); }
const video = (changes = {}) => ({ id: "test0000001", title: "අපේ කතාව", description: "Full description in Sinhala & English", videoUrl: "https://www.youtube.com/watch?v=test0000001", thumbnailUrl: "", channelId: "UCtest", channelName: "Connected channel", channelThumbnailUrl: "", publishedAt: "2026-11-01T00:00:00Z", durationSeconds: 605, youtubeViews: 1234, siteViews: null, embeddable: true, madeForKids: null, captionsAvailable: true, availability: "PUBLIC", type: "Program", programmeId: "", programmeName: "", featured: false, featuredOrder: 0, published: true, hidden: false, categories: [], metadataCheckedAt: "2026-11-24T00:00:00Z", ...changes });
test("existing published headings, categories and weekly schedule remain available", () => { const html = render(Watch); for (const text of Object.values(copy)) assert.ok(html.includes(text), text); for (const day of days) assert.ok(html.includes(day)); assert.ok(html.includes("Daily programme")); });
test("legacy library excludes hidden videos, arbitrary embeds and uploaded video files", () => { const html = render(Watch, {}, content({ videos: [legacy, { ...legacy, id: "hidden", title: "Hidden secret", active: false }, { ...legacy, id: "upload", title: "Old upload", youtubeUrl: "/upload.mp4" }] })); assert.ok(html.includes(legacy.title)); assert.equal(html.includes("Hidden secret"), false); assert.equal(html.includes("Old upload"), false); assert.equal(html.includes("<iframe"), false); assert.equal(html.includes("<video"), false); });
test("YouTube parser accepts supported exact hosts and rejects spoofing", () => { for (const url of ["https://youtu.be/5U8KT4cPSe8", "https://youtube.com/shorts/5U8KT4cPSe8", "https://youtube.com/live/5U8KT4cPSe8", "https://www.youtube-nocookie.com/embed/5U8KT4cPSe8"]) assert.equal(model.youtubeId(url), "5U8KT4cPSe8"); for (const url of ["https://youtube.com.evil.test/watch?v=5U8KT4cPSe8", "https://user@youtube.com/watch?v=5U8KT4cPSe8", "javascript:alert(1)", "https://youtube.com/watch?v=short"]) assert.equal(model.youtubeId(url), ""); });
test("playback starts count replays but not buffering, pause or resume", () => { let starts = 0; const track = model.playbackStartTracker(() => starts++); [-1, 3, 1, 1, 2, 1, 3, 1].forEach(track); assert.equal(starts, 1); [0, 1, 2, 1].forEach(track); assert.equal(starts, 2); });
test("database catalogue renders a bounded page and separates YouTube totals", () => { const items = Array.from({ length: 20 }, (_, n) => video({ id: "t" + String(n).padStart(10, "0"), title: "Programme " + n })); const html = render(Catalog, { initial: { items, total: 3240, page: 0, size: 20, totalPages: 162, catalogConfigured: true } }); assert.equal((html.match(/<article/g) || []).length, 20); assert.ok(html.includes("3,240")); assert.ok(html.includes("162")); assert.ok(html.includes("10:05")); assert.ok(html.includes("1,234 YouTube views")); assert.equal(html.includes("<iframe"), false); assert.ok(html.includes('/watch/t0000000000/')); });
test("direct playback page defers player initialization and does not track unknown children status", () => { const html = render(Playback, { video: video() }); assert.ok(html.includes("අපේ කතාව")); assert.ok(html.includes("Full description")); assert.ok(html.includes("Connected channel")); assert.ok(html.includes("Play video")); assert.equal(html.includes("<iframe"), false); assert.equal(html.includes("site views"), false); assert.ok(html.includes('target="_blank"')); });
test("non-embeddable videos show a clear voluntary YouTube fallback", () => { const html = render(Playback, { video: video({ embeddable: false, madeForKids: true }) }); assert.ok(html.includes("cannot be embedded")); assert.ok(html.includes("Watch on YouTube")); assert.equal(html.includes("Play video"), false); assert.equal(html.includes("<iframe"), false); });
test("duration and schedule formatting do not use the visitor timezone", () => { assert.equal(catalogModel.durationLabel(3661), "1:01:01"); assert.equal(catalogModel.durationLabel(0), ""); const schedule = Object.fromEntries(days.map(day => [day, [{ id: day, time: "00.00", title: day }]])); const current = model.todaySchedule(schedule, new Date("2026-11-23T19:00:00Z")); assert.equal(current.day, "Tuesday"); assert.equal(current.current.title, "Tuesday"); });
test("layout normalization preserves defaults and bounds editor values", () => { const layout = model.normalizeWatchLayout({ showPopular: false, featuredLabel: "x".repeat(1000), defaultSort: "oldest", featuredVideoIds: ["a", "a", "b"] }); assert.equal(layout.showPopular, false); assert.equal(layout.showFeatured, true); assert.equal(layout.featuredLabel.length, 180); assert.equal(layout.defaultSort, "oldest"); assert.deepEqual(layout.featuredVideoIds, ["a", "b"]); });
test("ShortsViewer skips unavailable initial Short and renders vertical scroll track with adjacent videos", () => {
  const shorts = [
    video({ id: "short000001", title: "Blocked Short", type: "Short", embeddable: false }),
    video({ id: "short000002", title: "Playable Short One", type: "Short", embeddable: true }),
    video({ id: "short000003", title: "Playable Short Two", type: "Short", embeddable: true }),
  ];
  const html = renderToStaticMarkup(React.createElement(ShortsViewer, {
    shorts,
    startIndex: 0,
    hasMore: false,
    onLoadMore: () => {},
    onClose: () => {},
    onRequireAuth: () => {},
    onOpenEmailVerify: () => {},
  }));
  assert.ok(html.includes("shortsReelTrack"));
  assert.ok(html.includes("Playable Short One"));
  assert.ok(html.includes("Playable Short Two"));
  assert.equal(html.includes("Blocked Short"), false);
});
test("YouTube admin and Watch components handle omitted null fields from Jackson non_null JSON", () => {
  const stripNulls = value => JSON.parse(JSON.stringify(value, (_, item) => (item === null ? undefined : item)));
  const omittedKids = stripNulls(video({ id: "omit0000001", title: "Kids Upload", youtubeViews: 512, siteViews: null, madeForKids: null, publishedAt: null, metadataCheckedAt: null, programmeId: null, programmeName: null }));
  const omittedAllViews = stripNulls(video({ id: "omit0000002", title: "No Views Yet", youtubeViews: null, siteViews: null, madeForKids: false, type: "Short" }));
  assert.equal("siteViews" in omittedKids, false);
  assert.equal("youtubeViews" in omittedAllViews, false);
  assert.equal(formatAdminVideoViews(omittedKids), "512 YouTube views");
  assert.equal(formatAdminVideoViews(omittedAllViews), "");
  assert.equal(formatAdminVideoViews({ youtubeViews: null, siteViews: 42 }), "42 site views");
  const noop = () => {};
  const rowHtml = renderToStaticMarkup(React.createElement(VideoRow, { video: omittedKids, checked: false, busy: false, onToggleSelect: noop, onPreview: noop, onEdit: noop, onToggleHidden: noop, onRefresh: noop }));
  assert.ok(rowHtml.includes("512 YouTube views"));
  assert.equal(rowHtml.includes("site views"), false);
  const rowNoViewsHtml = renderToStaticMarkup(React.createElement(VideoRow, { video: omittedAllViews, checked: false, busy: false, onToggleSelect: noop, onPreview: noop, onEdit: noop, onToggleHidden: noop, onRefresh: noop }));
  assert.ok(rowNoViewsHtml.includes("No Views Yet"));
  assert.equal(rowNoViewsHtml.includes("NaN"), false);
  const editorHtml = renderToStaticMarkup(React.createElement(VideoEditor, { video: omittedKids, options: { categories: [], programmes: [], playlists: [] }, busy: false, save: noop, close: noop }));
  assert.ok(editorHtml.includes("Made for Kids: not supplied"));
  const catalogHtml = render(Catalog, { initial: { items: [omittedKids, omittedAllViews], total: 2, page: 0, size: 20, totalPages: 1, catalogConfigured: true } });
  assert.equal(catalogHtml.includes("NaN"), false);
  const playbackHtml = render(Playback, { video: omittedAllViews });
  assert.equal(playbackHtml.includes("NaN"), false);
  assert.equal(playbackHtml.includes("site views"), false);
  const shortsHtml = renderToStaticMarkup(React.createElement(ShortsViewer, { shorts: [omittedAllViews], startIndex: 0, hasMore: false, onLoadMore: noop, onClose: noop, onRequireAuth: noop, onOpenEmailVerify: noop }));
  assert.equal(shortsHtml.includes("NaN"), false);
});
