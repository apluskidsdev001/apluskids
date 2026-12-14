// Run with node --test scripts/test-header-navigation.mjs. No browser or database required.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
const loadDependency = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/components/taskBar");
function load(file, mocks) {
  const source = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", source)(name => name in mocks ? mocks[name] : loadDependency(name), loaded, loaded.exports);
  return loaded.exports;
}
const catalog = load("navigationItems.ts", {});
const settings = load("useHeaderNavigation.ts", { "./navigationItems": catalog, "@/utils/auth": {} });
function render(items, width = 1600) {
  const component = load("TaskBar.tsx", {
    react: { ...React, useState: value => [typeof value === "number" ? width : value, () => {}] },
    "next/image": props => { const imageProps = { ...props }; delete imageProps.priority; return React.createElement("img", imageProps); },
    "next/dynamic": () => () => null,
    "next/link": ({ children, ...props }) => React.createElement("a", props, children),
    "next/navigation": { usePathname: () => "/" },
    "@/utils/sitePath": { sitePath: p => p },
    "@/components/profile/ProfileDashboard": () => null,
    "@/components/auth/LoginPage": () => null,
    "@/components/auth/RegisterPage": () => null,
    "./navigationItems": catalog,
    "./useHeaderNavigation": { useHeaderNavigation: () => ({ configuration: settings.parseNavigation(items), ready: true }) },
  }).default;
  return renderToStaticMarkup(React.createElement(component));
}
const without = (...ids) => settings.defaults.filter(item => !ids.includes(item.id));
test("Watch disappears from both desktop and mobile, and restores its original icon and route", () => {
  const hidden = render(without("watch"));
  assert.equal(hidden.includes("/icons/taskBar/watch.png"), false);
  const restored = render(settings.defaults);
  assert.equal((restored.match(/src="\/icons\/taskBar\/watch.png"/g) || []).length, 2);
  assert.ok(restored.includes('href="/watch"'));
});
test("main ordering applies to desktop and mobile", () => {
  const ordered = settings.defaults.map(item => ({ ...item, displayOrder: item.id === "watch" ? 0 : item.id === "home" ? 1 : item.displayOrder }));
  const html = render(ordered);
  const desktop = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
  const mobile = html.slice(html.indexOf('<nav aria-label="Mobile navigation"'));
  for (const section of [desktop, mobile]) assert.ok(section.indexOf("/icons/taskBar/watch.png") < section.indexOf("/icons/taskBar/home.webp"));
});
test("action visibility and empty navigation do not leave empty mobile buttons", () => {
  const hidden = render(without("search", "live", "profile", "info"));
  for (const icon of ["search", "live", "profile", "info"]) assert.equal(hidden.includes(`/icons/taskBar/${icon}.png`), false);
  assert.equal(hidden.includes('aria-label="Open menu"'), false);
  const empty = render([]);
  assert.equal(empty.includes('<nav aria-label="Mobile navigation"'), false);
  assert.equal(empty.includes('aria-label="Open menu"'), false);
  assert.ok(empty.includes('aria-label="A Plus Kids home"'));
});
test("disabled overflow entries do not create a menu", () => {
  assert.equal(render(without("profile", "live", "search", "info"), 1200).includes('aria-label="Open menu"'), false);
});
test("unsafe destinations, unknown identifiers and duplicates are rejected", () => {
  for (const bad of [[{ ...settings.defaults[0], destination: "javascript:alert(1)" }], [{ ...settings.defaults[0], id: "injected" }], [settings.defaults[0], settings.defaults[0]]]) assert.throws(() => settings.parseNavigation(bad));
  assert.deepEqual(settings.parseNavigation([]), []);
});
