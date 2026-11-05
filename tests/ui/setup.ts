import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

const dom = typeof window !== "undefined";
afterEach(() => dom && cleanup());

// jsdom に無い API の最小スタブ
if (dom && !("IntersectionObserver" in globalThis)) {
  class IO {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
  }
  // @ts-expect-error test stub
  globalThis.IntersectionObserver = IO;
}
if (dom && !Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
if (dom && !window.matchMedia) {
  // @ts-expect-error test stub
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
}
