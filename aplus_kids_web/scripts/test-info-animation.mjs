import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = fs.readFileSync(new URL("../src/components/about_us/infoAnimation.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;

function environment() {
  let clock = 0;
  let nextId = 1;
  let loading = true;
  const frames = new Map();
  const observers = [];
  const mutations = [];
  class Observer {
    constructor(callback, options) {
      this.callback = callback;
      this.options = options;
      observers.push(this);
    }
    observe(element) { this.element = element; }
    disconnect() { this.disconnected = true; }
    enter(ratio = 0.03) {
      this.callback([{ isIntersecting: ratio > 0, intersectionRatio: ratio, target: this.element }]);
    }
  }
  class Mutation {
    constructor(callback) { this.callback = callback; mutations.push(this); }
    observe() {}
    disconnect() { this.disconnected = true; }
  }
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    document: { body: {}, querySelector: () => loading ? {} : null },
    MutationObserver: Mutation,
    IntersectionObserver: Observer,
    performance: { now: () => clock },
    window: {
      // Full motion on this page also works when the OS requests less motion.
      matchMedia: () => ({ matches: true }),
      requestAnimationFrame(callback) { const id = nextId++; frames.set(id, callback); return id; },
      cancelAnimationFrame(id) { frames.delete(id); },
    },
  });
  return {
    ...exports, observers, mutations, frames,
    removeLoader() { loading = false; mutations.filter(item => !item.disconnected).forEach(item => item.callback()); },
    step(count = 1) {
      for (let i = 0; i < count; i++) {
        clock += 16;
        const scheduled = [...frames.values()];
        frames.clear();
        scheduled.forEach(callback => callback(clock));
      }
    },
  };
}

test("entrance effects wait until the loading overlay disappears", () => {
  const env = environment();
  let started = 0;
  env.waitForInfoPageReady(() => started++);
  env.mutations[0].callback();
  assert.equal(started, 0);
  env.removeLoader();
  assert.equal(started, 1);
  assert.ok(env.mutations[0].disconnected);
});

test("client-side navigation starts immediately when loading already finished", () => {
  const env = environment();
  env.removeLoader();
  let started = false;
  env.waitForInfoPageReady(() => { started = true; });
  assert.ok(started);
  assert.equal(env.mutations.length, 0);
});

test("unmounting while loading cancels the startup listener", () => {
  const env = environment();
  let started = false;
  const dispose = env.waitForInfoPageReady(() => { started = true; });
  dispose();
  env.removeLoader();
  assert.equal(started, false);
});

test("a tall mobile grid animates from partial visibility to completion", () => {
  const env = environment();
  const values = [];
  env.animateInfoProgress({}, value => values.push(value), true, 2300);
  assert.equal(env.observers[0].options.threshold, 0);
  env.observers[0].enter(0.03);
  env.step(30);
  assert.ok(values.at(-1) > 0 && values.at(-1) < 1);
  env.step(180);
  assert.equal(values.at(-1), 1);
  assert.ok(values.every((value, index) => index === 0 || value >= values[index - 1]));
  assert.equal(env.frames.size, 0);
});

test("continued intersection does not restart; exiting and returning replays", () => {
  const env = environment();
  const values = [];
  env.animateInfoProgress({}, value => values.push(value), true, 2300);
  const observer = env.observers[0];
  observer.enter();
  env.step(60);
  const progress = values.at(-1);
  observer.enter(0.2);
  env.step();
  assert.ok(values.at(-1) >= progress);
  observer.enter(0);
  assert.equal(values.at(-1), 0);
  assert.equal(env.frames.size, 0);
  observer.enter();
  env.step();
  assert.ok(values.at(-1) > 0 && values.at(-1) < progress);
});

test("pausing shows final data without animation or observers", () => {
  const env = environment();
  const values = [];
  env.animateInfoProgress({}, value => values.push(value), false, 2300);
  assert.deepEqual(values, [1]);
  assert.equal(env.frames.size, 0);
  assert.equal(env.observers.length, 0);
});

test("cleanup disconnects visibility and cancels animation frames", () => {
  const env = environment();
  const values = [];
  const dispose = env.animateInfoProgress({}, value => values.push(value), true, 2300);
  env.observers[0].enter();
  env.step();
  dispose();
  const count = values.length;
  env.step(100);
  assert.equal(values.length, count);
  assert.equal(env.frames.size, 0);
  assert.ok(env.observers[0].disconnected);
});
