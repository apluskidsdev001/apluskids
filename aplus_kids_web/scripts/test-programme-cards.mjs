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
function elements(node) {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!React.isValidElement(node)) return [];
  return [node, ...elements(node.props.children)];
}
function environment(width, enabled = true) {
  const previousWindow = globalThis.window;
  globalThis.window = { matchMedia: () => ({ matches: width >= 1024 }), cancelAnimationFrame() {} };
  const stores = new Map();
  const opened = [];
  const videos = new Map();
  let current, cursor;
  function store(key) {
    if (!stores.has(key)) stores.set(key, []);
    current = stores.get(key);
    cursor = 0;
  }
  const hooks = {
    ...React,
    useState(initial) {
      const cells = current, index = cursor++;
      if (!(index in cells)) cells[index] = initial;
      return [cells[index], value => { cells[index] = typeof value === "function" ? value(cells[index]) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in current)) current[index] = { current: initial };
      return current[index];
    },
    useEffect() {},
    useMemo: factory => factory(),
  };
  const { Programmes, Card } = load("AboutUsPage.tsx", {
    react: hooks,
    "next/image": () => null,
    "next/link": () => null,
    "@/components/illustrations/CreativeScene": () => React.createElement("svg", { "aria-hidden": true, "data-creative-scene": true }),
    "@/utils/sitePath": { sitePath: path => path },
    "@/utils/safeUrl": load("../../utils/safeUrl.ts", { "@/utils/sitePath": { sitePath: path => path } }),
    "@/components/layout/SocialPlatformIcons": load("../layout/SocialPlatformIcons.tsx", { react: hooks }),
    "./InfoContentProvider": { useInfoContent: () => defaults },
    "./InfoMotion": { useInfoMotion: () => ({ enabled, ready: false }) },
    "./aboutUsData": load("aboutUsData.ts"),
    "./AboutUsPage.module.css": new Proxy({}, { get: (_target, key) => key === "__esModule" ? false : String(key) }),
    "./infoAnimation": {},
    "./clientNetworkLayout": load("clientNetworkLayout.ts"),
  }, "\nexports.Programmes = Programmes; exports.Card = ProgrammeCard;");
  return {
    opened, videos,
    cards() {
      store("programmes");
      const page = Programmes({ activeCategory: "All Programmes", onCategoryChange() {}, searchQuery: "", onSearchChange() {}, onSelectProgramme: (...args) => opened.push(args) });
      return elements(page).filter(node => node.type === Card).map(node => {
        store(node.props.programme.id);
        const nodes = elements(Card(node.props));
        const card = nodes.find(element => element.props.className?.split(" ").includes("programmeCard"));
        card.props.ref.current = { style: { setProperty() {} } };
        const preview = nodes.find(element => element.type === "video");
        if (preview) {
          const id = node.props.programme.id;
          if (!videos.has(id)) videos.set(id, { currentTime: 0, plays: 0, pauses: 0, play() { this.plays++; return Promise.resolve(); }, pause() { this.pauses++; } });
          preview.props.ref.current = videos.get(id);
        }
        return {
          programme: node.props.programme,
          root: card,
          nodes,
          select: nodes.find(element => element.props.className === "programmeCardSelect"),
          play: nodes.find(element => element.props.className === "programmeVideoBadge"),
          explore: nodes.find(element => element.props.className?.split(" ").includes("programmeExploreButton")),
        };
      });
    },
    event(target) { return { currentTarget: target, stopPropagation() {} }; },
    dispose() { globalThis.window = previousWindow; },
  };
}

test("mobile card taps expand every programme without opening the full popup", () => {
  for (const width of [320, 375, 480, 768, 1023]) {
    const env = environment(width);
    try {
      const count = env.cards().length;
      assert.equal(count, defaults.programmes.featured.length);
      for (let index = 0; index < count; index++) {
        let cards = env.cards();
        const trigger = { id: cards[index].programme.id };
        cards[index].select.props.onClick(env.event(trigger));
        cards = env.cards();
        assert.equal(cards[index].root.props["data-expanded"], true);
        assert.equal(cards[index].select.props["aria-expanded"], true);
        assert.equal(cards.filter(card => card.root.props["data-expanded"]).length, 1);
        assert.equal(cards[index].explore.props.tabIndex, 0);
        cards[index].select.props.onClick(env.event(trigger));
        assert.equal(env.opened.length, 0, "Tapping the card expands its information without opening playback");
        const explore = { id: "explore-" + trigger.id };
        cards[index].explore.props.onClick(env.event(explore));
        assert.equal(env.opened.length, 1);
        assert.equal(env.opened[0][0].id, trigger.id);
        assert.equal(env.opened[0][1], explore, "Modal focus must return to the Explore button");
        assert.equal(env.opened[0][2], undefined, "Explore opens programme information before full video playback");
        env.opened.length = 0;
      }
    } finally { env.dispose(); }
  }
});

test("Play Video opens on-demand playback on phone and desktop while animated previews are preserved", () => {
  for (const width of [390, 1024]) {
    const env = environment(width);
    try {
      const cards = env.cards();
      for (const card of cards) {
        const preview = card.nodes.find(node => node.type === "video");
        if (card.programme.previewVideoUrl) {
          assert.ok(preview, "The original animated programme preview must remain");
          assert.equal(preview.props.src, card.programme.previewVideoUrl);
          assert.equal(preview.props.preload, "none", "Preview clips must wait for interaction before loading");
          assert.equal(preview.props.muted, true);
          assert.equal(preview.props.loop, true);
        }
      }
      const card = cards.find(item => item.play);
      const trigger = { id: "play-programme" };
      card.play.props.onClick(env.event(trigger));
      assert.equal(env.opened.length, 1);
      assert.equal(env.opened[0][0].id, card.programme.id);
      assert.equal(env.opened[0][1], trigger);
      assert.equal(env.opened[0][2], card.programme.trailerUrl ? "trailer" : "programme");
    } finally { env.dispose(); }
  }
});

test("original desktop hover and keyboard-focus previews animate, stop and reset", () => {
  const env = environment(1440);
  try {
    let card = env.cards().find(item => item.programme.previewVideoUrl);
    const video = env.videos.get(card.programme.id);
    assert.equal(video.plays, 0);
    card.root.props.onMouseEnter();
    assert.equal(video.plays, 1);
    card = env.cards().find(item => item.programme.id === card.programme.id);
    assert.ok(card.nodes.find(node => node.type === "video").props.className.includes("programmeHoverVideoActive"));
    video.currentTime = 2;
    card.root.props.onMouseLeave();
    assert.equal(video.currentTime, 0);
    assert.ok(video.pauses > 0);
    card = env.cards().find(item => item.programme.id === card.programme.id);
    assert.equal(card.nodes.find(node => node.type === "video").props.className.includes("programmeHoverVideoActive"), false);
    card.root.props.onFocus();
    assert.equal(video.plays, 2);
    card.root.props.onBlur();
    assert.equal(video.currentTime, 0);
  } finally { env.dispose(); }
});

test("desktop cards still open details immediately and Play Video preserves its playback mode", () => {
  for (const width of [1024, 1440]) {
    const env = environment(width);
    try {
      for (const card of env.cards()) {
        const trigger = { id: card.programme.id };
        card.select.props.onClick(env.event(trigger));
        assert.equal(env.opened.at(-1)[0].id, card.programme.id);
        assert.equal(env.opened.at(-1)[1], trigger);
        if (card.play) {
          card.play.props.onClick(env.event(trigger));
          assert.equal(env.opened.at(-1)[2], card.programme.trailerUrl ? "trailer" : "programme");
        }
      }
      assert.ok(env.cards().every(card => !card.select.props["aria-expanded"]));
    } finally { env.dispose(); }
  }
});

test("programme disclosure, video and Explore actions are separate native buttons", () => {
  const env = environment(390);
  try {
    for (const card of env.cards()) {
      assert.equal(card.select.type, "button");
      assert.equal(card.explore.type, "button");
      assert.equal(card.select.props["aria-controls"], `programme-details-${card.programme.id}`);
      assert.equal(card.explore.props.tabIndex, -1, "Collapsed content must not add invisible keyboard stops");
      for (const button of card.nodes.filter(node => node.type === "button")) {
        assert.ok(!elements(button.props.children).some(node => node.type === "button"), "Buttons must not contain other buttons");
      }
    }
  } finally { env.dispose(); }
});

test("mobile details remain available with animations paused", () => {
  const env = environment(390, false);
  try {
    const card = env.cards()[0];
    card.select.props.onClick(env.event({}));
    assert.equal(env.cards()[0].select.props["aria-expanded"], true);
    assert.equal(env.opened.length, 0);
    assert.ok([...env.videos.values()].every(video => video.plays === 0));
    env.cards()[0].explore.props.onClick(env.event({}));
    assert.equal(env.opened.length, 1);
  } finally { env.dispose(); }
});
