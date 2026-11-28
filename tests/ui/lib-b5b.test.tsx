// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CanvasRevealEffect,
  dotOpacity,
  hash01,
  revealDelay,
} from "../../scripts/catalog/ui-library/CanvasRevealEffect";
import {
  Cover,
  makeBeams,
  makeStars,
  mulberry32,
} from "../../scripts/catalog/ui-library/Cover";
import {
  GeminiEffect,
  geminiPath,
  lineProgress,
  scrollProgress,
} from "../../scripts/catalog/ui-library/GeminiEffect";
import {
  Confetti,
  ConfettiButton,
  type ConfettiHandle,
  createParticles,
  originFromRect,
  resolveOptions,
  stepParticle,
  useConfetti,
} from "../../scripts/catalog/ui-library/Confetti";
import {
  CoolMode,
  coolOpacity,
  spawnCoolParticles,
  stepCoolParticle,
} from "../../scripts/catalog/ui-library/CoolMode";
import {
  Aura,
  Backlight,
  glowPadding,
  hexToRgba,
  sanitizeId,
} from "../../scripts/catalog/ui-library/Backlight";
import {
  blurLayers,
  edgeState,
  ProgressiveBlur,
} from "../../scripts/catalog/ui-library/ProgressiveBlur";
import {
  clampPoint,
  Lens,
  lensView,
  moveByKey,
} from "../../scripts/catalog/ui-library/Lens";
import {
  approach,
  MaskReveal,
  maskImageAt,
} from "../../scripts/catalog/ui-library/MaskReveal";
import {
  detectGlassSupport,
  glassLayerStyle,
  LiquidGlass,
} from "../../scripts/catalog/ui-library/LiquidGlass";
import {
  brightnessGrid,
  cameraErrorStatus,
  coverRect,
  distortOffset,
  dotRadius,
  PixelatedCanvas,
  pixelate,
  PixelImage,
  pixelSteps,
  sampleGrid,
  WebcamPixelGrid,
} from "../../scripts/catalog/ui-library/PixelImage";
import {
  ASCII_CHARSETS,
  AsciiArt,
  luminance,
  toAscii,
} from "../../scripts/catalog/ui-library/AsciiArt";
import {
  bayerMatrix,
  DitherField,
  DitherImage,
  ditherPixels,
  ditherWave,
  parseHexColor,
} from "../../scripts/catalog/ui-library/DitherImage";
import {
  cellHash,
  GLYPH_SETS,
  GlyphMatrix,
  glyphIndex,
  maskFromAlpha,
  waveIntensity,
} from "../../scripts/catalog/ui-library/GlyphMatrix";
import {
  channelShift,
  ChromaticImage,
  tiltFromPointer,
} from "../../scripts/catalog/ui-library/ChromaticImage";

/** prefers-reduced-motion の結果を差し替える */
function setReducedMotion(on: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches: on && query.includes("reduce"),
        media: query,
        onchange: null,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
}

/** どのメソッドを呼んでも何もしない 2D コンテキスト */
function fakeContext(): CanvasRenderingContext2D {
  const store: Record<string | symbol, unknown> = {};
  return new Proxy(store, {
    get: (t, k) => (k in t ? t[k] : () => undefined),
    set: (t, k, v) => {
      t[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const rect = (width: number, height: number) =>
  ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  }) as DOMRect;

beforeEach(() => {
  // jsdom の canvas は getContext を呼ぶと「Not implemented」を出すので、既定では null を返す
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => null,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("CanvasRevealEffect", () => {
  it("中心ほど早く現れ、経過時間で不透明度が上がる", () => {
    expect(revealDelay(2, 2, 5, 5, 10)).toBe(0);
    expect(revealDelay(0, 0, 5, 5, 10)).toBeGreaterThan(
      revealDelay(1, 2, 5, 5, 10),
    );
    expect(dotOpacity(100, 200)).toBe(0);
    expect(dotOpacity(350, 200, 300)).toBe(0.5);
    expect(dotOpacity(1000, 0)).toBe(1);
    expect(hash01(5)).toBe(hash01(5));
    expect(hash01(5)).toBeGreaterThanOrEqual(0);
    expect(hash01(5)).toBeLessThan(1);
  });
  it("ホバーで開き、canvas は装飾、reduced-motion を検知する", () => {
    setReducedMotion(true);
    const { container } = render(
      <CanvasRevealEffect>
        <p>中身</p>
      </CanvasRevealEffect>,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(screen.getByText("中身")).toBeTruthy();
    expect(container.querySelector("canvas")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    expect(root.dataset.motion).toBe("reduced");
    fireEvent.pointerEnter(root);
    expect(root.dataset.revealed).toBe("true");
    fireEvent.pointerLeave(root);
    expect(root.dataset.revealed).toBeUndefined();
  });
  it("revealed で外から開閉できる", () => {
    const { container } = render(<CanvasRevealEffect revealed />);
    expect((container.firstElementChild as HTMLElement).dataset.revealed).toBe(
      "true",
    );
  });
});

describe("Cover", () => {
  it("同じシードなら同じ星と筋になる", () => {
    const a = mulberry32(3);
    const b = mulberry32(3);
    expect(a()).toBe(b());
    const stars = makeStars(10, 2);
    expect(stars).toHaveLength(10);
    expect(stars).toEqual(makeStars(10, 2));
    expect(
      stars.every((s) => s.x >= 10 && s.x <= 90 && s.y >= 10 && s.y <= 90),
    ).toBe(true);
    expect(makeBeams(4, 1)).toHaveLength(4);
  });
  it("ホバーで筋と星を出し、reduced-motion では出さない", () => {
    const { container, unmount } = render(
      <Cover beams={3} stars={5}>
        速さ
      </Cover>,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(container.querySelectorAll("[data-cover-anim]")).toHaveLength(0);
    fireEvent.pointerEnter(root);
    expect(root.dataset.active).toBe("true");
    expect(container.querySelectorAll("[data-cover-anim]")).toHaveLength(8);
    unmount();

    setReducedMotion(true);
    const r = render(
      <Cover active beams={3} stars={5}>
        速さ
      </Cover>,
    );
    expect(r.container.querySelectorAll("[data-cover-anim]")).toHaveLength(0);
    expect((r.container.firstElementChild as HTMLElement).dataset.motion).toBe(
      "reduced",
    );
  });
});

describe("GeminiEffect", () => {
  it("スクロール量と線ごとの描画量", () => {
    expect(scrollProgress(0, 1000, 400)).toBe(0);
    expect(scrollProgress(-300, 1000, 400)).toBe(0.5);
    expect(scrollProgress(-900, 1000, 400)).toBe(1);
    expect(scrollProgress(200, 1000, 400)).toBe(0);
    expect(lineProgress(1, 4, 5)).toBe(1);
    expect(lineProgress(0.2, 4, 5)).toBe(0);
    expect(lineProgress(0.5, 0, 5)).toBeCloseTo(0.5 / 0.75);
    expect(geminiPath(0, 5).startsWith("M0 120")).toBe(true);
  });
  it("progress を渡すとその量で描き、reduced-motion では全部描く", () => {
    const { container, unmount } = render(
      <GeminiEffect title="見出し" progress={0.5} />,
    );
    expect(screen.getByRole("heading", { name: "見出し" })).toBeTruthy();
    expect(container.querySelector("section")?.dataset.progress).toBe("0.50");
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    unmount();
    setReducedMotion(true);
    const r = render(<GeminiEffect title="見出し" />);
    expect(r.container.querySelector("section")?.dataset.progress).toBe("1.00");
  });
});

describe("Confetti", () => {
  it("粒子の生成と 1 フレームの移動", () => {
    let seq = 0;
    const rand = () => (seq = (seq + 0.37) % 1);
    const ps = createParticles(
      { particleCount: 5, origin: { x: 0.5, y: 1 } },
      200,
      100,
      rand,
    );
    expect(ps).toHaveLength(5);
    expect(ps.every((p) => p.x === 100 && p.y === 100 && p.vy < 0)).toBe(true);
    const moved = stepParticle({ ...ps[0], vx: 0, vy: 0 }, 1, 0.5, 1);
    expect(moved.vy).toBe(0.5);
    expect(moved.y).toBe(100.5);
    expect(moved.life).toBe(1);
    expect(
      originFromRect(
        { left: 50, top: 0, width: 100, height: 100 },
        { width: 200, height: 200 },
      ),
    ).toEqual({ x: 0.5, y: 0.25 });
    expect(resolveOptions({ origin: { x: 0.5, y: 0.1 } }).particleCount).toBe(
      80,
    );
  });
  it("ref.fire() は canvas が無い・reduced-motion なら false、描けるなら true", () => {
    const ref = createRef<ConfettiHandle>();
    const { container } = render(<Confetti ref={ref} />);
    expect(container.querySelector("canvas")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    expect(ref.current?.fire()).toBe(false);
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(() =>
      fakeContext(),
    );
    expect(ref.current?.fire({ particleCount: 3 })).toBe(true);
    setReducedMotion(true);
    expect(ref.current?.fire()).toBe(false);
  });
  it("useConfetti は発射時に body へ canvas を足し、破棄時に外す", () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(() =>
      fakeContext(),
    );
    const holder: { api?: ReturnType<typeof useConfetti> } = {};
    function Probe() {
      holder.api = useConfetti();
      return null;
    }
    const { unmount } = render(<Probe />);
    act(() => {
      expect(holder.api?.fire({ particleCount: 2 })).toBe(true);
    });
    expect(
      document.body.querySelectorAll(":scope > canvas[aria-hidden]"),
    ).toHaveLength(1);
    unmount();
    expect(
      document.body.querySelectorAll(":scope > canvas[aria-hidden]"),
    ).toHaveLength(0);
  });
  it("ConfettiButton は onClick も呼ぶ", async () => {
    const onClick = vi.fn();
    render(<ConfettiButton onClick={onClick}>お祝い</ConfettiButton>);
    await userEvent.click(screen.getByRole("button", { name: "お祝い" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("CoolMode", () => {
  it("粒子の生成・移動・薄れ方", () => {
    const ps = spawnCoolParticles(
      10,
      20,
      { count: 3, particle: ["a", "b"] },
      () => 0.5,
      0,
    );
    expect(ps.map((p) => p.content)).toEqual(["a", "b", "a"]);
    expect(spawnCoolParticles(0, 0, {}, () => 0.5)[0].content).toBeNull();
    const moved = stepCoolParticle({ ...ps[0], vx: 1, vy: 0 }, 2, 0.5);
    expect([moved.x, moved.y, moved.vy]).toEqual([12, 22, 1]);
    expect(coolOpacity({ life: 0, ttl: 10 })).toBe(1);
    expect(coolOpacity({ life: 10, ttl: 10 })).toBe(0);
    expect(coolOpacity({ life: 8, ttl: 10 })).toBeCloseTo(0.5);
  });
  it("Enter で粒子のレイヤーを出し、破棄時に外す。reduced-motion では出さない", () => {
    const { unmount } = render(
      <CoolMode options={{ count: 4 }}>
        <button type="button">押す</button>
      </CoolMode>,
    );
    fireEvent.keyDown(screen.getByRole("button", { name: "押す" }), {
      key: "Enter",
    });
    const layer = document.body.querySelector(
      ":scope > div[aria-hidden='true']",
    );
    expect(layer?.children).toHaveLength(4);
    unmount();
    expect(
      document.body.querySelector(":scope > div[aria-hidden='true']"),
    ).toBeNull();

    setReducedMotion(true);
    render(
      <CoolMode>
        <button type="button">押す</button>
      </CoolMode>,
    );
    fireEvent.keyDown(screen.getByRole("button", { name: "押す" }), {
      key: "Enter",
    });
    expect(
      document.body.querySelector(":scope > div[aria-hidden='true']"),
    ).toBeNull();
  });
});

describe("Backlight / Aura", () => {
  it("ID の整形・色の変換・余白", () => {
    expect(sanitizeId(":r1:")).toBe("backlight-r1");
    expect(sanitizeId("«r2»")).toBe("backlight-r2");
    expect(hexToRgba("#f00", 0.5)).toBe("rgba(255, 0, 0, 0.5)");
    expect(hexToRgba("#336699", 2)).toBe("rgba(51, 102, 153, 1)");
    expect(hexToRgba("red", 1)).toBe("red");
    expect(glowPadding(10)).toBe(30);
  });
  it("Backlight は自分のフィルターを参照し、Aura の光は装飾で reduced-motion では止まる", () => {
    const { container } = render(
      <Backlight>
        <img
          src="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E"
          alt="サンプル"
        />
      </Backlight>,
    );
    const wrap = container.firstElementChild as HTMLElement;
    const id = container.querySelector("filter")?.id;
    expect(id).toMatch(/^backlight-/);
    expect(wrap.dataset.filter).toBe(id);
    expect(screen.getByAltText("サンプル")).toBeTruthy();

    setReducedMotion(true);
    const r = render(
      <Aura>
        <button type="button">新機能</button>
      </Aura>,
    );
    const layers =
      r.container.querySelectorAll<HTMLElement>("[data-aura-layer]");
    expect(layers.length).toBe(2);
    expect(layers[0].getAttribute("aria-hidden")).toBe("true");
    expect(Array.from(layers).every((l) => l.style.animation === "")).toBe(
      true,
    );
  });
});

describe("ProgressiveBlur", () => {
  it("層ごとのぼかしと端の判定", () => {
    const layers = blurLayers(4, 8);
    expect(layers.map((l) => l.blur)).toEqual([0.5, 2, 4.5, 8]);
    expect(layers[0]).toEqual({ blur: 0.5, from: 0, to: 25 });
    expect(edgeState(0, 500, 200)).toEqual({ top: false, bottom: true });
    expect(edgeState(300, 500, 200)).toEqual({ top: true, bottom: false });
    expect(edgeState(0, 200, 200)).toEqual({ top: false, bottom: false });
  });
  it("スクロール領域はキーボードで操作でき、位置に応じて端のぼかしを出す", () => {
    const { container } = render(
      <ProgressiveBlur aria-label="一覧">
        <p>項目</p>
      </ProgressiveBlur>,
    );
    const region = screen.getByRole("region", { name: "一覧" });
    expect(region.tabIndex).toBe(0);
    Object.defineProperty(region, "scrollHeight", {
      configurable: true,
      value: 500,
    });
    Object.defineProperty(region, "clientHeight", {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(region, "scrollTop", {
      configurable: true,
      writable: true,
      value: 100,
    });
    fireEvent.scroll(region);
    const top = container.querySelector<HTMLElement>("[data-edge='top']");
    const bottom = container.querySelector<HTMLElement>("[data-edge='bottom']");
    expect(top?.getAttribute("aria-hidden")).toBe("true");
    expect(top?.dataset.visible).toBe("true");
    expect(bottom?.dataset.visible).toBe("true");
    Object.defineProperty(region, "scrollTop", {
      configurable: true,
      writable: true,
      value: 300,
    });
    fireEvent.scroll(region);
    expect(bottom?.dataset.visible).toBeUndefined();
  });
});

describe("Lens", () => {
  it("位置の制限・矢印キー・拡大コピーの配置", () => {
    expect(clampPoint({ x: -5, y: 300 }, 100, 200)).toEqual({ x: 0, y: 200 });
    expect(moveByKey({ x: 50, y: 50 }, "ArrowRight", 10, 100, 100)).toEqual({
      x: 60,
      y: 50,
    });
    expect(moveByKey({ x: 95, y: 5 }, "ArrowUp", 10, 100, 100)).toEqual({
      x: 95,
      y: 0,
    });
    expect(moveByKey({ x: 0, y: 0 }, "a", 10, 1, 1)).toBeNull();
    const v = lensView({ x: 100, y: 60 }, 2, 80);
    expect(v.lens).toEqual({ left: 60, top: 20, width: 80, height: 80 });
    expect(v.content).toMatchObject({
      left: -60,
      transformOrigin: "100px 60px",
      transform: "scale(2)",
    });
  });
  it("フォーカスで表示し、矢印で移動、+ で倍率を上げ、Esc で隠す", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
      rect(200, 100),
    );
    const { container } = render(
      <Lens size={160} zoom={2}>
        <p>拡大する中身</p>
      </Lens>,
    );
    const group = screen.getByRole("group", { name: "拡大レンズ" });
    act(() => group.focus());
    expect(group.dataset.lensVisible).toBe("true");
    const lens = container.querySelector<HTMLElement>(
      ".rounded-full[aria-hidden='true']",
    );
    expect(lens?.style.left).toBe("20px");
    fireEvent.keyDown(group, { key: "ArrowRight" });
    expect(lens?.style.left).toBe("30px");
    fireEvent.keyDown(group, { key: "+" });
    expect(screen.getByText("倍率 2.25 倍")).toBeTruthy();
    fireEvent.keyDown(group, { key: "Escape" });
    expect(group.dataset.lensVisible).toBeUndefined();
  });
});

describe("MaskReveal", () => {
  it("円形マスクと補間", () => {
    expect(maskImageAt(10.4, 20.6, 100)).toBe(
      "radial-gradient(circle at 10px 21px, #000 0px, #000 85.0px, transparent 100.0px)",
    );
    expect(approach(0, 100, 0.5, 1)).toBe(50);
    expect(approach(99.8, 100, 0.5, 1)).toBe(100);
  });
  it("フォーカスで開き Esc で閉じる。隠れた内容は要約で読める", () => {
    render(
      <MaskReveal
        aria-label="コピー"
        reveal={<p>裏の文</p>}
        revealLabel="裏の文"
      >
        <p>表の文</p>
      </MaskReveal>,
    );
    const group = screen.getByRole("group", { name: "コピー" });
    expect(group.getAttribute("aria-describedby")).toBeTruthy();
    expect(
      document.getElementById(group.getAttribute("aria-describedby") ?? "")
        ?.textContent,
    ).toContain("裏の文");
    act(() => group.focus());
    expect(group.dataset.open).toBe("true");
    fireEvent.keyDown(group, { key: "Escape" });
    expect(group.dataset.open).toBeUndefined();
  });
});

describe("LiquidGlass", () => {
  it("対応状況を 3 段階で判定する", () => {
    expect(detectGlassSupport(() => false)).toBe("none");
    expect(
      detectGlassSupport(() => true, "Mozilla/5.0 Chrome/130.0 Safari/537.36"),
    ).toBe("refraction");
    expect(
      detectGlassSupport(() => true, "Mozilla/5.0 Version/18 Safari/605.1.15"),
    ).toBe("blur");
    expect(detectGlassSupport(() => true, "Mozilla/5.0 Firefox/133.0")).toBe(
      "blur",
    );
    expect(glassLayerStyle("none", "x", 3, "t")).toEqual({
      background: "rgba(255,255,255,0.72)",
    });
    expect(
      String(glassLayerStyle("refraction", "f1", 3, "t").backdropFilter),
    ).toMatch(/^url\(#f1\)/);
  });
  it("CSS.supports が使えなければ半透明、使えれば屈折に切り替える", () => {
    const { container, unmount } = render(<LiquidGlass>名刺</LiquidGlass>);
    expect(screen.getByText("名刺")).toBeTruthy();
    expect((container.firstElementChild as HTMLElement).dataset.glass).toBe(
      "none",
    );
    unmount();
    vi.stubGlobal("CSS", { supports: () => true });
    const r = render(<LiquidGlass>名刺</LiquidGlass>);
    expect((r.container.firstElementChild as HTMLElement).dataset.glass).toBe(
      "refraction",
    );
  });
});

describe("PixelImage / PixelatedCanvas / WebcamPixelGrid", () => {
  const img = new Uint8ClampedArray([
    0, 0, 0, 255, 100, 100, 100, 255, 200, 0, 0, 255, 0, 0, 200, 255, 10, 10,
    10, 255, 30, 30, 30, 255, 0, 0, 0, 0, 0, 0, 0, 0,
  ]);
  it("pixelate はブロックごとに平均色で塗る", () => {
    const out = pixelate(img, 4, 2, 2);
    expect(Array.from(out.slice(0, 4))).toEqual([35, 35, 35, 255]);
    expect(Array.from(out.slice(8, 12))).toEqual([50, 0, 50, 128]);
    expect(Array.from(pixelate(img, 4, 2, 1))).toEqual(Array.from(img));
    expect(pixelSteps(32)).toEqual([32, 16, 8, 4, 2, 1]);
    expect(pixelSteps(12)).toEqual([12, 6, 3, 1]);
    const grid = sampleGrid(img, 4, 2, 2);
    expect([grid.cols, grid.rows, grid.cells[1].r]).toEqual([2, 1, 50]);
  });
  it("歪み・明るさ・ドット半径・カメラの失敗理由・切り出し", () => {
    expect(distortOffset(100, 0, 0, 0, 50, 10)).toEqual({ dx: 0, dy: 0 });
    expect(distortOffset(10, 0, 0, 0, 20, 8)).toEqual({ dx: 2, dy: 0 });
    expect(
      brightnessGrid(
        new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]),
        2,
        1,
      ).map((b) => Number(b.toFixed(3))),
    ).toEqual([1, 0]);
    expect(dotRadius(0, 10)).toBe(0);
    expect(dotRadius(1, 10)).toBe(5);
    expect(cameraErrorStatus({ name: "NotAllowedError" })).toBe("denied");
    expect(cameraErrorStatus({ name: "NotFoundError" })).toBe("notfound");
    expect(cameraErrorStatus(new Error("x"))).toBe("error");
    expect(coverRect(200, 100, 100, 100)).toEqual({
      sx: 50,
      sy: 0,
      sw: 100,
      sh: 100,
    });
  });
  it("画像の canvas は role=img と代替テキストを持つ", () => {
    render(
      <>
        <PixelImage src={() => {}} alt="モザイク画像" />
        <PixelatedCanvas src={() => {}} alt="ドット画像" />
      </>,
    );
    expect(screen.getByRole("img", { name: "モザイク画像" }).tagName).toBe(
      "CANVAS",
    );
    expect(screen.getByRole("img", { name: "ドット画像" }).tagName).toBe(
      "CANVAS",
    );
  });
  it("getUserMedia が無ければ使えないと知らせる", async () => {
    render(<WebcamPixelGrid />);
    await userEvent.click(screen.getByRole("button", { name: "カメラを開始" }));
    expect(screen.getByRole("status").textContent).toContain(
      "このブラウザではカメラを使えません",
    );
    expect(
      (
        screen.getByRole("button", {
          name: "カメラを開始",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });
  it("拒否されたら許可を促し、許可されたら停止でトラックを止める", async () => {
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(
        Object.assign(new Error("denied"), { name: "NotAllowedError" }),
      );
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() =>
      Promise.resolve(),
    );
    try {
      const { unmount } = render(<WebcamPixelGrid />);
      await userEvent.click(
        screen.getByRole("button", { name: "カメラを開始" }),
      );
      expect(await screen.findByText(/許可されませんでした/)).toBeTruthy();

      const stop = vi.fn();
      getUserMedia.mockResolvedValueOnce({ getTracks: () => [{ stop }] });
      await userEvent.click(
        screen.getByRole("button", { name: "カメラを開始" }),
      );
      await screen.findByText("カメラの映像をドットで表示しています。");
      const stopButton = screen.getByRole("button", { name: "カメラを停止" });
      expect(getUserMedia).toHaveBeenCalledWith(
        expect.objectContaining({ audio: false }),
      );
      await userEvent.click(stopButton);
      expect(stop).toHaveBeenCalledTimes(1);

      const stop2 = vi.fn();
      getUserMedia.mockResolvedValueOnce({
        getTracks: () => [{ stop: stop2 }],
      });
      await userEvent.click(
        screen.getByRole("button", { name: "カメラを開始" }),
      );
      await screen.findByText("カメラの映像をドットで表示しています。");
      unmount();
      expect(stop2).toHaveBeenCalledTimes(1);
    } finally {
      Reflect.deleteProperty(navigator, "mediaDevices");
    }
  });
});

describe("AsciiArt", () => {
  const bw = new Uint8ClampedArray([
    0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0,
    255, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255,
  ]);
  it("明るさを文字の濃さに対応させる", () => {
    expect(luminance(255, 255, 255)).toBeCloseTo(255);
    expect(luminance(0, 0, 0, 0)).toBe(255);
    expect(toAscii(bw, 4, 2, { columns: 2, aspect: 1 })).toEqual(["@ "]);
    expect(toAscii(bw, 4, 2, { columns: 2, aspect: 1, invert: true })).toEqual([
      " @",
    ]);
    expect(toAscii(bw, 4, 2, { columns: 4, aspect: 2, charset: " #" })).toEqual(
      ["##  ", "##  "],
    );
    expect(toAscii(bw, 4, 2, { columns: 2, charset: "" })).toEqual([]);
    expect(ASCII_CHARSETS.blocks).toBe(" ░▒▓█");
  });
  it("1 枚の絵として読ませ、読めない画像は文言を出す", async () => {
    render(<AsciiArt src={() => {}} alt="球体" />);
    expect(screen.getByRole("img", { name: "球体" }).tagName).toBe("PRE");
    expect(await screen.findByText("画像を読み込めませんでした")).toBeTruthy();
  });
});

describe("DitherImage / DitherField", () => {
  it("Bayer 行列とディザ", () => {
    expect(bayerMatrix(2)).toEqual([
      [0, 2],
      [3, 1],
    ]);
    expect(
      bayerMatrix(4)
        .flat()
        .sort((a, b) => a - b),
    ).toEqual(Array.from({ length: 16 }, (_, i) => i));
    expect(bayerMatrix(3)).toHaveLength(4);
    const gray = new Uint8ClampedArray(16).map((_, i) =>
      i % 4 === 3 ? 255 : 128,
    );
    const out = ditherPixels(gray, 2, 2, {
      matrixSize: 2,
      dark: [0, 0, 0],
      light: [255, 255, 255],
    });
    expect([0, 4, 8, 12].filter((i) => out[i] === 255)).toHaveLength(2);
    expect(
      Array.from(
        ditherPixels(new Uint8ClampedArray([0, 0, 0, 255]), 1, 1, {
          dark: [1, 2, 3],
        }),
      ),
    ).toEqual([1, 2, 3, 255]);
    expect(parseHexColor("#0af")).toEqual([0, 170, 255]);
    expect(parseHexColor("nope")).toEqual([0, 0, 0]);
    for (let i = 0; i < 20; i++) {
      const w = ditherWave(i * 3, i * 7, i * 0.3);
      expect(w).toBeGreaterThanOrEqual(0);
      expect(w).toBeLessThanOrEqual(1);
    }
  });
  it("画像は role=img、背景の canvas は装飾で、reduced-motion を検知する", () => {
    setReducedMotion(true);
    const { container } = render(
      <>
        <DitherImage src={() => {}} alt="ディザ画像" />
        <DitherField>
          <p>上の文字</p>
        </DitherField>
      </>,
    );
    expect(screen.getByRole("img", { name: "ディザ画像" })).toBeTruthy();
    expect(screen.getByText("上の文字")).toBeTruthy();
    const field = container.querySelector<HTMLElement>("[data-motion]");
    expect(field?.dataset.motion).toBe("reduced");
    expect(field?.querySelector("canvas")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
  });
});

describe("GlyphMatrix", () => {
  it("字形の番号は範囲内で、時間とともに入れ替わる", () => {
    for (let i = 0; i < 30; i++) {
      const g = glyphIndex(i, 3, i * 0.7, 5);
      expect(Number.isInteger(g) && g >= 0 && g < 5).toBe(true);
      expect(waveIntensity(i, 2, i)).toBeGreaterThanOrEqual(0);
      expect(cellHash(i, i * 3)).toBeLessThan(1);
    }
    const seen = new Set<number>();
    for (let t = 0; t < 20; t += 0.5) seen.add(glyphIndex(2, 3, t, 10));
    expect(seen.size).toBeGreaterThan(3);
    expect(glyphIndex(1, 1, 0, 0)).toBe(0);
    expect(
      maskFromAlpha(new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255]), 2, 1),
    ).toEqual([false, true]);
    expect(Array.from(GLYPH_SETS.binary)).toEqual(["0", "1"]);
  });
  it("text があればロゴとして読み、無ければ装飾", () => {
    const { container } = render(
      <>
        <GlyphMatrix text="DEV" />
        <GlyphMatrix />
      </>,
    );
    expect(screen.getByRole("img", { name: "DEV" }).tagName).toBe("CANVAS");
    expect(
      container.querySelectorAll("canvas")[1].getAttribute("aria-hidden"),
    ).toBe("true");
  });
});

describe("ChromaticImage", () => {
  it("傾きとチャンネルのずれ", () => {
    expect(tiltFromPointer(50, 50, 100, 100, 10)).toEqual({
      rotateX: 0,
      rotateY: 0,
      nx: 0,
      ny: 0,
    });
    expect(tiltFromPointer(100, 0, 100, 100, 10)).toMatchObject({
      rotateX: 10,
      rotateY: 10,
    });
    expect(channelShift(6, 0.5, 0, false)).toEqual({
      r: { x: 0, y: 0 },
      b: { x: 0, y: 0 },
    });
    expect(channelShift(10, -1, 1, true)).toEqual({
      r: { x: -10, y: 5 },
      b: { x: 10, y: -5 },
    });
  });
  it("ホバーで R と B がずれ、reduced-motion ではずれない", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
      rect(320, 200),
    );
    const { container, unmount } = render(
      <ChromaticImage
        src="data:image/svg+xml,%3Csvg%2F%3E"
        alt="色収差の画像"
      />,
    );
    const root = screen.getByRole("img", { name: "色収差の画像" });
    const imgs = container.querySelectorAll("img");
    expect(imgs).toHaveLength(3);
    expect(
      Array.from(imgs).every(
        (i) =>
          i.getAttribute("alt") === "" &&
          i.getAttribute("aria-hidden") === "true",
      ),
    ).toBe(true);
    fireEvent.pointerMove(root, { clientX: 300, clientY: 100 });
    expect(root.dataset.active).toBe("true");
    expect(imgs[0].style.transform).not.toContain("translate(0px, 0px)");
    unmount();

    setReducedMotion(true);
    render(<ChromaticImage src="data:image/svg+xml,%3Csvg%2F%3E" alt="静止" />);
    const still = screen.getByRole("img", { name: "静止" });
    fireEvent.pointerMove(still, { clientX: 300, clientY: 100 });
    expect(still.dataset.active).toBeUndefined();
  });
});
