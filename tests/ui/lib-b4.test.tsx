// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AnimatedGradientText,
  AuroraText,
  colourAt,
  ColourfulText,
  DiaTextReveal,
  gradientCss,
  ShinyText,
  splitGraphemes,
  StripedText,
  wavePatternSvg,
} from "../../scripts/catalog/ui-library/GradientText";
import {
  hiddenStyle,
  segmentText,
  TextAnimate,
  TextGenerateEffect,
} from "../../scripts/catalog/ui-library/TextAnimate";
import {
  initialTyping,
  sliceWords,
  TypewriterEffect,
  TypingAnimation,
  typingDelay,
  typingStep,
  type TypingState,
} from "../../scripts/catalog/ui-library/TypingAnimation";
import {
  ContainerTextFlip,
  FlipWords,
  nextIndex,
  WordRotate,
} from "../../scripts/catalog/ui-library/WordRotate";
import {
  EncryptedText,
  HyperText,
  KATAKANA,
  LATIN,
  placeholderFrame,
  scrambleFrame,
  scrambleSetFor,
} from "../../scripts/catalog/ui-library/HyperText";
import {
  MorphingText,
  morphStyles,
} from "../../scripts/catalog/ui-library/MorphingText";
import {
  charAngle,
  charTransform,
  SpinningText,
} from "../../scripts/catalog/ui-library/SpinningText";
import {
  createSparkle,
  SparklesText,
} from "../../scripts/catalog/ui-library/SparklesText";
import {
  LineShadowText,
  stripeBackground,
} from "../../scripts/catalog/ui-library/LineShadowText";
import {
  ComicText,
  dotPattern,
} from "../../scripts/catalog/ui-library/ComicText";
import {
  kineticStyle,
  KineticText,
  proximityWeights,
} from "../../scripts/catalog/ui-library/KineticText";
import {
  pairChars,
  Text3DFlip,
} from "../../scripts/catalog/ui-library/Text3DFlip";
import {
  scrollProgress,
  splitWords,
  TextReveal,
  wordOpacity,
} from "../../scripts/catalog/ui-library/TextReveal";
import {
  estimateTextWidth,
  textMaskUrl,
  VideoText,
} from "../../scripts/catalog/ui-library/VideoText";
import {
  HeroHighlight,
  Highlight,
  Highlighter,
  PointerHighlight,
  roughPaths,
  seededRandom,
  squiggleSvg,
  SquigglyText,
} from "../../scripts/catalog/ui-library/Highlighter";
import {
  ScrollVelocity,
  scrollDirection,
  velocityMultiplier,
  wrap,
} from "../../scripts/catalog/ui-library/ScrollVelocity";
import {
  fitFontSize,
  pointerToPercent,
  TextHoverEffect,
} from "../../scripts/catalog/ui-library/TextHoverEffect";
import {
  flipSequence,
  normalizeBoard,
  TextFlippingBoard,
} from "../../scripts/catalog/ui-library/TextFlippingBoard";
import {
  keyStep,
  revealPercent,
  TextRevealCard,
} from "../../scripts/catalog/ui-library/TextRevealCard";

/** prefers-reduced-motion: reduce の環境にする */
function mockReducedMotion(matches: boolean) {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: matches && query.includes("prefers-reduced-motion"),
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  return () => {
    window.matchMedia = original;
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("共通: 文字の分割", () => {
  it("日本語・絵文字・結合文字を書記素単位に分ける", () => {
    expect(splitGraphemes("日本語")).toEqual(["日", "本", "語"]);
    expect(splitGraphemes("👨‍👩‍👧あ")).toHaveLength(2);
    expect(splitGraphemes("が")).toHaveLength(1);
    expect(splitGraphemes("")).toEqual([]);
  });
});

describe("GradientText", () => {
  it("グラデーションは最初の色を末尾に足してループさせる", () => {
    expect(gradientCss(["red", "blue"], 45)).toBe(
      "linear-gradient(45deg, red, blue, red)",
    );
    expect(gradientCss([])).toContain("linear-gradient(90deg");
  });
  it("colourAt は offset でずれて循環する（負でも安全）", () => {
    const p = ["a", "b", "c"];
    expect(colourAt(0, 0, p)).toBe("a");
    expect(colourAt(2, 2, p)).toBe("b");
    expect(colourAt(0, -1, p)).toBe("c");
    expect(colourAt(1, 0, [])).toBe("currentColor");
  });
  it("縞模様は SVG の data URI", () => {
    const url = wavePatternSvg(["#f00", "#0f0"], 40, 12);
    expect(url.startsWith('url("data:image/svg+xml,')).toBe(true);
    expect(decodeURIComponent(url)).toContain("<path");
  });
  it("文字を分割しない部品はそのまま読める", () => {
    render(
      <>
        <AnimatedGradientText as="h2">流れる文字</AnimatedGradientText>
        <AuroraText>オーロラ</AuroraText>
        <ShinyText>光る文字</ShinyText>
        <StripedText>縞</StripedText>
      </>,
    );
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "流れる文字",
    );
    expect(screen.getByText("オーロラ")).toBeTruthy();
    expect(screen.getByText("光る文字")).toBeTruthy();
  });
  it("ColourfulText は分割側が aria-hidden で、元の文字列が 1 回だけ読める。時間で色が変わる", () => {
    vi.useFakeTimers();
    render(
      <ColourfulText palette={["red", "blue"]} interval={100}>
        色文字
      </ColourfulText>,
    );
    expect(screen.getByText("色文字").className).toContain("sr-only");
    const hidden = screen.getByTestId("colourful-chars");
    expect(hidden.getAttribute("aria-hidden")).toBe("true");
    const first = hidden.children[0] as HTMLElement;
    expect(first.style.color).toBe("red");
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect((hidden.children[0] as HTMLElement).style.color).toBe("blue");
  });
  it("DiaTextReveal は reduced-motion で色の付いた文字を静的に表示する", () => {
    const restore = mockReducedMotion(true);
    render(<DiaTextReveal color="rgb(1, 2, 3)">現れる</DiaTextReveal>);
    const el = screen.getByText("現れる") as HTMLElement;
    expect(el.style.color).toBe("rgb(1, 2, 3)");
    expect(el.getAttribute("style") ?? "").not.toContain("animation");
    restore();
  });
});

describe("TextAnimate", () => {
  it("segmentText は連結すると元に戻る（文字・単語・行）", () => {
    const t = "今日は 晴れ\n明日は雨";
    for (const by of ["character", "word", "line"] as const) {
      expect(segmentText(t, by).join("")).toBe(t);
    }
    expect(segmentText("a\nb", "line")).toEqual(["a", "\n", "b"]);
    expect(segmentText("ねこ", "character")).toEqual(["ね", "こ"]);
  });
  it("hiddenStyle は種類ごとに出現前の見た目を返す", () => {
    expect(hiddenStyle("fade")).toEqual({ opacity: 0 });
    expect(hiddenStyle("blur").filter).toContain("blur");
    expect(hiddenStyle("slide-up").transform).toContain("translateY");
    expect(hiddenStyle("scale").transform).toContain("scale");
  });
  it("表示範囲に入るまでは隠れており、読み上げ用の元文字列は 1 回だけある", () => {
    render(<TextAnimate by="character">こんにちは</TextAnimate>);
    const sr = screen.getByText("こんにちは");
    expect(sr.className).toContain("sr-only");
    const p = sr.closest("p")!;
    expect(p.getAttribute("data-state")).toBe("hidden");
    expect(p.querySelectorAll("[data-segment]")).toHaveLength(5);
  });
  it("startOnView=false なら次のフレームで表示状態になる", async () => {
    render(<TextAnimate startOnView={false}>すぐに出る</TextAnimate>);
    const p = screen.getByText("すぐに出る").closest("p")!;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });
    expect(p.getAttribute("data-state")).toBe("shown");
  });
  it("reduced-motion では最初から表示する。TextGenerateEffect も描画できる", () => {
    const restore = mockReducedMotion(true);
    render(<TextGenerateEffect>言葉が順に浮かぶ</TextGenerateEffect>);
    const p = screen.getByText("言葉が順に浮かぶ").closest("p")!;
    expect(p.getAttribute("data-state")).toBe("shown");
    restore();
  });
});

describe("TypingAnimation", () => {
  it("typingStep は 打つ → 止まる → 消す → 次の文 と進む", () => {
    const lengths = [2, 1];
    let s: TypingState = initialTyping;
    const seen: string[] = [];
    for (let i = 0; i < 8; i++) {
      s = typingStep(s, lengths, true);
      seen.push(`${s.index}:${s.length}:${s.phase}`);
    }
    expect(seen).toEqual([
      "0:1:typing",
      "0:2:typing",
      "0:2:pausing",
      "0:2:deleting",
      "0:1:deleting",
      "0:0:deleting",
      "1:0:typing",
      "1:1:typing",
    ]);
  });
  it("loop=false なら最後の文を打ち終えて done", () => {
    let s: TypingState = initialTyping;
    for (let i = 0; i < 5; i++) s = typingStep(s, [2], false);
    expect(s).toEqual({ index: 0, length: 2, phase: "done" });
    expect(
      typingDelay(
        { ...s, phase: "pausing" },
        { typeSpeed: 1, deleteSpeed: 2, pauseDelay: 3 },
      ),
    ).toBe(3);
  });
  it("1 文字ずつ打ち、読み上げは元の文字列 1 回", () => {
    vi.useFakeTimers();
    render(
      <TypingAnimation startOnView={false} typeSpeed={50}>
        日本語
      </TypingAnimation>,
    );
    expect(screen.getByText("日本語").className).toContain("sr-only");
    const visible = screen.getByTestId("typing-visible");
    expect(visible.getAttribute("aria-hidden")).toBe("true");
    expect(visible.textContent).toBe("");
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(visible.textContent).toBe("日");
    act(() => {
      vi.advanceTimersByTime(50);
    });
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(visible.textContent).toBe("日本語");
  });
  it("reduced-motion では最初の文をそのまま表示する", () => {
    const restore = mockReducedMotion(true);
    render(<TypingAnimation>{["一つ目", "二つ目"]}</TypingAnimation>);
    expect(screen.getByTestId("typing-visible").textContent).toBe("一つ目");
    expect(screen.getByText("一つ目、二つ目").className).toContain("sr-only");
    restore();
  });
  it("sliceWords は単語をまたいで n 文字目まで切り出す。TypewriterEffect は reduced で全文", () => {
    const words = [
      { text: "あい" },
      { text: "うえお", className: "text-sky-500" },
    ];
    expect(sliceWords(words, 3)).toEqual(["あい", "う"]);
    expect(sliceWords(words, 0)).toEqual(["", ""]);
    const restore = mockReducedMotion(true);
    const { container } = render(
      <TypewriterEffect spaced={false} words={words} />,
    );
    expect(container.querySelector(".text-sky-500")?.textContent).toBe(
      "うえお",
    );
    restore();
  });
});

describe("WordRotate / FlipWords / ContainerTextFlip", () => {
  it("nextIndex は末尾の次を先頭に戻す", () => {
    expect(nextIndex(0, 3)).toBe(1);
    expect(nextIndex(2, 3)).toBe(0);
    expect(nextIndex(0, 0)).toBe(0);
  });
  it("一定間隔で単語が入れ替わり、ホバー中は止まる", () => {
    vi.useFakeTimers();
    const { container } = render(
      <WordRotate interval={1000} words={["朝", "昼", "夜"]} />,
    );
    expect(screen.getByText("朝、昼、夜").className).toContain("sr-only");
    expect(screen.getByTestId("word-rotate-current").textContent).toBe("朝");
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId("word-rotate-current").textContent).toBe("昼");
    fireEvent.mouseEnter(container.firstElementChild!);
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId("word-rotate-current").textContent).toBe("昼");
  });
  it("FlipWords と ContainerTextFlip も入れ替わる", () => {
    vi.useFakeTimers();
    render(
      <>
        <FlipWords interval={500} words={["速く", "強く"]} />
        <ContainerTextFlip interval={500} words={["A", "BB"]} />
      </>,
    );
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByTestId("flip-words-current").textContent).toBe("強く");
    expect(screen.getByTestId("container-flip-current").textContent).toBe("BB");
  });
  it("reduced-motion では入れ替えない", () => {
    vi.useFakeTimers();
    const restore = mockReducedMotion(true);
    render(<WordRotate interval={100} words={["一", "二"]} />);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByTestId("word-rotate-current").textContent).toBe("一");
    restore();
  });
});

describe("HyperText / EncryptedText", () => {
  it("文字の種類で入れ替え候補を選び、空白・記号は残す", () => {
    expect(scrambleSetFor("a")).toBe(LATIN);
    expect(scrambleSetFor("あ")).toBe(KATAKANA);
    expect(scrambleSetFor(" ")).toBeNull();
    expect(scrambleSetFor("、")).toBeNull();
    const frame = scrambleFrame(["H", "i", " ", "あ"], 1, () => 0);
    expect(frame).toEqual(["H", "A", " ", "ア"]);
  });
  it("placeholderFrame は乱数を使わず決まった記号を返す", () => {
    expect(placeholderFrame(["a", " ", "b"])).toEqual(
      placeholderFrame(["x", " ", "y"]),
    );
    expect(placeholderFrame(["a", " "])[1]).toBe(" ");
  });
  it("HyperText は読み上げ用の元文字列を持ち、ホバーで乱数表示が始まる", async () => {
    render(
      <HyperText animateOnMount={false} duration={10000}>
        HELLO
      </HyperText>,
    );
    const sr = screen.getByText("HELLO");
    expect(sr.className).toContain("sr-only");
    const root = sr.parentElement!;
    expect(root.hasAttribute("data-scrambling")).toBe(false);
    fireEvent.mouseEnter(root);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(root.hasAttribute("data-scrambling")).toBe(true);
  });
  it("EncryptedText は時間とともに解読され、reduced では最初から正しい文字", () => {
    vi.useFakeTimers();
    const { container } = render(
      <EncryptedText startOnView={false} revealDelayMs={10} flipDelayMs={20}>
        秘密
      </EncryptedText>,
    );
    const root = container.firstElementChild!;
    expect(root.hasAttribute("data-done")).toBe(false);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(root.hasAttribute("data-done")).toBe(true);
    expect(root.querySelector("[aria-hidden]")?.textContent).toBe("秘密");
  });
});

describe("MorphingText", () => {
  it("morphStyles は f=0 で今の単語がくっきり、f=1 で次の単語がくっきり", () => {
    const a = morphStyles(0);
    expect(a.current).toEqual({ blur: 0, opacity: 1 });
    expect(a.next.opacity).toBe(0);
    const b = morphStyles(1);
    expect(b.next).toEqual({ blur: 0, opacity: 1 });
    const m = morphStyles(0.5);
    expect(m.current.blur).toBeCloseTo(8);
    expect(m.next.opacity).toBeCloseTo(Math.pow(0.5, 0.4));
  });
  it("全単語を 1 回だけ読ませ、reduced では最初の単語だけを静的に表示", () => {
    const restore = mockReducedMotion(true);
    render(<MorphingText texts={["春", "夏"]} />);
    expect(screen.getByText("春、夏").className).toContain("sr-only");
    expect(screen.getByTestId("morph-current").textContent).toBe("春");
    expect(screen.queryByTestId("morph-next")).toBeNull();
    restore();
  });
});

describe("SpinningText", () => {
  it("角度と transform を計算する", () => {
    expect(charAngle(1, 4)).toBe(90);
    expect(charAngle(0, 0)).toBe(0);
    expect(charTransform(2, 4, 3)).toBe(
      "translate(-50%, -50%) rotate(180.000deg) translateY(-3em)",
    );
  });
  it("円周の文字は aria-hidden、元の文字列は sr-only", () => {
    const { container } = render(<SpinningText>まわる文字・</SpinningText>);
    expect(screen.getByText("まわる文字・").className).toContain("sr-only");
    const ring = container.querySelector("[data-spt-ring]")!;
    expect(ring.getAttribute("aria-hidden")).toBe("true");
    expect(ring.children).toHaveLength(6);
  });
});

describe("SparklesText", () => {
  it("createSparkle は乱数から決まったきらめきを作る", () => {
    const s = createSparkle(3, ["red", "blue"], () => 0.5);
    expect(s).toEqual({
      id: 3,
      x: 50,
      y: 50,
      color: "blue",
      scale: 0.9,
      delay: 0.3,
    });
  });
  it("きらめきは aria-hidden で一定間隔で入れ替わる。reduced では静止した星", () => {
    vi.useFakeTimers();
    const { container, unmount } = render(
      <SparklesText count={3} interval={100}>
        光
      </SparklesText>,
    );
    const deco = container.querySelector("[data-spk]")!;
    expect(deco.getAttribute("aria-hidden")).toBe("true");
    expect(deco.querySelectorAll("svg")).toHaveLength(3);
    unmount();
    const restore = mockReducedMotion(true);
    const r2 = render(<SparklesText>光</SparklesText>);
    const svgs = r2.container.querySelectorAll("[data-spk] svg");
    expect(svgs.length).toBe(3);
    expect(svgs[0].getAttribute("style") ?? "").not.toContain("animation");
    restore();
  });
});

describe("LineShadowText / ComicText", () => {
  it("影の複製は aria-hidden で、読める文字は 1 つ", () => {
    const { container } = render(<LineShadowText>影</LineShadowText>);
    expect(
      container.querySelector("[data-lst-shadow]")?.getAttribute("aria-hidden"),
    ).toBe("true");
    expect(screen.getAllByText("影")).toHaveLength(2);
    expect(stripeBackground("#000", 2, 4)).toBe(
      "repeating-linear-gradient(45deg, #000 0 2px, transparent 2px 6px)",
    );
  });
  it("ComicText はドット柄で描け、表示範囲に入るまで登場を待つ", () => {
    expect(dotPattern("yellow", "red", 10).backgroundSize).toBe("10px 10px");
    const { container } = render(<ComicText>ドン</ComicText>);
    expect(screen.getByText("ドン")).toBeTruthy();
    expect(container.querySelector("[data-playing]")).toBeNull();
    const r2 = render(<ComicText startOnView={false}>バン</ComicText>);
    expect(r2.container.querySelector("[data-playing]")).not.toBeNull();
  });
});

describe("KineticText", () => {
  it("近い文字ほど重みが大きく、半径の外は 0", () => {
    const w = proximityWeights(
      [
        { x: 0, y: 0 },
        { x: 50, y: 0 },
        { x: 200, y: 0 },
      ],
      { x: 0, y: 0 },
      100,
    );
    expect(w[0]).toBe(1);
    expect(w[1]).toBeCloseTo(0.5);
    expect(w[2]).toBe(0);
    expect(proximityWeights([{ x: 0, y: 0 }], null, 100)).toEqual([0]);
  });
  it("kineticStyle は mode で太さ・拡大を切り替える", () => {
    const o = { minWeight: 300, maxWeight: 900, maxScale: 1.5 };
    expect(kineticStyle(1, "weight", o)).toEqual({
      fontWeight: 900,
      fontVariationSettings: "'wght' 900",
    });
    expect(kineticStyle(1, "scale", o)).toEqual({ transform: "scale(1.500)" });
    expect(kineticStyle(0, "auto", o).fontWeight).toBe(300);
  });
  it("分割した文字は aria-hidden、元の文字列は sr-only", () => {
    render(<KineticText>動く</KineticText>);
    const sr = screen.getByText("動く");
    expect(sr.className).toContain("sr-only");
    expect(sr.nextElementSibling?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("Text3DFlip", () => {
  it("pairChars は短い方を空白で埋める", () => {
    expect(pairChars("あい", "ABC")).toEqual([
      { front: "あ", back: "A" },
      { front: "い", back: "B" },
      { front: " ", back: "C" },
    ]);
  });
  it("ホバーで回転し、flipped で外から制御できる", () => {
    const { container } = render(<Text3DFlip flipText="裏">表</Text3DFlip>);
    const root = container.firstElementChild!;
    expect(screen.getByText("表", { selector: ".sr-only" })).toBeTruthy();
    fireEvent.mouseEnter(root);
    expect(root.hasAttribute("data-flipped")).toBe(true);
    fireEvent.mouseLeave(root);
    expect(root.hasAttribute("data-flipped")).toBe(false);
    const r2 = render(<Text3DFlip flipped>固定</Text3DFlip>);
    expect(r2.container.firstElementChild!.hasAttribute("data-flipped")).toBe(
      true,
    );
  });
});

describe("TextReveal", () => {
  it("scrollProgress と wordOpacity", () => {
    expect(scrollProgress(0, 2000, 500)).toBe(0);
    expect(scrollProgress(-750, 2000, 500)).toBe(0.5);
    expect(scrollProgress(-5000, 2000, 500)).toBe(1);
    expect(wordOpacity(0, 4, 0, 0.2)).toBe(0.2);
    expect(wordOpacity(0, 4, 0.25, 0.2)).toBe(1);
    expect(wordOpacity(1, 4, 0.375, 0.2)).toBe(0.6);
    expect(splitWords("hello world").join("")).toBe("hello world");
  });
  it("単語は aria-hidden、元の文章は sr-only。reduced では静的な段落", () => {
    render(<TextReveal>スクロールで濃くなる文章</TextReveal>);
    const sr = screen.getByText("スクロールで濃くなる文章");
    expect(sr.className).toContain("sr-only");
    const restore = mockReducedMotion(true);
    const r2 = render(<TextReveal as="div">静かな文章</TextReveal>);
    expect(r2.container.firstElementChild!.textContent).toBe("静かな文章");
    expect(r2.container.querySelector(".sticky")).toBeNull();
    restore();
  });
});

describe("VideoText", () => {
  it("幅の見積もりと文字のマスク", () => {
    expect(estimateTextWidth("あい", 100)).toBe(200);
    expect(estimateTextWidth("A a", 100)).toBe(158);
    const m = textMaskUrl("<夏>", { fontSize: 50 });
    expect(m.height).toBe(65);
    const svg = decodeURIComponent(m.url);
    expect(svg).toContain("&lt;夏&gt;");
    expect(svg).not.toContain("<夏>");
  });
  it("文字は sr-only、中身は aria-hidden", () => {
    render(<VideoText>OCEAN</VideoText>);
    expect(screen.getByText("OCEAN").className).toContain("sr-only");
    const mask = screen.getByTestId("video-text-mask");
    expect(mask.getAttribute("aria-hidden")).toBe("true");
    expect(mask.querySelector("[data-vdt-fill]")).not.toBeNull();
  });
});

describe("Highlighter 系", () => {
  it("seededRandom は seed ごとに同じ列", () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it("roughPaths は種別ごとに iterations 本のパスを返し、大きさ 0 なら空", () => {
    for (const action of [
      "highlight",
      "underline",
      "strike-through",
      "crossed-off",
      "box",
      "circle",
      "bracket",
    ] as const) {
      const paths = roughPaths(action, 100, 20, { iterations: 2 });
      expect(paths).toHaveLength(2);
      expect(paths[0].startsWith("M")).toBe(true);
    }
    expect(roughPaths("box", 0, 20)).toEqual([]);
    expect(roughPaths("circle", 80, 20, { seed: 3 })).toEqual(
      roughPaths("circle", 80, 20, { seed: 3 }),
    );
  });
  it("Highlighter は文字をそのまま読ませる（大きさが測れない環境では線を描かない）", () => {
    const { container } = render(
      <Highlighter action="circle">大事</Highlighter>,
    );
    expect(screen.getByText("大事").getAttribute("data-action")).toBe("circle");
    expect(container.querySelector("svg")).toBeNull();
  });
  it("PointerHighlight と Highlight は reduced で最初から表示", () => {
    const restore = mockReducedMotion(true);
    const { container } = render(
      <>
        <PointerHighlight>強調</PointerHighlight>
        <HeroHighlight>
          <Highlight>マーカー</Highlight>
        </HeroHighlight>
      </>,
    );
    expect(container.querySelectorAll("[data-shown]")).toHaveLength(2);
    restore();
  });
  it("HeroHighlight はポインタの周りだけドットを明るくする", () => {
    const { container } = render(<HeroHighlight>中身</HeroHighlight>);
    const root = container.firstElementChild as HTMLElement;
    const overlay = root.children[1] as HTMLElement;
    expect(overlay.style.opacity).toBe("0");
    fireEvent.pointerMove(root, { clientX: 10, clientY: 20 });
    expect(overlay.style.opacity).toBe("1");
    fireEvent.pointerLeave(root);
    expect(overlay.style.opacity).toBe("0");
  });
  it("SquigglyText の波線は aria-hidden の SVG", () => {
    expect(decodeURIComponent(squiggleSvg("#f00", 20, 3, 2))).toContain(
      "Q 5 2 10 5 T 20 5",
    );
    const { container } = render(<SquigglyText>波線</SquigglyText>);
    expect(
      container.querySelector("[data-sqg]")?.getAttribute("aria-hidden"),
    ).toBe("true");
  });
});

describe("ScrollVelocity", () => {
  it("wrap・倍率・向き", () => {
    expect(wrap(-100, 0, -150)).toBe(-50);
    expect(wrap(-100, 0, 10)).toBe(-90);
    expect(wrap(-100, 0, -100)).toBe(-100);
    expect(velocityMultiplier(0)).toBe(1);
    expect(velocityMultiplier(800, 400, 5)).toBe(3);
    expect(velocityMultiplier(100000, 400, 5)).toBe(6);
    expect(scrollDirection(-50, 1)).toBe(-1);
    expect(scrollDirection(1, -1)).toBe(-1);
  });
  it("各行は sr-only で 1 回、帯は aria-hidden", () => {
    render(<ScrollVelocity repeat={3}>{["一行目", "二行目"]}</ScrollVelocity>);
    const sr = screen
      .getAllByText("一行目")
      .filter((el) => el.className.includes("sr-only"));
    expect(sr).toHaveLength(1);
    expect(screen.getAllByText("一行目")).toHaveLength(4);
    expect(sr[0].nextElementSibling?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("TextHoverEffect", () => {
  it("ポインタ位置を % に変換し、範囲外は丸める", () => {
    expect(
      pointerToPercent(50, 25, { left: 0, top: 0, width: 100, height: 50 }),
    ).toEqual({ cx: 50, cy: 50 });
    expect(
      pointerToPercent(-10, 999, { left: 0, top: 0, width: 100, height: 50 }),
    ).toEqual({ cx: 0, cy: 100 });
    expect(fitFontSize("あいうえおかきくけこ")).toBe(27);
    expect(fitFontSize("A")).toBe(70);
  });
  it("SVG は role=img と aria-label を持ち、ホバーで色の輪郭を出す", () => {
    render(<TextHoverEffect text="HELLO" />);
    const svg = screen.getByRole("img", { name: "HELLO" });
    fireEvent.pointerMove(svg, { clientX: 1, clientY: 1 });
    expect(svg.hasAttribute("data-hovered")).toBe(true);
    fireEvent.pointerLeave(svg);
    expect(svg.hasAttribute("data-hovered")).toBe(false);
  });
});

describe("TextFlippingBoard", () => {
  it("normalizeBoard は行・列に割り付けて大文字にする", () => {
    expect(normalizeBoard("ab\nc", 3, 2)).toEqual([
      ["A", "B", " "],
      ["C", " ", " "],
    ]);
  });
  it("flipSequence は文字表を順送りに進み、最後が目的の文字", () => {
    expect(flipSequence("A", "D", " ABCDE")).toEqual(["B", "C", "D"]);
    expect(flipSequence("D", "B", " ABCDE")).toEqual(["E", " ", "A", "B"]);
    expect(flipSequence("A", "A")).toEqual([]);
    const ja = flipSequence(" ", "博");
    expect(ja[ja.length - 1]).toBe("博");
    expect(ja).toHaveLength(4);
    expect(flipSequence(" ", "Z", undefined, 5)).toHaveLength(5);
  });
  it("めくり終えると目的の文面になり、読み上げ用の文面を持つ", () => {
    vi.useFakeTimers();
    const { container } = render(
      <TextFlippingBoard messages={["AB"]} stepMs={20} />,
    );
    expect(screen.getByText("AB").className).toContain("sr-only");
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    const cells = Array.from(
      container.querySelectorAll("[data-cell] > span:first-child"),
    ).map((el) => el.textContent);
    expect(cells).toEqual(["A", "B"]);
  });
});

describe("TextRevealCard", () => {
  it("revealPercent と keyStep", () => {
    expect(revealPercent(50, 0, 200)).toBe(25);
    expect(revealPercent(-10, 0, 200)).toBe(0);
    expect(revealPercent(10, 0, 0)).toBe(0);
    expect(keyStep(95, "ArrowRight")).toBe(100);
    expect(keyStep(5, "ArrowLeft")).toBe(0);
    expect(keyStep(40, "End")).toBe(100);
    expect(keyStep(40, "a")).toBeNull();
  });
  it("キーボードで別の文字を表示できる（role=slider）", async () => {
    const user = userEvent.setup();
    render(<TextRevealCard text="表の文字" revealText="裏の文字" />);
    const slider = screen.getByRole("slider", { name: "なぞって文字を表示" });
    expect(slider.getAttribute("aria-valuenow")).toBe("0");
    await user.tab();
    expect(document.activeElement).toBe(slider);
    await user.keyboard("{End}");
    expect(slider.getAttribute("aria-valuenow")).toBe("100");
    expect(slider.getAttribute("aria-valuetext")).toContain("裏の文字");
    await user.keyboard("{ArrowLeft}");
    expect(slider.getAttribute("aria-valuenow")).toBe("90");
    expect(screen.getByTestId("reveal-layer").getAttribute("aria-hidden")).toBe(
      "true",
    );
  });
});
