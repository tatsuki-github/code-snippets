// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Dock,
  FloatingDock,
  dockScale,
} from "../../scripts/catalog/ui-library/Dock";
import {
  FloatingNavbar,
  NavbarMenu,
  ResizableNavbar,
  isScrolledPast,
  nextNavbarVisible,
} from "../../scripts/catalog/ui-library/FloatingNavbar";
import { Notch, notchSize } from "../../scripts/catalog/ui-library/Notch";
import {
  StickyBanner,
  bannerVisible,
} from "../../scripts/catalog/ui-library/StickyBanner";
import {
  GooeyInput,
  gooeyMatrix,
} from "../../scripts/catalog/ui-library/GooeyInput";
import {
  VanishInput,
  nextPlaceholderIndex,
  particlesFromPixels,
} from "../../scripts/catalog/ui-library/VanishInput";
import { Footer, copyrightText } from "../../scripts/catalog/ui-library/Footer";
import { Hero, heroLayout } from "../../scripts/catalog/ui-library/Hero";
import {
  FeatureSection,
  featureBorders,
} from "../../scripts/catalog/ui-library/FeatureSection";
import {
  SignupForm,
  validateSignup,
} from "../../scripts/catalog/ui-library/SignupForm";
import {
  BrowserMockup,
  CodeMockup,
  PhoneMockup,
  WindowMockup,
  displayUrl,
  normalizeCodeLines,
} from "../../scripts/catalog/ui-library/DeviceMockup";
import {
  Terminal,
  terminalDuration,
  terminalFrame,
  type TerminalLine,
} from "../../scripts/catalog/ui-library/Terminal";
import {
  HeroVideoDialog,
  nextFocusIndex,
} from "../../scripts/catalog/ui-library/HeroVideoDialog";
import {
  AnimatedList,
  visibleListItems,
} from "../../scripts/catalog/ui-library/AnimatedList";
import {
  BlurFade,
  blurFadeStyle,
} from "../../scripts/catalog/ui-library/BlurFade";
import {
  Orbit,
  OrbitingCircles,
  orbitPositions,
} from "../../scripts/catalog/ui-library/OrbitingCircles";
import {
  IconCloud,
  fibonacciSphere,
  projectPoint,
  rotatePoint,
} from "../../scripts/catalog/ui-library/IconCloud";
import {
  isLand,
  landGrid,
  normalizeLon,
  pointInPolygon,
} from "../../scripts/catalog/ui-library/worldLand";
import {
  Globe,
  globeArc,
  latLonToVector,
  rotateGlobe,
} from "../../scripts/catalog/ui-library/Globe";
import {
  DottedMap,
  WorldMap,
  arcPath,
  dotsPath,
  projectLatLon,
} from "../../scripts/catalog/ui-library/DottedMap";
import {
  FollowingPointer,
  Pointer,
  SmoothCursor,
  springStep,
} from "../../scripts/catalog/ui-library/CustomCursor";
import {
  ScrollProgress,
  scrollProgress,
} from "../../scripts/catalog/ui-library/ScrollProgress";
import {
  AnimatedTooltip,
  TooltipCard,
  clampToViewport,
  tiltFromOffset,
} from "../../scripts/catalog/ui-library/AnimatedTooltip";
import {
  LinkPreview,
  previewHost,
} from "../../scripts/catalog/ui-library/LinkPreview";
import {
  MacKeyboard,
  findMacKey,
  keyWidth,
} from "../../scripts/catalog/ui-library/MacKeyboard";
import {
  ImageGenerationLoader,
  Loader,
  revealClip,
} from "../../scripts/catalog/ui-library/Loaders";
import {
  MultiStepLoader,
  nextStep,
  stepStates,
} from "../../scripts/catalog/ui-library/MultiStepLoader";
import {
  ContainerScroll,
  MacbookScroll,
  containerScrollTransform,
  enterProgress,
  lerp,
  range,
} from "../../scripts/catalog/ui-library/ContainerScroll";
import {
  HeroParallax,
  ParallaxGridScroll,
  ParallaxHeroImages,
  parallaxOffset,
  parallaxTransforms,
  splitColumns,
} from "../../scripts/catalog/ui-library/HeroParallax";
import {
  StickyScrollReveal,
  activeRevealIndex,
} from "../../scripts/catalog/ui-library/StickyScrollReveal";
import {
  TracingBeam,
  readingProgress,
} from "../../scripts/catalog/ui-library/TracingBeam";
import {
  ScrollTimeline,
  timelineFill,
} from "../../scripts/catalog/ui-library/ScrollTimeline";

/** matchMedia を差し替える（戻す関数を返す） */
function mockMedia(matches: (query: string) => boolean) {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: matches(query),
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
const reducedMotion = () => mockMedia((q) => q.includes("reduce"));

afterEach(() => {
  vi.useRealTimers();
});

const icon = <svg />;

describe("Dock", () => {
  it("拡大率は中心で最大・範囲外で等倍・左右対称", () => {
    expect(dockScale(0, 2, 100)).toBeCloseTo(2);
    expect(dockScale(100, 2, 100)).toBe(1);
    expect(dockScale(500, 2, 100)).toBe(1);
    expect(dockScale(50, 2, 100)).toBeCloseTo(dockScale(-50, 2, 100));
    expect(dockScale(50, 2, 100)).toBeGreaterThan(1);
    expect(dockScale(50, 2, 100)).toBeLessThan(2);
  });
  it("nav の中に並び、今の項目は aria-current。押すと onClick", async () => {
    const onClick = vi.fn();
    render(
      <Dock
        aria-label="アプリ"
        items={[
          { id: "a", label: "ホーム", icon, active: true },
          { id: "b", label: "検索", icon, onClick },
        ]}
      />,
    );
    expect(screen.getByRole("navigation", { name: "アプリ" })).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "ホーム" })
        .getAttribute("aria-current"),
    ).toBe("page");
    await userEvent.click(screen.getByRole("button", { name: "検索" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  it("FloatingDock は折りたたみボタンで開閉する", async () => {
    render(
      <FloatingDock
        toggleLabel="メニュー"
        items={[{ id: "a", label: "ホーム", icon }]}
      />,
    );
    const toggle = screen.getByRole("button", { name: "メニュー" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(
      document.getElementById(toggle.getAttribute("aria-controls")!),
    ).toBeTruthy();
  });
});

describe("FloatingNavbar", () => {
  it("下へ動くと隠れ、上へ戻すと現れ、上端付近では常に見える", () => {
    expect(nextNavbarVisible(100, 200, true)).toBe(false);
    expect(nextNavbarVisible(300, 200, false)).toBe(true);
    expect(nextNavbarVisible(200, 202, false)).toBe(false);
    expect(nextNavbarVisible(300, 10, false)).toBe(true);
    expect(isScrolledPast(81, 80)).toBe(true);
    expect(isScrolledPast(80, 80)).toBe(false);
  });
  it("今のページに aria-current を付け、スクロール領域の下向きスクロールで隠れる", () => {
    const raf = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb) => {
        cb(0);
        return 1;
      });
    function Box() {
      const ref = useRef<HTMLDivElement>(null);
      return (
        <div ref={ref} data-testid="box">
          <FloatingNavbar
            position="sticky"
            scrollContainer={ref}
            currentHref="#b"
            items={[
              { label: "A", href: "#a" },
              { label: "B", href: "#b" },
            ]}
          />
        </div>
      );
    }
    const { container } = render(<Box />);
    expect(
      screen.getByRole("link", { name: "B" }).getAttribute("aria-current"),
    ).toBe("page");
    expect(
      screen.getByRole("link", { name: "A" }).getAttribute("aria-current"),
    ).toBeNull();
    const box = screen.getByTestId("box");
    Object.defineProperty(box, "scrollTop", { value: 300, configurable: true });
    fireEvent.scroll(box);
    expect(
      container.querySelector("header")!.getAttribute("data-visible"),
    ).toBe("false");
    raf.mockRestore();
  });
  it("ResizableNavbar の狭い画面用メニューを開閉できる", async () => {
    render(
      <ResizableNavbar
        position="sticky"
        logo="ロゴ"
        items={[{ label: "A", href: "#a" }]}
      />,
    );
    const btn = screen.getByRole("button", { name: "メニューを開く" });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(btn);
    expect(
      screen
        .getByRole("button", { name: "メニューを閉じる" })
        .getAttribute("aria-expanded"),
    ).toBe("true");
  });
  it("NavbarMenu は押すとパネルが開き、Esc で閉じてボタンへ戻る", async () => {
    render(
      <NavbarMenu
        menus={[{ label: "製品", items: [{ label: "分析", href: "#a" }] }]}
      />,
    );
    const btn = screen.getByRole("button", { name: "製品" });
    await userEvent.click(btn);
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("link", { name: "分析" })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(btn);
  });
});

describe("Notch", () => {
  it("大きさは開閉で変わる", () => {
    expect(notchSize(false)).toEqual({
      width: 168,
      height: 36,
      borderRadius: 18,
    });
    expect(notchSize(true, { expanded: [300, 120] })).toEqual({
      width: 300,
      height: 120,
      borderRadius: 28,
    });
  });
  it("押すと広がり、Esc で閉じてボタンへ戻る", async () => {
    const onOpenChange = vi.fn();
    render(
      <Notch
        position="absolute"
        label="通知"
        collapsed="2 件"
        onOpenChange={onOpenChange}
      >
        <p>中身</p>
      </Notch>,
    );
    const btn = screen.getByRole("button", { name: "通知" });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(btn);
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("region", { name: "通知" }).hidden).toBe(false);
    await userEvent.keyboard("{Escape}");
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });
});

describe("StickyBanner", () => {
  it("下向きで隠れ、上向きで現れる", () => {
    expect(bannerVisible(50, 120, true)).toBe(false);
    expect(bannerVisible(120, 60, false)).toBe(true);
    expect(bannerVisible(500, 10, false)).toBe(true);
  });
  it("閉じるボタンで消え、onDismiss を呼ぶ", async () => {
    const onDismiss = vi.fn();
    render(<StickyBanner onDismiss={onDismiss}>お知らせです</StickyBanner>);
    expect(screen.getByRole("region", { name: "お知らせ" })).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: "お知らせを閉じる" }),
    );
    expect(screen.queryByRole("region", { name: "お知らせ" })).toBeNull();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe("GooeyInput", () => {
  it("行列はアルファ行だけを強める", () => {
    expect(gooeyMatrix(20, 9)).toBe(
      "1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9",
    );
  });
  it("押すと入力欄が開いてフォーカスし、Enter で送信、Esc で閉じる", async () => {
    const onSubmit = vi.fn();
    render(<GooeyInput label="検索" onSubmit={onSubmit} />);
    const btn = screen.getByRole("button", { name: "検索を開く" });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(btn);
    const input = screen.getByRole("searchbox", { name: "検索" });
    expect(document.activeElement).toBe(input);
    await userEvent.type(input, "りんご{Enter}");
    expect(onSubmit).toHaveBeenCalledWith("りんご");
    await userEvent.keyboard("{Escape}");
    expect(
      screen
        .getByRole("button", { name: "検索を開く" })
        .getAttribute("aria-expanded"),
    ).toBe("false");
  });
});

describe("VanishInput", () => {
  it("プレースホルダーの番号は一周する。不透明な画素だけ粒になる", () => {
    expect(nextPlaceholderIndex(2, 3)).toBe(0);
    expect(nextPlaceholderIndex(0, 0)).toBe(0);
    // 2×1 画素: 左は不透明の赤、右は透明
    const ps = particlesFromPixels([255, 0, 0, 255, 0, 0, 0, 0], 2, 1, 1);
    expect(ps).toHaveLength(1);
    expect(ps[0]).toEqual({ x: 0, y: 0, r: 1, color: "rgba(255,0,0,1)" });
  });
  it("送信で onSubmit を呼び、reduced-motion では演出なしで空にする", async () => {
    const restore = reducedMotion();
    const onSubmit = vi.fn();
    render(
      <VanishInput
        label="質問"
        placeholders={["例1", "例2"]}
        onSubmit={onSubmit}
      />,
    );
    const input = screen.getByRole("textbox", {
      name: "質問",
    }) as HTMLInputElement;
    expect(
      (screen.getByRole("button", { name: "送信" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    await userEvent.type(input, "こんにちは{Enter}");
    expect(onSubmit).toHaveBeenCalledWith("こんにちは");
    expect(input.value).toBe("");
    restore();
  });
});

describe("Footer", () => {
  it("著作権表示は期間を年で表す", () => {
    expect(copyrightText("サンプル", 2020, 2026)).toBe("© 2020–2026 サンプル");
    expect(copyrightText("サンプル", 2026, 2026)).toBe("© 2026 サンプル");
    expect(copyrightText("サンプル", undefined, 2025)).toBe("© 2025 サンプル");
  });
  it("footer の中に列ごとの nav を置き、外部リンクは新しいタブ", () => {
    render(
      <Footer
        owner="サンプル"
        currentYear={2026}
        columns={[
          { title: "製品", links: [{ label: "料金", href: "/pricing" }] },
        ]}
        socials={[{ label: "外部", href: "https://example.com", icon }]}
      />,
    );
    expect(screen.getByRole("contentinfo")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "製品" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "外部" }).getAttribute("target"),
    ).toBe("_blank");
    expect(
      screen.getByRole("link", { name: "料金" }).getAttribute("target"),
    ).toBeNull();
    expect(screen.getByText("© 2026 サンプル")).toBeTruthy();
  });
});

describe("Hero", () => {
  it("型ごとの配置", () => {
    expect(heroLayout("split").outer).toContain("md:grid-cols-2");
    expect(heroLayout("center").text).toContain("text-center");
    expect(heroLayout("image").outer).toContain("bg-cover");
  });
  it("見出しで名前の付いた section。href ありはリンク、なしはボタン", () => {
    const onClick = vi.fn();
    render(
      <Hero
        title="はじめよう"
        headingLevel={2}
        actions={[
          { label: "始める", href: "#s" },
          { label: "連絡", onClick },
        ]}
      />,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "はじめよう" }),
    ).toBeTruthy();
    expect(screen.getByRole("region", { name: "はじめよう" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "始める" }).getAttribute("href"),
    ).toBe("#s");
    fireEvent.click(screen.getByRole("button", { name: "連絡" }));
    expect(onClick).toHaveBeenCalled();
  });
});

describe("FeatureSection", () => {
  it("区切り線は行の最後と最終行に付けない", () => {
    expect(featureBorders(0, 6, 3)).toEqual({ right: true, bottom: true });
    expect(featureBorders(2, 6, 3)).toEqual({ right: false, bottom: true });
    expect(featureBorders(4, 6, 3)).toEqual({ right: true, bottom: false });
    expect(featureBorders(4, 5, 3)).toEqual({ right: false, bottom: false });
  });
  it("見出し付きの section に機能を list で並べる", () => {
    render(
      <FeatureSection
        title="機能"
        features={[
          { title: "検索", description: "速い" },
          { title: "通知", description: "すぐ" },
        ]}
      />,
    );
    expect(screen.getByRole("region", { name: "機能" })).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(
      screen.getByRole("heading", { level: 3, name: "検索" }),
    ).toBeTruthy();
  });
});

describe("SignupForm", () => {
  it("必須・メール形式・パスワードの強さを検証する", () => {
    expect(
      Object.keys(
        validateSignup({
          lastName: "",
          firstName: "",
          email: "",
          password: "",
        }),
      ).sort(),
    ).toEqual(["email", "firstName", "lastName", "password"]);
    expect(
      validateSignup({
        lastName: "山田",
        firstName: "太郎",
        email: "x@",
        password: "abc12345",
      }).email,
    ).toBe("メールアドレスの形式が正しくありません");
    expect(
      validateSignup({
        lastName: "山田",
        firstName: "太郎",
        email: "a@b.jp",
        password: "short1",
      }).password,
    ).toBe("パスワードは 8 文字以上にしてください");
    expect(
      validateSignup({
        lastName: "山田",
        firstName: "太郎",
        email: "a@b.jp",
        password: "abcdefgh",
      }).password,
    ).toBe("英字と数字の両方を含めてください");
    expect(
      validateSignup({
        lastName: "山田",
        firstName: "太郎",
        email: "a@b.jp",
        password: "abcd1234",
      }),
    ).toEqual({});
  });
  it("空で送るとエラーを結び付け、正しく入れると送信中を経て完了する", async () => {
    let resolve: () => void = () => {};
    const onSubmit = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    render(<SignupForm onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole("button", { name: /登録する/ }));
    const last = screen.getByLabelText("姓");
    expect(last.getAttribute("aria-invalid")).toBe("true");
    expect(
      document.getElementById(last.getAttribute("aria-describedby")!)!
        .textContent,
    ).toBe("姓を入力してください");
    expect(document.activeElement).toBe(last);
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.type(last, "山田");
    await userEvent.type(screen.getByLabelText("名"), "太郎");
    await userEvent.type(
      screen.getByLabelText("メールアドレス"),
      "taro@example.com",
    );
    await userEvent.type(screen.getByLabelText("パスワード"), "abcd1234");
    await userEvent.click(screen.getByRole("button", { name: /登録する/ }));
    expect(onSubmit).toHaveBeenCalledWith({
      lastName: "山田",
      firstName: "太郎",
      email: "taro@example.com",
      password: "abcd1234",
    });
    expect(screen.getByRole("button", { name: "登録中…" })).toBeTruthy();
    await act(async () => resolve());
    expect((await screen.findByRole("status")).textContent).toContain(
      "登録が完了しました",
    );
  });
});

describe("DeviceMockup", () => {
  it("URL を短く表示し、コード行を揃える", () => {
    expect(displayUrl("https://example.com/")).toBe("example.com");
    expect(displayUrl("http://example.com/a")).toBe("example.com/a");
    expect(
      normalizeCodeLines(["ls", { code: "ok", prefix: ">", tone: "success" }]),
    ).toEqual([
      { code: "ls", prefix: "$", tone: "default" },
      { code: "ok", prefix: ">", tone: "success" },
    ]);
  });
  it("枠は figure で名前を持ち、行頭記号は読み上げない", () => {
    render(
      <>
        <BrowserMockup url="https://example.com">中</BrowserMockup>
        <PhoneMockup>電話</PhoneMockup>
        <WindowMockup title="メモ">窓</WindowMockup>
        <CodeMockup lines={["npm i"]} />
      </>,
    );
    expect(
      screen.getByRole("figure", { name: "example.com の画面" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("figure", { name: "スマートフォンの画面" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("figure", { name: "メモ のウィンドウ" }),
    ).toBeTruthy();
    expect(screen.getByText("$").getAttribute("aria-hidden")).toBe("true");
  });
});

describe("Terminal", () => {
  const lines: TerminalLine[] = [
    { text: "ab" },
    { text: "done", kind: "output" },
  ];
  it("経過時間から何行目の何文字目まで出すかを決める", () => {
    const t = { typingSpeed: 10, lineDelay: 100 };
    expect(terminalFrame(lines, 0, t)).toEqual({
      completed: 0,
      chars: 0,
      done: false,
    });
    expect(terminalFrame(lines, 15, t)).toEqual({
      completed: 0,
      chars: 1,
      done: false,
    });
    expect(terminalFrame(lines, 25, t)).toEqual({
      completed: 1,
      chars: 0,
      done: false,
    });
    expect(terminalFrame(lines, 150, t)).toEqual({
      completed: 1,
      chars: 0,
      done: false,
    });
    expect(terminalFrame(lines, 220, t)).toEqual({
      completed: 2,
      chars: 0,
      done: true,
    });
    expect(terminalDuration(lines, t)).toBe(220);
  });
  it("全文は sr-only で読み、reduced-motion では最初から全行を出す", () => {
    const restore = reducedMotion();
    const { container } = render(<Terminal lines={lines} prompt="$" />);
    expect(container.querySelector("pre.sr-only")!.textContent).toBe(
      "$ ab\ndone",
    );
    expect(
      container.querySelector('[aria-hidden="true"].min-h-40')!.textContent,
    ).toContain("done");
    restore();
  });
});

describe("HeroVideoDialog", () => {
  it("Tab は端で反対側へ回る", () => {
    expect(nextFocusIndex(2, 3, false)).toBe(0);
    expect(nextFocusIndex(0, 3, true)).toBe(2);
    expect(nextFocusIndex(-1, 3, false)).toBe(0);
    expect(nextFocusIndex(0, 0, false)).toBe(-1);
  });
  it("押すと body 直下にダイアログを開き、Esc で閉じて再生ボタンへ戻る", async () => {
    render(
      <HeroVideoDialog
        title="紹介"
        src="about:blank"
        thumbnail={<span>サムネ</span>}
      />,
    );
    const trigger = screen.getByRole("button", { name: "動画を再生: 紹介" });
    await userEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "紹介" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "動画を閉じる" }),
    );
    expect(screen.getByTitle("紹介").tagName).toBe("IFRAME");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

describe("AnimatedList", () => {
  it("見せる分を新しい順に並べ、max で絞る", () => {
    expect(visibleListItems([1, 2, 3, 4], 3)).toEqual([3, 2, 1]);
    expect(visibleListItems([1, 2, 3, 4], 9, 2)).toEqual([4, 3]);
    expect(visibleListItems([1, 2], 0)).toEqual([]);
  });
  it("一定間隔で上に追加され、live region で伝える", () => {
    vi.useFakeTimers();
    const items = ["a", "b", "c"].map((id) => ({ id, content: `項目${id}` }));
    render(<AnimatedList items={items} interval={1000} />);
    const list = screen.getByRole("list", { name: "通知" });
    expect(list.getAttribute("aria-live")).toBe("polite");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    const shown = screen.getAllByRole("listitem");
    expect(shown).toHaveLength(2);
    expect(shown[0].textContent).toBe("項目b");
  });
});

describe("BlurFade", () => {
  it("表示前はぼかして下げ、表示後は戻す。reduced-motion では何も付けない", () => {
    const hidden = blurFadeStyle(false, {
      blur: 4,
      yOffset: 10,
      delay: 0.2,
      duration: 0.5,
    });
    expect(hidden.opacity).toBe(0);
    expect(hidden.filter).toBe("blur(4px)");
    expect(hidden.transform).toBe("translateY(10px)");
    expect(String(hidden.transition)).toContain("0.5s ease-out 0.2s");
    expect(blurFadeStyle(true).opacity).toBe(1);
    expect(blurFadeStyle(false, {}, true)).toEqual({});
  });
  it("中身はそのまま描画される", () => {
    render(<BlurFade as="section">こんにちは</BlurFade>);
    expect(screen.getByText("こんにちは").tagName).toBe("SECTION");
  });
});

describe("OrbitingCircles", () => {
  it("円周上に等間隔に置く（0 度が真上）", () => {
    expect(orbitPositions(4, 10).map(({ x, y }) => [x, y])).toEqual([
      [0, -10],
      [10, 0],
      [0, 10],
      [-10, 0],
    ]);
    expect(orbitPositions(1, 5, 90)[0]).toEqual({ x: 5, y: 0, angle: 90 });
  });
  it("aria-label があれば img、なければ装飾として隠す", () => {
    const { rerender, container } = render(
      <OrbitingCircles aria-label="連携先">
        <Orbit>
          <span>A</span>
          <span>B</span>
        </Orbit>
      </OrbitingCircles>,
    );
    expect(screen.getByRole("img", { name: "連携先" })).toBeTruthy();
    rerender(
      <OrbitingCircles>
        <Orbit>
          <span>A</span>
        </Orbit>
      </OrbitingCircles>,
    );
    expect(
      (container.firstElementChild as HTMLElement).getAttribute("aria-hidden"),
    ).toBe("true");
  });
});

describe("IconCloud", () => {
  it("球面に並べ、回しても半径は変わらず、手前ほど大きい", () => {
    const ps = fibonacciSphere(20, 2);
    expect(ps).toHaveLength(20);
    for (const p of ps) expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(2);
    const r = rotatePoint({ x: 1, y: 0, z: 0 }, 0.3, Math.PI / 2);
    expect(Math.hypot(r.x, r.y, r.z)).toBeCloseTo(1);
    expect(projectPoint({ x: 0, y: 0, z: 1 }, 1).scale).toBeGreaterThan(
      projectPoint({ x: 0, y: 0, z: -1 }, 1).scale,
    );
  });
  it("名前付きの group で、項目名を一覧で伝える", () => {
    render(
      <IconCloud
        aria-label="技術"
        items={[{ label: "React" }, { label: "Node" }]}
      />,
    );
    const g = screen.getByRole("group", { name: "技術" });
    expect(g.getAttribute("tabindex")).toBe("0");
    expect(screen.getAllByRole("listitem").map((l) => l.textContent)).toEqual([
      "React",
      "Node",
    ]);
    fireEvent.keyDown(g, { key: "ArrowRight" });
  });
});

describe("worldLand / Globe", () => {
  it("主要都市は陸、海は海", () => {
    expect(isLand(35.7, 139.7)).toBe(true); // 東京
    expect(isLand(48.8, 2.3)).toBe(true); // パリ
    expect(isLand(-33.9, 151.2)).toBe(true); // シドニー
    expect(isLand(0, -150)).toBe(false); // 太平洋
    expect(isLand(30, -40)).toBe(false); // 大西洋
    expect(normalizeLon(190)).toBe(-170);
    expect(
      pointInPolygon(
        [0.5, 0.5],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      ),
    ).toBe(true);
    expect(landGrid(10).length).toBeGreaterThan(50);
  });
  it("緯度経度→3D と回転、弧の両端は 2 地点", () => {
    const v = latLonToVector(0, 0);
    expect(v.x).toBeCloseTo(0);
    expect(v.z).toBeCloseTo(1);
    expect(latLonToVector(90, 0).y).toBeCloseTo(1);
    // 経度 90 度を正面へ回す
    expect(rotateGlobe(latLonToVector(0, 90), Math.PI / 2, 0).z).toBeCloseTo(1);
    const arc = globeArc([0, 0], [0, 90], 10, 0.3);
    expect(arc).toHaveLength(11);
    expect(arc[0].z).toBeCloseTo(1);
    expect(arc[10].x).toBeCloseTo(1);
    expect(Math.hypot(arc[5].x, arc[5].y, arc[5].z)).toBeGreaterThan(1);
  });
  it("地点名を一覧で伝える group", () => {
    render(
      <Globe
        aria-label="拠点"
        markers={[{ label: "東京", lat: 35.7, lon: 139.7 }]}
      />,
    );
    expect(screen.getByRole("group", { name: "拠点" })).toBeTruthy();
    expect(screen.getByRole("list", { name: "地点" }).textContent).toBe("東京");
  });
});

describe("DottedMap", () => {
  it("正距円筒図法の投影と、上へふくらむ弧", () => {
    expect(projectLatLon(84, -180, { width: 800, height: 320 })).toEqual({
      x: 0,
      y: 0,
    });
    expect(projectLatLon(-60, 180, { width: 800, height: 320 })).toEqual({
      x: 800,
      y: 320,
    });
    expect(arcPath({ x: 0, y: 100 }, { x: 100, y: 100 }, 0.3)).toBe(
      "M0 100 Q50 70 100 100",
    );
    expect(dotsPath(10, { width: 360, height: 144 })).toMatch(
      /^M[\d.]+ [\d.]+h0/,
    );
  });
  it("img と title で名前を持ち、WorldMap は接続ごとに弧を描く", () => {
    const { container } = render(
      <>
        <DottedMap
          aria-label="地図"
          markers={[{ lat: 35, lon: 139, label: "東京" }]}
        />
        <WorldMap
          aria-label="接続"
          connections={[
            { from: { lat: 35, lon: 139 }, to: { lat: 51, lon: 0 } },
          ]}
        />
      </>,
    );
    expect(screen.getByRole("img", { name: "地図" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "接続" })).toBeTruthy();
    expect(container.querySelectorAll("[data-dmap-draw]")).toHaveLength(1);
  });
});

describe("CustomCursor", () => {
  it("ばねは目標へ収束する", () => {
    let s = { x: 0, v: 0 };
    for (let i = 0; i < 300; i++) s = springStep(s, 100, 1 / 60);
    expect(s.x).toBeCloseTo(100);
    expect(Math.abs(s.v)).toBeLessThan(0.01);
  });
  it("タッチ・reduced-motion では通常カーソル、細かいポインターでは置き換える", () => {
    const { container, unmount } = render(<Pointer>中</Pointer>);
    expect((container.firstElementChild as HTMLElement).style.cursor).toBe("");
    unmount();
    const restore = mockMedia((q) => q.includes("pointer: fine"));
    const r = render(
      <>
        <Pointer>a</Pointer>
        <SmoothCursor>b</SmoothCursor>
        <FollowingPointer name="山田">c</FollowingPointer>
      </>,
    );
    const areas = Array.from(r.container.children) as HTMLElement[];
    expect(areas.every((a) => a.style.cursor === "none")).toBe(true);
    expect(
      r.container.querySelectorAll('[aria-hidden="true"]').length,
    ).toBeGreaterThanOrEqual(3);
    r.unmount();
    restore();
  });
});

describe("ScrollProgress", () => {
  it("スクロール割合は 0〜1 に収める", () => {
    expect(scrollProgress(0, 1000, 500)).toBe(0);
    expect(scrollProgress(250, 1000, 500)).toBe(0.5);
    expect(scrollProgress(900, 1000, 500)).toBe(1);
    expect(scrollProgress(10, 400, 500)).toBe(0);
  });
  it("progressbar として値を持つ", () => {
    render(<ScrollProgress aria-label="進み具合" />);
    const bar = screen.getByRole("progressbar", { name: "進み具合" });
    expect(bar.getAttribute("aria-valuenow")).toBe("0");
    expect(bar.getAttribute("aria-valuemax")).toBe("100");
  });
});

describe("AnimatedTooltip", () => {
  it("傾きは左端で負・中央で 0・右端で正。カードは画面内へ押し戻す", () => {
    expect(tiltFromOffset(0, 100)).toEqual({ rotate: -15, shift: -18 });
    expect(tiltFromOffset(50, 100)).toEqual({ rotate: 0, shift: 0 });
    expect(tiltFromOffset(100, 100, 10, 5)).toEqual({ rotate: 10, shift: 5 });
    expect(clampToViewport(950, 700, 100, 80, 1000, 750)).toEqual({
      x: 892,
      y: 662,
    });
    expect(clampToViewport(-20, -5, 100, 80, 1000, 750)).toEqual({
      x: 8,
      y: 8,
    });
  });
  it("ホバー・フォーカスで名前が出て、Esc で消える", async () => {
    render(
      <AnimatedTooltip
        people={[
          {
            id: "1",
            name: "山田",
            role: "デザイナー",
            avatar: <span>山</span>,
          },
        ]}
      />,
    );
    const btn = screen.getByRole("button", { name: "山田" });
    await userEvent.hover(btn);
    expect(screen.getByRole("tooltip").textContent).toContain("デザイナー");
    expect(btn.getAttribute("aria-describedby")).toBe(
      screen.getByRole("tooltip").id,
    );
    fireEvent.keyDown(btn, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
  it("TooltipCard はフォーカスで出て、aria-describedby で結ぶ", async () => {
    render(<TooltipCard content="説明文">用語</TooltipCard>);
    const trigger = screen.getByText("用語");
    await userEvent.tab();
    expect(document.activeElement).toBe(trigger);
    const tip = screen.getByRole("tooltip");
    expect(tip.textContent).toBe("説明文");
    expect(trigger.getAttribute("aria-describedby")).toBe(tip.id);
    await userEvent.tab();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("LinkPreview", () => {
  it("表示用のホスト名", () => {
    expect(previewHost("https://www.example.com/a?b=1")).toBe("example.com");
    expect(previewHost("/docs")).toBe("/docs");
  });
  it("フォーカスでプレビューが出て、Esc で閉じる。外部リンクは新しいタブ", async () => {
    render(
      <LinkPreview
        href="https://example.com/docs"
        preview={{ title: "ドキュメント", description: "説明" }}
      >
        資料
      </LinkPreview>,
    );
    const link = screen.getByRole("link", { name: /資料/ });
    expect(link.getAttribute("target")).toBe("_blank");
    await userEvent.tab();
    expect(document.activeElement).toBe(link);
    const tip = screen.getByRole("tooltip");
    expect(tip.textContent).toContain("ドキュメント");
    expect(tip.textContent).toContain("example.com");
    expect(link.getAttribute("aria-describedby")).toBe(tip.id);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("MacKeyboard", () => {
  it("配列からキーを引き、幅は隙間込みで揃う", () => {
    expect(findMacKey("KeyA")?.label).toBe("A");
    expect(findMacKey("Space")?.w).toBeGreaterThan(5);
    expect(findMacKey("Nope")).toBeUndefined();
    expect(keyWidth(1, 40, 6)).toBe(40);
    expect(keyWidth(2, 40, 6)).toBe(86);
  });
  it("物理キーの押下で沈み、離すと戻る。画面のキーを押しても onKeyPress", () => {
    const onKeyPress = vi.fn();
    render(<MacKeyboard onKeyPress={onKeyPress} />);
    const a = screen.getByRole("button", { name: "A" });
    fireEvent.keyDown(window, { code: "KeyA", key: "a" });
    expect(a.getAttribute("data-pressed")).toBe("true");
    expect(screen.getByText("押したキー: A")).toBeTruthy();
    fireEvent.keyUp(window, { code: "KeyA", key: "a" });
    expect(a.getAttribute("data-pressed")).toBeNull();
    fireEvent.pointerDown(screen.getByRole("button", { name: "スペース" }));
    expect(onKeyPress).toHaveBeenLastCalledWith("Space");
    expect(onKeyPress).toHaveBeenCalledTimes(2);
  });
});

describe("Loaders", () => {
  it("進捗に応じて上から見せる clip-path", () => {
    expect(revealClip(0)).toBe("inset(0 0 100% 0)");
    expect(revealClip(0.25)).toBe("inset(0 0 75% 0)");
    expect(revealClip(2)).toBe("inset(0 0 0% 0)");
  });
  it("どの型も status と読み上げ文言を持つ", () => {
    for (const v of [
      "dots",
      "bars",
      "pulse",
      "orbit",
      "typing",
      "ring",
    ] as const) {
      const { unmount } = render(<Loader variant={v} label={`待機-${v}`} />);
      const s = screen.getByRole("status");
      expect(s.textContent).toContain(`待機-${v}`);
      expect(s.getAttribute("data-variant")).toBe(v);
      unmount();
    }
  });
  it("ImageGenerationLoader は外から進捗を受け、100% で onComplete", () => {
    const onComplete = vi.fn();
    const { rerender } = render(
      <ImageGenerationLoader
        progress={0.5}
        onComplete={onComplete}
        label="生成"
      />,
    );
    expect(
      screen
        .getByRole("progressbar", { name: "生成" })
        .getAttribute("aria-valuenow"),
    ).toBe("50");
    expect(onComplete).not.toHaveBeenCalled();
    rerender(
      <ImageGenerationLoader
        progress={1}
        onComplete={onComplete}
        label="生成"
      />,
    );
    expect(screen.getByRole("progressbar").getAttribute("aria-valuetext")).toBe(
      "完了",
    );
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe("MultiStepLoader", () => {
  it("手順の状態と次の手順", () => {
    expect(stepStates(1, 3)).toEqual(["done", "current", "pending"]);
    expect(nextStep(2, 3, true)).toBe(0);
    expect(nextStep(2, 3, false)).toBe(2);
    expect(nextStep(0, 3, false)).toBe(1);
  });
  it("loading の間だけ出し、時間で進み、Esc で onClose", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    const steps = [{ text: "一" }, { text: "二" }, { text: "三" }];
    const { rerender } = render(
      <MultiStepLoader steps={steps} loading={false} />,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    rerender(
      <MultiStepLoader
        steps={steps}
        loading
        duration={1000}
        onClose={onClose}
        label="準備"
      />,
    );
    expect(screen.getByRole("dialog", { name: "準備" })).toBeTruthy();
    const current = () =>
      screen
        .getAllByRole("listitem")
        .findIndex((li) => li.getAttribute("aria-current") === "step");
    expect(current()).toBe(0);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(current()).toBe(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("ContainerScroll", () => {
  it("通過の割合と補間", () => {
    expect(enterProgress(1000, 300, 1000)).toBe(0);
    expect(enterProgress(150, 300, 1000)).toBe(1);
    expect(enterProgress(575, 300, 1000)).toBeCloseTo(0.5);
    expect(lerp(0, 10, 0.3)).toBeCloseTo(3);
    expect(range(0.5, 0, 0.25)).toBe(1);
    expect(range(0.1, 0.2, 0.4)).toBe(0);
    expect(containerScrollTransform(0)).toEqual({
      rotateX: 22,
      scale: 0.92,
      titleY: 0,
    });
    expect(containerScrollTransform(1)).toEqual({
      rotateX: 0,
      scale: 1,
      titleY: -40,
    });
  });
  it("reduced-motion では起き上がった完成形で描く", () => {
    const restore = reducedMotion();
    const { container } = render(
      <>
        <ContainerScroll title="見出し">画面</ContainerScroll>
        <MacbookScroll title="PC">画像</MacbookScroll>
      </>,
    );
    expect(
      container.querySelector("[data-progress]")!.getAttribute("data-progress"),
    ).toBe("100");
    expect(screen.getByText("画像")).toBeTruthy();
    restore();
  });
});

describe("HeroParallax", () => {
  it("割合 0 では傾いて薄く、起き上がると正面に", () => {
    expect(parallaxTransforms(0)).toEqual({
      rotateX: 15,
      rotateZ: 18,
      translateY: -260,
      opacity: 0.25,
      rowShift: 0,
    });
    expect(parallaxTransforms(1)).toEqual({
      rotateX: 0,
      rotateZ: 0,
      translateY: 0,
      opacity: 1,
      rowShift: 320,
    });
    expect(splitColumns([1, 2, 3, 4, 5], 2)).toEqual([
      [1, 3, 5],
      [2, 4],
    ]);
    expect(parallaxOffset(1, 0, 1, 24)).toEqual({ x: -24, y: 0 });
    expect(parallaxOffset(-0.5, 0.5, 0.5, 20)).toEqual({ x: 5, y: -5 });
  });
  it("リンク付きのカードと装飾の画像を描く", () => {
    const items = [1, 2, 3].map((i) => ({
      title: `作品${i}`,
      href: `#w${i}`,
      image: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
    }));
    render(
      <>
        <HeroParallax items={items} header={<h2>実績</h2>} />
        <ParallaxGridScroll items={items} />
        <ParallaxHeroImages
          layers={[
            {
              content: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
              depth: 0.5,
              x: 0,
              y: 0,
              width: 100,
            },
          ]}
        >
          <p>中身</p>
        </ParallaxHeroImages>
      </>,
    );
    expect(screen.getAllByRole("link", { name: "作品1" })).toHaveLength(2);
    expect(screen.getByText("中身")).toBeTruthy();
  });
});

describe("StickyScrollReveal", () => {
  it("割合に最も近い区切りの項目", () => {
    expect(activeRevealIndex(0, 4)).toBe(0);
    expect(activeRevealIndex(0.5, 4)).toBe(2);
    expect(activeRevealIndex(1, 4)).toBe(3);
    expect(activeRevealIndex(0.7, 1)).toBe(0);
  });
  it("フォーカスできる region で、最初の項目が今の項目", () => {
    render(
      <StickyScrollReveal
        aria-label="紹介"
        items={[
          { title: "一", description: "説明1", content: "中身1" },
          { title: "二", description: "説明2", content: "中身2" },
        ]}
      />,
    );
    const region = screen.getByRole("region", { name: "紹介" });
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(
      screen.getAllByRole("listitem")[0].getAttribute("aria-current"),
    ).toBe("step");
  });
});

describe("TracingBeam", () => {
  it("画面の中ほどが本文のどこにあるか", () => {
    expect(readingProgress(500, 1000, 800)).toBe(0);
    expect(readingProgress(-100, 1000, 800)).toBeCloseTo(0.5);
    expect(readingProgress(-2000, 1000, 800)).toBe(1);
    expect(readingProgress(0, 0, 800)).toBe(0);
  });
  it("本文はそのまま、線は装飾", () => {
    const { container } = render(
      <TracingBeam>
        <p>本文</p>
      </TracingBeam>,
    );
    expect(screen.getByText("本文")).toBeTruthy();
    expect(
      container.querySelector("svg")!.closest('[aria-hidden="true"]'),
    ).toBeTruthy();
  });
});

describe("ScrollTimeline", () => {
  it("線の塗り具合", () => {
    expect(timelineFill(600, 1000, 1000)).toBe(0);
    expect(timelineFill(100, 1000, 1000)).toBeCloseTo(0.5);
    expect(timelineFill(-5000, 1000, 1000)).toBe(1);
  });
  it("見出し付きの section に年ごとの項目を ol で並べる", () => {
    render(
      <ScrollTimeline
        heading="沿革"
        items={[
          { title: "2024", content: <p>設立</p> },
          { title: "2025", content: <p>拡大</p> },
        ]}
      />,
    );
    expect(screen.getByRole("region", { name: "沿革" })).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(
      screen.getAllByRole("heading", { name: "2024" }).length,
    ).toBeGreaterThanOrEqual(1);
  });
});
