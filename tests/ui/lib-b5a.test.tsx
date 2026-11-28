// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DotPattern,
  GridPattern,
  HexagonPattern,
  ScalesPattern,
  StripedPattern,
  fadeMask,
  hexPoints,
  hexTile,
  maskStyle,
  safeId,
  scalesGradient,
} from "../../scripts/catalog/ui-library/BackgroundPattern";
import {
  AnimatedGridPattern,
  gridSize,
  randomCell,
  seededRandom,
} from "../../scripts/catalog/ui-library/AnimatedGridPattern";
import {
  DottedGlowBackground,
  FlickeringGrid,
  cellCount,
  flickerProbability,
  glowLevel,
} from "../../scripts/catalog/ui-library/FlickeringGrid";
import {
  BackgroundBoxes,
  BackgroundRippleEffect,
  CubesGrid,
  InteractiveGridPattern,
  boxColor,
  cellAt,
  isoPosition,
  liftFor,
  rippleDelay,
} from "../../scripts/catalog/ui-library/InteractiveGrid";
import {
  RetroGrid,
  clampAngle,
  gridLines,
} from "../../scripts/catalog/ui-library/RetroGrid";
import { Ripple, rippleCircles } from "../../scripts/catalog/ui-library/Ripple";
import {
  LampHeader,
  LightRays,
  Spotlight,
  SpotlightNew,
  rayLayout,
} from "../../scripts/catalog/ui-library/Spotlight";
import {
  WarpBackground,
  warpBeams,
} from "../../scripts/catalog/ui-library/WarpBackground";
import {
  CloudBackground,
  NoiseBackground,
  NoiseTexture,
  fbm,
  hash2,
  parseColor,
  valueNoise,
} from "../../scripts/catalog/ui-library/NoiseTexture";
import {
  AuroraBackground,
  BackgroundGradient,
  BackgroundGradientAnimation,
  auroraGradient,
  cornerGradient,
  easeToward,
} from "../../scripts/catalog/ui-library/AuroraBackground";
import {
  Meteors,
  ShootingStars,
  StarsBackground,
  meteorLayout,
  spawnShootingStar,
  starCount,
} from "../../scripts/catalog/ui-library/Meteors";
import {
  FloatingParticles3D,
  Particles,
  Sparkles,
  magnetOffset,
  particleCount,
  project3D,
  rotateY,
} from "../../scripts/catalog/ui-library/Particles";
import {
  BackgroundBeams,
  BackgroundLines,
  BeamsWithCollision,
  beamPaths,
  beamSchedule,
  explosionParticles,
  wavePath,
} from "../../scripts/catalog/ui-library/BackgroundBeams";
import {
  Vortex,
  WavyBackground,
  noise3,
  swirlAngle,
  waveSpeed,
} from "../../scripts/catalog/ui-library/WavyBackground";
import {
  GlowingStars,
  GlowingStarsCard,
  GlowingStarsDescription,
  GlowingStarsTitle,
  pickStars,
  starDelay,
} from "../../scripts/catalog/ui-library/GlowingStars";

/* ------------------------------ テスト用の道具 ------------------------------ */

const originalMatchMedia = window.matchMedia;
const originalRaf = window.requestAnimationFrame;
const originalCaf = window.cancelAnimationFrame;

/** prefers-reduced-motion: reduce の環境にする */
function reduceMotion() {
  window.matchMedia = ((q: string) => ({
    matches: q.includes("reduce"),
    media: q,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

/** rAF を手動で進められるようにする */
function manualFrames() {
  const queue = new Map<number, FrameRequestCallback>();
  let id = 0;
  let now = 0;
  const raf = (cb: FrameRequestCallback) => {
    queue.set(++id, cb);
    return id;
  };
  const caf = (n: number) => {
    queue.delete(n);
  };
  window.requestAnimationFrame = raf;
  window.cancelAnimationFrame = caf;
  vi.stubGlobal("requestAnimationFrame", raf);
  vi.stubGlobal("cancelAnimationFrame", caf);
  return {
    queue,
    /** frames 回、step ms ずつ進める */
    flush(frames = 1, step = 16) {
      for (let f = 0; f < frames; f++) {
        const cbs = [...queue.values()];
        queue.clear();
        now += step;
        act(() => cbs.forEach((cb) => cb(now)));
      }
    },
  };
}

/** 何を呼んでも受け付ける 2D コンテキストの代用品（呼ばれたメソッド名を記録） */
function fakeCanvas(width = 200, height = 100) {
  const calls: string[] = [];
  const store = new Map<PropertyKey, unknown>();
  const ctx = new Proxy(
    {},
    {
      get(_t, prop) {
        if (store.has(prop)) return store.get(prop);
        if (prop === "createLinearGradient" || prop === "createRadialGradient")
          return () => ({ addColorStop() {} });
        if (prop === "createImageData")
          return (w: number, h: number) => ({
            width: w,
            height: h,
            data: new Uint8ClampedArray(w * h * 4),
          });
        return (..._args: unknown[]) => {
          calls.push(String(prop));
        };
      },
      set(_t, prop, value) {
        store.set(prop, value);
        return true;
      },
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    (() => ctx) as never,
  );
  vi.spyOn(
    HTMLCanvasElement.prototype,
    "getBoundingClientRect",
  ).mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  } as DOMRect);
  return { calls };
}

beforeEach(() => {
  window.matchMedia = originalMatchMedia;
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  window.requestAnimationFrame = originalRaf;
  window.cancelAnimationFrame = originalCaf;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const hidden = (el: Element | null) =>
  el?.getAttribute("aria-hidden") === "true";

/* ------------------------------ BackgroundPattern ------------------------------ */

describe("BackgroundPattern", () => {
  it("フェード用マスクと補助関数", () => {
    expect(fadeMask("none")).toBeUndefined();
    expect(fadeMask("radial")).toContain("radial-gradient");
    expect(fadeMask("y")).toContain("to bottom");
    expect(maskStyle("top")).toHaveProperty("WebkitMaskImage");
    expect(maskStyle()).toEqual({});
    expect(safeId(":r1:")).toBe("r1");
    expect(hexPoints(0, 0, 10)[0]).toEqual([0, -10]);
    expect(hexPoints(0, 0, 10)).toHaveLength(6);
    expect(hexTile(10)).toEqual({ width: 17.321, height: 30 });
    expect(scalesGradient("vertical", "red", 6, 1)).toBe(
      "repeating-linear-gradient(90deg, red 0 1px, transparent 1px 6px)",
    );
    expect(scalesGradient("diagonal", "red")).toContain("45deg");
  });

  it("子なしは親を覆う装飾、子ありは中身を重ねる", () => {
    const { container } = render(
      <div>
        <DotPattern />
        <StripedPattern />
        <HexagonPattern />
        <ScalesPattern />
      </div>,
    );
    const layers = container.querySelectorAll("[data-background-pattern]");
    expect(layers).toHaveLength(4);
    layers.forEach((l) => {
      expect(hidden(l)).toBe(true);
      expect(l.className).toContain("pointer-events-none");
      expect(l.className).toContain("absolute inset-0");
    });
    render(
      <GridPattern
        squares={[
          [0, 0],
          [2, 1],
        ]}
      >
        中身の文字
      </GridPattern>,
    );
    const text = screen.getByText("中身の文字");
    expect(hidden(text.closest("[aria-hidden]"))).toBe(false);
    expect(document.querySelectorAll("[data-grid-square]")).toHaveLength(2);
  });
});

/* ------------------------------ AnimatedGridPattern ------------------------------ */

describe("AnimatedGridPattern", () => {
  it("シード付き乱数・升目計算", () => {
    const a = seededRandom(3);
    const b = seededRandom(3);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(gridSize(800, 400, 40)).toEqual({ cols: 20, rows: 10 });
    const rand = seededRandom(1);
    for (let i = 0; i < 50; i++) {
      const [c, r] = randomCell(5, 3, rand);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThan(5);
      expect(r).toBeLessThan(3);
    }
  });

  it("指定した数の升目を描き、reduced-motion を伝える", () => {
    const { container, unmount } = render(
      <AnimatedGridPattern numSquares={12} />,
    );
    expect(container.querySelectorAll("[data-agp-square]")).toHaveLength(12);
    expect(container.firstElementChild?.getAttribute("data-motion")).toBe(
      "full",
    );
    unmount();
    reduceMotion();
    const r = render(<AnimatedGridPattern numSquares={4} />);
    expect(r.container.firstElementChild?.getAttribute("data-motion")).toBe(
      "reduce",
    );
    expect(hidden(r.container.firstElementChild)).toBe(true);
  });
});

/* ------------------------------ FlickeringGrid（canvas ループの共通動作も確かめる） ------------------------------ */

describe("FlickeringGrid", () => {
  it("升目の数と確率", () => {
    expect(cellCount(100, 50, 4, 6)).toEqual({ cols: 10, rows: 5 });
    expect(flickerProbability(0.3, 0.016)).toBeCloseTo(0.0048);
    expect(flickerProbability(5, 1)).toBe(1);
    expect(glowLevel(0, 1, -Math.PI / 2, 0.2, 1)).toBeCloseTo(0.2);
    expect(glowLevel(0, 1, Math.PI / 2, 0.2, 1)).toBeCloseTo(1);
  });

  it("getContext は rAF の中で呼び、描画を続け、アンマウントで止める", () => {
    const frames = manualFrames();
    const { calls } = fakeCanvas();
    const getContext = HTMLCanvasElement.prototype
      .getContext as unknown as ReturnType<typeof vi.fn>;
    const { unmount, container } = render(<FlickeringGrid />);
    expect(getContext).not.toHaveBeenCalled();
    expect(container.querySelector("canvas")).toBeTruthy();
    frames.flush(3);
    expect(getContext).toHaveBeenCalledTimes(1);
    expect(calls).toContain("fillRect");
    expect(frames.queue.size).toBe(1);
    unmount();
    expect(frames.queue.size).toBe(0);
  });

  it("reduced-motion では 1 枚だけ描いて止まる", () => {
    reduceMotion();
    const frames = manualFrames();
    const { calls } = fakeCanvas();
    const { container } = render(<DottedGlowBackground />);
    frames.flush(2);
    expect(calls).toContain("arc");
    expect(frames.queue.size).toBe(0);
    expect(container.firstElementChild?.getAttribute("data-motion")).toBe(
      "reduce",
    );
  });

  it("画面外・タブ非表示で止まり、ResizeObserver を解放する", () => {
    const frames = manualFrames();
    fakeCanvas();
    const io: IntersectionObserverCallback[] = [];
    const disconnect = vi.fn();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: IntersectionObserverCallback) {
          io.push(cb);
        }
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return [];
        }
      },
    );
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect = disconnect;
      },
    );
    const { unmount } = render(<FlickeringGrid />);
    frames.flush(2);
    expect(frames.queue.size).toBe(1);
    act(() =>
      io[0](
        [{ isIntersecting: false } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
    );
    expect(frames.queue.size).toBe(0);
    act(() =>
      io[0](
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
    );
    expect(frames.queue.size).toBe(1);
    const desc = Object.getOwnPropertyDescriptor(document, "hidden");
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(frames.queue.size).toBe(0);
    if (desc) Object.defineProperty(document, "hidden", desc);
    else delete (document as unknown as Record<string, unknown>).hidden;
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});

/* ------------------------------ InteractiveGrid ------------------------------ */

describe("InteractiveGrid", () => {
  it("升目・波紋・浮き上がり・色の計算", () => {
    expect(cellAt(85, 10, 40)).toEqual([2, 0]);
    expect(cellAt(-1, 10, 40)).toBeNull();
    expect(cellAt(500, 10, 40, 5, 5)).toBeNull();
    expect(rippleDelay(3, 4, [0, 0], 10)).toBe(50);
    expect(liftFor(0, 100, 20)).toBe(20);
    expect(liftFor(100, 100, 20)).toBe(0);
    expect(liftFor(50, 100, 20)).toBe(5);
    expect(boxColor(1, 2, ["a", "b", "c"])).toBe(
      boxColor(1, 2, ["a", "b", "c"]),
    );
    expect(boxColor(0, 0, [])).toBe("transparent");
    expect(isoPosition(0, 0, 40, 3)).toEqual({ x: 40, y: 0 });
    expect(isoPosition(1, 0, 40, 3)).toEqual({ x: 60, y: 10 });
  });

  it("InteractiveGridPattern はホバーした升目を光らせ、離れると消す", () => {
    render(<InteractiveGridPattern size={40}>中身</InteractiveGridPattern>);
    // 中身の div（getByText が返す要素）の親が、ポインター操作を受け取る外枠
    const root = screen.getByText("中身").parentElement!;
    fireEvent.pointerMove(root, { clientX: 85, clientY: 45 });
    const cell = document.querySelector("[data-igp-hover]");
    expect(cell?.getAttribute("x")).toBe("80.5");
    expect(cell?.getAttribute("y")).toBe("40.5");
    fireEvent.pointerLeave(root);
    expect(document.querySelector("[data-igp-hover]")).toBeNull();
  });

  it("BackgroundBoxes はホバーした箱に色を付け、中身のボタンは押せる", () => {
    const onClick = vi.fn();
    render(
      <BackgroundBoxes rows={3} cols={3} colors={["rgb(255, 0, 0)"]}>
        <button type="button" onClick={onClick}>
          押す
        </button>
      </BackgroundBoxes>,
    );
    const boxes = document.querySelectorAll<HTMLElement>("[data-box]");
    expect(boxes).toHaveLength(9);
    fireEvent.mouseEnter(boxes[4]);
    expect(boxes[4].style.backgroundColor).toBe("rgb(255, 0, 0)");
    fireEvent.mouseLeave(boxes[4]);
    expect(boxes[4].style.backgroundColor).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "押す" }));
    expect(onClick).toHaveBeenCalled();
  });

  it("BackgroundRippleEffect はクリックした升目から波紋を広げ、ボタンのクリックでは広げない", () => {
    render(
      <BackgroundRippleEffect cellSize={50}>
        <button type="button">ボタン</button>
      </BackgroundRippleEffect>,
    );
    fireEvent.click(screen.getByRole("button"));
    expect(document.querySelector("[data-ripple-delay]")).toBeNull();
    const root = screen.getByRole("button").parentElement!.parentElement!;
    fireEvent.click(root, { clientX: 120, clientY: 10 });
    const cells = document.querySelectorAll("[data-ripple-cell]");
    const cols = Math.ceil(1200 / 50);
    expect(cells[2].getAttribute("data-ripple-delay")).toBe("0");
    expect(cells[cols + 2].getAttribute("data-ripple-delay")).toBe(
      String(rippleDelay(2, 1, [2, 0])),
    );
  });

  it("CubesGrid は rows × cols の立方体を描く", () => {
    const { container } = render(<CubesGrid rows={3} cols={4} />);
    expect(container.querySelectorAll("[data-cube]")).toHaveLength(12);
    expect(hidden(container.firstElementChild)).toBe(true);
  });
});

/* ------------------------------ RetroGrid / Ripple ------------------------------ */

describe("RetroGrid", () => {
  it("線と角度", () => {
    expect(gridLines("red")).toContain("to right, red 1px");
    expect(clampAngle(120)).toBe(89);
    expect(clampAngle(-5)).toBe(0);
  });
  it("装飾として描き、reduced-motion を伝える", () => {
    reduceMotion();
    const { container } = render(<RetroGrid />);
    const root = container.firstElementChild!;
    expect(hidden(root)).toBe(true);
    expect(root.getAttribute("data-motion")).toBe("reduce");
    expect(container.querySelector("[data-retro-grid]")).toBeTruthy();
  });
});

describe("Ripple", () => {
  it("外側ほど大きく薄い同心円", () => {
    const c = rippleCircles(4, 100, 50, 0.4);
    expect(c.map((x) => x.size)).toEqual([100, 150, 200, 250]);
    expect(c[0].opacity).toBeGreaterThan(c[3].opacity);
    expect(c[2].delay).toBe(0.12);
  });
  it("中身を重ねて描ける", () => {
    render(<Ripple count={5}>接続待ち</Ripple>);
    expect(screen.getByText("接続待ち")).toBeTruthy();
    expect(document.querySelectorAll("[data-ripple-circle]")).toHaveLength(5);
  });
});

/* ------------------------------ Spotlight ------------------------------ */

describe("Spotlight", () => {
  it("光の筋の配置はシードで決まり、範囲に収まる", () => {
    expect(rayLayout(5, 2)).toEqual(rayLayout(5, 2));
    for (const r of rayLayout(6, 1)) {
      expect(r.width).toBeGreaterThanOrEqual(40);
      expect(r.width).toBeLessThanOrEqual(130);
      expect(r.delay).toBeLessThanOrEqual(0);
    }
  });
  it("Spotlight・SpotlightNew・LightRays を描ける", () => {
    const { container } = render(
      <div>
        <Spotlight from="top-right" />
        <SpotlightNew />
        <LightRays count={4} />
      </div>,
    );
    expect(container.querySelector("[data-spotlight]")).toBeTruthy();
    expect(container.querySelectorAll("[data-spotlight-side]")).toHaveLength(2);
    expect(container.querySelectorAll("[data-light-ray]")).toHaveLength(4);
  });
  it("LampHeader は画面に入るとランプを広げ、見出しは読み上げ対象のまま", () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        cb: IntersectionObserverCallback;
        constructor(cb: IntersectionObserverCallback) {
          this.cb = cb;
        }
        observe() {
          this.cb(
            [{ isIntersecting: true } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
          );
        }
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return [];
        }
      },
    );
    const { container } = render(
      <LampHeader>
        <h2>照らされる見出し</h2>
      </LampHeader>,
    );
    expect(
      screen.getByRole("heading", { name: "照らされる見出し" }),
    ).toBeTruthy();
    expect(container.querySelector("section")?.getAttribute("data-lit")).toBe(
      "true",
    );
    expect(container.querySelector("section [aria-hidden]")).toBeTruthy();
  });
  it("LampHeader は reduced-motion なら最初から点いている", () => {
    reduceMotion();
    const { container } = render(<LampHeader>見出し</LampHeader>);
    expect(container.querySelector("section")?.getAttribute("data-lit")).toBe(
      "true",
    );
  });
});

/* ------------------------------ WarpBackground ------------------------------ */

describe("WarpBackground", () => {
  it("光の筋は升目の列にそろう", () => {
    const beams = warpBeams(20, 5, 3, 1);
    expect(beams).toHaveLength(20);
    for (const b of beams) {
      expect(b.position % 5).toBe(0);
      expect(b.position).toBeLessThan(100);
      expect(b.delay).toBeLessThanOrEqual(3);
    }
  });
  it("4 面の壁と光の筋を描き、reduced-motion では筋を出さない", () => {
    const { container, unmount } = render(
      <WarpBackground beamsPerSide={2}>カード</WarpBackground>,
    );
    expect(container.querySelectorAll("[data-warp-side]")).toHaveLength(4);
    expect(container.querySelectorAll("[data-warp-beam]")).toHaveLength(8);
    unmount();
    reduceMotion();
    const r = render(<WarpBackground>カード</WarpBackground>);
    expect(r.container.querySelectorAll("[data-warp-beam]")).toHaveLength(0);
  });
});

/* ------------------------------ NoiseTexture ------------------------------ */

describe("NoiseTexture", () => {
  it("ノイズ関数は決定的で 0〜1 に収まる", () => {
    expect(hash2(3, 4, 1)).toBe(hash2(3, 4, 1));
    for (let i = 0; i < 40; i++) {
      const v = valueNoise(i * 0.37, i * 0.19, 2);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      const f = fbm(i * 0.1, 0.5, 4);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThanOrEqual(1);
    }
    // 格子点ではハッシュ値そのもの
    expect(valueNoise(2, 5, 0)).toBeCloseTo(hash2(2, 5, 0));
  });
  it("色の読み取り", () => {
    expect(parseColor("#fff")).toEqual([255, 255, 255]);
    expect(parseColor("#102030")).toEqual([16, 32, 48]);
    expect(parseColor("rgb(1 2 3)")).toEqual([1, 2, 3]);
    expect(parseColor("rgba(4, 5, 6, 0.5)")).toEqual([4, 5, 6]);
    expect(parseColor("blue")).toEqual([255, 255, 255]);
  });
  it("NoiseTexture は feTurbulence を重ね、NoiseBackground は reduced-motion を伝える", () => {
    const { container } = render(
      <NoiseTexture baseFrequency={0.6}>写真</NoiseTexture>,
    );
    expect(screen.getByText("写真")).toBeTruthy();
    expect(
      container
        .querySelector("filter")
        ?.firstElementChild?.getAttribute("baseFrequency"),
    ).toBe("0.6");
    expect(hidden(container.querySelector("[data-noise]"))).toBe(true);
    reduceMotion();
    const r = render(<NoiseBackground />);
    expect(r.container.firstElementChild?.getAttribute("data-motion")).toBe(
      "reduce",
    );
  });
  it("CloudBackground は縮小した画像を描いて拡大する", () => {
    const frames = manualFrames();
    const { calls } = fakeCanvas(60, 30);
    const { unmount } = render(<CloudBackground downsample={10} />);
    frames.flush(2);
    expect(calls).toContain("putImageData");
    expect(calls).toContain("drawImage");
    unmount();
    expect(frames.queue.size).toBe(0);
  });
});

/* ------------------------------ AuroraBackground ------------------------------ */

describe("AuroraBackground", () => {
  it("グラデーションと追従の計算", () => {
    const g = auroraGradient(["red", "blue"]);
    expect(g).toMatch(/^repeating-linear-gradient\(100deg/);
    expect(g).toContain("red 0.0%");
    expect(g).toContain("blue 75.0%");
    expect(easeToward(0, 100, 0.1)).toBe(10);
    expect(cornerGradient(["a", "b"])).toContain("at 0 0, b, b");
  });
  it("AuroraBackground と BackgroundGradientAnimation（カーソル追従の球）", () => {
    const { container } = render(
      <div>
        <AuroraBackground>オーロラ</AuroraBackground>
        <BackgroundGradientAnimation colors={["red", "green", "blue"]}>
          球
        </BackgroundGradientAnimation>
      </div>,
    );
    expect(container.querySelector("[data-aurora]")).toBeTruthy();
    expect(container.querySelectorAll("[data-gradient-orb]")).toHaveLength(4);
    expect(container.querySelector("[data-gradient-pointer]")).toBeTruthy();
  });
  it("カーソルを動かすと追従の球が rAF で近づく", () => {
    const frames = manualFrames();
    render(<BackgroundGradientAnimation>中身</BackgroundGradientAnimation>);
    const root = screen.getByText("中身").parentElement!;
    fireEvent.pointerMove(root, { clientX: 100, clientY: 50 });
    frames.flush(1);
    const orb = document.querySelector<HTMLElement>("[data-gradient-pointer]")!;
    expect(orb.style.transform).toBe("translate(8px, 4px)");
    expect(frames.queue.size).toBe(1);
  });
  it("reduced-motion ではカーソル追従の球を出さない。BackgroundGradient は中身を包む", () => {
    reduceMotion();
    const { container } = render(
      <div>
        <BackgroundGradientAnimation />
        <BackgroundGradient>
          <p>カード本文</p>
        </BackgroundGradient>
      </div>,
    );
    expect(container.querySelector("[data-gradient-pointer]")).toBeNull();
    expect(screen.getByText("カード本文")).toBeTruthy();
    expect(hidden(container.querySelector("[data-gradient-border]"))).toBe(
      true,
    );
    expect(hidden(container.querySelector("[data-gradient-glow]"))).toBe(true);
  });
});

/* ------------------------------ Meteors ------------------------------ */

describe("Meteors", () => {
  it("配置・星の数・流れ星", () => {
    expect(meteorLayout(5, 1)).toEqual(meteorLayout(5, 1));
    expect(meteorLayout(5, 1)).toHaveLength(5);
    expect(starCount(10, 10, 0.5)).toBe(50);
    const s = spawnShootingStar(100, 100, () => 0.5, 0, 200);
    expect(s).toMatchObject({ x: 35, y: 20, vx: 200, life: 0 });
    expect(s.vy).toBeCloseTo(0);
  });
  it("Meteors は数だけ流星を描き、reduced-motion では描かない", () => {
    const { container, unmount } = render(<Meteors count={7} />);
    expect(container.querySelectorAll("[data-meteor]")).toHaveLength(7);
    unmount();
    reduceMotion();
    const r = render(<Meteors count={7} />);
    expect(r.container.querySelectorAll("[data-meteor]")).toHaveLength(0);
  });
  it("StarsBackground と ShootingStars を canvas に描く", () => {
    const frames = manualFrames();
    const { calls } = fakeCanvas(400, 300);
    render(
      <div>
        <StarsBackground density={0.001} />
        <ShootingStars minDelay={0.2} maxDelay={0.4} />
      </div>,
    );
    frames.flush(8, 100);
    expect(calls).toContain("arc");
    expect(calls).toContain("stroke");
  });
});

/* ------------------------------ Particles ------------------------------ */

describe("Particles", () => {
  it("数・カーソルへのずれ・回転・投影", () => {
    expect(particleCount(200, 100, 5)).toBe(10);
    expect(magnetOffset(null, 100, 100, 50)).toEqual({ x: 0, y: 0 });
    expect(magnetOffset({ x: 100, y: 50 }, 100, 100, 50)).toEqual({
      x: 1,
      y: 0,
    });
    const r = rotateY(1, 0, Math.PI / 2);
    expect(r.x).toBeCloseTo(0);
    expect(r.z).toBeCloseTo(-1);
    expect(project3D(10, 0, 0, 100, 100)).toEqual({ x: 10, y: 0, scale: 1 });
    expect(project3D(10, 0, 100, 100, 100).scale).toBe(0.5);
  });
  it("3 種類とも canvas に描き、アンマウントで止まる", () => {
    const frames = manualFrames();
    const { calls } = fakeCanvas(300, 200);
    const { unmount, container } = render(
      <div>
        <Particles />
        <Sparkles />
        <FloatingParticles3D count={30} />
      </div>,
    );
    expect(container.querySelectorAll("canvas")).toHaveLength(3);
    frames.flush(3);
    expect(calls.filter((c) => c === "arc").length).toBeGreaterThan(30);
    unmount();
    expect(frames.queue.size).toBe(0);
  });
});

/* ------------------------------ BackgroundBeams ------------------------------ */

describe("BackgroundBeams", () => {
  it("線の生成", () => {
    expect(beamPaths(3)).toHaveLength(3);
    expect(beamPaths(1)[0]).toMatch(/^M-380 -189C/);
    const s = beamSchedule(4, 1);
    expect(s).toEqual(beamSchedule(4, 1));
    expect(s[0].left).toBeLessThan(s[3].left);
    for (const p of explosionParticles(10, seededRandom(2)))
      expect(p.dy).toBeLessThan(0);
    const d = wavePath(100, 50, 10, 1, 0, 4);
    expect(d.startsWith("M0.0 50.0")).toBe(true);
    expect(d.split("L")).toHaveLength(5);
  });
  it("3 種類を描き、reduced-motion では動く線を出さない", () => {
    const { container, unmount } = render(
      <div>
        <BackgroundBeams count={10} lit={3} />
        <BeamsWithCollision count={4} />
        <BackgroundLines count={5} />
      </div>,
    );
    expect(container.querySelectorAll("[data-beam]")).toHaveLength(3);
    expect(container.querySelectorAll("[data-falling-beam]")).toHaveLength(4);
    expect(container.querySelectorAll("[data-wave-line]")).toHaveLength(5);
    unmount();
    reduceMotion();
    const r = render(
      <div>
        <BackgroundBeams count={10} lit={3} />
        <BeamsWithCollision count={4} />
      </div>,
    );
    expect(r.container.querySelectorAll("[data-beam]")).toHaveLength(0);
    expect(r.container.querySelectorAll("[data-falling-beam]")).toHaveLength(0);
  });
});

/* ------------------------------ WavyBackground ------------------------------ */

describe("WavyBackground", () => {
  it("ノイズ・渦の向き・速さ", () => {
    for (let i = 0; i < 30; i++) {
      const n = noise3(i * 0.3, i * 0.7, i * 0.1);
      expect(n).toBeGreaterThanOrEqual(-1);
      expect(n).toBeLessThanOrEqual(1);
    }
    expect(noise3(1.5, 2.5, 0.5)).toBe(noise3(1.5, 2.5, 0.5));
    // 中心の右側では下向き（時計回り）に流れる
    expect(swirlAngle(10, 0, 0, 0, 0)).toBeCloseTo(Math.PI / 2);
    expect(waveSpeed("slow")).toBeLessThan(waveSpeed("fast"));
    expect(waveSpeed(0.5)).toBe(0.5);
  });
  it("波と渦を canvas に描き、波の canvas はぼかす", () => {
    const frames = manualFrames();
    const { calls } = fakeCanvas(300, 200);
    const { container } = render(
      <div>
        <WavyBackground blur={6}>波</WavyBackground>
        <Vortex particleCount={20} />
      </div>,
    );
    frames.flush(3);
    expect(calls).toContain("stroke");
    expect(calls).toContain("lineTo");
    expect(container.querySelector("canvas")?.style.filter).toBe("blur(6px)");
    expect(screen.getByText("波")).toBeTruthy();
  });
});

/* ------------------------------ GlowingStars ------------------------------ */

describe("GlowingStars", () => {
  it("重複なしで選び、列ごとに遅らせる", () => {
    const picked = pickStars(20, 5, seededRandom(4));
    expect(picked).toHaveLength(5);
    expect(new Set(picked).size).toBe(5);
    expect(picked.every((i) => i >= 0 && i < 20)).toBe(true);
    expect(pickStars(3, 10)).toHaveLength(3);
    expect(starDelay(19, 18, 0.01)).toBe(0.01);
  });
  it("待機中は一定間隔で数個だけ光らせ、タイマーを解放する", () => {
    vi.useFakeTimers();
    try {
      const { container, unmount } = render(
        <GlowingStars rows={2} cols={5} idleCount={3} interval={1000} />,
      );
      expect(container.querySelectorAll("[data-star='on']")).toHaveLength(3);
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(container.querySelectorAll("[data-star='on']")).toHaveLength(3);
      const clear = vi.spyOn(globalThis, "clearInterval");
      unmount();
      expect(clear).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
  it("カードにホバー・フォーカスすると全部光り、星は読み上げない", () => {
    render(
      <GlowingStarsCard rows={2} cols={4}>
        <GlowingStarsTitle>タイトル</GlowingStarsTitle>
        <GlowingStarsDescription>説明文</GlowingStarsDescription>
        <a href="#x">リンク</a>
      </GlowingStarsCard>,
    );
    const grid = document.querySelector("[data-active]")!;
    expect(hidden(grid)).toBe(true);
    expect(grid.getAttribute("data-active")).toBe("false");
    const card = screen
      .getByRole("heading", { name: "タイトル" })
      .closest("div")!.parentElement!;
    fireEvent.mouseEnter(card);
    expect(grid.getAttribute("data-active")).toBe("true");
    expect(document.querySelectorAll("[data-star='on']")).toHaveLength(8);
    fireEvent.mouseLeave(card);
    expect(grid.getAttribute("data-active")).toBe("false");
    act(() => screen.getByRole("link", { name: "リンク" }).focus());
    expect(grid.getAttribute("data-active")).toBe("true");
    act(() => screen.getByRole("link", { name: "リンク" }).blur());
    expect(grid.getAttribute("data-active")).toBe("false");
  });
});
