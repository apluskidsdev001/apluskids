import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchPublishedContent } from "../src/components/admin/publishedContent.ts";

function respond(t, response) { t.mock.method(globalThis, "fetch", async () => response); }
test("published empty lists remain empty and requests bypass caches", async t => {
  const mock = t.mock.method(globalThis, "fetch", async (_url, options) => {
    assert.equal(options.cache, "no-store");
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json({payload: "[]"});
  });
  assert.equal(await fetchPublishedContent("http://backend", "aplus-published-watch-videos"), "[]");
  assert.equal(mock.mock.callCount(), 1);
});
test("unpublished content produces a publishing instruction", async t => {
  respond(t, new Response(null, {status: 404}));
  await assert.rejects(fetchPublishedContent("http://backend", "aplus-published-home-hero"), /not been published/);
});
test("backend failures never return defaults", async t => {
  respond(t, new Response(null, {status: 503}));
  await assert.rejects(fetchPublishedContent("http://backend", "aplus-published-watch-videos"), /Unable to load/);
});
test("disconnected backend never returns cached browser data", async t => {
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("fetch failed"); });
  await assert.rejects(fetchPublishedContent("http://backend", "aplus-published-watch-videos"));
});
for (const payload of ["null", "bad JSON", "{}", '[{"id":"bad"}]']) test(`invalid video content is rejected: ${payload}`, async t => {
  respond(t, Response.json({payload}));
  await assert.rejects(fetchPublishedContent("http://backend", "aplus-published-watch-videos"), /invalid/);
});
test("incomplete hero payload is rejected", async t => {
  respond(t, Response.json({payload: "{}"}));
  await assert.rejects(fetchPublishedContent("http://backend", "aplus-published-home-hero"), /invalid/);
});
test("invalid response envelope is rejected", async t => {
  respond(t, new Response("not json"));
  await assert.rejects(fetchPublishedContent("http://backend", "aplus-published-watch-videos"), /invalid/);
});

const adminWatchCopy = {
  pageTitle: "Our programs", pageDescription: "Published description",
  programsTitle: "Programs", trailersTitle: "Trailers", categoriesTitle: "Categories",
};
test("accepts the five text fields published by Watch admin without requiring interface labels", async t => {
  const payload = JSON.stringify(adminWatchCopy);
  respond(t, Response.json({payload}));
  assert.equal(await fetchPublishedContent("http://backend", "aplus-published-watch-copy"), payload);
});
test("rejects Watch text missing an admin-managed field", async t => {
  const { pageTitle, ...incomplete } = adminWatchCopy;
  respond(t, Response.json({payload: JSON.stringify(incomplete)}));
  await assert.rejects(fetchPublishedContent("http://backend", "aplus-published-watch-copy"), /invalid/);
});
test("preserves intentionally blank admin-managed text", async t => {
  const payload = JSON.stringify({...adminWatchCopy, pageDescription: ""});
  respond(t, Response.json({payload}));
  assert.equal(await fetchPublishedContent("http://backend", "aplus-published-watch-copy"), payload);
});
