// Isolated browser regression: all API reads/writes are intercepted fixtures.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const requireDependency = createRequire(import.meta.url);
const { chromium } = requireDependency(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.env.MOBILE_QA_URL || "http://localhost:3000";
const schedule = Object.fromEntries(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(day => [day, [
  { id: `${day}-a`, time: "06:00", title: "QA First" },
  { id: `${day}-b`, time: "07:00", title: "QA Second" },
  { id: `${day}-c`, time: "08:00", title: "QA Third" },
]]));
const stored = new Map(Object.entries({
  "aplus-published-watch-categories": [{ id: "stories", name: "Stories", icon: "Book", active: true }, { id: "education", name: "Education", icon: "Study", active: true }],
  "aplus-published-watch-videos": [{ id: "qa-video", title: "QA Story", youtubeUrl: "https://www.youtube.com/watch?v=5U8KT4cPSe8", type: "Program", category: "Stories", active: true }],
  "aplus-published-watch-schedule": schedule,
}));
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, hasTouch: true });
const publishes = [];
await context.route("**/api/v1/**", async route => {
  const req = route.request(), path = new URL(req.url()).pathname;
  if (path === "/api/v1/health") return route.fulfill({ json: { status: "UP" } });
  if (path === "/api/v1/admin/session") return route.fulfill({ json: { roles: ["ROLE_ADMIN"] } });
  if (path.startsWith("/api/v1/admin/site-content/") && req.method() === "PUT") {
    const key = path.split("/").at(-1), body = req.postDataJSON();
    assert.equal(typeof body.payload, "string");
    stored.set(key, JSON.parse(body.payload)); publishes.push(key);
    return route.fulfill({ json: { payload: body.payload, updatedAt: new Date().toISOString() } });
  }
  if (path.startsWith("/api/v1/site-content/")) {
    const value = stored.get(path.split("/").at(-1));
    return route.fulfill({ status: value === undefined ? 404 : 200, json: value === undefined ? {} : { payload: JSON.stringify(value) } });
  }
  if (path === "/api/v1/admin/site-media" && req.method() === "POST") return route.fulfill({ json: { url: "/api/v1/site-media/11111111-1111-1111-1111-111111111111.mp4", contentType: "video/mp4", size: 16 } });
  return route.fulfill({ status: 404, json: {} });
});
const admin = await context.newPage();
const publicPage = await context.newPage();
async function open(page, path) {
  await page.goto(`${base}${path}`);
  await page.waitForFunction(() => !document.querySelector('[aria-label="Loading A Plus Kids"]'));
}
async function publish() {
  await admin.getByRole("button", { name: "Publish", exact: true }).click();
  await admin.getByText("Watch page published.", { exact: true }).waitFor();
}
async function order() { return admin.locator("[data-schedule-id]").evaluateAll(rows => rows.map(row => row.dataset.scheduleId)); }
async function drag(source, target, touch = false) {
  const handle = admin.locator(`[data-schedule-id="${source}"]`).getByRole("button", { name: /Drag to reorder/ });
  await handle.scrollIntoViewIfNeeded();
  const from = await handle.boundingBox(), to = await admin.locator(`[data-schedule-id="${target}"]`).boundingBox();
  const x1 = from.x + from.width / 2, y1 = from.y + from.height / 2, x2 = to.x + 180, y2 = to.y + to.height / 2;
  if (touch) {
    const session = await context.newCDPSession(admin);
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1 }] });
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x2, y: y2 }] });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await session.detach();
  } else {
    await admin.mouse.move(x1, y1); await admin.mouse.down();
    await admin.mouse.move(x2, y2, { steps: 10 }); await admin.mouse.up();
  }
}
try {
  await open(admin, "/admin/watch/");
  await admin.getByRole("button", { name: "TV Schedule", exact: true }).click();
  await admin.locator('[data-schedule-id="Monday-a"]').waitFor();
  await drag("Monday-a", "Monday-c");
  assert.deepEqual(await order(), ["Monday-b", "Monday-c", "Monday-a"]);
  await drag("Monday-a", "Monday-b", true);
  assert.deepEqual(await order(), ["Monday-a", "Monday-b", "Monday-c"]);
  await drag("Monday-c", "Monday-a");
  await admin.reload();
  await admin.getByRole("button", { name: "TV Schedule", exact: true }).click();
  await admin.locator('[data-schedule-id="Monday-c"]').waitFor();
  assert.deepEqual(await order(), ["Monday-c", "Monday-a", "Monday-b"]);
  await publish();
  assert.deepEqual(stored.get("aplus-published-watch-schedule").Monday.map(row => row.id), ["Monday-c", "Monday-a", "Monday-b"]);
  assert.deepEqual(stored.get("aplus-published-watch-schedule").Tuesday.map(row => row.id), ["Tuesday-a", "Tuesday-b", "Tuesday-c"]);
  console.log("PASS mouse/touch schedule dragging, draft reload, publish order and other-day isolation");

  await open(publicPage, "/watch/");
  await publicPage.getByRole("button", { name: "Schedules", exact: true }).click();
  await publicPage.locator('[data-schedule-day="Monday"]').click();
  await publicPage.locator('[data-schedule-id="Monday-c"]').waitFor();
  assert.deepEqual(await publicPage.locator("[data-schedule-id]").evaluateAll(rows => rows.map(row => row.dataset.scheduleId)), ["Monday-c", "Monday-a", "Monday-b"]);
  console.log("PASS published weekly schedule displays saved drag order");

  await admin.getByRole("button", { name: "Categories", exact: true }).click();
  const stories = admin.locator("article").filter({ has: admin.getByRole("heading", { name: "Stories", exact: true }) });
  await stories.getByRole("button", { name: "Edit", exact: true }).click();
  await admin.getByLabel("Category name", { exact: true }).fill("Storytime");
  await admin.getByRole("button", { name: "Update category", exact: true }).click();
  assert.equal(stored.get("aplus-published-watch-categories")[0].name, "Stories", "Draft must not publish automatically");
  await publish();
  assert.equal(stored.get("aplus-published-watch-categories")[0].name, "Storytime");
  assert.equal(stored.get("aplus-published-watch-videos")[0].category, "Storytime");
  await open(publicPage, "/watch/");
  await publicPage.getByRole("button", { name: /Storytime/ }).waitFor();
  await publicPage.getByRole("button", { name: /Storytime/ }).click();
  await publicPage.getByRole("heading", { level: 3, name: "QA Story", exact: true }).waitFor();
  assert.equal(await publicPage.getByRole("button", { name: /Stories/ }).count(), 0);
  console.log("PASS category rename publishes and assigned videos remain in the renamed filter");

  await admin.getByRole("button", { name: "Videos", exact: true }).click();
  assert.equal(await admin.getByRole("combobox", { name: "Video category", exact: true }).inputValue(), "Storytime");
  await admin.getByLabel("Video title", { exact: true }).fill("QA New Video");
  await admin.getByLabel("Upload Video", { exact: true }).setInputFiles({ name: "clip.mp4", mimeType: "video/mp4", buffer: Buffer.from([0, 0, 0, 16, 102, 116, 121, 112, 0, 0, 0, 0]) });
  await admin.getByText("clip.mp4", { exact: true }).waitFor();
  await admin.getByRole("button", { name: "Add video", exact: true }).click();
  await publish();
  assert.equal(stored.get("aplus-published-watch-videos").find(item => item.title === "QA New Video").category, "Storytime");
  console.log("PASS new video saves the displayed category after rename");

  stored.set("aplus-published-watch-categories", [{ id: "new-category", name: "Fresh Category", icon: "New", active: true }]);
  await publicPage.evaluate(() => window.dispatchEvent(new Event("focus")));
  await publicPage.getByRole("button", { name: /Fresh Category/ }).waitFor();
  assert.equal(await publicPage.getByRole("button", { name: "All", exact: true, pressed: true }).count(), 1);
  stored.set("aplus-published-watch-categories", []);
  stored.set("aplus-published-watch-videos", []);
  await publicPage.evaluate(() => window.dispatchEvent(new Event("focus")));
  await publicPage.getByRole("button", { name: /Fresh Category/ }).waitFor({ state: "detached" });
  assert.equal(await publicPage.getByRole("button", { name: /Education|Songs & Rhymes|Stories/ }).count(), 0);
  await publicPage.getByRole("heading", { level: 3, name: "QA Story", exact: true }).waitFor({ state: "detached" });
  console.log("PASS focus refresh, removed selection reset and empty categories/videos remain empty");
  await admin.evaluate(() => { localStorage.removeItem("aplus-admin-watch-categories"); localStorage.removeItem("aplus-admin-watch-videos"); });
  await admin.reload();
  await admin.getByRole("button", { name: "Categories", exact: true }).click();
  assert.equal(await admin.locator("article").count(), 0);
  console.log("PASS admin with no local draft loads the current published category settings");
  assert.ok(publishes.includes("aplus-published-watch-categories"));
} catch (error) {
  await admin.screenshot({ path: `${process.env.TEMP || "."}/watch-admin-failure.png` }).catch(() => {});
  await publicPage.screenshot({ path: `${process.env.TEMP || "."}/watch-public-failure.png` }).catch(() => {});
  throw error;
} finally { await browser.close(); }
