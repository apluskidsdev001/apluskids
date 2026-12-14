import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const root = new URL("../src/components/about_us/", import.meta.url);
function load(name, mocks = {}) {
  const source = fs.readFileSync(new URL(name, root), "utf8");
  const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const evaluatedModule = { exports: {} };
  new Function("require", "module", "exports", compiled)(key => key in mocks ? mocks[key] : require(key), evaluatedModule, evaluatedModule.exports);
  return evaluatedModule.exports;
}
const defaults = JSON.parse(fs.readFileSync(new URL("infoDefaults.json", root), "utf8"));
const model = load("infoContent.ts", { "./infoDefaults.json": defaults });
const fresh = () => structuredClone(defaults);

test("V53 seeds the complete authored page and preserves existing published data", () => {
  const migration = fs.readFileSync(new URL("../../aplus_kids_api/src/main/resources/db/migration/V53__seed_info_page_content.sql", import.meta.url), "utf8");
  assert.deepEqual(JSON.parse(migration.split("$info$")[1]), defaults);
  assert.match(migration, /ON CONFLICT \(content_key\) DO NOTHING/);
  assert.ok(!migration.includes("${"), "SQL quote delimiters must not turn the JSON opening brace into a Flyway placeholder");
  assert.match(migration, /\$info\$\s+\{/, "Separate the tagged SQL quote from the JSON payload");
  const parsed = model.parseInfoContent(defaults);
  assert.equal(parsed.programmes.featured.length, defaults.programmes.featured.length);
  assert.equal(parsed.community.eventPhotos.length, defaults.community.eventPhotos.length);
});
test("audience shares, counter text and bar widths are calculated from edited numbers", () => {
  const draft = fresh();
  draft.audience.slices[0].numericPercent = 60;
  draft.audience.slices[1].numericPercent = 25;
  draft.audience.slices[2].numericPercent = 15;
  draft.participation.items[0].dailyTarget = 220;
  draft.participation.items[0].monthlyTarget = 6.6;
  draft.community.campaigns[0].targetK = 22;
  const parsed = model.parseInfoContent(draft);
  assert.equal(parsed.audience.slices[0].endAngle, 216);
  assert.equal(parsed.audience.slices[2].endAngle, 360);
  assert.equal(parsed.audience.slices[1].percent, "25%");
  assert.equal(parsed.participation.items[0].daily, "220+");
  assert.equal(parsed.participation.items[0].monthly, "6.6K+");
  assert.equal(parsed.community.campaigns[0].pct, 100);
  assert.equal(parsed.community.campaigns[0].value, "22K+");
  assert.equal(draft.audience.slices[0].endAngle, 180, "parsing must not mutate the editor history");
});
test("incomplete, unsafe and inconsistent drafts cannot be saved or published", () => {
  for (const change of [
    draft => { delete draft.hero; },
    draft => { draft.hero.title = ""; },
    draft => { draft.hero.image = ""; },
    draft => { draft.hero.primaryHref = "javascript:alert(1)"; },
    draft => { draft.hero.image = "//other.example/image.jpg"; },
    draft => { draft.watch.contacts[0].href = "data:text/html,bad"; },
    draft => { draft.programmes.featured[0].trailerUrl = "javascript:alert(1)"; },
    draft => { draft.programmes.overview[0].trailerUrl = "javascript:alert(1)"; },
    draft => { draft.programmes.overview[0].airingSchedule = [123]; },
    draft => { draft.audience.slices[0].numericPercent = 90; },
    draft => { draft.audience.pillars.pop(); },
    draft => { draft.programmes.featured[0].categories = ["Unknown"]; },
    draft => { draft.programmes.featured[0].accent = "bad"; },
    draft => { draft.community.campaignPhotos[0].tone = "amber"; },
    draft => { draft.participation.items[0].dailyTarget = -1; },
    draft => { draft.community.eventPhotos[0].width = 0; },
    draft => { draft.programmes.featured[1].id = draft.programmes.featured[0].id; },
  ]) { const draft = fresh(); change(draft); assert.throws(() => model.parseInfoContent(draft)); }
  assert.throws(() => model.parseInfoContent("broken JSON"));
  assert.throws(() => model.parseInfoContent(null));
});
test("optional programme fields, new entries and intentionally empty lists remain supported", () => {
  const draft = fresh();
  const entry = { ...draft.programmes.featured[0], id: "new-programme", trailerUrl: "", airingSchedule: [], ctaHref: "/watch" };
  draft.programmes.featured.push(entry);
  draft.community.events = [];
  draft.community.campaignPhotos = [];
  draft.projects.items = [];
  draft.watch.contacts[0].href = "tel:+94768212266";
  draft.watch.contacts[1].href = "mailto:hello@example.com";
  assert.equal(model.parseInfoContent(draft).programmes.featured.at(-1).id, "new-programme");
});

function renderPage(content) {
  const Page = load("AboutUsPage.tsx", {
    "next/image": ({ fill, priority, unoptimized, ...props }) => React.createElement("img", props),
    "next/link": ({ children, ...props }) => React.createElement("a", props, children),
    "@/components/illustrations/CreativeScene": () => React.createElement("svg", { "aria-hidden": true, "data-creative-scene": true }),
    "@/utils/sitePath": { sitePath: path => path },
    "@/utils/safeUrl": load("../../utils/safeUrl.ts", { "@/utils/sitePath": { sitePath: path => path } }),
    "@/components/layout/SocialPlatformIcons": load("../layout/SocialPlatformIcons.tsx"),
    "./InfoContentProvider": { InfoContentProvider: ({ children }) => children, useInfoContent: () => content },
    "./aboutUsData": load("aboutUsData.ts"),
    "./AboutUsPage.module.css": new Proxy({}, { get: (_target, key) => key === "__esModule" ? false : String(key) }),
    "./InfoMotion": { InfoMotionProvider: ({ children }) => children, useInfoMotion: () => ({ enabled: false, ready: false, toggle() {} }) },
    "./infoAnimation": {},
    "./clientNetworkLayout": load("clientNetworkLayout.ts"),
  }).default;
  return renderToStaticMarkup(React.createElement(Page));
}
test("published changes reach every public section and programme/contact cards", () => {
  const content = model.parseInfoContent(fresh());
  for (const key of ["hero", "whoWeAre", "audience", "participation", "community", "projects", "clients"]) content[key].title = `Managed ${key} title`;
  content.programmes.copy.title = "Managed programme heading";
  content.watch.copy.title = "Managed watch heading";
  content.watch.copy.cta = "Managed watch action";
  content.programmes.featured[0].name = "Managed programme card";
  content.watch.contacts[0].value = "Managed phone number";
  content.projects.items[0].title = "Managed project card";
  const html = renderPage(content);
  for (const text of ["Managed hero title", "Managed whoWeAre title", "Managed audience title", "Managed participation title", "Managed community title", "Managed projects title", "Managed clients title", "Managed programme heading", "Managed watch heading", "Managed watch action", "Managed programme card", "Managed phone number", "Managed project card"]) assert.ok(html.includes(text), `Public page must render: ${text}`);
  for (const platformName of ["Dialog TV", "Dialog Play", "@Apluskidstvofficial", "apluskidstv.lk", "Facebook", "TikTok", "Instagram", "LinkedIn", "Threads", "WhatsApp"]) {
    assert.ok(html.includes(`title="${platformName}"`), `Watch & Connect must include icon tile for ${platformName}`);
  }
});
test("hidden sections disappear along with their quick-jump links", () => {
  const content = model.parseInfoContent(fresh());
  for (const key of Object.keys(content.visibility)) content.visibility[key] = false;
  const html = renderPage(content);
  for (const id of ["who-we-are", "who-we-serve", "audience-participation", "in-the-community", "projects-with-purpose", "clients", "programmes", "where-to-watch"]) assert.equal(html.includes(`id="${id}"`), false);
  assert.equal(html.includes('aria-label="Jump to'), false);
  assert.ok(html.includes('id="about-title"'));
});

test("empty community galleries have disabled controls and accurate photo counts", () => {
  const content = model.parseInfoContent(fresh());
  content.community.campaignPhotos = [];
  content.community.eventPhotos = [];
  const html = renderPage(content);
  assert.ok(html.includes("No campaign photos yet"));
  assert.ok(html.includes("No event photos yet"));
  assert.equal((html.match(/disabled=""/g) ?? []).length, 2);
});

test("draft preview authorizes the session before reading browser drafts", async () => {
  const effects = [];
  const storageReads = [];
  const browser = { location: { search: "?adminPreview=1" }, localStorage: { getItem: key => { storageReads.push(key); return JSON.stringify(defaults); } }, addEventListener() {}, removeEventListener() {} };
  const previousWindow = globalThis.window;
  globalThis.window = browser;
  try {
    let authorized = false;
    let apiCalls = 0;
    const Provider = load("InfoContentProvider.tsx", {
      react: { ...React, useEffect: effect => effects.push(effect) },
      "@/components/admin/PublishedContentProvider": { useInitialPublishedContent: () => JSON.stringify(defaults) },
      "@/utils/auth": { apiFetch: async () => { apiCalls++; return { ok: authorized }; } },
      "./infoContent": model,
    }).InfoContentProvider;
    renderToStaticMarkup(React.createElement(Provider, null, "Public page"));
    effects.pop()();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(apiCalls, 1);
    assert.deepEqual(storageReads, []);
    authorized = true;
    renderToStaticMarkup(React.createElement(Provider, null, "Public page"));
    effects.pop()();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(storageReads, [model.INFO_DRAFT_KEY]);
    browser.location.search = "";
    renderToStaticMarkup(React.createElement(Provider, null, "Public page"));
    effects.pop()();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(apiCalls, 2, "ordinary visitors never enter the draft-preview path");
  } finally { globalThis.window = previousWindow; }
});
