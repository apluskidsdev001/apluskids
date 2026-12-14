import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import React from "react";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = new URL("../src/components/about_us/", import.meta.url);
const defaults = JSON.parse(fs.readFileSync(new URL("infoDefaults.json", root), "utf8"));
function load(name, mocks = {}, extra = "") {
  const source = fs.readFileSync(new URL(name, root), "utf8");
  const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const evaluatedModule = { exports: {} };
  new Function("require", "module", "exports", compiled + extra)(key => key in mocks ? mocks[key] : require(key), evaluatedModule, evaluatedModule.exports);
  return evaluatedModule.exports;
}
const layout = load("clientNetworkLayout.ts");
function loadClients(react = React, enabled = true) {
  return load("AboutUsPage.tsx", {
    react,
    "next/image": () => null,
    "next/link": () => null,
    "@/components/illustrations/CreativeScene": () => React.createElement("svg", { "aria-hidden": true, "data-creative-scene": true }),
    "@/utils/sitePath": { sitePath: path => path },
    "@/utils/safeUrl": load("../../utils/safeUrl.ts", { "@/utils/sitePath": { sitePath: path => path } }),
    "@/components/layout/SocialPlatformIcons": load("../layout/SocialPlatformIcons.tsx", { react }),
    "./InfoContentProvider": { useInfoContent: () => defaults },
    "./InfoMotion": { useInfoMotion: () => ({ enabled, ready: true }) },
    "./aboutUsData": load("aboutUsData.ts"),
    "./AboutUsPage.module.css": new Proxy({}, { get: (_target, key) => key === "__esModule" ? false : String(key) }),
    "./infoAnimation": {},
    "./clientNetworkLayout": layout,
  }, "\nexports.ClientNetwork = ClientNetwork; exports.logos = CLIENT_LOGO_DATA;");
}
const logos = loadClients().logos;

function assertFits(tiles, width, height) {
  assert.equal(tiles.length, logos.length);
  tiles.forEach((tile, index) => {
    assert.ok(Object.values(tile).every(Number.isFinite));
    assert.ok(tile.width > 0 && tile.height > 0);
    assert.ok(Math.abs(tile.x) + tile.width / 2 <= width / 2, `Logo ${index} exceeds the board width`);
    assert.ok(Math.abs(tile.y) + tile.height / 2 <= height / 2, `Logo ${index} exceeds the board height`);
    assert.ok(Math.abs(tile.width / tile.height - logos[index].normW / logos[index].normH) < 0.000001);
  });
}

test("all 73 logos fit phone and tablet boards without overlap or distorted proportions", () => {
  assert.equal(logos.length, 73);
  for (const [width, height] of [[288, 360], [337, 500], [351, 557], [432, 600], [690, 600], [900, 400]]) {
    const { tiles } = layout.getClientLogoLayout(logos, width, height, true);
    assertFits(tiles, width, height);
    for (let i = 0; i < tiles.length; i++) {
      for (let j = i + 1; j < tiles.length; j++) {
        const a = tiles[i], b = tiles[j];
        assert.ok(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2, `Logos ${i} and ${j} overlap at ${width}px`);
      }
    }
    const top = Math.min(...tiles.map(tile => tile.y - tile.height / 2));
    const bottom = Math.max(...tiles.map(tile => tile.y + tile.height / 2));
    assert.ok(bottom - top > height * 0.7, "Mobile logos must fill the board height");
  }
});

test("desktop keeps the existing cloud positions and logo scale", () => {
  const { tiles, radius } = layout.getClientLogoLayout(logos, 1200, 600, false);
  const scale = Math.min(1200 / 1280, 600 / 616) * 0.94;
  assert.equal(radius, 255);
  tiles.forEach((tile, index) => {
    assert.equal(tile.x, logos[index].relX * scale);
    assert.equal(tile.y, logos[index].relY * scale);
    assert.equal(tile.width, logos[index].normW * scale);
    assert.equal(tile.height, logos[index].normH * scale);
  });
});

function elements(node) {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!React.isValidElement(node)) return [];
  return [node, ...elements(node.props.children)];
}

function environment({ enabled = true, desktop = false } = {}) {
  const previous = { window: globalThis.window, ResizeObserver: globalThis.ResizeObserver, IntersectionObserver: globalThis.IntersectionObserver };
  const refs = [], effects = [], frames = new Map(), captured = new Set();
  const rect = { left: 20, top: 100, width: 351, height: 557 };
  let nextFrame = 1, resize, visibility, now = performance.now();
  globalThis.window = {
    scrollX: 0, scrollY: 0,
    matchMedia: () => ({ matches: desktop }),
    requestAnimationFrame(callback) { const id = nextFrame++; frames.set(id, callback); return id; },
    cancelAnimationFrame(id) { frames.delete(id); },
  };
  globalThis.ResizeObserver = class {
    constructor(callback) { resize = callback; }
    observe() {}
    disconnect() {}
  };
  globalThis.IntersectionObserver = class {
    constructor(callback) { visibility = callback; }
    observe() {}
    disconnect() {}
  };
  const { ClientNetwork } = loadClients({
    ...React,
    useRef(current) { const ref = { current }; refs.push(ref); return ref; },
    useEffect(effect) { effects.push(effect); },
  }, enabled);
  const nodes = elements(ClientNetwork());
  const board = nodes.find(node => node.props.className === "clientNetworkBoard");
  board.props.ref.current = { getBoundingClientRect: () => rect };
  const tiles = nodes.filter(node => node.props.className === "clientLogoTile").map(node => {
    const element = { style: { ...node.props.style } };
    node.props.ref(element);
    return element;
  });
  const cleanups = effects.map(effect => effect());
  const handlers = nodes.find(node => node.props.className === "clientNetworkDashedBox").props;
  const target = {
    setPointerCapture(id) { captured.add(id); },
    hasPointerCapture: id => captured.has(id),
    releasePointerCapture(id) { captured.delete(id); },
  };
  return {
    handlers, tiles, frames, captured, rect,
    state: refs.find(ref => ref.current?.activeTiles).current,
    event(overrides = {}) { return { pointerId: 1, pointerType: "touch", isPrimary: true, clientX: 100, clientY: 200, currentTarget: target, ...overrides }; },
    resize() { resize(); },
    hide() { visibility([{ isIntersecting: false }]); },
    step(count = 1) {
      for (let i = 0; i < count; i++) {
        now += 16;
        const callbacks = [...frames.values()]; frames.clear();
        callbacks.forEach(callback => callback(now));
      }
    },
    dispose() {
      cleanups.forEach(cleanup => cleanup?.());
      Object.assign(globalThis, previous);
    },
  };
}

test("finger drags capture the pointer, move the animation and release on cancellation", () => {
  const env = environment();
  try {
    env.handlers.onPointerMove(env.event());
    assert.equal(env.state.isHovering, false, "Touch movement must wait for contact");
    env.handlers.onPointerDown(env.event());
    assert.ok(env.captured.has(1));
    env.handlers.onPointerMove(env.event({ clientX: 300, clientY: 500 }));
    const target = env.state.targetX;
    env.handlers.onPointerDown(env.event({ pointerId: 2, isPrimary: false }));
    env.handlers.onPointerMove(env.event({ pointerId: 2, clientX: 0 }));
    assert.equal(env.state.targetX, target, "A second finger must not replace the active drag");
    env.handlers.onPointerLeave(env.event());
    assert.equal(env.state.isHovering, true, "Captured drags continue outside the board");
    env.step(12);
    assert.ok(env.state.ballX > 0);
    assert.ok(env.tiles.some(tile => /rotateX/.test(tile.style.transform)));
    env.handlers.onPointerCancel(env.event());
    assert.equal(env.state.isHovering, false);
    assert.equal(env.captured.size, 0);
    env.hide();
    assert.equal(env.frames.size, 0);
  } finally { env.dispose(); }
});

test("releasing or losing a captured finger ends the drag; mouse hover still works", () => {
  const env = environment();
  try {
    for (const end of ["onPointerUp", "onLostPointerCapture"]) {
      env.handlers.onPointerDown(env.event());
      env.handlers[end](env.event());
      assert.equal(env.captured.size, 0);
      assert.equal(env.state.isHovering, false);
    }
    env.handlers.onPointerEnter(env.event({ pointerType: "mouse" }));
    assert.equal(env.state.isHovering, true);
    env.handlers.onPointerLeave(env.event({ pointerType: "mouse" }));
    assert.equal(env.state.isHovering, false);
  } finally { env.dispose(); }
});

test("rotation and paused animations still position every logo inside the mobile board", () => {
  const env = environment({ enabled: false });
  try {
    env.rect.width = 690;
    env.rect.height = 400;
    env.resize();
    env.tiles.forEach((tile, index) => {
      assert.ok(!tile.style.transform.includes("NaN"));
      assert.ok(Math.abs(env.state.baseX[index]) + parseFloat(tile.style.width) / 2 <= env.rect.width / 2);
      assert.ok(Math.abs(env.state.baseY[index]) + parseFloat(tile.style.height) / 2 <= env.rect.height / 2);
    });
    env.handlers.onPointerDown(env.event());
    assert.equal(env.captured.size, 0);
    assert.equal(env.frames.size, 0);
  } finally { env.dispose(); }
});
