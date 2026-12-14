// Isolated browser checks. Every API request is intercepted; no live data is changed.
// Set PLAYWRIGHT_MODULE to an installed playwright or playwright-core package.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const baseURL = process.env.ADMIN_MOBILE_QA_URL || "http://localhost:3000";
const output = process.env.ADMIN_MOBILE_QA_OUTPUT || path.join(os.tmpdir(), "aplus-admin-mobile-qa");
const focus = process.env.ADMIN_MOBILE_QA_FOCUS?.toLowerCase();
fs.mkdirSync(output, { recursive: true });
const info = JSON.parse(fs.readFileSync(new URL("../src/components/about_us/infoDefaults.json", import.meta.url), "utf8"));
const adminSource = ts.transpileModule(fs.readFileSync(new URL("../src/components/admin/adminData.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const adminData = {};
new Function("exports", adminSource)(adminData);
const content = {
  "aplus-published-info-page": info,
  "aplus-published-home-hero": adminData.defaultHomeHero,
  "aplus-published-home-shortcuts": adminData.defaultHomeShortcuts,
  "aplus-published-home-live": adminData.defaultHomeLiveCard,
  "aplus-published-home-events": [],
  "aplus-published-watch-categories": adminData.defaultCategories,
  "aplus-published-watch-videos": adminData.defaultVideos,
  "aplus-published-watch-schedule": adminData.defaultWeeklySchedule,
};
const navigation = ["home", "watch", "kids-zone", "market", "info", "search", "live", "profile"].map((id, displayOrder) => ({ id, label: id, destination: id === "home" ? "/" : id === "info" ? "/about-us" : id === "live" ? "/watch" : `/${id}`, enabled: true, displayOrder, navigationGroup: displayOrder < 5 ? "main" : "actions" }));
const date = "2026-11-20T04:00:00Z";
const submission = { id: "mobile-qa-submission", participantId: "mobile-qa-person", phone: "0770000001", trackingCode: "KC-2026-MOBILEQA01", childName: "Mobile QA Child", ageAtSubmission: 8, hometown: "Colombo", category: "Drawing", reviewStatus: "SUBMITTED", telecastStatus: "NOT_SELECTED", submittedAt: date, participantType: "GUEST", photoAvailable: true, previewed: false };
const person = { id: "mobile-qa-person", full_name: "Mobile QA Child", birth_date: "2018-03-05", birth_month: 3, birth_day: 5, recorded_age: "8", current_age: 8, address: "Sample address for isolated layout review", country_code: "LK", province_code: "LK-P1", district_code: "LK-D11", province: "Western", district: "Colombo", place_id: null, hometown: "Colombo", original_district: "Colombo", location_status: "CONFIRMED", state: "ACTIVE", version: 1, methods: [{ kind: "PHONE", value: "+94770000001" }], sources: ["IMPORTED"], activity_count: 1, last_activity: date };
const account = { id: "mobile-qa-account", accountType: "REGISTERED", name: "Mobile QA Guardian", email: "qa@example.test", phone: "0770000001", status: "ACTIVE", children: 1, createdAt: date, lastLoginAt: date };
const overview = { totalSubmissions: 1, newToday: 1, pendingReviews: 1, approved: 0, selectedForTv: 0, telecasted: 0, uniqueParticipants: 1, activeBatches: 0 };
const settings = { categories: ["Drawing", "Birthday"], maxFileSizeMb: 10, allowedFileTypes: "JPEG, PNG", automaticTracking: true, dailyTelecastLimit: 100, defaultTelecastTime: "08:00", zipBatchSize: 50, zipExpiryDays: 30, zipWarningDays: 7, minimumAge: 1, maximumAge: 18, frequentParticipantThreshold: 3, requireWhatsAppConsent: true, campaignLimit: 100, defaultMessage: "Test message" };
const geometry = JSON.parse(fs.readFileSync(new URL("../public/maps/sri-lanka.json", import.meta.url), "utf8"));
const analytics = {
  summary: { records: 104, unknown_age: 0, unknown_location: 0, outside_sri_lanka: 0, mapped_province: 104, mapped_district: 104 },
  provinces: geometry.province.map(({ code, name }) => ({ code, name, count: code === "LK-P1" ? 104 : 0 })),
  districts: geometry.district.map(({ code, name }) => ({ code, name, count: ({ "LK-D11": 82, "LK-D12": 15, "LK-D13": 7 })[code] || 0 })),
  hometowns: [], birthdays: [], ages: [], coverage: [], sources: [], activity: [], asOf: date,
};
const writes = [], errors = [], results = [], directoryQueries = [], unknown = new Set();
const browser = await chromium.launch({ headless: true });

async function makeContext(width, height = 844, mobile = true) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block", reducedMotion: "reduce" });
  await context.addInitScript(() => localStorage.setItem("aplus-current-user", JSON.stringify({ publicId: "mobile-qa-admin", accountHolderName: "QA Administrator", roles: ["ROLE_ADMIN", "ROLE_SUPER_ADMIN"] })));
  await context.route(/^https?:\/\//, route => {
    if (new URL(route.request().url()).origin === new URL(baseURL).origin) return route.continue();
    return route.fulfill({ status: 200, contentType: "text/plain", body: "Isolated external fixture" });
  });
  await context.route("**/api/v1/**", async route => {
    const request = route.request(), url = new URL(request.url()), pathname = url.pathname;
    const respond = (json, status = 200) => route.fulfill({ status, json });
    if (pathname === "/api/v1/auth/refresh") return respond({ accessToken: "isolated-mobile-review-token" });
    if (!["GET", "OPTIONS"].includes(request.method()) && !/\/directory\/(query|analytics)$/.test(pathname)) {
      writes.push({ pathname, method: request.method() });
      return respond({ message: "Mutations are disabled in this layout review" }, 409);
    }
    if (pathname === "/api/v1/health") return respond({ status: "UP" });
    if (pathname === "/api/v1/admin/session") return respond({ roles: ["ROLE_ADMIN", "ROLE_SUPER_ADMIN"] });
    if (pathname.endsWith("/header-navigation")) return respond(navigation);
    if (pathname.includes("/site-content/")) {
      const key = pathname.split("/").at(-1), value = key.includes("info") ? info : content[key];
      return value ? respond({ payload: JSON.stringify(value), updatedAt: date }) : respond({}, 404);
    }
    if (pathname.endsWith("/kids-champ/settings")) return respond(settings);
    if (pathname.endsWith("/kids-champ/overview")) return respond(overview);
    if (pathname.endsWith("/kids-champ/submissions/page")) return respond({ items: [submission], totalItems: 1, totalPages: 1, page: 0, size: 25 });
    if (pathname.endsWith("/kids-champ/submissions")) return respond([submission]);
    if (pathname.endsWith("/submissions/mobile-qa-submission/photo")) return route.fulfill({ status: 200, contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64") });
    if (pathname.endsWith("/kids-champ/participants")) return respond([]);
    if (pathname.endsWith("/account-management/overview")) return respond({ totalAccounts: 1, administrators: 1, activeAccounts: 1, childProfiles: 1 });
    if (pathname.endsWith("/account-management/accounts")) return respond([account]);
    if (pathname.endsWith("/administrator-management/summary")) return respond({ total: 1, active: 1, pendingVerification: 0, suspended: 0, removed: 0, superAdmins: 1 });
    if (pathname.endsWith("/administrator-management")) return respond([]);
    if (pathname.endsWith("/directory/metadata")) return respond({ actor: { id: "mobile-qa-admin", name: "QA Administrator", superAdmin: true, canApprove: true }, provinces: [{ code: "LK-P1", name: "Western" }], districts: [{ code: "LK-D11", name: "Colombo", province_code: "LK-P1" }], countries: [{ code: "LK" }], sheets: [], import: { source_rows: 1, repeated_rows: 0 }, savedViews: [] });
    if (pathname.endsWith("/directory/query")) { directoryQueries.push(request.postDataJSON()); return respond({ records: [person], total: 1, page: 0, size: 50, asOf: date }); }
    if (pathname.endsWith("/directory/analytics")) return respond(analytics);
    if (pathname.endsWith("/directory/summary")) return respond({ total: 1, active: 1, archived: 0, imported: 1, duplicates: 0, needsReview: 0 });
    if (pathname.includes("/directory/records/")) return respond({ ...person, sourceDetails: [], history: [], activities: [], sourceRows: { total: 0, page: 0, rows: [] }, locationSuggestions: [] });
    if (pathname.endsWith("/events")) return route.fulfill({ status: 200, contentType: "text/event-stream", body: "" });
    if (pathname.includes("/advertisements/slots/") || /\/special-events$|\/advertisements$|\/activity$|\/admin-history$|\/batches$|\/progress$|\/campaigns$|\/templates$|\/growth$|\/calendar\/tasks$|\/participant-merges$|\/saved-views$/.test(pathname)) return respond([]);
    unknown.add(pathname);
    return respond({ message: "No isolated fixture for this endpoint" }, 404);
  });
  return context;
}

async function open(page, route) {
  await page.goto(baseURL + route, { waitUntil: "domcontentloaded" });
  await page.locator("[data-admin-shell]").waitFor();
  await page.waitForFunction(() => !document.querySelector('[aria-label="Loading A Plus Kids"]'));
  await page.waitForLoadState("networkidle");
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
}
async function fit(page) {
  const measurement = await page.evaluate(() => {
    const main = document.querySelector("[data-admin-content]"), bar = document.querySelector(".admin-mobile-bar");
    return { width: innerWidth, height: innerHeight, documentWidth: document.documentElement.scrollWidth, mainWidth: main.getBoundingClientRect().width, paddingBottom: parseFloat(getComputedStyle(main).paddingBottom), bar: bar.getBoundingClientRect().toJSON(), barScrollWidth: bar.scrollWidth };
  });
  assert.ok(measurement.documentWidth <= measurement.width, JSON.stringify(measurement));
  assert.ok(measurement.mainWidth <= measurement.width, JSON.stringify(measurement));
  assert.ok(Math.abs(measurement.bar.bottom - measurement.height) < 2, "Bottom navigation must remain at the viewport edge");
  assert.ok(measurement.barScrollWidth <= measurement.width, "Bottom navigation must not scroll sideways");
  assert.ok(measurement.paddingBottom >= measurement.bar.height + 12, "Bottom navigation must not cover the final controls");
  return measurement;
}
async function check(name, run, page) {
  if (focus && !name.toLowerCase().includes(focus)) return;
  try { await run(); results.push({ name, passed: true }); console.log(`PASS ${name}`); }
  catch (error) { results.push({ name, passed: false, error: error.message }); console.error(`FAIL ${name}: ${error.message}`); if (page) await page.screenshot({ path: path.join(output, `failure-${results.length}.png`), fullPage: true }).catch(() => {}); }
}

async function dialogFits(page, dialog) {
  const bounds = await dialog.locator(":scope > section, :scope > div").first().boundingBox();
  const viewport = page.viewportSize();
  assert.ok(bounds && bounds.x >= -1 && bounds.y >= -1 && bounds.x + bounds.width <= viewport.width + 1 && bounds.y + bounds.height <= viewport.height + 1, `Dialog panel is outside the viewport: ${JSON.stringify(bounds)}`);
}

try {
  for (const width of [320, 390, 768]) {
    const context = await makeContext(width);
    const page = await context.newPage();
    page.on("pageerror", error => errors.push({ width, message: error.message }));
    for (const route of ["/admin/", "/admin/home/", "/admin/info/", "/admin/watch/", "/admin/kids-zone/", "/admin/kids-champ/", "/admin/account-management/", "/admin/messaging/", "/admin/advertisements/", "/admin/header-navigation/", "/admin/footer/"]) {
      await check(`${width}px ${route}`, async () => {
        await open(page, route);
        await fit(page);
        const nav = page.getByRole("navigation", { name: "Mobile admin navigation", exact: true });
        assert.equal(await nav.getByRole("link").count(), 4);
        assert.equal(await nav.getByRole("button", { name: "More admin pages" }).count(), 1);
        await page.screenshot({ path: path.join(output, `${width}-${route.split("/").filter(Boolean).at(-1)}.png`) });
      }, page);
    }
    await check(`${width}px complete menu, focus, route selection and connection dialog`, async () => {
      const more = page.getByRole("button", { name: "More admin pages" });
      await more.click();
      const menu = page.getByRole("dialog", { name: "Admin menu", exact: true });
      await menu.waitFor();
      assert.equal(await menu.getByRole("navigation", { name: "All admin pages" }).getByRole("link").count(), 11);
      await page.screenshot({ path: path.join(output, `${width}-menu.png`) });
      await page.keyboard.press("Escape");
      await menu.waitFor({ state: "hidden" });
      assert.equal(await more.evaluate(node => node === document.activeElement), true);
      await more.click();
      await menu.getByRole("link", { name: "Info Page", exact: true }).click();
      await menu.waitFor({ state: "hidden" });
      await page.waitForURL("**/admin/info/**");
      assert.equal(await more.getAttribute("aria-expanded"), "false");
      await page.getByRole("button", { name: "Database connected", exact: true }).click();
      const connection = page.getByRole("dialog", { name: "Database connected", exact: true });
      await connection.waitFor();
      await connection.getByRole("button", { name: "Close connection details" }).click();
      await connection.waitFor({ state: "hidden" });
    }, page);
    await check(`${width}px Kids Champ cards, selection and details`, async () => {
      await open(page, "/admin/kids-champ/");
      await page.getByRole("tab", { name: "Submissions", exact: true }).click();
      const select = page.getByRole("checkbox", { name: "Select Mobile QA Child", exact: true });
      await select.waitFor();
      const selectAll = page.getByRole("checkbox", { name: "Select all filtered submissions", exact: true });
      await selectAll.check();
      assert.equal(await select.isChecked(), true);
      await fit(page);
      await selectAll.uncheck();
      assert.equal(await select.isChecked(), false);
      await page.getByRole("button", { name: /^Mobile QA Child/ }).first().click();
      const dialog = page.locator('[role="dialog"]:visible').last();
      await dialog.waitFor();
      await dialogFits(page, dialog);
      await page.screenshot({ path: path.join(output, `${width}-submission-details.png`) });
      await dialog.getByRole("button", { name: "Close panel", exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
    }, page);
    await check(`${width}px directory records and record editor`, async () => {
      await open(page, "/admin/account-management/");
      await page.getByRole("tab", { name: /Children & contacts/ }).click();
      const name = page.getByRole("button", { name: "Mobile QA Child", exact: true });
      await name.waitFor();
      await fit(page);
      await name.click();
      const dialog = page.locator("dialog[open]").last();
      await dialog.waitFor();
      await dialog.locator("input").first().waitFor();
      const viewport = page.viewportSize(), bounds = await dialog.boundingBox();
      assert.ok(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= viewport.width + 1 && bounds.y + bounds.height <= viewport.height + 1);
      await page.screenshot({ path: path.join(output, `${width}-directory-editor.png`) });
      await dialog.getByRole("button", { name: "Close dialog" }).click();
      await dialog.waitFor({ state: "hidden" });
    }, page);
    await check(`${width}px map counts, area preview and second-tap records`, async () => {
      await open(page, "/admin/account-management/");
      await page.getByRole("tab", { name: /Children & contacts/ }).click();
      const views = page.getByRole("navigation", { name: "Directory views", exact: true });
      await views.getByRole("button", { name: "Map & charts", exact: true }).click();
      const map = page.locator("[data-directory-map]");
      await map.waitFor();
      assert.equal(await map.locator("[data-region-count]").count(), 9);
      assert.equal(await map.locator('[data-region-count="LK-P1"]').textContent(), "104");
      await fit(page);
      const beforePreview = directoryQueries.length;
      const western = map.getByRole("button", { name: "Western: 104 records. Preview area.", exact: true });
      await western.focus();
      await page.keyboard.press("Enter");
      const province = page.getByRole("dialog", { name: "Western Province", exact: true });
      await province.waitFor();
      assert.equal(directoryQueries.length, beforePreview, "The first tap must not change record filters");
      assert.equal(await province.locator("[data-directory-map-preview] path").count(), 1, "Only the selected area should appear in the preview");
      const provinceRecords = page.waitForResponse(response => response.url().endsWith("/directory/query") && response.request().postDataJSON()?.filters.province === "LK-P1");
      await province.getByRole("button", { name: "View children & contacts", exact: true }).click();
      await provinceRecords;
      await province.waitFor({ state: "hidden" });
      await page.waitForFunction(() => document.querySelector('[aria-label="Directory views"] button[aria-current="page"]')?.textContent === "Records");
      await page.waitForLoadState("networkidle");
      assert.equal(directoryQueries.at(-1).filters.province, "LK-P1");
      assert.equal(directoryQueries.at(-1).filters.district, "");
      assert.equal(directoryQueries.at(-1).filters.source, "IMPORTED");
      await views.getByRole("button", { name: "Map & charts", exact: true }).click();
      await map.waitFor();
      await page.getByRole("button", { name: "Districts", exact: true }).click();
      assert.equal(await map.locator("[data-region-count]").count(), 25);
      assert.equal(await map.locator('[data-region-count="LK-D11"]').textContent(), "82");
      assert.equal(await map.locator('[data-region-count="LK-D41"]').textContent(), "0");
      const jaffna = map.getByRole("button", { name: "Jaffna: 0 records. Preview area.", exact: true });
      await jaffna.focus();
      await page.keyboard.press("Space");
      const empty = page.getByRole("dialog", { name: "Jaffna District", exact: true });
      await empty.waitFor();
      assert.equal(await empty.locator('[data-region-count="LK-D41"]').textContent(), "0");
      await page.keyboard.press("Escape");
      await empty.waitFor({ state: "hidden" });
      assert.equal(await jaffna.evaluate(node => node === document.activeElement), true);
      await map.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(output, `${width}-map-counts.png`) });
      const label = map.locator('[data-region-count="LK-D11"]');
      const point = await label.evaluate(node => { const p = new DOMPoint(Number(node.getAttribute("x")), Number(node.getAttribute("y"))).matrixTransform(node.getScreenCTM()); return { x: p.x, y: p.y }; });
      const beforeDistrict = directoryQueries.length;
      await page.touchscreen.tap(point.x, point.y);
      const district = page.getByRole("dialog", { name: "Colombo District", exact: true });
      await district.waitFor();
      assert.equal(directoryQueries.length, beforeDistrict);
      assert.equal(await district.locator("[data-directory-map-preview] path").count(), 1);
      const bounds = await district.boundingBox(), viewport = page.viewportSize();
      assert.ok(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= viewport.width + 1 && bounds.y + bounds.height <= viewport.height + 1);
      await page.screenshot({ path: path.join(output, `${width}-map-preview.png`) });
      const districtRecords = page.waitForResponse(response => response.url().endsWith("/directory/query") && response.request().postDataJSON()?.filters.district === "LK-D11");
      await district.getByRole("button", { name: "View 82 records in Colombo", exact: true }).tap();
      await districtRecords;
      await district.waitFor({ state: "hidden" });
      await page.waitForLoadState("networkidle");
      assert.equal(directoryQueries.at(-1).filters.district, "LK-D11");
      assert.equal(directoryQueries.at(-1).filters.province, "");
      assert.equal(directoryQueries.at(-1).filters.source, "IMPORTED");
      await page.getByRole("button", { name: "Mobile QA Child", exact: true }).click();
      const editor = page.locator("dialog[open]").last();
      await editor.locator("input").first().waitFor();
      await editor.getByRole("button", { name: "Close dialog" }).click();
      await editor.waitFor({ state: "hidden" });
    }, page);
    await check(`${width}px advertisement editor and preview settings`, async () => {
      await open(page, "/admin/advertisements/");
      await page.getByRole("button", { name: "+ Add advertisement", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Advertisement editor", exact: true });
      await dialog.waitFor();
      await dialogFits(page, dialog);
      const panel = await dialog.locator(":scope > div").boundingBox();
      for (const control of [dialog.getByRole("button", { name: "Close", exact: true }), dialog.getByRole("button", { name: "Open advertisement preview settings" })]) {
        const bounds = await control.boundingBox();
        assert.ok(bounds && panel && bounds.width >= 44 && bounds.height >= 44 && bounds.x >= panel.x && bounds.x + bounds.width <= panel.x + panel.width, "Advertisement header controls must fit inside the panel");
      }
      const input = dialog.getByLabel("Advertisement name", { exact: true });
      await input.fill("Mobile layout draft");
      assert.ok(await input.evaluate(node => parseFloat(getComputedStyle(node).fontSize) >= 16));
      await input.fill("");
      await page.screenshot({ path: path.join(output, `${width}-advertisement-editor.png`) });
      await dialog.getByRole("button", { name: "Open advertisement preview settings" }).click();
      const settingsDialog = page.getByRole("dialog", { name: "Advertisement editor settings", exact: true });
      await settingsDialog.waitFor();
      const settingsBounds = await settingsDialog.boundingBox(), viewport = page.viewportSize();
      assert.ok(settingsBounds && settingsBounds.y >= 0 && settingsBounds.y + settingsBounds.height <= viewport.height + 1);
      await settingsDialog.getByRole("button", { name: "Close advertisement settings", exact: true }).first().click();
      await settingsDialog.waitFor({ state: "hidden" });
      await dialog.getByRole("button", { name: "Close", exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
    }, page);
    await check(`${width}px calendar fits seven days across the screen`, async () => {
      await open(page, "/admin/kids-champ/");
      await page.getByRole("tab", { name: "Overview", exact: true }).click();
      await page.getByRole("button", { name: /Operations calendar/ }).first().click();
      const dialog = page.getByRole("dialog", { name: "Operations calendar", exact: true });
      await dialog.waitFor();
      await dialogFits(page, dialog);
      assert.ok(await dialog.locator("[data-admin-calendar-body]").evaluate(node => node.getBoundingClientRect().height > 100), "Calendar day grid must have usable height");
      assert.ok(await dialog.locator("[data-admin-calendar-grid]").evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      assert.ok(await dialog.getByRole("combobox", { name: "Calendar year" }).evaluate(node => node.getBoundingClientRect().width >= 84), "Calendar year must not truncate its value");
      await page.screenshot({ path: path.join(output, `${width}-calendar.png`) });
      await dialog.getByRole("button", { name: "Year", exact: true }).click();
      assert.equal(await dialog.locator("[data-admin-calendar-year-grid] > button").count(), 12);
      assert.ok(await dialog.locator("[data-admin-calendar-year-grid]").evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      await dialog.getByRole("button", { name: "Month", exact: true }).click();
      await dialog.getByRole("button", { name: "Close calendar", exact: true }).click();
      await dialog.waitFor({ state: "hidden" });
    }, page);
    await context.close();
  }
  const landscape = await makeContext(844, 390), landscapePage = await landscape.newPage();
  await check("landscape bottom navigation and scrollable menu", async () => {
    await open(landscapePage, "/admin/");
    await fit(landscapePage);
    await landscapePage.getByRole("button", { name: "More admin pages" }).click();
    const menu = landscapePage.getByRole("dialog", { name: "Admin menu", exact: true });
    await menu.waitFor();
    const bounds = await menu.boundingBox();
    assert.ok(bounds && bounds.y >= 0 && bounds.y + bounds.height <= 390);
    await menu.getByRole("link", { name: "Footer", exact: true }).click();
    await landscapePage.waitForURL("**/admin/footer/**");
    await menu.waitFor({ state: "hidden" });
  }, landscapePage);
  await landscape.close();
  const desktop = await makeContext(1440, 1000, false), page = await desktop.newPage();
  await check("desktop sidebar and mobile menu cleanup after resizing", async () => {
    await open(page, "/admin/");
    assert.equal(await page.locator(".admin-mobile-bar").isVisible(), false);
    assert.equal(await page.locator("[data-admin-sidebar]").isVisible(), true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "More admin pages" }).click();
    await page.getByRole("dialog", { name: "Admin menu" }).waitFor();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole("dialog", { name: "Admin menu" }).waitFor({ state: "hidden" });
    assert.notEqual(await page.evaluate(() => document.body.style.overflow), "hidden");
  }, page);
  await check("desktop map counts and mouse preview", async () => {
    await open(page, "/admin/account-management/");
    await page.getByRole("tab", { name: /Children & contacts/ }).click();
    await page.getByRole("button", { name: "Map & charts", exact: true }).click();
    const map = page.locator("[data-directory-map]");
    await map.waitFor();
    assert.equal(await map.locator("[data-region-count]").count(), 9);
    const western = map.getByRole("button", { name: "Western: 104 records. Preview area.", exact: true });
    const label = map.locator('[data-region-count="LK-P1"]');
    await label.scrollIntoViewIfNeeded();
    const point = await label.evaluate(node => { const p = new DOMPoint(Number(node.getAttribute("x")), Number(node.getAttribute("y"))).matrixTransform(node.getScreenCTM()); return { x: p.x, y: p.y }; });
    const before = directoryQueries.length;
    await page.mouse.click(point.x, point.y);
    const dialog = page.getByRole("dialog", { name: "Western Province", exact: true });
    await dialog.waitFor();
    assert.equal(directoryQueries.length, before);
    assert.equal(await dialog.locator("[data-directory-map-preview] path").count(), 1);
    await page.screenshot({ path: path.join(output, "desktop-map-preview.png") });
    await dialog.getByRole("button", { name: "Close area preview", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await western.isVisible(), true);
    assert.equal(await page.locator(".admin-mobile-bar").isVisible(), false);
  }, page);
  await desktop.close();
  assert.equal(writes.length, 0, `Unexpected intercepted writes: ${JSON.stringify(writes)}`);
  assert.equal(errors.length, 0, `Browser errors: ${JSON.stringify(errors)}`);
  assert.ok(results.length > 0, "No checks matched the requested focus");
  assert.ok(results.every(result => result.passed), "Some mobile administration checks failed");
} finally {
  fs.writeFileSync(path.join(output, "results.json"), JSON.stringify({ results, errors, writes, unknownEndpoints: [...unknown] }, null, 2));
  await browser.close();
  console.log(`Artifacts: ${output}`);
}
