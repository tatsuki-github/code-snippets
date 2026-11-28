// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CheckboxCard,
  RadioCardGroup,
  nextEnabledIndex,
  toggleValue,
} from "../../scripts/catalog/ui-library/ChoiceCard";
import {
  FilterGroup,
  visibleFilterOptions,
} from "../../scripts/catalog/ui-library/FilterGroup";
import { Swap, swapTransform } from "../../scripts/catalog/ui-library/Swap";
import {
  Mask,
  maskSvg,
  maskUrl,
  polygonPoints,
  shapePoints,
  starPoints,
} from "../../scripts/catalog/ui-library/Mask";
import {
  AnimatedCircularProgress,
  RingProgress,
  SemiCircleProgress,
  easeOutCubic,
  ringGeometry,
  sectionArcs,
  toPercent,
} from "../../scripts/catalog/ui-library/RingProgress";
import {
  NavigationProgress,
  createNavigationProgress,
  trickleStep,
} from "../../scripts/catalog/ui-library/NavigationProgress";
import {
  AnimatedTabs,
  FloatingIndicator,
  relativeRect,
} from "../../scripts/catalog/ui-library/FloatingIndicator";
import {
  FloatingWindow,
  clampPosition,
  keyboardOffset,
} from "../../scripts/catalog/ui-library/FloatingWindow";
import {
  Notification,
  NotificationsProvider,
  applyLimit,
  notificationsReducer,
  positionClasses,
  useNotifications,
  type NotificationItem,
} from "../../scripts/catalog/ui-library/Notification";
import {
  UploadList,
  fileExtension,
  formatBytes,
  isImageFile,
  summarizeUploads,
  uploadSummaryText,
  type UploadFile,
} from "../../scripts/catalog/ui-library/UploadList";
import {
  ImageList,
  clampSpan,
  wovenHeight,
} from "../../scripts/catalog/ui-library/ImageList";
import {
  BackgroundImage,
  cssUrl,
  radiusValue,
} from "../../scripts/catalog/ui-library/BackgroundImage";
import {
  EMOJIS,
  EmojiPicker,
  gridMove,
  normalizeKana,
  pushRecent,
  searchEmojis,
} from "../../scripts/catalog/ui-library/EmojiPicker";
import {
  RichTextEditor,
  isEmptyHtml,
  isSafeUrl,
  normalizeLinkUrl,
  sanitizeHtml,
} from "../../scripts/catalog/ui-library/RichTextEditor";
import {
  Prose,
  proseCss,
  scopeClass,
} from "../../scripts/catalog/ui-library/Prose";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("ChoiceCard", () => {
  it("純粋関数: toggleValue / nextEnabledIndex（無効を飛ばして折り返す）", () => {
    expect(toggleValue(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleValue(["a", "b"], "a")).toEqual(["b"]);
    expect(nextEnabledIndex([false, true, false], 0, 1)).toBe(2);
    expect(nextEnabledIndex([false, true, false], 2, 1)).toBe(0);
    expect(nextEnabledIndex([false, true, false], 0, -1)).toBe(2);
    expect(nextEnabledIndex([true, true], 0, 1)).toBe(-1);
  });

  it("CheckboxCard はカードを押すと切り替わる", () => {
    const onChange = vi.fn();
    render(
      <CheckboxCard
        label="自動バックアップ"
        description="毎日保存"
        addon="+¥200"
        onCheckedChange={onChange}
      />,
    );
    const box = screen.getByRole("checkbox", { name: "自動バックアップ" });
    expect((box as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByText("+¥200"));
    expect((box as HTMLInputElement).checked).toBe(true);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("RadioCardGroup は矢印キーで無効な項目を飛ばして選ぶ", () => {
    const onChange = vi.fn();
    render(
      <RadioCardGroup
        aria-label="プラン"
        defaultValue="a"
        onValueChange={onChange}
        name="plan"
        options={[
          { value: "a", label: "フリー" },
          { value: "b", label: "チーム", disabled: true },
          { value: "c", label: "プロ" },
        ]}
      />,
    );
    const [a, b, c] = screen.getAllByRole("radio");
    expect(a!.getAttribute("aria-checked")).toBe("true");
    expect(a!.getAttribute("tabindex")).toBe("0");
    expect(c!.getAttribute("tabindex")).toBe("-1");
    expect(b!.getAttribute("aria-disabled")).toBe("true");
    fireEvent.keyDown(a, { key: "ArrowDown" });
    expect(c!.getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(c);
    expect(onChange).toHaveBeenLastCalledWith("c");
    fireEvent.click(b);
    expect(c!.getAttribute("aria-checked")).toBe("true");
    expect(
      (document.querySelector('input[name="plan"]') as HTMLInputElement).value,
    ).toBe("c");
  });
});

describe("FilterGroup", () => {
  const options = [
    { value: "ts", label: "TypeScript" },
    { value: "py", label: "Python" },
    { value: "go", label: "Go" },
  ];

  it("visibleFilterOptions は選択中なら 1 件だけ返す", () => {
    expect(visibleFilterOptions(options, null)).toHaveLength(3);
    expect(visibleFilterOptions(options, "py").map((o) => o.value)).toEqual([
      "py",
    ]);
    expect(visibleFilterOptions(options, "zz")).toHaveLength(3);
  });

  it("選ぶと他が隠れ、解除で全部に戻る（フォーカスも移る）", () => {
    const onChange = vi.fn();
    render(
      <FilterGroup
        aria-label="言語"
        options={options}
        onValueChange={onChange}
      />,
    );
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    fireEvent.click(screen.getByRole("radio", { name: "Python" }));
    expect(screen.getAllByRole("radio")).toHaveLength(1);
    const reset = screen.getByRole("button", { name: "絞り込みを解除" });
    expect(document.activeElement).toBe(reset);
    expect(onChange).toHaveBeenLastCalledWith("py");
    fireEvent.click(reset);
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(document.activeElement).toBe(
      screen.getByRole("radio", { name: "TypeScript" }),
    );
  });

  it("未選択時は矢印キーでフォーカスが動く", () => {
    render(<FilterGroup aria-label="言語" options={options} />);
    const [ts, py] = screen.getAllByRole("radio");
    fireEvent.keyDown(ts, { key: "ArrowRight" });
    expect(document.activeElement).toBe(py);
  });
});

describe("Swap", () => {
  it("swapTransform は効果と面ごとの変形を返す", () => {
    expect(swapTransform("rotate", "on", true)).toBe("rotate(0deg)");
    expect(swapTransform("rotate", "off", false)).toBe("rotate(45deg)");
    expect(swapTransform("flip", "off", false)).toBe("rotateY(180deg)");
    expect(swapTransform("fade", "on", false)).toBe("scale(0.85)");
  });

  it("押すと aria-pressed が切り替わり、見えない面は aria-hidden", () => {
    const onChange = vi.fn();
    const { container } = render(
      <Swap
        aria-label="ミュート"
        onContent="🔇"
        offContent="🔊"
        onChange={onChange}
      />,
    );
    const btn = screen.getByRole("button", { name: "ミュート" });
    expect(btn!.getAttribute("aria-pressed")).toBe("false");
    expect(
      container
        .querySelector('[data-swap-face="on"]')!
        .getAttribute("aria-hidden"),
    ).toBe("true");
    fireEvent.click(btn);
    expect(btn!.getAttribute("aria-pressed")).toBe("true");
    expect(onChange).toHaveBeenCalledWith(true);
    expect(
      container
        .querySelector('[data-swap-face="off"]')!
        .getAttribute("aria-hidden"),
    ).toBe("true");
    expect(
      container
        .querySelector('[data-swap-face="on"]')!
        .hasAttribute("aria-hidden"),
    ).toBe(false);
  });
});

describe("Mask", () => {
  it("正多角形・星の頂点は 0〜100 に収まる", () => {
    const hex = polygonPoints(6);
    expect(hex).toHaveLength(6);
    expect(hex[0]).toEqual([50, 0]);
    for (const [x, y] of [...hex, ...starPoints(5)]) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(100);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(100);
    }
    expect(starPoints(5)).toHaveLength(10);
    expect(shapePoints("decagon")).toHaveLength(10);
    expect(shapePoints("heart")).toBeNull();
  });

  it("形を SVG の data URI にする", () => {
    expect(maskSvg("circle")).toContain("<circle");
    expect(maskSvg("heart")).toContain("<path");
    expect(
      maskSvg("hexagon")
        .match(/<polygon points="([^"]+)"/)?.[1]
        .split(" "),
    ).toHaveLength(6);
    expect(maskUrl("star")).toMatch(/^url\("data:image\/svg\+xml,/);
  });

  it("中身を描画する", () => {
    render(
      <Mask shape="hexagon" size={64}>
        <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="写真" />
      </Mask>,
    );
    expect(
      screen
        .getByRole("img", { name: "写真" })
        .parentElement!.getAttribute("data-mask"),
    ).toBe("hexagon");
  });
});

describe("RingProgress", () => {
  it("輪の寸法と区間の弧（100% 超は切り詰め）", () => {
    expect(ringGeometry(120, 12).radius).toBe(54);
    const arcs = sectionArcs([{ value: 60 }, { value: 60 }], 100);
    expect(arcs[0]).toMatchObject({ length: 60, offset: 0 });
    expect(arcs[1]).toMatchObject({ length: 40, offset: 60, percent: 40 });
    expect(toPercent(5, 0, 10)).toBe(50);
    expect(toPercent(20, 0, 10)).toBe(100);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0)).toBe(0);
  });

  it("区間にフォーカスするとツールチップが出る", () => {
    render(
      <RingProgress
        aria-label="内訳"
        sections={[
          { value: 40, color: "#2563eb", tooltip: "コード 40%" },
          { value: 20, color: "#16a34a" },
        ]}
        label="60%"
      />,
    );
    expect(screen.getByRole("group", { name: "内訳" })).toBeTruthy();
    expect(screen.queryByText("コード 40%")).toBeNull();
    fireEvent.focus(screen.getByRole("img", { name: "コード 40%" }));
    expect(screen.getByText("コード 40%")).toBeTruthy();
  });

  it("SemiCircleProgress は 0〜100 に丸めた progressbar", () => {
    render(<SemiCircleProgress value={140} aria-label="達成率" />);
    expect(
      screen
        .getByRole("progressbar", { name: "達成率" })!
        .getAttribute("aria-valuenow"),
    ).toBe("100");
  });

  it("AnimatedCircularProgress は duration=0 なら即座に値を反映する", () => {
    const { rerender } = render(
      <AnimatedCircularProgress value={40} duration={0} aria-label="進捗" />,
    );
    expect(screen.getByText("40%")).toBeTruthy();
    rerender(
      <AnimatedCircularProgress value={75} duration={0} aria-label="進捗" />,
    );
    expect(screen.getByText("75%")).toBeTruthy();
    expect(
      screen
        .getByRole("progressbar", { name: "進捗" })!
        .getAttribute("aria-valuenow"),
    ).toBe("75");
  });
});

describe("NavigationProgress", () => {
  it("trickleStep は進むほど小さく、99% 以上は 0", () => {
    expect(trickleStep(0)).toBe(10);
    expect(trickleStep(30)).toBe(4);
    expect(trickleStep(90)).toBe(0.5);
    expect(trickleStep(99)).toBe(0);
  });

  it("ストアの命令的 API", () => {
    const s = createNavigationProgress();
    const listener = vi.fn();
    s.subscribe(listener);
    s.start();
    expect(s.getState()).toEqual({ value: 8, active: true });
    s.increment(10);
    expect(s.getState().value).toBe(18);
    s.increment(500);
    expect(s.getState().value).toBe(99);
    s.complete();
    expect(s.getState()).toEqual({ value: 100, active: false });
    s.reset();
    expect(s.getState()).toEqual({ value: 0, active: false });
    s.set(150);
    expect(s.getState()).toEqual({ value: 100, active: false });
    expect(listener).toHaveBeenCalled();
  });

  it("開始でトリクルし、完了でフェードして消える", () => {
    vi.useFakeTimers();
    const s = createNavigationProgress();
    render(
      <NavigationProgress store={s} trickleInterval={400} fadeDuration={300} />,
    );
    expect(screen.queryByRole("progressbar")).toBeNull();
    act(() => s.start());
    const bar = screen.getByRole("progressbar", { name: "ページの読み込み" });
    expect(bar!.getAttribute("aria-valuenow")).toBe("8");
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(bar!.getAttribute("aria-valuenow")).toBe("18");
    act(() => s.complete());
    expect(screen.getByRole("progressbar")!.getAttribute("data-state")).toBe(
      "complete",
    );
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(s.getState().value).toBe(0);
  });

  it("制御モードは渡した値をそのまま描く", () => {
    render(<NavigationProgress progress={40} active fixed={false} />);
    expect(screen.getByRole("progressbar")!.getAttribute("aria-valuenow")).toBe(
      "40",
    );
  });
});

describe("FloatingIndicator / AnimatedTabs", () => {
  it("relativeRect は親の枠線とスクロールを考慮する", () => {
    expect(
      relativeRect(
        { left: 110, top: 20, width: 50, height: 30 },
        { left: 100, top: 10, width: 300, height: 60 },
        { left: 1, top: 1 },
        { left: 5, top: 0 },
      ),
    ).toEqual({ left: 14, top: 9, width: 50, height: 30 });
  });

  it("FloatingIndicator は対象が無いと透明で aria-hidden", () => {
    const { container } = render(
      <FloatingIndicator target={null} parent={null} />,
    );
    const el = container.querySelector(
      "[data-floating-indicator]",
    ) as HTMLElement;
    expect(el!.getAttribute("aria-hidden")).toBe("true");
    expect(el.style.opacity).toBe("0");
  });

  it("AnimatedTabs は矢印キーで無効なタブを飛ばして切り替える", () => {
    const onChange = vi.fn();
    render(
      <AnimatedTabs
        aria-label="表示"
        onValueChange={onChange}
        tabs={[
          { value: "code", label: "コード", content: "コード本文" },
          { value: "x", label: "履歴", content: "履歴本文", disabled: true },
          { value: "test", label: "テスト", content: "テスト本文" },
        ]}
      />,
    );
    const list = screen.getByRole("tablist", { name: "表示" });
    const [code, , test] = within(list).getAllByRole("tab");
    expect(code!.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel")!.textContent).toContain("コード本文");
    fireEvent.keyDown(code, { key: "ArrowRight" });
    expect(test!.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(test);
    expect(onChange).toHaveBeenLastCalledWith("test");
    const panel = screen.getByRole("tabpanel");
    expect(panel!.textContent).toContain("テスト本文");
    expect(test.getAttribute("aria-controls")).toBe(panel.id);
    expect(
      list
        .querySelector("[data-floating-indicator]")!
        .getAttribute("aria-hidden"),
    ).toBe("true");
  });
});

describe("FloatingWindow", () => {
  it("clampPosition / keyboardOffset", () => {
    expect(
      clampPosition(
        { x: -50, y: 2000 },
        { width: 300, height: 200 },
        { width: 1024, height: 768 },
      ),
    ).toEqual({ x: 8, y: 560 });
    expect(
      clampPosition(
        { x: 100, y: 100 },
        { width: 2000, height: 200 },
        { width: 1024, height: 768 },
      ).x,
    ).toBe(8);
    expect(keyboardOffset("ArrowLeft", true)).toEqual({ x: -50, y: 0 });
    expect(keyboardOffset("ArrowDown", false)).toEqual({ x: 0, y: 10 });
    expect(keyboardOffset("a", false)).toBeNull();
  });

  it("portal で開き、矢印キーで動き、最小化・Esc で閉じる", () => {
    const onClose = vi.fn();
    const onPos = vi.fn();
    render(
      <FloatingWindow
        opened
        onClose={onClose}
        title="作業メモ"
        initialPosition={{ x: 40, y: 80 }}
        onPositionChange={onPos}
      >
        <p>本文です</p>
      </FloatingWindow>,
    );
    const dialog = screen.getByRole("dialog", { name: "作業メモ" });
    expect(dialog.parentElement).toBe(document.body);
    fireEvent.keyDown(
      screen.getByRole("button", { name: "ウィンドウを移動（矢印キー）" }),
      { key: "ArrowRight" },
    );
    expect(onPos).toHaveBeenLastCalledWith({ x: 50, y: 80 });
    expect(dialog.style.left).toBe("50px");
    const min = screen.getByRole("button", { name: "最小化" });
    fireEvent.click(min);
    expect(
      screen
        .getByRole("button", { name: "元に戻す" })!
        .getAttribute("aria-expanded"),
    ).toBe("false");
    expect(screen.getByText("本文です").parentElement!.hidden).toBe(true);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("閉じているときは何も描かない", () => {
    render(
      <FloatingWindow opened={false} onClose={() => undefined} title="メモ">
        x
      </FloatingWindow>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("Notification", () => {
  const item = (id: string): NotificationItem => ({
    id,
    kind: "notification",
    title: id,
  });

  it("notificationsReducer / applyLimit / positionClasses", () => {
    let s = notificationsReducer([], { type: "show", item: item("a") });
    s = notificationsReducer(s, { type: "show", item: item("b") });
    s = notificationsReducer(s, {
      type: "update",
      id: "a",
      data: { title: "更新", loading: false },
    });
    expect(s.map((n) => n.title)).toEqual(["更新", "b"]);
    s = notificationsReducer(s, {
      type: "show",
      item: { ...item("b"), title: "置換" },
    });
    expect(s).toHaveLength(2);
    expect(s[1].title).toBe("置換");
    s = notificationsReducer(s, { type: "hide", id: "a" });
    expect(s.map((n) => n.id)).toEqual(["b"]);
    expect(notificationsReducer(s, { type: "clean" })).toEqual([]);
    expect(applyLimit([1, 2, 3], 2)).toEqual({ visible: [1, 2], queued: [3] });
    expect(positionClasses("bottom-left")).toContain("bottom-4");
    expect(positionClasses("bottom-left")).toContain("left-4");
    expect(positionClasses("top-center")).toContain("-translate-x-1/2");
  });

  it("静的な Notification: 赤は alert、閉じる・読み込み中", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Notification title="失敗しました" color="red" onClose={onClose}>
        本文
      </Notification>,
    );
    expect(screen.getByRole("alert")!.textContent).toContain("失敗しました");
    fireEvent.click(screen.getByRole("button", { name: "閉じる" }));
    expect(onClose).toHaveBeenCalled();
    rerender(
      <Notification title="読み込み中" loading withCloseButton={false}>
        本文
      </Notification>,
    );
    expect(screen.getByRole("status")!.getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByRole("button")).toBeNull();
  });

  function Trigger() {
    const n = useNotifications();
    return (
      <>
        <button
          type="button"
          onClick={() => n.show({ id: "save", title: "保存中", loading: true })}
        >
          保存
        </button>
        <button
          type="button"
          onClick={() =>
            n.update("save", {
              title: "保存しました",
              loading: false,
              autoClose: 1000,
            })
          }
        >
          完了
        </button>
        <button
          type="button"
          onClick={() => n.show({ title: "お知らせ", message: "本文" })}
        >
          通知
        </button>
        <button
          type="button"
          onClick={() => n.message("コピーしました", { type: "success" })}
        >
          メッセージ
        </button>
      </>
    );
  }

  it("Provider: 自動消去・更新・message", () => {
    vi.useFakeTimers();
    render(
      <NotificationsProvider autoClose={4000}>
        <Trigger />
      </NotificationsProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "通知" }));
    expect(screen.getByText("お知らせ")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.queryByText("お知らせ")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(screen.getByText("保存中")).toBeTruthy(); // loading 中は消えない
    fireEvent.click(screen.getByRole("button", { name: "完了" }));
    expect(screen.getByText("保存しました")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByText("保存しました")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "メッセージ" }));
    expect(
      within(screen.getByRole("region", { name: "メッセージ" })).getByRole(
        "status",
      )!.textContent,
    ).toContain("コピーしました");
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.queryByText("コピーしました")).toBeNull();
  });

  it("Provider の外で useNotifications を使うとエラー", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<Trigger />)).toThrow(/NotificationsProvider/);
    spy.mockRestore();
  });
});

describe("UploadList", () => {
  const files: UploadFile[] = [
    {
      uid: "1",
      name: "a.png",
      size: 1536,
      status: "done",
      thumbUrl: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
    },
    { uid: "2", name: "b.pdf", status: "uploading", percent: 42.4 },
    { uid: "3", name: "c.docx", status: "error", error: "サーバーエラー" },
  ];

  it("formatBytes / 拡張子 / 画像判定 / 要約", () => {
    expect(formatBytes(500)).toBe("500 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(15 * 1024)).toBe("15 KB");
    expect(formatBytes(1024 * 1024)).toBe("1 MB");
    expect(fileExtension("memo.final.PDF")).toBe("PDF");
    expect(fileExtension("README")).toBe("");
    expect(isImageFile("x.JPEG")).toBe(true);
    expect(isImageFile("x.pdf")).toBe(false);
    expect(summarizeUploads(files)).toEqual({
      uploading: 1,
      done: 1,
      error: 1,
    });
    expect(uploadSummaryText(files)).toBe(
      "アップロード中 1 件、完了 1 件、失敗 1 件",
    );
    expect(uploadSummaryText([])).toBe("ファイルはありません");
  });

  it("進捗・失敗・再試行・削除", () => {
    const onRetry = vi.fn();
    const onRemove = vi.fn();
    render(
      <UploadList
        files={files}
        listType="picture"
        onRetry={onRetry}
        onRemove={onRemove}
      />,
    );
    expect(
      screen
        .getByRole("progressbar", { name: "b.pdf の進捗" })!
        .getAttribute("aria-valuenow"),
    ).toBe("42");
    expect(screen.getByText("サーバーエラー")).toBeTruthy();
    expect(screen.getByText("1.5 KB")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "c.docx を再試行" }));
    expect(onRetry).toHaveBeenCalledWith(files[2]);
    fireEvent.click(screen.getByRole("button", { name: "a.png を削除" }));
    expect(onRemove).toHaveBeenCalledWith(files[0]);
    expect(screen.queryByRole("button", { name: "a.png を再試行" })).toBeNull();
  });

  it("picture-card でも操作できる", () => {
    const onRemove = vi.fn();
    render(
      <UploadList files={files} listType="picture-card" onRemove={onRemove} />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "b.pdf を削除" }));
    expect(onRemove).toHaveBeenCalledWith(files[1]);
  });
});

describe("ImageList", () => {
  it("clampSpan / wovenHeight", () => {
    expect(clampSpan(5, 3)).toBe(3);
    expect(clampSpan(undefined, 3)).toBe(1);
    expect(clampSpan(0, 3)).toBe(1);
    expect(wovenHeight(0, 100)).toBe(100);
    expect(wovenHeight(1, 100)).toBe(70);
  });

  it.each(["standard", "quilted", "woven", "masonry"] as const)(
    "%s で画像とタイトルを並べる",
    (variant) => {
      render(
        <ImageList
          aria-label="写真"
          variant={variant}
          titleBar="bottom"
          items={[
            {
              src: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
              alt: "山",
              title: "朝の山",
              cols: 2,
            },
            {
              src: "data:image/gif;base64,R0lGODlhAQABAAAAACw=",
              alt: "海",
              title: "夕方の海",
            },
          ]}
        />,
      );
      const list = screen.getByRole("list", { name: "写真" });
      expect(within(list).getAllByRole("listitem")).toHaveLength(2);
      expect(screen.getByRole("img", { name: "山" })).toBeTruthy();
      expect(screen.getByText("夕方の海")).toBeTruthy();
    },
  );
});

describe("BackgroundImage", () => {
  it("cssUrl は引用符を逃がし、radiusValue は名前を px にする", () => {
    expect(cssUrl('a"b.png')).toBe('url("a\\"b.png")');
    expect(radiusValue("lg")).toBe(16);
    expect(radiusValue(3)).toBe(3);
  });

  it("暗幕は aria-hidden、読み込み失敗で fallback になる", () => {
    const instances: {
      onerror: (() => void) | null;
      onload: (() => void) | null;
      src: string;
    }[] = [];
    class FakeImage {
      onerror: (() => void) | null = null;
      onload: (() => void) | null = null;
      src = "";
      constructor() {
        instances.push(this);
      }
    }
    vi.stubGlobal("Image", FakeImage);
    const onError = vi.fn();
    const { container } = render(
      <BackgroundImage
        src="broken.png"
        overlay={{ opacity: 0.5 }}
        onLoadError={onError}
      >
        <h3>見出し</h3>
      </BackgroundImage>,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root!.getAttribute("data-status")).toBe("loading");
    expect(root.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.getByRole("heading", { name: "見出し" })).toBeTruthy();
    expect(instances[0].src).toBe("broken.png");
    act(() => instances[0].onerror?.());
    expect(root!.getAttribute("data-status")).toBe("error");
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe("EmojiPicker", () => {
  it("データは 150 個以上、検索はかな・カナ・英語で当たる", () => {
    expect(EMOJIS.length).toBeGreaterThanOrEqual(150);
    expect(new Set(EMOJIS.map((e) => e.emoji)).size).toBe(EMOJIS.length);
    expect(normalizeKana("ネコ")).toBe("ねこ");
    expect(normalizeKana("ＣＡＴ")).toBe("cat");
    const has = (q: string, e: string) =>
      searchEmojis(q).some((x) => x.emoji === e);
    expect(has("ねこ", "🐱")).toBe(true);
    expect(has("ネコ", "🐱")).toBe(true);
    expect(has("cat", "🐱")).toBe(true);
    expect(has("らーめん", "🍜")).toBe(true);
    expect(searchEmojis("medal")).toHaveLength(3);
    expect(searchEmojis("  ")).toEqual([]);
  });

  it("pushRecent / gridMove", () => {
    expect(pushRecent(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
    expect(pushRecent(["a", "b"], "c", 2)).toEqual(["c", "a"]);
    expect(gridMove(0, "ArrowDown", 8, 20)).toBe(8);
    expect(gridMove(15, "ArrowDown", 8, 20)).toBe(15);
    expect(gridMove(0, "ArrowLeft", 8, 20)).toBe(0);
    expect(gridMove(3, "End", 8, 20)).toBe(19);
    expect(gridMove(0, "x", 8, 0)).toBe(-1);
  });

  it("検索して選ぶと onEmojiSelect と最近使ったに入る", () => {
    const onSelect = vi.fn();
    render(<EmojiPicker onEmojiSelect={onSelect} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "絵文字を検索" }), {
      target: { value: "ラーメン" },
    });
    fireEvent.click(screen.getByRole("button", { name: "ラーメン" }));
    expect(onSelect).toHaveBeenCalledWith(
      "🍜",
      expect.objectContaining({ name: "ラーメン" }),
    );
    fireEvent.click(screen.getByRole("tab", { name: "最近使った" }));
    expect(
      screen
        .getByRole("tab", { name: "最近使った" })!
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      within(screen.getByRole("tabpanel")).getByRole("button", {
        name: "ラーメン",
      }),
    ).toBeTruthy();
  });

  it("矢印キーで格子を移動する", () => {
    render(<EmojiPicker onEmojiSelect={() => undefined} columns={8} />);
    const cells = within(screen.getByRole("tabpanel")).getAllByRole("button");
    expect(cells[0]!.getAttribute("tabindex")).toBe("0");
    act(() => cells[0].focus());
    fireEvent.keyDown(cells[0], { key: "ArrowRight" });
    expect(document.activeElement).toBe(cells[1]);
    fireEvent.keyDown(cells[1], { key: "ArrowDown" });
    expect(document.activeElement).toBe(cells[9]);
    expect(cells[9]!.getAttribute("tabindex")).toBe("0");
  });
});

describe("RichTextEditor", () => {
  it("sanitizeHtml は許可タグだけ残し、危険な属性・URL・中身を消す", () => {
    expect(
      sanitizeHtml('<p onclick="x()">a<script>alert(1)</script><b>b</b></p>'),
    ).toBe("<p>a<b>b</b></p>");
    expect(sanitizeHtml('<a href="javascript:alert(1)">x</a>')).toBe(
      "<a>x</a>",
    );
    expect(
      sanitizeHtml('<a href="https://example.com/?a=1&b=2" title="t">x</a>'),
    ).toBe(
      '<a href="https://example.com/?a=1&amp;b=2" rel="noopener noreferrer">x</a>',
    );
    expect(sanitizeHtml("<b>閉じ忘れ")).toBe("<b>閉じ忘れ</b>");
    expect(sanitizeHtml("a < b")).toBe("a &lt; b");
    expect(sanitizeHtml('<img src=x onerror="alert(1)">ok')).toBe("ok");
    expect(
      sanitizeHtml("<style>p{color:red}</style><div><span>t</span></div>"),
    ).toBe("<div>t</div>");
    expect(sanitizeHtml("<!-- c --><ul><li>1</li></ul>")).toBe(
      "<ul><li>1</li></ul>",
    );
    expect(sanitizeHtml("</p>x<br/>y")).toBe("x<br>y");
  });

  it("URL の判定・整形と空判定", () => {
    expect(isSafeUrl("JavaScript:alert(1)")).toBe(false);
    expect(isSafeUrl(" java\tscript:alert(1)")).toBe(false);
    expect(isSafeUrl("/docs")).toBe(true);
    expect(isSafeUrl("mailto:a@example.com")).toBe(true);
    expect(normalizeLinkUrl("example.com/a")).toBe("https://example.com/a");
    expect(normalizeLinkUrl("data:text/html,x")).toBeNull();
    expect(isEmptyHtml("<p><br></p>")).toBe(true);
    expect(isEmptyHtml("<p>&nbsp;</p>")).toBe(true);
    expect(isEmptyHtml("<p>a</p>")).toBe(false);
  });

  function selectAllIn(node: Node) {
    const r = document.createRange();
    r.selectNodeContents(node);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(r);
  }

  it("選択範囲を太字にして onChange で HTML を返し、ボタンが押下状態になる", () => {
    const onChange = vi.fn();
    render(<RichTextEditor defaultValue="<p>hello</p>" onChange={onChange} />);
    const box = screen.getByRole("textbox", { name: "本文" });
    expect(box!.getAttribute("contenteditable")).toBe("true");
    selectAllIn(box.querySelector("p")!.firstChild!);
    fireEvent.click(screen.getByRole("button", { name: "太字" }));
    expect(onChange).toHaveBeenLastCalledWith("<p><strong>hello</strong></p>");
    expect(
      screen
        .getByRole("button", { name: "太字" })!
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("見出しと箇条書きに変える", () => {
    const onChange = vi.fn();
    render(<RichTextEditor defaultValue="<p>title</p>" onChange={onChange} />);
    const box = screen.getByRole("textbox", { name: "本文" });
    selectAllIn(box.querySelector("p")!.firstChild!);
    fireEvent.click(screen.getByRole("button", { name: "見出し 2" }));
    expect(onChange).toHaveBeenLastCalledWith("<h2>title</h2>");
    fireEvent.click(screen.getByRole("button", { name: "箇条書き" }));
    expect(onChange).toHaveBeenLastCalledWith("<ul><li>title</li></ul>");
  });

  it("貼り付けはプレーンテキストになる", () => {
    const onChange = vi.fn();
    render(<RichTextEditor onChange={onChange} />);
    const box = screen.getByRole("textbox", { name: "本文" });
    fireEvent.paste(box, { clipboardData: { getData: () => "<b>x</b>" } });
    expect(onChange).toHaveBeenLastCalledWith("&lt;b&gt;x&lt;/b&gt;");
    expect(box.querySelector("b")).toBeNull();
  });

  it("ツールバーは矢印キーで移動し、危険なリンクは受け付けない", () => {
    render(<RichTextEditor defaultValue="<p>link</p>" />);
    const toolbar = screen.getByRole("toolbar", { name: "書式" });
    const [bold, italic] = within(toolbar).getAllByRole("button");
    expect(bold!.getAttribute("tabindex")).toBe("0");
    act(() => bold.focus());
    fireEvent.keyDown(bold, { key: "ArrowRight" });
    expect(document.activeElement).toBe(italic);
    fireEvent.click(screen.getByRole("button", { name: "リンク" }));
    const input = screen.getByRole("textbox", { name: "リンク先の URL" });
    fireEvent.change(input, { target: { value: "javascript:alert(1)" } });
    fireEvent.click(screen.getByRole("button", { name: "適用" }));
    expect(screen.getByRole("alert")!.textContent).toContain(
      "使えない URL です",
    );
    expect(input!.getAttribute("aria-invalid")).toBe("true");
  });
});

describe("Prose", () => {
  it("scopeClass / proseCss はスコープ付きのセレクタを作る", () => {
    expect(scopeClass(":r1:")).toBe("prose-r1");
    const css = proseCss("prose-x", "lg");
    expect(css).toContain(".prose-x h2{");
    expect(css).toContain(".prose-x blockquote{");
    expect(css).toContain("font-size:1.125rem");
    expect(css).not.toMatch(/(^|})h2\{/);
  });

  it("子要素と html の両方で描画し、style のスコープが自分のクラスと一致する", () => {
    const { container, rerender } = render(
      <Prose as="article">
        <h1>見出し</h1>
      </Prose>,
    );
    const article = container.querySelector("article")!;
    const scope = article.className.split(" ")[0];
    expect(scope).toMatch(/^prose-/);
    expect(container.querySelector("style")!.textContent).toContain(
      `.${scope} h1{`,
    );
    rerender(<Prose html="<p>本文です</p>" />);
    expect(screen.getByText("本文です").tagName).toBe("P");
  });
});
