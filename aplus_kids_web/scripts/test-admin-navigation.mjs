import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const root = new URL("../src/components/admin/", import.meta.url);
function load(name, mocks = {}) {
  const compiled = ts.transpileModule(fs.readFileSync(new URL(name, root), "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
  const evaluated = { exports: {} };
  new Function("require", "module", "exports", compiled)(key => key in mocks ? mocks[key] : require(key), evaluated, evaluated.exports);
  return evaluated.exports;
}
const navigation = load("adminNavigation.ts");
const dialog = load("AdminDialog.tsx");
const mocks = {
  "next/image": ({ priority, ...props }) => { void priority; return React.createElement("img", props); },
  "next/link": ({ children, ...props }) => React.createElement("a", props, children),
  "@/utils/sitePath": { sitePath: value => value },
  "./AdminDialog": dialog,
  "./adminNavigation": navigation,
};
const Mobile = load("AdminMobileNavigation.tsx", mocks);

test("all admin pages remain available and bottom navigation has four unique destinations", () => {
  const paths = navigation.adminNavigation.map(item => item.href);
  assert.equal(new Set(paths).size, 13);
  assert.ok(paths.includes("/admin/youtube"));
  assert.ok(paths.includes("/admin/email"));
  assert.ok(paths.includes("/admin"));
  assert.ok(paths.includes("/admin/home"));
  assert.equal(navigation.mobileAdminNavigation.length, 4);
  assert.equal(new Set(navigation.mobileAdminNavigation.map(item => item.href)).size, 4);
  for (const item of navigation.adminNavigation) assert.ok(fs.existsSync(new URL(`../public${item.icon}`, import.meta.url)), `Missing icon: ${item.icon}`);
});

test("dashboard, nested routes and trailing slashes highlight only the correct destination", () => {
  for (const [pathname, expected] of [["/admin/", "/admin"], ["/admin/home/", "/admin/home"], ["/admin/kids-champ/", "/admin/kids-champ"], ["/admin/account-management/records", "/admin/account-management"]]) {
    const active = navigation.adminNavigation.filter(item => navigation.isAdminRouteActive(pathname, item.href));
    assert.deepEqual(active.map(item => item.href), [expected]);
  }
  assert.equal(navigation.isAdminRouteActive("/admin/watch-other", "/admin/watch"), false);
});

test("bottom navigation exposes the selected route, and More holds the complete menu", () => {
  for (const pathname of ["/admin/", "/admin/watch/", "/admin/info/"]) {
    const html = renderToStaticMarkup(React.createElement(Mobile.default, { pathname }));
    const bar = html.slice(0, html.indexOf("</nav>"));
    assert.ok(bar.includes('aria-label="Mobile admin navigation"'));
    assert.equal((bar.match(/<a /g) || []).length, 4);
    assert.ok(bar.includes('aria-label="More admin pages"'));
    assert.ok(bar.includes('aria-expanded="false"'));
    assert.equal((bar.match(/aria-current="page"/g) || []).length, pathname.includes("/info/") ? 0 : 1);
    assert.ok(html.includes('aria-label="All admin pages"'));
    for (const item of navigation.adminNavigation) assert.ok(html.includes(`href="${item.href}"`));
  }
});

function renderShell(access, connection = "online") {
  let stateIndex = 0;
  const Shell = load("AdminShell.tsx", {
    ...mocks,
    react: { ...React, useState: initial => [stateIndex++ === 0 ? access : stateIndex === 2 ? connection : initial, () => {}] },
    "next/navigation": { usePathname: () => "/admin/watch/", useRouter: () => ({ replace() {} }) },
    "@/utils/auth": {},
    "./AdminMobileNavigation": Mobile,
  }).default;
  return renderToStaticMarkup(React.createElement(Shell, null, React.createElement("p", null, "Protected admin content")));
}

test("navigation and protected content render only after administrator access is allowed", () => {
  for (const access of ["checking", "forbidden"]) {
    const html = renderShell(access);
    assert.ok(!html.includes("Protected admin content"));
    assert.ok(!html.includes('aria-label="Mobile admin navigation"'));
    assert.ok(!html.includes("data-admin-content"));
  }
  const allowed = renderShell("allowed");
  assert.ok(allowed.includes("Protected admin content"));
  assert.ok(allowed.includes("data-admin-content"));
  assert.ok(allowed.includes('aria-label="Mobile admin navigation"'));
});

test("connection failures keep the recovery view without exposing protected content", () => {
  const html = renderShell("checking", "offline");
  assert.ok(html.includes("Admin server unavailable"));
  assert.ok(html.includes("Try again"));
  assert.ok(!html.includes("Protected admin content"));
});
