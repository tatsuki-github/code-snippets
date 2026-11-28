// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cssSeconds,
  loopGradient,
  PulsatingButton,
  RainbowButton,
  ShimmerButton,
  ShinyButton,
} from "../../scripts/catalog/ui-library/ShimmerButton";
import {
  InteractiveHoverButton,
  MagneticButton,
  magneticOffset,
  RippleButton,
  rippleFrom,
} from "../../scripts/catalog/ui-library/RippleButton";
import {
  BorderBeam,
  glowState,
  GlowingEffect,
  HoverBorderGradient,
  MovingBorderButton,
  pointerAngle,
  roundedRectPath,
  ShineBorder,
} from "../../scripts/catalog/ui-library/MovingBorder";
import {
  StatefulButton,
  statefulReducer,
} from "../../scripts/catalog/ui-library/StatefulButton";
import {
  AnimatedThemeToggler,
  readStoredTheme,
  revealRadius,
} from "../../scripts/catalog/ui-library/AnimatedThemeToggler";
import {
  CardSpotlight,
  MagicCard,
  NeonGradientCard,
  spotlightPosition,
} from "../../scripts/catalog/ui-library/SpotlightCard";
import {
  CardItem,
  CometCard,
  normalizedPoint,
  TiltCard,
  tiltAngles,
  WobbleCard,
} from "../../scripts/catalog/ui-library/TiltCard";
import {
  GlareCard,
  GlareHover,
  glarePoint,
} from "../../scripts/catalog/ui-library/GlareCard";
import {
  EvervaultCard,
  randomCipher,
} from "../../scripts/catalog/ui-library/EvervaultCard";
import {
  DraggableCard,
  DraggableCardContainer,
  scatterLayout,
  springStep,
  tiltFromVelocity,
} from "../../scripts/catalog/ui-library/DraggableCard";
import {
  DirectionAwareHover,
  hoverDirection,
} from "../../scripts/catalog/ui-library/DirectionAwareHover";
import {
  FocusCards,
  focusState,
} from "../../scripts/catalog/ui-library/FocusCards";
import {
  ExpandableCards,
  focusTrapIndex,
} from "../../scripts/catalog/ui-library/ExpandableCards";
import {
  HoverEffectCards,
  relativeRect,
} from "../../scripts/catalog/ui-library/HoverEffectCards";
import {
  CardStack,
  rotateStack,
  StackedCards,
  stackOffset,
} from "../../scripts/catalog/ui-library/CardStack";
import {
  AppleCardsCarousel,
  scrollButtons,
} from "../../scripts/catalog/ui-library/AppleCardsCarousel";
import {
  AnimatedTestimonials,
  stackRotation,
  wrapIndex,
} from "../../scripts/catalog/ui-library/AnimatedTestimonials";
import {
  Marquee3D,
  splitColumns,
} from "../../scripts/catalog/ui-library/Marquee3D";
import {
  LayoutGrid,
  toggleSelection,
} from "../../scripts/catalog/ui-library/LayoutGrid";
import {
  BentoCard,
  BentoGrid,
  bentoSpan,
} from "../../scripts/catalog/ui-library/BentoGrid";
import {
  displayUrl,
  formatTweetDate,
  parseTweetText,
  TweetCard,
} from "../../scripts/catalog/ui-library/TweetCard";
import {
  AnimatedPin,
  pinTransform,
} from "../../scripts/catalog/ui-library/AnimatedPin";
import {
  fanLayout,
  ImagesBadge,
} from "../../scripts/catalog/ui-library/ImagesBadge";
import {
  HoverGallery,
  indexFromPosition,
} from "../../scripts/catalog/ui-library/HoverGallery";

const rect = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  width,
  height,
});
const img = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg'/>";

describe("ShimmerButton", () => {
  it("グラデーションは端の色でつながり、秒数は不正値を既定値にする", () => {
    expect(loopGradient(["red", "blue"])).toBe(
      "linear-gradient(90deg, red, blue, red)",
    );
    expect(cssSeconds(2, 3)).toBe("2s");
    expect(cssSeconds(0, 3)).toBe("3s");
    expect(cssSeconds(Number.NaN, 1.5)).toBe("1.5s");
  });
  it("4 種とも type=button の本物のボタンで、効果は aria-hidden、reduced-motion の指定がある", () => {
    const onClick = vi.fn();
    const { container } = render(
      <>
        <ShimmerButton onClick={onClick}>光る</ShimmerButton>
        <ShinyButton>横切る</ShinyButton>
        <RainbowButton>虹</RainbowButton>
        <PulsatingButton disabled>脈</PulsatingButton>
      </>,
    );
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(4);
    buttons.forEach((b) => expect(b.getAttribute("type")).toBe("button"));
    fireEvent.click(screen.getByRole("button", { name: "光る" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(
      (screen.getByRole("button", { name: "脈" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(
      container.querySelectorAll("[data-sbtn-fx]").length,
    ).toBeGreaterThanOrEqual(4);
    container
      .querySelectorAll("[data-sbtn-fx]")
      .forEach((el) =>
        expect(el.closest("[aria-hidden='true']")).not.toBeNull(),
      );
    expect(container.innerHTML).toContain("prefers-reduced-motion");
  });
});

describe("RippleButton", () => {
  it("波紋は一番遠い角まで届く大きさ、吸い寄せは最大量で止まる", () => {
    expect(rippleFrom(rect(0, 0, 100, 40), 10, 10)).toEqual({
      x: -85,
      y: -85,
      size: 190,
    });
    expect(magneticOffset(rect(0, 0, 100, 40), 50, 20)).toEqual({ x: 0, y: 0 });
    expect(magneticOffset(rect(0, 0, 100, 40), 100, 20, 0.3, 12)).toEqual({
      x: 12,
      y: 0,
    });
    expect(magneticOffset(rect(0, 0, 100, 40), 0, 20, 0.1, 12)).toEqual({
      x: -5,
      y: 0,
    });
  });
  it("キーボードで押すと中央から波紋が出て onClick も呼ばれる", () => {
    const onClick = vi.fn();
    const { container } = render(
      <RippleButton onClick={onClick}>保存</RippleButton>,
    );
    const btn = screen.getByRole("button", { name: "保存" });
    expect(btn.getAttribute("type")).toBe("button");
    fireEvent.click(btn, { detail: 0 });
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll("[data-rbtn-ripple]")).toHaveLength(1);
  });
  it("ホバーで入れ替わるボタンは名前が 1 回だけ、吸い寄せボタンは最初は動かない", () => {
    render(
      <>
        <InteractiveHoverButton>詳しく見る</InteractiveHoverButton>
        <MagneticButton>連絡</MagneticButton>
      </>,
    );
    expect(screen.getByRole("button", { name: "詳しく見る" })).toBeTruthy();
    const mag = screen.getByRole("button", { name: "連絡" });
    expect(mag.getAttribute("data-magnetic")).toBe("idle");
  });
});

describe("MovingBorder", () => {
  it("角丸矩形のパスを作り、半径は短辺の半分までに抑える", () => {
    const d = roundedRectPath(100, 40, 8);
    expect(d.startsWith("M8 0")).toBe(true);
    expect(d).toContain("H92");
    expect(d.endsWith("Z")).toBe(true);
    expect(roundedRectPath(10, 10, 20).startsWith("M5 0")).toBe(true);
    expect(roundedRectPath(100, 40, 8, 1).startsWith("M9 1")).toBe(true);
  });
  it("ポインターの角度は上 0・右 90・下 180・左 270、光るのは縁の近くだけ", () => {
    const r = rect(0, 0, 100, 100);
    expect(pointerAngle(r, 50, 0)).toBeCloseTo(0);
    expect(pointerAngle(r, 100, 50)).toBeCloseTo(90);
    expect(pointerAngle(r, 50, 100)).toBeCloseTo(180);
    expect(pointerAngle(r, 0, 50)).toBeCloseTo(270);
    expect(glowState(r, 50, 50).active).toBe(false);
    expect(glowState(r, 500, 500).active).toBe(false);
    const near = glowState(r, 120, 50, 64);
    expect(near.active).toBe(true);
    expect(near.angle).toBeCloseTo(90);
  });
  it("ボタン系は本物のボタン、縁の飾りは aria-hidden", () => {
    const { container } = render(
      <>
        <MovingBorderButton>比較</MovingBorderButton>
        <HoverBorderGradient disabled>参加</HoverBorderGradient>
        <div style={{ position: "relative" }}>
          <BorderBeam />
          <ShineBorder />
          <GlowingEffect />
        </div>
      </>,
    );
    expect(
      screen.getByRole("button", { name: "比較" }).getAttribute("type"),
    ).toBe("button");
    expect(
      (screen.getByRole("button", { name: "参加" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    const deco = container.querySelectorAll("[data-mbdr-fx], [data-glow]");
    expect(deco.length).toBeGreaterThanOrEqual(2);
    deco.forEach((el) =>
      expect(el.closest("[aria-hidden='true']")).not.toBeNull(),
    );
    expect(
      container.querySelector("[data-glow]")?.getAttribute("data-glow"),
    ).toBe("off");
  });
});

describe("StatefulButton", () => {
  it("状態遷移: 読み込み中の start は無視、resolve / reject は読み込み中だけ効く", () => {
    expect(statefulReducer("idle", { type: "start" })).toBe("loading");
    expect(statefulReducer("loading", { type: "start" })).toBe("loading");
    expect(statefulReducer("loading", { type: "resolve" })).toBe("success");
    expect(statefulReducer("loading", { type: "reject" })).toBe("error");
    expect(statefulReducer("idle", { type: "resolve" })).toBe("idle");
    expect(statefulReducer("success", { type: "reset" })).toBe("idle");
  });
  it("Promise の間は aria-busy で二重押しを無視し、解決で成功を読み上げる", async () => {
    let resolve: () => void = () => {};
    const onClick = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    render(
      <StatefulButton onClick={onClick} resetAfter={0}>
        保存
      </StatefulButton>,
    );
    const btn = screen.getByRole("button", { name: "保存" });
    fireEvent.click(btn);
    expect(btn.getAttribute("aria-busy")).toBe("true");
    expect(btn.getAttribute("data-status")).toBe("loading");
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toBe("処理中…");
    await act(async () => resolve());
    expect(btn.getAttribute("data-status")).toBe("success");
    expect(screen.getByRole("status").textContent).toBe("完了しました");
  });
  it("拒否されたら失敗を表示する", async () => {
    render(
      <StatefulButton onClick={() => Promise.reject(new Error("x"))}>
        送信
      </StatefulButton>,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button"));
    });
    expect(screen.getByRole("button").getAttribute("data-status")).toBe(
      "error",
    );
  });
});

describe("AnimatedThemeToggler", () => {
  afterEach(() => {
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "";
    try {
      localStorage.clear();
    } catch {
      /* noop */
    }
  });
  it("円の半径は一番遠い角まで、保存値は light / dark 以外を null にする", () => {
    expect(revealRadius(0, 0, 300, 400)).toBe(500);
    expect(revealRadius(150, 200, 300, 400)).toBe(250);
    expect(readStoredTheme({ getItem: () => "dark" }, "k")).toBe("dark");
    expect(readStoredTheme({ getItem: () => "purple" }, "k")).toBeNull();
    expect(
      readStoredTheme(
        {
          getItem: () => {
            throw new Error("blocked");
          },
        },
        "k",
      ),
    ).toBeNull();
    expect(readStoredTheme(null, "k")).toBeNull();
  });
  it("View Transitions が無ければ即時に切り替え、html の dark と localStorage に反映する", async () => {
    const onChange = vi.fn();
    render(<AnimatedThemeToggler onChange={onChange} />);
    const btn = screen.getByRole("button", { name: "ダークモード" });
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    await userEvent.click(btn);
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("color-scheme")).toBe("dark");
    expect(onChange).toHaveBeenLastCalledWith("dark");
    await userEvent.click(btn);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});

describe("SpotlightCard", () => {
  it("光の位置は要素内に収める", () => {
    expect(spotlightPosition(rect(10, 10, 100, 50), 60, 30)).toEqual({
      x: 50,
      y: 20,
    });
    expect(spotlightPosition(rect(10, 10, 100, 50), -100, 999)).toEqual({
      x: 0,
      y: 50,
    });
  });
  it("光は aria-hidden で、中身は読める。中にフォーカスすると中央に光を置く", () => {
    const { container } = render(
      <>
        <MagicCard data-testid="magic">
          <a href="#x">詳しく見る</a>
        </MagicCard>
        <CardSpotlight>暗いカード</CardSpotlight>
        <NeonGradientCard>ネオン</NeonGradientCard>
      </>,
    );
    expect(
      container.querySelectorAll("[aria-hidden='true']").length,
    ).toBeGreaterThanOrEqual(6);
    expect(screen.getByText("暗いカード")).toBeTruthy();
    const magic = screen.getByTestId("magic");
    act(() => screen.getByRole("link", { name: "詳しく見る" }).focus());
    expect(magic.style.getPropertyValue("--spot-x")).toBe("50%");
    expect(container.innerHTML).toContain("prefers-reduced-motion");
  });
});

describe("TiltCard", () => {
  it("中心からのずれを -1〜1 にし、傾きは最大角まで", () => {
    expect(normalizedPoint(rect(0, 0, 200, 100), 100, 50)).toEqual({
      x: 0,
      y: 0,
    });
    expect(normalizedPoint(rect(0, 0, 200, 100), 400, -50)).toEqual({
      x: 1,
      y: -1,
    });
    expect(tiltAngles(rect(0, 0, 200, 100), 200, 50, 10)).toEqual({
      rotateX: 0,
      rotateY: 10,
    });
    expect(tiltAngles(rect(0, 0, 200, 100), 100, 0, 10)).toEqual({
      rotateX: 10,
      rotateY: 0,
    });
  });
  it("中にキーボードフォーカスが入ると CardItem が浮く", () => {
    render(
      <TiltCard>
        <CardItem translateZ={40} data-testid="item">
          見出し
        </CardItem>
        <a href="#go">見る</a>
      </TiltCard>,
    );
    const item = screen.getByTestId("item");
    expect(item.style.transform).toContain("translateZ(0)");
    act(() => screen.getByRole("link", { name: "見る" }).focus());
    expect(item.style.transform).toContain("translateZ(40px)");
  });
  it("CometCard / WobbleCard も描画でき、光沢は aria-hidden", () => {
    const { container } = render(
      <>
        <CometCard>会員証</CometCard>
        <WobbleCard>揺れる</WobbleCard>
      </>,
    );
    expect(screen.getByText("会員証")).toBeTruthy();
    expect(screen.getByText("揺れる")).toBeTruthy();
    expect(
      container.querySelectorAll("[aria-hidden='true']").length,
    ).toBeGreaterThanOrEqual(2);
    expect(container.innerHTML).toContain("motion-reduce:transition-none");
  });
});

describe("GlareCard", () => {
  it("反射の位置（%）と傾きを求める", () => {
    expect(glarePoint(rect(0, 0, 100, 200), 50, 100)).toEqual({
      x: 50,
      y: 50,
      rotateX: 0,
      rotateY: 0,
    });
    expect(glarePoint(rect(0, 0, 100, 200), 100, 0, 10)).toEqual({
      x: 100,
      y: 0,
      rotateX: 10,
      rotateY: 10,
    });
    expect(glarePoint(rect(0, 0, 100, 200), -50, 999, 10)).toEqual({
      x: 0,
      y: 100,
      rotateX: -10,
      rotateY: -10,
    });
  });
  it("反射は aria-hidden、GlareHover は reduced-motion で隠す", () => {
    const { container } = render(
      <>
        <GlareCard data-testid="card">カード</GlareCard>
        <GlareHover>
          <button type="button">申し込む</button>
        </GlareHover>
      </>,
    );
    expect(screen.getByTestId("card").getAttribute("data-active")).toBe(
      "false",
    );
    act(() => screen.getByRole("button", { name: "申し込む" }).focus());
    const band = container.querySelector("[data-glare-band]");
    expect(band?.getAttribute("aria-hidden")).toBe("true");
    expect(band?.className).toContain("motion-reduce:hidden");
  });
});

describe("EvervaultCard", () => {
  it("乱数関数を差し替えると決まった文字列になる", () => {
    expect(randomCipher(5, () => 0)).toBe("AAAAA");
    expect(randomCipher(3, () => 0.9999)).toBe("999");
    expect(randomCipher(0)).toBe("");
    expect(randomCipher(20)).toMatch(/^[A-Za-z0-9]{20}$/);
  });
  it("文字列は aria-hidden で、中にフォーカスすると浮かび上がる", () => {
    const { container } = render(
      <EvervaultCard text="鍵" data-testid="ev">
        <a href="#s">詳細</a>
      </EvervaultCard>,
    );
    const card = screen.getByTestId("ev");
    expect(card.getAttribute("data-active")).toBe("false");
    expect(
      container.querySelector("p.font-mono")?.closest("[aria-hidden='true']"),
    ).not.toBeNull();
    act(() => screen.getByRole("link", { name: "詳細" }).focus());
    expect(card.getAttribute("data-active")).toBe("true");
  });
});

describe("DraggableCard", () => {
  it("ばねは目標へ収束し、傾きは最大角で止まる。散らし方は種で決まる", () => {
    let s = { x: 100, v: 0 };
    for (let i = 0; i < 600; i++) s = springStep(s, 0, 1 / 60);
    expect(Math.abs(s.x)).toBeLessThan(0.5);
    expect(Math.abs(s.v)).toBeLessThan(1);
    expect(tiltFromVelocity(6000)).toBe(18);
    expect(tiltFromVelocity(-6000, 10)).toBe(-10);
    expect(tiltFromVelocity(0)).toBe(0);
    expect(scatterLayout(3, 5)).toEqual(scatterLayout(3, 5));
    expect(scatterLayout(4)).toHaveLength(4);
    scatterLayout(10, 3).forEach((p) =>
      expect(Math.abs(p.rotate)).toBeLessThanOrEqual(12),
    );
  });
  it("矢印キーで動き、Esc で元の位置へ戻る（操作方法を説明で伝える）", () => {
    render(
      <DraggableCardContainer>
        <DraggableCard label="海辺の町">海</DraggableCard>
        <DraggableCard label="山の温泉">山</DraggableCard>
      </DraggableCardContainer>,
    );
    const card = screen.getByRole("group", { name: "海辺の町" });
    expect(card.getAttribute("aria-roledescription")).toBe(
      "ドラッグできるカード",
    );
    expect(card.getAttribute("tabindex")).toBe("0");
    const hint = document.getElementById(
      card.getAttribute("aria-describedby") ?? "",
    );
    expect(hint?.textContent).toContain("矢印キー");
    act(() => card.focus());
    fireEvent.keyDown(card, { key: "ArrowRight" });
    expect(card.style.transform).toContain("translate3d(16px, 0px, 0)");
    fireEvent.keyDown(card, { key: "ArrowDown", shiftKey: true });
    expect(card.style.transform).toContain("translate3d(16px, 64px, 0)");
  });
});

describe("DirectionAwareHover", () => {
  it("入ってきた方向を 4 方向で判定する（横長でも辺で判定）", () => {
    const r = rect(0, 0, 200, 100);
    expect(hoverDirection(r, 100, 0)).toBe("top");
    expect(hoverDirection(r, 200, 50)).toBe("right");
    expect(hoverDirection(r, 100, 100)).toBe("bottom");
    expect(hoverDirection(r, 0, 50)).toBe("left");
    expect(hoverDirection(r, 20, 2)).toBe("top");
  });
  it("説明は figcaption で読め、フォーカスできる", () => {
    const { container } = render(
      <DirectionAwareHover imageUrl={img} imageAlt="湖">
        <p>湖畔のコテージ</p>
      </DirectionAwareHover>,
    );
    const fig = container.querySelector("figure")!;
    expect(fig.getAttribute("tabindex")).toBe("0");
    expect(container.querySelector("figcaption")?.textContent).toBe(
      "湖畔のコテージ",
    );
    expect(screen.getByRole("img", { name: "湖" })).toBeTruthy();
    act(() => fig.focus());
    expect(fig.getAttribute("data-direction")).toBe("bottom");
    expect(container.innerHTML).toContain("hover: none");
  });
});

describe("FocusCards", () => {
  it("注目中以外は dimmed、何もなければ idle", () => {
    expect(focusState(0, null)).toBe("idle");
    expect(focusState(1, 1)).toBe("active");
    expect(focusState(0, 1)).toBe("dimmed");
  });
  it("キーボードでカードに移ると、ほかのカードがぼける", () => {
    const { container } = render(
      <FocusCards
        cards={[
          { title: "森", src: img, href: "#a" },
          { title: "海", src: img, href: "#b" },
          { title: "山", src: img, href: "#c" },
        ]}
      />,
    );
    act(() => screen.getByRole("link", { name: "海" }).focus());
    const states = Array.from(container.querySelectorAll("li")).map((li) =>
      li.getAttribute("data-state"),
    );
    expect(states).toEqual(["dimmed", "active", "dimmed"]);
  });
});

describe("ExpandableCards", () => {
  it("Tab の循環位置", () => {
    expect(focusTrapIndex(0, 3, false)).toBe(1);
    expect(focusTrapIndex(2, 3, false)).toBe(0);
    expect(focusTrapIndex(0, 3, true)).toBe(2);
    expect(focusTrapIndex(-1, 3, true)).toBe(2);
    expect(focusTrapIndex(0, 0, false)).toBe(-1);
  });
  it("押すと詳細のダイアログが開き、Esc で閉じて押したカードへフォーカスが戻る", async () => {
    const user = userEvent.setup();
    render(
      <ExpandableCards
        items={[
          {
            id: "a",
            title: "朝のジャズ",
            description: "サンプル楽団",
            content: <p>本文A</p>,
          },
          { id: "b", title: "雨の日", content: <p>本文B</p> },
        ]}
      />,
    );
    const trigger = screen.getByRole("button", { name: /朝のジャズ/ });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "朝のジャズ" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "閉じる" }),
    );
    expect(screen.getByText("本文A")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

describe("HoverEffectCards", () => {
  it("子の矩形を親基準に直す", () => {
    expect(
      relativeRect(rect(110, 220, 50, 60), rect(100, 200, 500, 500)),
    ).toEqual(rect(10, 20, 50, 60));
  });
  it("リンクにフォーカスするとハイライトが現れ、外れると消える", () => {
    const { container } = render(
      <HoverEffectCards
        items={[
          { title: "請求書", description: "自動作成", href: "#a" },
          { title: "経費", description: "読み取り", href: "#b" },
        ]}
      />,
    );
    const hl = container.querySelector("[data-highlight]")!;
    expect(hl.getAttribute("aria-hidden")).toBe("true");
    expect(hl.getAttribute("data-highlight")).toBe("off");
    const link = screen.getByRole("link", { name: /経費/ });
    act(() => link.focus());
    expect(hl.getAttribute("data-highlight")).toBe("on");
    act(() => link.blur());
    expect(hl.getAttribute("data-highlight")).toBe("off");
  });
});

describe("CardStack", () => {
  it("先頭を末尾へ回し、奥ほどずれて小さくなる", () => {
    expect(rotateStack([1, 2, 3])).toEqual([2, 3, 1]);
    expect(rotateStack([1, 2, 3], 2)).toEqual([3, 1, 2]);
    expect(rotateStack([1, 2, 3], -1)).toEqual([3, 1, 2]);
    expect(rotateStack([])).toEqual([]);
    expect(stackOffset(0)).toEqual({ y: 0, scale: 1 });
    expect(stackOffset(2, 10, 0.1)).toEqual({ y: 20, scale: 0.8 });
  });
  const items = [
    { id: 1, content: "一枚目" },
    { id: 2, content: "二枚目" },
    { id: 3, content: "三枚目" },
  ];
  it("CardStack は一定間隔で送り、停止ボタンで止まる", () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<CardStack items={items} interval={1000} />);
      const top = () =>
        container.querySelector(".absolute.inset-x-0:not([aria-hidden])")
          ?.textContent;
      expect(top()).toBe("一枚目");
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(top()).toBe("二枚目");
      fireEvent.click(screen.getByRole("button", { name: "自動送りを停止" }));
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(top()).toBe("二枚目");
      fireEvent.click(screen.getByRole("button", { name: "次のカード" }));
      expect(top()).toBe("三枚目");
    } finally {
      vi.useRealTimers();
    }
  });
  it("StackedCards は一番上を押すと次へ進み、位置を読み上げる", () => {
    render(<StackedCards items={items} />);
    expect(screen.getByRole("status").textContent).toContain("1 / 3");
    fireEvent.click(screen.getByRole("button", { name: /次のカードへ/ }));
    expect(screen.getByRole("status").textContent).toContain("2 / 3");
    expect(
      screen.getByRole("button", { name: /次のカードへ/ }).textContent,
    ).toContain("二枚目");
  });
});

describe("AppleCardsCarousel", () => {
  it("端では前後へ動けない", () => {
    expect(scrollButtons(0, 300, 1000)).toEqual({ prev: false, next: true });
    expect(scrollButtons(700, 300, 1000)).toEqual({ prev: true, next: false });
    expect(scrollButtons(0, 300, 300)).toEqual({ prev: false, next: false });
  });
  it("カードを押すと全画面の詳細が開き、閉じるとカードへ戻る", async () => {
    const user = userEvent.setup();
    render(
      <AppleCardsCarousel
        items={[
          {
            id: "1",
            category: "仕事術",
            title: "朝の計画",
            src: img,
            content: <p>詳細1</p>,
          },
          {
            id: "2",
            category: "健康",
            title: "小さな工夫",
            src: img,
            content: <p>詳細2</p>,
          },
        ]}
      />,
    );
    expect(
      (screen.getByRole("button", { name: "前のカード" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    const card = screen.getByRole("button", { name: /朝の計画/ });
    await user.click(card);
    expect(screen.getByRole("dialog", { name: "朝の計画" })).toBeTruthy();
    expect(document.body.style.overflow).toBe("hidden");
    await user.click(screen.getByRole("button", { name: "閉じる" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(card);
    expect(document.body.style.overflow).toBe("");
  });
});

describe("AnimatedTestimonials", () => {
  it("番号は反対側へ回り、傾きは -10〜10 度の決まった値", () => {
    expect(wrapIndex(-1, 3)).toBe(2);
    expect(wrapIndex(3, 3)).toBe(0);
    expect(wrapIndex(1, 0)).toBe(0);
    for (let i = 0; i < 30; i++) {
      expect(stackRotation(i)).toBeGreaterThanOrEqual(-10);
      expect(stackRotation(i)).toBeLessThanOrEqual(10);
    }
    expect(stackRotation(4)).toBe(stackRotation(4));
  });
  it("前後ボタンと矢印キーで切り替え、手で切り替えた後は文面を読み上げる", () => {
    render(
      <AnimatedTestimonials
        autoplay
        testimonials={[
          { quote: "速い", name: "山田", designation: "A社", src: img },
          { quote: "簡単", name: "佐藤", designation: "B社", src: img },
          { quote: "安心", name: "鈴木", designation: "C社", src: img },
        ]}
      />,
    );
    expect(screen.getByText("「速い」")).toBeTruthy();
    expect(screen.getByRole("button", { name: "自動再生を停止" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "次の声" }));
    expect(screen.getByText("「簡単」")).toBeTruthy();
    expect(
      screen
        .getByText("「簡単」")
        .closest("[aria-live]")
        ?.getAttribute("aria-live"),
    ).toBe("polite");
    expect(screen.getByRole("img", { name: "佐藤" })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("button", { name: "次の声" }), {
      key: "ArrowLeft",
    });
    fireEvent.keyDown(screen.getByRole("button", { name: "次の声" }), {
      key: "ArrowLeft",
    });
    expect(screen.getByText("「安心」")).toBeTruthy();
    expect(screen.getByRole("button", { name: "自動再生を再開" })).toBeTruthy();
  });
});

describe("Marquee3D", () => {
  it("列に順番に配る", () => {
    expect(splitColumns([1, 2, 3, 4, 5], 2)).toEqual([
      [1, 3, 5],
      [2, 4],
    ]);
    expect(splitColumns([1], 0)).toEqual([[1]]);
  });
  it("複製は aria-hidden、停止ボタンで流れを止める", () => {
    const { container } = render(
      <Marquee3D
        columns={2}
        images={[1, 2, 3, 4].map((i) => ({ src: img, alt: `画面${i}` }))}
      />,
    );
    expect(screen.getAllByRole("img")).toHaveLength(4);
    expect(
      container.querySelectorAll("[data-m3d-clone][aria-hidden='true']"),
    ).toHaveLength(4);
    const btn = screen.getByRole("button", { name: "停止" });
    fireEvent.click(btn);
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    container
      .querySelectorAll<HTMLElement>("[data-m3d-col]")
      .forEach((c) => expect(c.style.animationPlayState).toBe("paused"));
    expect(container.innerHTML).toContain("prefers-reduced-motion");
  });
});

describe("LayoutGrid", () => {
  it("同じカードで閉じ、別のカードで切り替える", () => {
    expect(toggleSelection(null, 1)).toBe(1);
    expect(toggleSelection(1, 1)).toBeNull();
    expect(toggleSelection(1, 2)).toBe(2);
  });
  it("押すと広がり、Esc で閉じてフォーカスが戻る", async () => {
    const user = userEvent.setup();
    render(
      <LayoutGrid
        cards={[
          {
            id: 1,
            title: "湖畔の別荘",
            thumbnail: img,
            content: <p>湖が見える</p>,
          },
          {
            id: 2,
            title: "森のキャビン",
            thumbnail: img,
            content: <p>薪ストーブ</p>,
          },
        ]}
      />,
    );
    const btn = screen.getByRole("button", { name: "湖畔の別荘" });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    await user.click(btn);
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("dialog", { name: "湖畔の別荘" })).toBeTruthy();
    expect(screen.getByText("湖が見える")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(btn);
  });
});

describe("BentoGrid", () => {
  it("大きさを span に変える", () => {
    expect(bentoSpan("sm")).toBe("md:col-span-1");
    expect(bentoSpan("wide")).toBe("md:col-span-2");
    expect(bentoSpan("tall")).toBe("md:row-span-2");
    expect(bentoSpan("large")).toBe("md:col-span-2 md:row-span-2");
  });
  it("見出し・説明・リンクを描き、背景は aria-hidden、タッチ端末ではリンクを常に表示する", () => {
    const { container } = render(
      <BentoGrid>
        <BentoCard
          size="large"
          name="全文検索"
          description="まとめて検索"
          href="#search"
          background={<div>bg</div>}
        />
        <BentoCard name="通知" description="大事な更新だけ" />
      </BentoGrid>,
    );
    expect(screen.getByRole("heading", { name: "全文検索" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "詳しく見る" }).getAttribute("href"),
    ).toBe("#search");
    expect(
      screen.getByText("bg").closest("[aria-hidden='true']"),
    ).not.toBeNull();
    expect(screen.getAllByRole("article")[0].className).toContain(
      "md:col-span-2 md:row-span-2",
    );
    expect(container.innerHTML).toContain("hover: none");
  });
});

describe("TweetCard", () => {
  it("本文を URL・ハッシュタグ・メンションに分ける", () => {
    expect(
      parseTweetText("見て https://example.com/a. #タグ と @yamada_1 さん"),
    ).toEqual([
      { type: "text", value: "見て " },
      { type: "url", value: "https://example.com/a" },
      { type: "text", value: ". " },
      { type: "hashtag", value: "タグ" },
      { type: "text", value: " と " },
      { type: "mention", value: "yamada_1" },
      { type: "text", value: " さん" },
    ]);
    expect(parseTweetText("mail@example.com")).toEqual([
      { type: "text", value: "mail@example.com" },
    ]);
    expect(parseTweetText("")).toEqual([]);
  });
  it("URL の表示と日時の整形", () => {
    expect(displayUrl("https://www.example.com/")).toBe("example.com");
    expect(
      displayUrl("https://example.com/very/long/path/that/goes/on", 12),
    ).toBe("example.com…");
    expect(formatTweetDate("invalid")).toBe("");
    const s = formatTweetDate("2026-11-28T05:05:00Z", "ja-JP", "Asia/Tokyo");
    expect(s).toContain("2026年11月28日");
    expect(s).toContain("14:05");
  });
  it("名前・認証印・リンク・ハッシュタグ・画像・日時を描く", () => {
    render(
      <TweetCard
        timeZone="Asia/Tokyo"
        hashtagHref={(t) => `#tag-${t}`}
        tweet={{
          author: { name: "山田 太郎", handle: "yamada", verified: true },
          text: "公開 https://example.com/r #リリース",
          createdAt: "2026-11-28T05:05:00Z",
          media: [{ src: img, alt: "画面" }],
        }}
      />,
    );
    expect(
      screen.getByRole("article", { name: "山田 太郎 さんの投稿" }),
    ).toBeTruthy();
    expect(screen.getByRole("img", { name: "認証済み" })).toBeTruthy();
    const link = screen.getByRole("link", { name: "example.com/r" });
    expect(link.getAttribute("href")).toBe("https://example.com/r");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(
      screen.getByRole("link", { name: "#リリース" }).getAttribute("href"),
    ).toBe("#tag-リリース");
    expect(screen.getByRole("img", { name: "画面" })).toBeTruthy();
    expect(document.querySelector("time")?.getAttribute("dateTime")).toBe(
      "2026-11-28T05:05:00.000Z",
    );
  });
});

describe("AnimatedPin", () => {
  it("注目中は奥へ倒して縮める", () => {
    expect(pinTransform(false)).toBe("rotateX(0deg) scale(1)");
    expect(pinTransform(true, 30)).toBe("rotateX(30deg) scale(0.85)");
  });
  it("全体が 1 つのリンクで、ピンは aria-hidden、フォーカスでも倒れる指定がある", () => {
    const { container } = render(
      <AnimatedPin title="sample.example.com" href="#pin">
        採用情報
      </AnimatedPin>,
    );
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("#pin");
    expect(link.textContent).toContain("採用情報");
    expect(
      container.querySelector("[data-apin-pin]")?.getAttribute("aria-hidden"),
    ).toBe("true");
    expect(container.innerHTML).toContain(":focus-visible");
    expect(container.innerHTML).toContain("prefers-reduced-motion");
  });
});

describe("ImagesBadge", () => {
  it("扇の角度は両端で ±spread/2、1 枚なら真っ直ぐ", () => {
    const f = fanLayout(3, 40, 28);
    expect(f.map((p) => p.rotate)).toEqual([-20, 0, 20]);
    expect(f.map((p) => p.x)).toEqual([-28, 0, 28]);
    expect(fanLayout(1)[0].rotate).toBe(0);
    expect(fanLayout(0)).toEqual([]);
  });
  it("href が無ければ本物のボタン、画像は aria-hidden", () => {
    const onClick = vi.fn();
    const { container } = render(
      <ImagesBadge images={[img, img]} onClick={onClick}>
        新着
      </ImagesBadge>,
    );
    const btn = screen.getByRole("button", { name: "新着" });
    expect(btn.getAttribute("type")).toBe("button");
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalled();
    expect(container.querySelectorAll("[data-badge-img]")).toHaveLength(2);
    container
      .querySelectorAll("[data-badge-img]")
      .forEach((el) =>
        expect(el.closest("[aria-hidden='true']")).not.toBeNull(),
      );
  });
});

describe("HoverGallery", () => {
  it("横位置から区間の番号を求める", () => {
    expect(indexFromPosition(0, 100, 4)).toBe(0);
    expect(indexFromPosition(50, 100, 4)).toBe(2);
    expect(indexFromPosition(99, 100, 4)).toBe(3);
    expect(indexFromPosition(150, 100, 4)).toBe(3);
    expect(indexFromPosition(-5, 100, 4)).toBe(0);
    expect(indexFromPosition(10, 0, 4)).toBe(0);
  });
  it("矢印キーとインジケーターで切り替え、今の画像だけ読める", () => {
    render(
      <HoverGallery
        images={[
          { src: `${img}#1`, alt: "正面" },
          { src: `${img}#2`, alt: "横" },
          { src: `${img}#3`, alt: "上" },
        ]}
      />,
    );
    expect(
      screen.getAllByRole("img").map((i) => i.getAttribute("alt")),
    ).toEqual(["正面"]);
    const area = screen.getByLabelText(/← → キーで切り替え/);
    fireEvent.keyDown(area, { key: "ArrowRight" });
    expect(screen.getByRole("img", { name: "横" })).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "2 枚目: 横" })
        .getAttribute("aria-current"),
    ).toBe("true");
    fireEvent.keyDown(area, { key: "End" });
    expect(screen.getByRole("img", { name: "上" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "1 枚目: 正面" }));
    expect(screen.getByRole("img", { name: "正面" })).toBeTruthy();
  });
});
