// Browser checks use intercepted API responses only. No mutations reach an API.
// Install Playwright outside the repo; set PLAYWRIGHT_MODULE to its package path.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
const requireDependency = createRequire(import.meta.url);
const { chromium } = requireDependency(process.env.PLAYWRIGHT_MODULE || "playwright");
const baseURL = process.env.MOBILE_QA_URL || "http://localhost:3000";
const output = process.env.MOBILE_QA_OUTPUT || "mobile-qa";
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const results = [];
const requests = [];
const issues = [];
const nav = ["home", "watch", "kids-zone", "market", "info", "search", "live", "profile"].map((id, index) => ({ id, label: id, destination: id === "home" ? "/" : id === "live" ? "/watch" : `/${id}`, displayOrder: index, navigationGroup: index < 5 ? "main" : "actions" }));
let disabled = [];
let hiddenBirthday = false;
const hero = { titleLineOne: "Little stars.", titleLineTwo: "Big adventures.", titleLineThree: "Every day!", description: "A happy place to watch, learn and grow together.", videoUrl: "/videos/home/hero_video.mp4", primaryLabel: "Watch Now", primaryUrl: "/watch", secondaryLabel: "Explore Shows", secondaryUrl: "/watch" };
const shortcuts = [{ id: "birthdays", label: "Birthdays", description: "Make their big day magical.", href: "/birthdays", icon: "/images/home/birthday pic.png", active: true }, { id: "kids-champ", label: "Kids Champ", description: "Let their creativity shine.", href: "/kids-zone", icon: "/images/home/kids_champ.png", active: true }];
const video = "https://www.youtube.com/watch?v=5U8KT4cPSe8";
const videos = [{ id: "qa-program", title: "QA Story Adventure", youtubeUrl: video, type: "Program", category: "Stories", active: true }, { id: "qa-trailer", title: "QA Learning Trailer", youtubeUrl: video, type: "Trailer", category: "Stories", active: true }, { id: "qa-hidden", title: "QA Hidden Program", youtubeUrl: video, type: "Program", category: "Stories", active: false }];
const schedule = Object.fromEntries(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(day => [day, [{ id: `qa-${day}`, time: "08:00", title: "QA Story Adventure", youtubeUrl: video }]]));
const content = {
  "aplus-published-home-hero": hero,
  "aplus-published-home-live": { title: "Watch Live", badge: "LIVE TV", nowLabel: "Now playing", programName: "QA Story Adventure", description: "Tune in for a world of fun.", buttonLabel: "Watch Live", linkUrl: "/watch", videoUrl: "/videos/home/hero_video.mp4", channelLabel: "A+ Kids" },
  "aplus-published-watch-videos": videos,
  "aplus-published-watch-categories": [{ id: "stories", name: "Stories", icon: "Book", active: true }],
  "aplus-published-watch-schedule": schedule,
  "aplus-published-kids-zone-content": [{ id: "hero", section: "Hero", title: "QA Kids Zone", description: "Create, play and discover.", linkLabel: "Explore", linkUrl: "/kids-zone", active: true }, { id: "birthdays", section: "Birthday", title: "QA Birthday Section", description: "Celebrate together", linkLabel: "Celebrate", linkUrl: "/birthdays", active: false }],
};
const submission = { id: "qa-submission", trackingCode: "KC-2026-TESTCODE01", childName: "QA Child", reviewStatus: "SUBMITTED", telecastStatus: "NOT_SELECTED", submittedAt: new Date().toISOString(), photoAvailable: true };
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
await context.route("**/api/v1/**", async route => {
  const request = route.request();
  const pathname = new URL(request.url()).pathname;
  requests.push({ path: pathname, method: request.method(), body: request.postData() });
  const respond = (json, status = 200) => route.fulfill({ status, json });
  if (pathname === "/api/v1/header-navigation") return respond(nav.filter(item => !disabled.includes(item.id)));
  if (pathname.startsWith("/api/v1/site-content/")) {
    const key = pathname.split("/").at(-1);
    const value = key === "aplus-published-home-shortcuts" ? shortcuts.map(item => ({ ...item, active: item.id === "birthdays" ? !hiddenBirthday : true })) : content[key];
    return value ? respond({ payload: JSON.stringify(value), updatedAt: new Date().toISOString() }) : respond({}, 404);
  }
  if (pathname === "/api/v1/special-events") return respond([{ id: "qa-event", name: "QA Creative Festival", date: "2026-12-20", place: "Colombo", youtubeUrl: video, description: "Family activities and creative fun.", guests: ["QA Guest"], contact: "Test contact", active: true }, { id: "qa-event-hidden", name: "QA Hidden Event", date: "2026-12-20", place: "Colombo", guests: [], active: false }]);
  if (pathname.includes("/advertisements/slots/")) return respond([]);
  if (pathname === "/api/v1/kids-champ/upload-policy") return respond({ maxFileSizeMb: 10, allowedFileTypes: "JPEG, PNG" });
  if (pathname === "/api/v1/kids-champ/events") return route.fulfill({ status: 200, contentType: "text/event-stream", body: "" });
  if (pathname === "/api/v1/kids-champ/submissions" && request.method() === "POST") return respond(submission, 201);
  if (pathname.includes("/kids-champ/track/")) return respond(submission);
  if (pathname === "/api/v1/auth/refresh") return respond({ message: "Authentication required" }, 401);
  if (pathname === "/api/v1/auth/login") return respond({ message: "QA sign-in error preserved" }, 401);
  if (pathname === "/api/v1/health") return respond({ status: "UP" });
  if (request.method() !== "GET" && request.method() !== "OPTIONS") issues.push(`Unexpected intercepted mutation: ${request.method()} ${pathname}`);
  return respond({ message: "Authentication required" }, 401);
});
await context.route(/https:\/\/(?:www\.)?youtube(?:-nocookie)?\.com\/embed\/.*/, route => route.fulfill({ contentType: "text/html", body: "<p>Isolated player fixture</p>" }));
const page = await context.newPage();
page.on("pageerror", error => issues.push(error.message));
async function open(route) {
  await page.goto(`${baseURL}${route}`, { waitUntil: "domcontentloaded" });
  await page.locator(".public-mobile-site").waitFor();
  await page.waitForFunction(() => !document.querySelector('[aria-label="Loading A Plus Kids"]'));
  await page.addStyleTag({ content: "nextjs-portal { display:none !important }" });
  await page.evaluate(() => window.dispatchEvent(new Event("aplus-content-published")));
}
async function check(name, run) {
  try { await run(); results.push({ name, passed: true }); console.log(`PASS ${name}`); }
  catch (error) { results.push({ name, passed: false, error: error.message }); console.error(`FAIL ${name}: ${error.message}`); await page.screenshot({ path: `${output}/failure-${results.length}.png` }).catch(() => {}); }
}
async function noOverflow() {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "Page has horizontal overflow");
}
try {
  await check("Home renders published content, events and schedule; live destination preserved", async () => {
    await open("/");
    await page.getByRole("heading", { level: 1 }).filter({ hasText: "Little stars." }).waitFor();
    await page.getByRole("button", { name: /QA Creative Festival/ }).waitFor({ state: "attached" });
    assert.equal(await page.getByText("QA Hidden Event", { exact: true }).count(), 0);
    assert.match(await page.locator(".mobile-topbar").getByRole("link", { name: "Live", exact: true }).getAttribute("href"), /^\/watch\/?$/);
    await page.getByRole("button", { name: /QA Creative Festival/ }).click();
    await page.getByRole("dialog", { name: "QA Creative Festival", exact: true }).waitFor();
    assert.ok(await page.getByText("QA Guest", { exact: true }).count());
    await page.getByRole("button", { name: "Close event details", exact: true }).click();
    await page.getByRole("heading", { name: "TV Schedule", exact: true }).scrollIntoViewIfNeeded();
    assert.ok(await page.locator(".mobile-schedule").getByText("QA Story Adventure").count());
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${output}/home-390.png`, fullPage: true });
    await noOverflow();
  });
  await check("Mobile search and guest login dialog retain behavior", async () => {
    await page.locator(".mobile-topbar").getByRole("button", { name: "Search A Plus Kids" }).click();
    await page.getByPlaceholder("Search A Plus Kids").fill("Kids Champ");
    assert.ok(await page.getByRole("dialog", { name: "Search A Plus Kids" }).getByRole("link", { name: /Kids Champ/ }).count());
    await page.getByRole("button", { name: "Close search" }).click();
    await page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("button", { name: "Open menu" }).click();
    await page.locator(".mobile-more-panel").getByRole("link", { name: "Login / Sign up" }).click();
    await page.getByRole("dialog", { name: "Login", exact: true }).waitFor();
    await page.getByRole("button", { name: "Close", exact: true }).click();
  });
  await check("Admin-disabled navigation and shortcuts remain hidden", async () => {
    disabled = ["watch", "live", "search", "profile"];
    hiddenBirthday = true;
    await page.evaluate(() => localStorage.clear());
    await open("/");
    await page.waitForFunction(() => !document.querySelector('.mobile-top-actions a'));
    assert.equal(await page.locator('.mobile-bottom-nav a[href="/watch"]').count(), 0);
    assert.equal(await page.locator(".mobile-top-actions").getByRole("button").count(), 0);
    await page.waitForFunction(() => !document.querySelector('.mobile-shortcut-grid a[href="/birthdays"]'));
    disabled = []; hiddenBirthday = false;
  });
  await check("Watch published programs, search, filters and schedule work", async () => {
    await open("/watch/");
    await page.getByRole("heading", { level: 3, name: "QA Story Adventure", exact: true }).waitFor();
    assert.equal(await page.getByText("QA Hidden Program", { exact: true }).count(), 0);
    await page.getByRole("textbox", { name: "Search programs, trailers and shorts" }).fill("Learning");
    await page.getByRole("link", { name: "Watch QA Learning Trailer video", exact: true }).waitFor();
    assert.equal(await page.getByRole("heading", { level: 3, name: "QA Story Adventure", exact: true }).count(), 0);
    await page.getByRole("textbox", { name: "Search programs, trailers and shorts" }).fill("");
    await page.getByRole("button", { name: "Programs", exact: true }).click();
    await page.getByRole("heading", { level: 3, name: "QA Story Adventure", exact: true }).waitFor();
    assert.equal(await page.getByRole("link", { name: "Watch QA Learning Trailer video", exact: true }).count(), 0);
    await page.screenshot({ path: `${output}/watch-390.png`, fullPage: true });
    await noOverflow();
  });
  await check("Kids Zone respects published disabled section", async () => {
    await open("/kids-zone/");
    await page.getByText("QA Kids Zone").first().waitFor();
    assert.equal(await page.locator("#birthdays").count(), 0);
    await noOverflow();
  });
  await check("Kids Champ sends existing multipart contract and tracks result", async () => {
    await open("/kids-champ/");
    await page.locator('input[name="childName"]').fill("QA Child");
    await page.locator('input[name="dateOfBirth"]').fill("2018-01-01");
    await page.locator('input[name="parentName"]').fill("QA Parent");
    await page.locator('input[name="phone"]').fill("0771234567");
    await page.locator('input[name="province"]').fill("Western");
    await page.locator('input[name="hometown"]').fill("Colombo");
    await page.locator('input[name="photo"]').setInputFiles({ name: "test.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64") });
    await page.locator('input[name="consent"]').check();
    await page.getByRole("button", { name: "Send creation", exact: true }).click();
    await page.getByText(submission.trackingCode, { exact: true }).waitFor();
    const request = requests.find(r => r.path === "/api/v1/kids-champ/submissions" && r.method === "POST");
    assert.ok(request?.body.includes('name="photo"'));
    assert.ok(request.body.includes('name="manualDetails"'));
    assert.ok(request.body.includes('name="countryCode"'));
    await page.getByPlaceholder("KC-2026-XXXXXXXXXX").fill(submission.trackingCode);
    await page.getByRole("button", { name: "Check status", exact: true }).click();
    await page.getByText("Awaiting telecast selection").last().waitFor();
    await page.screenshot({ path: `${output}/kids-champ-390.png` });
  });
  await check("Login retains POST payload and API error display", async () => {
    await open("/login/");
    await page.locator('input[name="login"]').fill("qa@example.test");
    await page.locator('input[name="password"]').fill("test-password");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await page.getByRole("alert").filter({ hasText: "QA sign-in error preserved" }).waitFor();
    const request = requests.findLast(r => r.path === "/api/v1/auth/login");
    assert.equal(request.method, "POST");
    assert.equal(JSON.parse(request.body).login, "qa@example.test");
    await noOverflow();
    await page.screenshot({ path: `${output}/login-390.png` });
  });
  await check("Birthday preview retains booking/payment restriction", async () => {
    await open("/birthdays/");
    await page.getByRole("status").filter({ hasText: "Birthday bookings and payments are not available yet" }).waitFor();
    assert.equal(await page.locator("[inert] .birthday-soft").count(), 1);
    await page.screenshot({ path: `${output}/birthday-390.png` });
    await noOverflow();
  });
  await check("Market category filtering and product detail remain usable", async () => {
    await open("/market/");
    await page.getByRole("button", { name: "Toys", exact: true }).click();
    await page.getByRole("heading", { name: "A Plus Kids Cube", exact: true }).first().waitFor();
    assert.equal(await page.locator(".mobile-product-grid").getByRole("heading", { name: "A Plus Kids Backpack" }).count(), 0);
    await page.locator(".mobile-product-grid > div").first().click();
    assert.ok(await page.getByRole("dialog").count());
    await page.keyboard.press("Escape");
    await page.screenshot({ path: `${output}/market-390.png` });
    await noOverflow();
  });
  for (const width of [320, 768, 1440]) await check(`Home visual layout at ${width}px`, async () => {
    await page.setViewportSize({ width, height: width === 1440 ? 1000 : 900 });
    await open("/");
    await page.getByRole("heading", { level: 1 }).filter({ hasText: "Little stars." }).waitFor();
    await noOverflow();
    if (width >= 1024) assert.equal(await page.locator(".mobile-topbar").isVisible(), false);
    await page.screenshot({ path: `${output}/home-${width}.png` });
  });
  for (const route of ["/watch/", "/kids-zone/", "/market/", "/about-us/", "/login/", "/register/", "/kids-champ/", "/birthdays/"]) await check(`Narrow mobile layout: ${route}`, async () => {
    await page.setViewportSize({ width: 320, height: 740 });
    await open(route);
    await noOverflow();
    await page.screenshot({ path: `${output}/${route.replaceAll("/", "")}-320.png` });
  });
  await check("Admin route excludes public presentation styles", async () => {
    await page.goto(`${baseURL}/admin/home/`);
    assert.equal(await page.locator(".public-mobile-site").count(), 0);
  });
  const unexpected = issues.filter(issue => !(issue.includes("Falkland Islands") && issue.includes("Hydration failed")));
  assert.deepEqual(unexpected, []);
} finally {
  await writeFile(`${output}/results.json`, JSON.stringify({ results, runtimeIssues: issues, requests: requests.map(({ path, method }) => ({ path, method })) }, null, 2));
  await browser.close();
}
if (results.some(result => !result.passed) || issues.some(issue => !(issue.includes("Falkland Islands") && issue.includes("Hydration failed")))) process.exitCode = 1;
