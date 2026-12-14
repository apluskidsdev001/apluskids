// Exercises the interactive noise-to-A+ logo canvas intro without browser network requests.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import React from "react";

const require = createRequire(import.meta.url);
const root = new URL("../src/components/about_us/", import.meta.url);
const defaults = JSON.parse(fs.readFileSync(new URL("infoDefaults.json", root), "utf8"));

function load(name, mocks = {}, append = "") {
  const compiled = ts.transpileModule(fs.readFileSync(new URL(name, root), "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const mod = { exports: {} };
  new Function("require", "module", "exports", compiled + append)(
    key => key in mocks ? mocks[key] : require(key),
    mod,
    mod.exports,
  );
  return mod.exports;
}

function elements(node) {
  return Array.isArray(node)
    ? node.flatMap(elements)
    : React.isValidElement(node)
      ? [node, ...elements(node.props.children)]
      : [];
}

function environment({ enabled = true, ready = true } = {}) {
  const previous = { window: globalThis.window, IntersectionObserver: globalThis.IntersectionObserver };
  const effects = [], frames = new Map(), timers = new Map(), listeners = new Map(), sectionListeners = new Map(), attributes = new Map();
  let nextId = 1, observer, drawnArcs = 0;
  const rect = { top: 0, left: 0, bottom: 800, width: 1200, height: 800 };

  globalThis.window = {
    scrollY: 1200,
    innerHeight: 900,
    devicePixelRatio: 1,
    addEventListener(name, callback) { listeners.set(name, callback); },
    removeEventListener(name) { listeners.delete(name); },
    requestAnimationFrame(callback) { const id = nextId++; frames.set(id, callback); return id; },
    cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout(callback, delay) { const id = nextId++; timers.set(id, { callback, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
  };
  globalThis.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; this.disconnected = false; observer = this; }
    observe() {}
    disconnect() { this.disconnected = true; }
  };

  const { WhoWeAre } = load("AboutUsPage.tsx", {
    react: { ...React, useRef: current => ({ current }), useEffect: effect => effects.push(effect) },
    "next/image": () => null,
    "next/link": () => null,
    "@/utils/sitePath": { sitePath: value => value },
    "@/utils/safeUrl": load("../../utils/safeUrl.ts", { "@/utils/sitePath": { sitePath: value => value } }),
    "@/components/layout/SocialPlatformIcons": load("../layout/SocialPlatformIcons.tsx"),
    "./InfoContentProvider": { useInfoContent: () => defaults },
    "./InfoMotion": { useInfoMotion: () => ({ enabled, ready }) },
    "./aboutUsData": load("aboutUsData.ts"),
    "./infoAnimation": {},
    "./clientNetworkLayout": load("clientNetworkLayout.ts"),
    "./AboutUsPage.module.css": new Proxy({}, { get: (_, key) => key === "__esModule" ? false : String(key) }),
  }, "\nexports.WhoWeAre = WhoWeAre;");

  const nodes = elements(WhoWeAre());
  const section = nodes.find(node => node.type === "section");
  const canvas = nodes.find(node => node.type === "canvas");
  const fakeCtx = {
    setTransform() {},
    clearRect() {},
    fillRect() {},
    createRadialGradient() { return { addColorStop() {} }; },
    beginPath() {},
    arc() { drawnArcs++; },
    moveTo() {},
    lineTo() {},
    fill() {},
    stroke() {},
    set fillStyle(_) {},
    set strokeStyle(_) {},
    set lineWidth(_) {},
    set lineCap(_) {},
  };

  let capturedPointerId = null;
  section.props.ref.current = {
    getBoundingClientRect: () => rect,
    setAttribute: (name, value) => attributes.set(name, value),
    removeAttribute: (name) => attributes.delete(name),
    setPointerCapture: (id) => { capturedPointerId = id; },
    releasePointerCapture: (id) => { if (capturedPointerId === id) capturedPointerId = null; },
    addEventListener(name, callback) { sectionListeners.set(name, callback); },
    removeEventListener(name) { sectionListeners.delete(name); },
  };
  canvas.props.ref.current = { getContext: () => fakeCtx, width: 0, height: 0 };

  const cleanups = effects.map(effect => effect());
  return {
    nodes, canvas, frames, timers, listeners, sectionListeners, attributes,
    get capturedPointerId() { return capturedPointerId; },
    get drawnArcs() { return drawnArcs; },
    get observer() { return observer; },
    visible(value) { observer.callback([{ isIntersecting: value, intersectionRatio: value ? 0.5 : 0 }]); },
    step(now = performance.now() + 16) { const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback(now)); },
    dispose() { cleanups.forEach(cleanup => cleanup?.()); Object.assign(globalThis, previous); },
  };
}

test("renders interactive A+ logo canvas without visible intro video text while keeping accessible heading", () => {
  const env = environment();
  try {
    assert.equal(env.nodes.filter(n => n.type === "video").length, 0);
    assert.equal(env.canvas.props.className, "whoWeAreAmbientCanvas");
    assert.ok(fs.existsSync(new URL("../public/images/about_us/profile/aplus-tv-full-logo.webp", import.meta.url)));
    assert.ok(env.nodes.some(n => n.type === "h2" && n.props.children === defaults.whoWeAre.title));
    assert.ok(env.sectionListeners.has("pointermove"));
    assert.ok(env.sectionListeners.has("pointerdown"));
    assert.ok(env.sectionListeners.has("pointerup"));
    assert.ok(env.sectionListeners.has("pointerleave"));
  } finally { env.dispose(); }
});

test("starts particle animation on entry, responds to cursor interaction, pauses off screen, and cleans up", () => {
  const env = environment();
  try {
    env.visible(true);
    assert.ok(env.frames.size > 0);
    env.sectionListeners.get("pointermove")({ clientX: 600, clientY: 400 });
    env.sectionListeners.get("pointerdown")({ clientX: 600, clientY: 400, pointerId: 1, button: 0 });
    assert.equal(env.attributes.get("data-stretching"), "true");
    assert.equal(env.capturedPointerId, 1);
    env.sectionListeners.get("pointermove")({ clientX: 700, clientY: 410, pointerId: 1 });
    assert.equal(env.attributes.get("data-stretching"), "true");
    // Stretching beyond the larger random limit automatically releases and snaps back
    env.sectionListeners.get("pointermove")({ clientX: 1180, clientY: 410, pointerId: 1 });
    assert.equal(env.attributes.has("data-stretching"), false);
    assert.equal(env.capturedPointerId, null);
    // Holding a stretch for more than 4 seconds triggers the supernova blast and releases stretch
    env.sectionListeners.get("pointerdown")({ clientX: 600, clientY: 400, pointerId: 2, button: 0 });
    env.sectionListeners.get("pointermove")({ clientX: 660, clientY: 410, pointerId: 2 });
    assert.equal(env.attributes.get("data-stretching"), "true");
    env.step(performance.now() + 4150);
    assert.equal(env.attributes.has("data-stretching"), false);
    assert.equal(env.capturedPointerId, null);
    assert.ok(env.frames.size > 0);
    env.visible(false);
    assert.equal(env.frames.size, 0);
    assert.ok(env.listeners.has("aplus-theme-changed"));
  } finally { env.dispose(); }
  assert.equal(env.frames.size, 0);
  assert.equal(env.listeners.size, 0);
  assert.equal(env.sectionListeners.size, 0);
  assert.ok(env.observer.disconnected);
});

test("pausing page animations draws a single static settled frame with no animation loop", () => {
  const env = environment({ enabled: false });
  try {
    assert.equal(env.frames.size, 0);
    assert.equal(env.observer, undefined);
    assert.equal(env.sectionListeners.size, 0);
    assert.ok(env.drawnArcs > 0);
  } finally { env.dispose(); }
});

test("intro motion waits for page readiness", () => {
  const env = environment({ ready: false });
  try {
    assert.equal(env.frames.size, 0);
    assert.equal(env.observer, undefined);
    assert.equal(env.listeners.size, 0);
  } finally { env.dispose(); }
});
