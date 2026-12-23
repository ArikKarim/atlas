import test from "node:test";
import assert from "node:assert/strict";
import { camera, onLand, unit } from "../public/ascii/geography.js";
import { createFlights } from "../public/ascii/flights.js";
import { mountLanding } from "../public/landing.js";

test("globe projection keeps north above south and land aligned with the camera", () => {
  const view = camera(-42, 19);
  assert.ok(view([0, 1, 0])[1] < 0);
  assert.ok(view([0, -1, 0])[1] > 0);
  assert.ok(view(unit([-42, 19]))[2] > .999);
  assert.equal(onLand(180, 420), true); // Equatorial East Africa, 30° E.
  assert.equal(onLand(180, 80), false); // Pacific, 140° W.
});

test("password and landing globes share markup and release the animation on navigation", async t => {
  let nextFrame, onRemoval;
  const events = { addEventListener() {}, removeEventListener() {} };
  const gate = { isConnected: true, parentNode: {}, querySelector: () => stage };
  const context = {
    clearRect() {}, save() {}, restore() {}, translate() {}, beginPath() {}, arc() {}, clip() {},
    measureText: () => ({ width: 6, actualBoundingBoxAscent: 2, actualBoundingBoxDescent: 0 }),
    fillText(text, x, y) {
      assert.ok(Number.isFinite(x) && Number.isFinite(y));
      if (text.includes(":")) oceanRows++;
    },
  };
  let oceanRows = 0;
  const canvas = { clientWidth: 320, getContext: () => context, setPointerCapture() {} };
  const stage = { hidden: true, querySelector: s => s === ".globe" ? canvas : { getContext: () => context } };
  class Observer {
    constructor(fn) { this.fn = fn; }
    observe(target) {
      if (target === canvas) this.fn();
      if (target === gate.parentNode) onRemoval = this.fn;
    }
    disconnect() {}
  }
  const browser = {
    document: { ...events, documentElement: {}, getElementById: () => gate },
    ResizeObserver: Observer, MutationObserver: Observer, devicePixelRatio: 1,
    matchMedia: () => ({ ...events, matches: false }),
    getComputedStyle: () => ({ color: "black", getPropertyValue: () => "blue" }),
    requestAnimationFrame(fn) { nextFrame = fn; return 1; },
    cancelAnimationFrame() { nextFrame = null; },
  };
  for (const [key, value] of Object.entries(browser)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (before) Object.defineProperty(globalThis, key, before);
      else delete globalThis[key];
    });
    globalThis[key] = value;
  }

  await import("../public/ascii/gate.js");
  assert.equal(stage.hidden, false);
  assert.ok(oceanRows > 0);
  const markup = stage.innerHTML;
  gate.isConnected = false;
  onRemoval();
  assert.equal(nextFrame, null);

  stage.innerHTML = "";
  const stop = mountLanding({ querySelector: () => stage });
  assert.equal(stage.innerHTML, markup);
  const start = performance.now();
  nextFrame(start + 50);
  const pointer = { button: 0, clientX: 30, clientY: 20, pointerId: 1, timeStamp: start };
  canvas.onpointerdown(pointer);
  canvas.onpointermove({ ...pointer, clientX: 80, timeStamp: start + 60 });
  nextFrame(start + 80);
  canvas.onlostpointercapture({ ...pointer, timeStamp: start + 90 });
  const pause = () => canvas.onkeydown({ key: " ", preventDefault() {} });
  pause();
  assert.equal(nextFrame, null);
  pause();
  assert.equal(typeof nextFrame, "function");
  stop();
  assert.equal(nextFrame, null);
  assert.equal(canvas.onpointerdown, null);
});

test("the 404 flight clears the globe and fades without a phantom impact", t => {
  const previous = globalThis.getComputedStyle;
  t.after(() => {
    if (previous) globalThis.getComputedStyle = previous;
    else delete globalThis.getComputedStyle;
  });
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => "red" });
  const marks = [];
  const pen = {
    clearRect() { marks.length = 0; }, save() {}, translate() {}, restore() {},
    fillText(char, x, y) { marks.push({ char, r: Math.hypot(x, y) }); },
  };
  const canvas = { width: 400, clientWidth: 400 };
  const overlay = { width: 528, getContext: () => pen };
  const flights = createFlights(canvas, overlay, { matches: false }, true);
  flights.advance(0, -42, 19);
  flights.advance(2.5, -42, 19);
  flights.draw(-42, 19);
  assert.ok(marks.some(m => m.char === "@" && m.r > 200));
  assert.ok(marks.every(m => m.r < 264));
  flights.advance(.45, -42, 19);
  flights.draw(-42, 19);
  assert.ok(!marks.some(m => m.char === "o"));
});
