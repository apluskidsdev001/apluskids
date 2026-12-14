// Component interaction tests use only in-memory storage and API fixtures.
// No running API, credentials or database are accessed.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";

const require = createRequire(import.meta.url);
const root = new URL("../src/", import.meta.url);
const defaults = JSON.parse(fs.readFileSync(new URL("components/about_us/infoDefaults.json", root), "utf8"));
function load(file, mocks) {
  const source = ts.transpileModule(fs.readFileSync(new URL(file, root), "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const evaluatedModule = { exports: {} };
  new Function("require", "module", "exports", source)(key => key in mocks ? mocks[key] : require(key), evaluatedModule, evaluatedModule.exports);
  return evaluatedModule.exports;
}
const model = load("components/about_us/infoContent.ts", { "./infoDefaults.json": defaults });
function text(node) {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join("");
  return text(node.props.children);
}
function expand(node) {
  if (node === null || node === undefined || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map(expand);
  if (typeof node.type === "function") return expand(node.type(node.props));
  return { ...node, props: { ...node.props, children: expand(node.props.children) } };
}
function elements(node) {
  if (node === null || node === undefined || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  return [node, ...elements(node.props.children)];
}
function harness() {
  const state = [], stored = new Map(), requests = [], opened = [];
  let index = 0, loadContent, publishStatus = 200, loadStatus = 200, storageFailure = false;
  let live = structuredClone(defaults);
  const window = {
    localStorage: { getItem: key => stored.get(key) ?? null, setItem: (key, value) => { if (storageFailure) throw new Error("Browser storage is full."); stored.set(key, value); } },
    open: (...args) => { opened.push(args); return { opener: {} }; },
    confirm: () => true, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setTimeout,
  };
  const fetch = async () => new Response(JSON.stringify({ payload: JSON.stringify(live), updatedAt: "2026-11-13T01:00:00Z" }), { status: loadStatus });
  const apiFetch = async (url, options) => {
    requests.push({ url, ...options });
    if (publishStatus !== 200) return new Response("{}", { status: publishStatus });
    live = JSON.parse(JSON.parse(options.body).payload);
    return Response.json({ payload: JSON.stringify(live), updatedAt: "2026-11-13T02:00:00Z" });
  };
  const Component = load("components/admin/InfoPageAdmin.tsx", {
    react: { ...React,
      useState(initial) { const current = index++; if (!(current in state)) state[current] = initial; return [state[current], value => { state[current] = typeof value === "function" ? value(state[current]) : value; }]; },
      useCallback(callback) { loadContent = callback; return callback; },
      useEffect() {}, useRef: () => ({ current: null }),
    },
    "@/utils/auth": { apiFetch, resolveApiBaseUrl: () => "http://fixture-only" },
    "@/utils/sitePath": { sitePath: path => path },
    "@/components/about_us/infoContent": model,
    "./MediaUploadField": () => null,
  }).default;
  function render() { index = 0; return expand(Component()); }
  function find(predicate) { const found = elements(render()).find(predicate); assert.ok(found, "Expected a matching editor control"); return found; }
  const button = name => find(node => node.type === "button" && text(node) === name);
  const field = id => find(node => node.props.id === `info-${id}`);
  render();
  return {
    window, fetch, stored, requests, opened, render, button, field,
    load: () => loadContent(),
    set publishStatus(value) { publishStatus = value; },
    set loadStatus(value) { loadStatus = value; },
    set storageFailure(value) { storageFailure = value; },
  };
}
async function run(callback) {
  const app = harness();
  const previousWindow = globalThis.window, previousFetch = globalThis.fetch;
  globalThis.window = app.window; globalThis.fetch = app.fetch;
  try { await app.load(); await callback(app); }
  finally { globalThis.window = previousWindow; globalThis.fetch = previousFetch; }
}
test("editing, undo, cancel and saving a draft use the actual editor controls", () => run(async app => {
  assert.ok(text(app.render()).includes("View mode."));
  app.button("Edit page").props.onClick();
  app.field("hero-title").props.onChange({ target: { value: "Edited title" } });
  app.button("Undo").props.onClick();
  assert.equal(app.field("hero-title").props.value, defaults.hero.title);
  app.field("hero-title").props.onChange({ target: { value: "Cancelled title" } });
  app.button("Cancel").props.onClick();
  assert.equal(app.field("hero-title").props.value, defaults.hero.title);
  app.button("Edit page").props.onClick();
  app.field("hero-title").props.onChange({ target: { value: "Saved title" } });
  app.button("Save draft").props.onClick();
  assert.equal(JSON.parse(app.stored.get(model.INFO_DRAFT_KEY)).hero.title, "Saved title");
  assert.ok(text(app.render()).includes("Draft saved in this browser."));
  assert.equal(app.requests.length, 0);
}));
test("successful publication sends a complete page and returns to view mode", () => run(async app => {
  app.button("Edit page").props.onClick();
  app.field("hero-title").props.onChange({ target: { value: "Published title" } });
  await app.button("Publish page").props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.requests.length, 1);
  assert.equal(app.requests[0].method, "PUT");
  assert.equal(JSON.parse(JSON.parse(app.requests[0].body).payload).hero.title, "Published title");
  assert.ok(text(app.render()).includes("Info page published."));
  assert.ok(text(app.render()).includes("View mode."));
}));
test("publication failure retains the draft and leaves editing available", () => run(async app => {
  app.publishStatus = 503;
  app.button("Edit page").props.onClick();
  app.field("hero-title").props.onChange({ target: { value: "Retained title" } });
  app.button("Publish page").props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(JSON.parse(app.stored.get(model.INFO_DRAFT_KEY)).hero.title, "Retained title");
  assert.ok(text(app.render()).includes("Publishing failed."));
  assert.ok(app.button("Save draft"));
}));
test("invalid drafts and browser-storage failures prevent API writes", () => run(async app => {
  app.button("Edit page").props.onClick();
  app.field("hero-title").props.onChange({ target: { value: "" } });
  app.button("Publish page").props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.requests.length, 0);
  assert.equal(app.stored.size, 0);
  assert.ok(text(app.render()).includes("cannot be empty"));
  app.field("hero-title").props.onChange({ target: { value: "Valid title" } });
  app.storageFailure = true;
  app.button("Publish page").props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.requests.length, 0);
  assert.ok(text(app.render()).includes("Browser storage is full"));
}));
test("preview saves the draft and uses the selected section anchor", () => run(async app => {
  app.button("05In the community").props.onClick();
  app.button("Preview draft ↗").props.onClick();
  assert.ok(app.stored.has(model.INFO_DRAFT_KEY));
  assert.equal(app.opened[0][0], "/about-us?adminPreview=1#in-the-community");
  assert.equal(app.requests.length, 0);
}));
test("backend load failures are shown with retry instead of authoring defaults", () => run(async app => {
  app.loadStatus = 503;
  await app.load();
  assert.ok(text(app.render()).includes("Unable to load the published Info page"));
  assert.equal(app.requests.length, 0);
}));
