// @vitest-environment jsdom
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { useState } from "react";
import jsQR from "jsqr";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Menubar, stepIndex } from "../../scripts/catalog/ui-library/Menubar";
import { NavigationMenu } from "../../scripts/catalog/ui-library/NavigationMenu";
import { Toolbar, ToolbarButton, ToolbarToggle } from "../../scripts/catalog/ui-library/Toolbar";
import { activeIndex } from "../../scripts/catalog/ui-library/TableOfContents";
import { arrowState } from "../../scripts/catalog/ui-library/SlideGroup";
import { SpeedDial } from "../../scripts/catalog/ui-library/SpeedDial";
import { SplitButton } from "../../scripts/catalog/ui-library/SplitButton";
import { nextMultiple, nextSingle, ToggleGroup } from "../../scripts/catalog/ui-library/ToggleGroup";
import { describedBy, Fieldset, FormField } from "../../scripts/catalog/ui-library/FormField";
import { InputGroup } from "../../scripts/catalog/ui-library/InputGroup";
import { Cascader, flattenPaths, resolvePath, type CascaderOption } from "../../scripts/catalog/ui-library/Cascader";
import { checkState, filterTree, leavesOf, summarizeSelection, toggleNode, TreeSelect, type TreeNode } from "../../scripts/catalog/ui-library/TreeSelect";
import { extractMentions, findTrigger, insertMention, Mentions } from "../../scripts/catalog/ui-library/Mentions";
import { inRange, MonthPicker, parseYm } from "../../scripts/catalog/ui-library/MonthPicker";
import { placeTooltip, Tooltip } from "../../scripts/catalog/ui-library/Tooltip";
import { Popconfirm } from "../../scripts/catalog/ui-library/Popconfirm";
import { BottomSheet, shouldDismiss } from "../../scripts/catalog/ui-library/BottomSheet";
import { LoadingOverlay } from "../../scripts/catalog/ui-library/LoadingOverlay";
import { panelPosition, Tour } from "../../scripts/catalog/ui-library/Tour";
import { Result } from "../../scripts/catalog/ui-library/Result";
import { ActionBar } from "../../scripts/catalog/ui-library/ActionBar";
import { DescriptionList, isEmptyValue } from "../../scripts/catalog/ui-library/DescriptionList";
import { List } from "../../scripts/catalog/ui-library/List";
import { columnsFor, layoutMasonry } from "../../scripts/catalog/ui-library/Masonry";
import { Image, nextSource } from "../../scripts/catalog/ui-library/Image";
import { parseRatio } from "../../scripts/catalog/ui-library/AspectRatio";
import { overflowEdges } from "../../scripts/catalog/ui-library/ScrollArea";
import { CodeBlock, parseLineRanges } from "../../scripts/catalog/ui-library/CodeBlock";
import { durationFor } from "../../scripts/catalog/ui-library/Marquee";
import { Watermark, watermarkSvg } from "../../scripts/catalog/ui-library/Watermark";
import { modulesToPath, QRCode } from "../../scripts/catalog/ui-library/QRCode";
import { encodeQr } from "../../scripts/catalog/ui-library/qrEncode";
import { BarChart, donutAngles, niceTicks } from "../../scripts/catalog/ui-library/Chart";
import { addDays, EventCalendar, eventsOn, monthGrid, type CalendarEvent } from "../../scripts/catalog/ui-library/EventCalendar";
import { gridColumns, Stack } from "../../scripts/catalog/ui-library/Stack";
import { isExternal, TextLink } from "../../scripts/catalog/ui-library/Typography";
import { readPreference, resolveScheme, setColorScheme, ThemeToggle, useColorScheme } from "../../scripts/catalog/ui-library/ThemeToggle";
import { pullDistance, PullToRefresh } from "../../scripts/catalog/ui-library/PullToRefresh";
import { shouldAffix } from "../../scripts/catalog/ui-library/Affix";
import { useIntersectionObserver } from "../../scripts/catalog/ui-library/useIntersectionObserver";
import { sizeFromEntry } from "../../scripts/catalog/ui-library/useElementSize";
import { throttle, useThrottle } from "../../scripts/catalog/ui-library/useThrottle";
import { shouldNotify, useDocumentVisibility } from "../../scripts/catalog/ui-library/useDocumentVisibility";
import { isFullscreenSupported, useFullscreen } from "../../scripts/catalog/ui-library/useFullscreen";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Menubar", () => {
  const items = [
    { type: "item" as const, label: "新規", onSelect: () => {} },
    { type: "separator" as const },
    { type: "item" as const, label: "印刷", disabled: true, onSelect: () => {} },
    { type: "item" as const, label: "閉じる", onSelect: () => {} },
  ];
  it("無効項目と区切り線を飛ばして循環する", () => {
    expect(stepIndex(items, 0, 1)).toBe(3);
    expect(stepIndex(items, 3, 1)).toBe(0);
    expect(stepIndex(items, 0, -1)).toBe(3);
    expect(stepIndex(items, -1, -1)).toBe(3);
  });
  it("↓ で開いて最初の項目、→ で隣のメニューへ、Esc でメニューバーへ戻る", async () => {
    const onNew = vi.fn();
    render(
      <Menubar
        menus={[
          { label: "ファイル", items: [{ type: "item", label: "新規", onSelect: onNew }] },
          { label: "編集", items: [{ type: "item", label: "元に戻す", onSelect: () => {} }] },
        ]}
      />
    );
    const file = screen.getByRole("menuitem", { name: "ファイル" });
    file.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "新規" }));
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("menu", { name: "編集" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "元に戻す" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "編集" }));
    await userEvent.keyboard("{ArrowLeft}{Enter}{Enter}");
    expect(onNew).toHaveBeenCalledTimes(1);
  });
  it("チェック項目は menuitemcheckbox と aria-checked", async () => {
    render(<Menubar menus={[{ label: "表示", items: [{ type: "item", label: "折り返し", checked: true, onSelect: () => {} }] }]} />);
    await userEvent.click(screen.getByRole("menuitem", { name: "表示" }));
    expect(screen.getByRole("menuitemcheckbox", { name: /折り返し/ }).getAttribute("aria-checked")).toBe("true");
  });
});

describe("NavigationMenu", () => {
  it("クリックで開閉、↓ でパネルの最初のリンク、Esc でボタンへ戻る。現在のページに aria-current", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<NavigationMenu currentPath="/b" sections={[{ label: "製品", items: [{ label: "A", href: "/a" }, { label: "B", href: "/b" }] }, { label: "料金", href: "/pricing" }]} />);
    const btn = screen.getByRole("button", { name: /製品/ });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    btn.focus();
    fireEvent.keyDown(btn, { key: "ArrowDown" });
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "A" }));
    expect(screen.getByRole("link", { name: "B" }).getAttribute("aria-current")).toBe("page");
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(btn);
  });
});

describe("Toolbar", () => {
  it("Tab で止まるのは 1 つだけ、矢印で無効を飛ばして移動し、押しボタンは aria-pressed", async () => {
    const Host = () => {
      const [b, setB] = useState(false);
      return (
        <Toolbar aria-label="書式">
          <ToolbarToggle pressed={b} onPressedChange={setB}>
            B
          </ToolbarToggle>
          <ToolbarButton disabled>画像</ToolbarButton>
          <ToolbarButton>リンク</ToolbarButton>
        </Toolbar>
      );
    };
    render(<Host />);
    const [bold, , link] = screen.getAllByRole("button");
    expect([bold.tabIndex, link.tabIndex]).toEqual([0, -1]);
    await userEvent.tab();
    expect(document.activeElement).toBe(bold);
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(link);
    expect([bold.tabIndex, link.tabIndex]).toEqual([-1, 0]);
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(bold);
    await userEvent.keyboard(" ");
    expect(bold.getAttribute("aria-pressed")).toBe("true");
  });
});

describe("TableOfContents / SlideGroup / ScrollArea / Affix（位置の判定）", () => {
  it("offset を通り過ぎた最後の見出し。末尾では最後", () => {
    expect(activeIndex([100, 500, 900], 80)).toBe(-1);
    expect(activeIndex([-300, 40, 600], 80)).toBe(1);
    expect(activeIndex([-300, -100, 600], 0, true)).toBe(2);
    expect(activeIndex([], 0)).toBe(-1);
  });
  it("左右の矢印", () => {
    expect(arrowState(0, 300, 300)).toEqual({ overflow: false, canPrev: false, canNext: false });
    expect(arrowState(0, 300, 800)).toEqual({ overflow: true, canPrev: false, canNext: true });
    expect(arrowState(500, 300, 800)).toEqual({ overflow: true, canPrev: true, canNext: false });
  });
  it("続きがある方向", () => {
    expect(overflowEdges({ scrollTop: 0, scrollLeft: 0, scrollHeight: 500, scrollWidth: 100, clientHeight: 200, clientWidth: 100 })).toEqual({ top: false, bottom: true, left: false, right: false });
    expect(overflowEdges({ scrollTop: 300, scrollLeft: 0, scrollHeight: 500, scrollWidth: 100, clientHeight: 200, clientWidth: 100 })).toEqual({ top: true, bottom: false, left: false, right: false });
  });
  it("Affix は上端・下端それぞれで判定", () => {
    expect(shouldAffix({ top: 20, bottom: 60 }, 800, 10)).toBe(false);
    expect(shouldAffix({ top: 5, bottom: 45 }, 800, 10)).toBe(true);
    expect(shouldAffix({ top: 780, bottom: 820 }, 800, 0, 0)).toBe(true);
    expect(shouldAffix({ top: 700, bottom: 740 }, 800, 0, 20)).toBe(false);
  });
});

describe("SpeedDial", () => {
  it("Enter で開いて最初のアクションへ、実行すると閉じてメインへ戻る。Esc でも閉じる", async () => {
    const onA = vi.fn();
    render(<SpeedDial openOnHover={false} label="新規" actions={[{ label: "見積", icon: "見", onSelect: onA }, { label: "請求", icon: "請", onSelect: () => {} }]} />);
    const main = screen.getByRole("button", { name: "新規" });
    main.focus();
    await userEvent.keyboard("{Enter}");
    expect(main.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "見積" }));
    await userEvent.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "請求" }));
    await userEvent.keyboard("{Escape}");
    expect(main.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(main);
    await userEvent.click(main);
    await userEvent.click(screen.getByRole("menuitem", { name: "見積" }));
    expect(onA).toHaveBeenCalledOnce();
    expect(main.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("SplitButton", () => {
  it("rememberLast でメニューから選んだ操作が主操作になる", async () => {
    const send = vi.fn();
    const draft = vi.fn();
    render(
      <SplitButton
        rememberLast
        actions={[
          { key: "send", label: "送信", onSelect: send },
          { key: "draft", label: "下書き保存", onSelect: draft },
        ]}
      />
    );
    await userEvent.click(screen.getByRole("button", { name: "送信" }));
    expect(send).toHaveBeenCalledOnce();
    const toggle = screen.getByRole("button", { name: "その他の操作" });
    await userEvent.click(toggle);
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: /送信/ }));
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(draft).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(toggle);
    await userEvent.click(screen.getByRole("button", { name: "下書き保存" }));
    expect(draft).toHaveBeenCalledTimes(2);
  });
});

describe("ToggleGroup", () => {
  it("単一は解除でき、required なら外せない。複数は表示順で返す", () => {
    expect(nextSingle("a", "a")).toBeNull();
    expect(nextSingle("a", "a", true)).toBe("a");
    expect(nextSingle("a", "b")).toBe("b");
    expect(nextMultiple(["c"], "a", ["a", "b", "c"])).toEqual(["a", "c"]);
    expect(nextMultiple(["a", "c"], "a", ["a", "b", "c"])).toEqual(["c"]);
  });
  it("矢印で無効を飛ばして移動し、Space で切り替える", async () => {
    const onChange = vi.fn();
    render(<ToggleGroup type="multiple" aria-label="曜日" value={["mon"]} onChange={onChange} options={[{ value: "mon", label: "月" }, { value: "tue", label: "火", disabled: true }, { value: "wed", label: "水" }]} />);
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe("月");
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement?.textContent).toBe("水");
    await userEvent.keyboard(" ");
    expect(onChange).toHaveBeenLastCalledWith(["mon", "wed"]);
  });
});

describe("FormField / Fieldset / InputGroup", () => {
  it("ラベル・説明・エラー・必須が入力欄に結び付く", () => {
    render(
      <FormField label="メール" required description="ログインに使います" error="形式が違います">
        {(p) => <input {...p} />}
      </FormField>
    );
    const input = screen.getByRole("textbox", { name: /メール/ });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-required")).toBe("true");
    const ids = input.getAttribute("aria-describedby")!.split(" ");
    expect(ids.map((id) => document.getElementById(id)?.textContent)).toEqual(["ログインに使います", "形式が違います"]);
    expect(describedBy(undefined, false, "x")).toBe("x");
    expect(describedBy()).toBeUndefined();
  });
  it("エラーがなければ aria-invalid も describedby も付けない", () => {
    render(<FormField label="名前">{(p) => <input {...p} />}</FormField>);
    const input = screen.getByRole("textbox", { name: "名前" });
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(input.hasAttribute("aria-describedby")).toBe(false);
  });
  it("Fieldset は legend とエラーを持つ", () => {
    render(
      <Fieldset legend="プラン" error="選んでください">
        <input type="radio" aria-label="A" />
      </Fieldset>
    );
    const group = screen.getByRole("group", { name: "プラン" });
    expect(group.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(group.getAttribute("aria-describedby")!)?.textContent).toBe("選んでください");
  });
  it("InputGroup は余白クリックで入力欄へフォーカスし、ref を渡せる", () => {
    let el: HTMLInputElement | null = null;
    const setEl = (e: HTMLInputElement | null) => {
      el = e;
    };
    const { container } = render(<InputGroup aria-label="単価" addonBefore="¥" ref={setEl} />);
    fireEvent.mouseDown(container.querySelector("span")!);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "単価" }));
    expect(el).toBe(screen.getByRole("textbox"));
  });
});

const areas: CascaderOption[] = [
  { value: "13", label: "東京都", children: [{ value: "13113", label: "渋谷区" }, { value: "13104", label: "新宿区" }] },
  { value: "27", label: "大阪府", children: [{ value: "27100", label: "大阪市", children: [{ value: "27127", label: "北区" }] }] },
  { value: "47", label: "沖縄県", disabled: true, children: [{ value: "47201", label: "那覇市" }] },
];

describe("Cascader", () => {
  it("経路の解決と、無効を除いた末端までの列挙", () => {
    expect(resolvePath(areas, ["27", "27100", "27127"]).map((o) => o.label)).toEqual(["大阪府", "大阪市", "北区"]);
    expect(resolvePath(areas, ["13", "x"]).map((o) => o.label)).toEqual(["東京都"]);
    expect(flattenPaths(areas).map((p) => p.map((o) => o.label).join("/"))).toEqual(["東京都/渋谷区", "東京都/新宿区", "大阪府/大阪市/北区"]);
  });
  it("キーボードで列をたどって末端を確定し、検索でも選べる", async () => {
    const onChange = vi.fn();
    render(<Cascader label="勤務地" options={areas} value={[]} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: /勤務地/ }));
    await userEvent.keyboard("{ArrowDown}{ArrowRight}{ArrowRight}{Enter}");
    expect(onChange).toHaveBeenLastCalledWith(["27", "27100", "27127"], ["大阪府", "大阪市", "北区"]);
    await userEvent.click(screen.getByRole("button", { name: /勤務地/ }));
    await userEvent.type(screen.getByLabelText("候補を検索"), "新宿");
    await userEvent.click(screen.getByRole("button", { name: "東京都 / 新宿区" }));
    expect(onChange).toHaveBeenLastCalledWith(["13", "13104"], ["東京都", "新宿区"]);
  });
});

const depts: TreeNode[] = [
  { value: "s", label: "営業", children: [{ value: "s1", label: "東" }, { value: "s2", label: "西" }] },
  { value: "d", label: "開発", children: [{ value: "d1", label: "Web" }, { value: "d2", label: "QA", disabled: true }] },
];

describe("TreeSelect", () => {
  it("親子連動のチェック・一部選択・要約・検索", () => {
    expect(leavesOf(depts[1])).toEqual(["d1"]);
    expect(checkState(depts[0], new Set(["s1"]))).toBe("mixed");
    expect(checkState(depts[1], new Set(["d1"]))).toBe("checked");
    expect(toggleNode(depts[0], ["s1"]).sort()).toEqual(["s1", "s2"]);
    expect(toggleNode(depts[0], ["s1", "s2", "d1"])).toEqual(["d1"]);
    expect(summarizeSelection(depts, new Set(["s1", "s2", "d1"]))).toEqual(["営業", "開発"]);
    expect(summarizeSelection(depts, new Set(["s1"]))).toEqual(["東"]);
    expect(filterTree(depts, "web")).toEqual([{ ...depts[1], children: [depts[1].children![0]] }]);
  });
  it("Space でチェック、→ / ← で開閉、要約チップを出す", async () => {
    const Host = () => {
      const [v, setV] = useState<string[]>([]);
      return <TreeSelect label="部署" nodes={depts} value={v} onChange={setV} defaultExpandDepth={0} />;
    };
    render(<Host />);
    await userEvent.click(screen.getByRole("button", { name: /部署/ }));
    const first = screen.getByRole("treeitem", { name: /営業/ });
    first.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(first.getAttribute("aria-expanded")).toBe("true");
    await userEvent.keyboard("{ArrowDown} ");
    expect(screen.getByRole("treeitem", { name: /営業/ }).getAttribute("aria-checked")).toBe("mixed");
    await userEvent.keyboard("{ArrowDown} ");
    expect(screen.getByRole("treeitem", { name: /営業/ }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("button", { name: "部署" }).textContent).toContain("営業");
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("treeitem", { name: /営業/ }).getAttribute("aria-expanded")).toBe("false");
  });
});

describe("Mentions", () => {
  it("トリガーの検出（空白の直後だけ）と差し込み・抽出", () => {
    expect(findTrigger("こんにちは @sa", 13, ["@"])).toEqual({ trigger: "@", start: 6, query: "sa" });
    expect(findTrigger("mail@ex", 7, ["@"])).toBeNull();
    expect(findTrigger("@a b", 4, ["@"])).toBeNull();
    expect(insertMention("hi @sa there", 3, 6, "@佐藤")).toEqual({ text: "hi @佐藤 there", caret: 7 });
    expect(insertMention("@sa", 0, 3, "@佐藤")).toEqual({ text: "@佐藤 ", caret: 4 });
    expect(extractMentions("@佐藤 さんと @佐藤花子 さん、x@鈴木", [{ value: "佐藤" }, { value: "佐藤花子" }, { value: "鈴木" }])).toEqual(["佐藤", "佐藤花子"]);
  });
  it("候補を ↓ と Enter で確定する。IME 変換中の Enter では確定しない", async () => {
    const Host = () => {
      const [v, setV] = useState("");
      return <Mentions aria-label="コメント" value={v} onChange={setV} sources={{ "@": [{ value: "佐藤" }, { value: "鈴木" }] }} />;
    };
    render(<Host />);
    const box = screen.getByRole("combobox", { name: "コメント" }) as HTMLTextAreaElement;
    await userEvent.type(box, "@");
    expect(screen.getAllByRole("option")).toHaveLength(2);
    fireEvent.keyDown(box, { key: "Enter", isComposing: true });
    expect(box.value).toBe("@");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(box.value).toBe("@鈴木 ");
    expect(box.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("MonthPicker", () => {
  it("YYYY-MM の解釈と範囲", () => {
    expect(parseYm("2026-03")).toEqual({ y: 2026, m: 3 });
    expect(parseYm("2026-13")).toBeNull();
    expect(parseYm("2026")).toEqual({ y: 2026, m: 1 });
    expect(inRange("2024-03", "2024-04")).toBe(false);
    expect(inRange("2024-04", "2024-04", "2025-03")).toBe(true);
    expect(inRange("2025", "2024-04", "2025-03")).toBe(true);
  });
  it("矢印で月を動かし、年をまたぐと表示年も変わる。Enter で確定", async () => {
    const onChange = vi.fn();
    render(<MonthPicker label="請求月" value="2026-12" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: /請求月/ }));
    expect(document.activeElement?.textContent).toBe("12月");
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("grid").getAttribute("aria-label")).toBe("2027年");
    expect(document.activeElement?.textContent).toBe("1月");
    await userEvent.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("2027-01");
  });
  it("範囲外の年へは進めない", async () => {
    render(<MonthPicker label="月" value="2026-05" onChange={() => {}} max="2026-08" />);
    await userEvent.click(screen.getByRole("button", { name: /月/ }));
    expect((screen.getByRole("button", { name: "次の年" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("gridcell", { name: "9月" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("Tooltip", () => {
  it("上に入らなければ下へフリップし、横は画面内に収める", () => {
    expect(placeTooltip({ top: 4, left: 0, width: 40, height: 20 }, { width: 100, height: 30 }, "top", { width: 300, height: 500 })).toMatchObject({ side: "bottom", left: 4, top: 32 });
    expect(placeTooltip({ top: 200, left: 100, width: 40, height: 20 }, { width: 60, height: 30 }, "top", { width: 300, height: 500 })).toMatchObject({ side: "top", top: 162, left: 90 });
  });
  it("フォーカスで表示して aria-describedby を付け、Esc で消える。子の onFocus も呼ぶ", async () => {
    const onFocus = vi.fn();
    render(
      <Tooltip content="保存します">
        <button onFocus={onFocus}>保存</button>
      </Tooltip>
    );
    const btn = screen.getByRole("button", { name: "保存" });
    await act(async () => {
      btn.focus();
      await new Promise((r) => setTimeout(r, 5));
    });
    const tip = screen.getByRole("tooltip");
    expect(btn.getAttribute("aria-describedby")).toBe(tip.id);
    expect(onFocus).toHaveBeenCalledOnce();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("Popconfirm", () => {
  it("開くとキャンセルにフォーカス。失敗したら閉じずにエラーを表示し、成功したら閉じてトリガーへ戻る", async () => {
    let fail = true;
    const onConfirm = vi.fn(async () => {
      if (fail) throw new Error("権限がありません");
    });
    render(
      <Popconfirm title="削除しますか？" onConfirm={onConfirm} confirmText="削除">
        {({ ref, ...p }) => (
          <button ref={ref} {...p}>
            行を削除
          </button>
        )}
      </Popconfirm>
    );
    const trigger = screen.getByRole("button", { name: "行を削除" });
    await userEvent.click(trigger);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "キャンセル" }));
    await userEvent.click(screen.getByRole("button", { name: "削除" }));
    expect(await screen.findByText("権限がありません")).toBeTruthy();
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "削除" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });
});

describe("BottomSheet", () => {
  it("閉じる判定（30% 以上か素早いフリック）", () => {
    expect(shouldDismiss(100, 300, 0)).toBe(true);
    expect(shouldDismiss(50, 300, 0.1)).toBe(false);
    expect(shouldDismiss(30, 300, 0.8)).toBe(true);
  });
  it("開くと中へフォーカス・背面スクロール停止、Esc で閉じてフォーカスを戻す", async () => {
    const Host = () => {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>開く</button>
          <BottomSheet open={open} onClose={() => setOpen(false)} title="受け取り方法">
            <button>店舗</button>
          </BottomSheet>
        </>
      );
    };
    render(<Host />);
    const opener = screen.getByRole("button", { name: "開く" });
    await userEvent.click(opener);
    expect(screen.getByRole("dialog", { name: "受け取り方法" })).toBeTruthy();
    expect(document.body.style.overflow).toBe("hidden");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "閉じる" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
    expect(document.activeElement).toBe(opener);
  });
});

describe("LoadingOverlay", () => {
  it("delay 経過後に表示し、最低表示時間は消さない。中身は inert", async () => {
    vi.useFakeTimers();
    const { rerender, container } = render(
      <LoadingOverlay visible delay={200} minDuration={400}>
        <button>中身</button>
      </LoadingOverlay>
    );
    expect(screen.queryByRole("status")).toBeNull();
    expect(container.querySelector("[inert]")).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(screen.getByRole("status").textContent).toContain("読み込み中");
    rerender(
      <LoadingOverlay visible={false} delay={200} minDuration={400}>
        <button>中身</button>
      </LoadingOverlay>
    );
    expect(container.querySelector("[inert]")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(screen.getByRole("status")).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(screen.queryByRole("status")).toBeNull();
  });
  it("delay より早く終われば一度も表示しない", async () => {
    vi.useFakeTimers();
    const { rerender } = render(<LoadingOverlay visible delay={200} />);
    await act(() => vi.advanceTimersByTimeAsync(100));
    rerender(<LoadingOverlay visible={false} delay={200} />);
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("Tour", () => {
  it("説明パネルの位置（下に入らなければ上・対象なしは中央）", () => {
    expect(panelPosition(null, { width: 200, height: 100 }, { width: 1000, height: 800 })).toEqual({ top: 350, left: 400 });
    expect(panelPosition({ top: 700, left: 10, width: 50, height: 40 }, { width: 200, height: 100 }, { width: 1000, height: 800 })).toEqual({ top: 588, left: 8 });
  });
  it("次へ・戻る・→ キーで進み、最後で完了。見つからない対象でも止まらない", async () => {
    const onClose = vi.fn();
    render(
      <>
        <button id="t1">A</button>
        <Tour open onClose={onClose} steps={[{ target: "#t1", title: "一つ目", content: "説明1" }, { target: "#missing", title: "二つ目", content: "説明2" }]} />
      </>
    );
    expect(screen.getByRole("dialog", { name: "一つ目" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "次へ" }));
    expect(screen.getByRole("dialog", { name: "二つ目" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "戻る" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowRight" });
    await userEvent.click(screen.getByRole("button", { name: "完了" }));
    expect(onClose).toHaveBeenCalledWith(true);
  });
});

describe("Result / ActionBar / DescriptionList / List", () => {
  it("Result は定番文言と見出し階層・autoFocus", () => {
    render(<Result status="404" headingLevel={1} autoFocus />);
    const h = screen.getByRole("heading", { level: 1, name: "ページが見つかりません" });
    expect(document.activeElement).toBe(h);
  });
  it("ActionBar は件数を読み上げ、Esc で解除（入力中は奪わない）", () => {
    const onClear = vi.fn();
    const { rerender } = render(
      <>
        <input aria-label="検索" />
        <ActionBar count={0} onClear={onClear}>
          <button>削除</button>
        </ActionBar>
      </>
    );
    expect(screen.queryByRole("toolbar")).toBeNull();
    rerender(
      <>
        <input aria-label="検索" />
        <ActionBar count={3} onClear={onClear}>
          <button>削除</button>
        </ActionBar>
      </>
    );
    expect(screen.getByRole("toolbar").textContent).toContain("3 件選択中");
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });
    expect(onClear).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClear).toHaveBeenCalledOnce();
  });
  it("DescriptionList は空値を「—」で表示", () => {
    render(<DescriptionList items={[{ label: "備考", value: null }, { label: "会社", value: "A 社" }]} />);
    expect(screen.getByText("備考").nextElementSibling?.textContent).toBe("—");
    expect(isEmptyValue(0)).toBe(false);
    expect(isEmptyValue("")).toBe(true);
  });
  it("List はリンク・ボタン・右端の操作を分けて描画し、空なら empty", async () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <List
        sections={[
          {
            subheader: "メンバー",
            items: [
              { id: "1", primary: "佐藤", onClick, action: <button>メニュー</button> },
              { id: "2", primary: "ヘルプ", href: "/help", selected: true },
            ],
          },
        ]}
      />
    );
    await userEvent.click(screen.getByRole("button", { name: "佐藤" }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "メニュー" }).closest("button")?.textContent).toBe("メニュー");
    expect(screen.getByRole("link", { name: "ヘルプ" }).getAttribute("aria-current")).toBe("page");
    rerender(<List sections={[{ items: [] }]} empty="まだいません" />);
    expect(screen.getByText("まだいません")).toBeTruthy();
  });
});

describe("Masonry / AspectRatio / Image / CodeBlock / Marquee / Watermark（計算）", () => {
  it("いちばん低い列へ積む", () => {
    expect(layoutMasonry([100, 50, 30, 40], 2, 10)).toEqual({
      positions: [
        { col: 0, top: 0 },
        { col: 1, top: 0 },
        { col: 1, top: 60 },
        { col: 1, top: 100 },
      ],
      height: 140,
    });
    expect(columnsFor(700, 220, 16)).toBe(3);
    expect(columnsFor(100, 220, 16)).toBe(1);
  });
  it("縦横比の解釈", () => {
    expect(parseRatio("16:9")).toBeCloseTo(16 / 9);
    expect(parseRatio("4/3")).toBeCloseTo(4 / 3);
    expect(parseRatio("abc")).toBe(1);
    expect(parseRatio(0)).toBe(1);
  });
  it("Image は代替画像 → 代替表示の順に切り替わる", () => {
    expect(nextSource("a.png", "a.png", "b.png")).toBe("b.png");
    expect(nextSource("b.png", "a.png", "b.png")).toBeNull();
    const { container } = render(<Image src="a.png" fallbackSrc="b.png" alt="商品" />);
    fireEvent.error(screen.getByRole("img", { name: "商品" }));
    expect(container.querySelector("img")?.getAttribute("src")).toBe("b.png");
    fireEvent.error(screen.getByRole("img", { name: "商品" }));
    expect(screen.getByRole("img", { name: "商品" }).tagName).toBe("SPAN");
    expect(container.querySelector("[data-status]")?.getAttribute("data-status")).toBe("error");
  });
  it("Image は読み込み完了で表示状態になる", () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(false);
    const { container } = render(<Image src="a.png" alt="商品" />);
    fireEvent.load(screen.getByRole("img", { name: "商品" }));
    expect(container.querySelector("[data-status]")?.getAttribute("data-status")).toBe("loaded");
  });
  it("行の範囲指定", () => {
    expect([...parseLineRanges("1,3-5, 9")]).toEqual([1, 3, 4, 5, 9]);
    expect([...parseLineRanges([2])]).toEqual([2]);
    expect([...parseLineRanges("x, 2-1")]).toEqual([1, 2]);
  });
  it("CodeBlock は長いコードを折りたたみ、行番号を本文に含めない", async () => {
    const code = Array.from({ length: 40 }, (_, i) => `line${i + 1}`).join("\n");
    render(<CodeBlock code={code} maxLines={10} />);
    const pre = screen.getByRole("button", { name: /すべて表示（40 行）/ });
    expect(screen.queryByText("line11")).toBeNull();
    await userEvent.click(pre);
    expect(screen.getByText("line40")).toBeTruthy();
    expect(document.querySelector("code")!.textContent!.startsWith("line1\n")).toBe(true);
  });
  it("Marquee の周期は長さ / 速度", () => {
    expect(durationFor(400, 40)).toBe(10);
    expect(durationFor(0, 40)).toBe(0);
  });
  it("Watermark は SVG をエスケープし、背景に敷く", () => {
    const { url } = watermarkSvg(["<社外秘>"]);
    expect(decodeURIComponent(url)).toContain("&lt;社外秘&gt;");
    const { container } = render(
      <Watermark content="社外秘">
        <p>本文</p>
      </Watermark>
    );
    const layer = container.querySelector("[data-watermark]") as HTMLElement;
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    expect(layer.style.backgroundImage).toContain("data:image/svg+xml");
  });
});

describe("QRCode", () => {
  it("同梱の qrEncode.ts は biz-library の qrCode.ts と同じ内容（大文字小文字だけ違う名前を同じフォルダに置かない）", () => {
    const root = join(__dirname, "../../scripts/catalog");
    expect(readFileSync(join(root, "ui-library/qrEncode.ts"), "utf8")).toBe(readFileSync(join(root, "biz-library/qrCode.ts"), "utf8"));
  });
  it("描いた path をラスタ化すると jsQR で読み取れる", () => {
    const value = "https://example.com/予約?id=42";
    const qr = encodeQr(value);
    const path = modulesToPath(qr.modules, 4);
    // path の矩形を塗って画像にする（1 マス = 4px）
    const total = qr.size + 8;
    const scale = 4;
    const px = total * scale;
    const data = new Uint8ClampedArray(px * px * 4).fill(255);
    for (const m of path.matchAll(/M(\d+) (\d+)h(\d+)/g)) {
      const [x, y, w] = [Number(m[1]), Number(m[2]), Number(m[3])];
      for (let yy = y * scale; yy < (y + 1) * scale; yy++)
        for (let xx = x * scale; xx < (x + w) * scale; xx++) data.fill(0, (yy * px + xx) * 4, (yy * px + xx) * 4 + 3);
    }
    expect(jsQR(data, px, px)?.data).toBe(value);
  });
  it("入りきらない文字列は例外にせず枠内に理由を出す", () => {
    render(<QRCode value={"あ".repeat(3000)} />);
    expect(screen.getByRole("img").textContent).toContain("データが大きすぎます");
  });
  it("期限切れの覆いと再読み込み", async () => {
    const onRefresh = vi.fn();
    render(<QRCode value="x" status="expired" onRefresh={onRefresh} />);
    await userEvent.click(screen.getByRole("button", { name: "再読み込み" }));
    expect(onRefresh).toHaveBeenCalledOnce();
  });
});

describe("Chart", () => {
  it("切りのよい目盛り", () => {
    expect(niceTicks(0, 87)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(niceTicks(-30, 45)).toEqual([-40, -20, 0, 20, 40, 60]);
    expect(niceTicks(0, 0)).toEqual([0, 1]);
    expect(niceTicks(5, 5)).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it("ドーナツの角度（負の値は 0 扱い）", () => {
    const a = donutAngles([1, 3, -2]);
    expect(a.map((x) => x.ratio)).toEqual([0.25, 0.75, 0]);
    expect(a[1].end).toBeCloseTo(Math.PI * 2);
  });
  it("←→ で値のツールチップ、凡例で系列を隠す。読み上げ用の表を持つ", async () => {
    render(<BarChart title="売上" labels={["4月", "5月"]} series={[{ name: "店舗", values: [10, 20] }, { name: "EC", values: [5, null] }]} />);
    const svg = screen.getByRole("img");
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    const tip = screen.getByRole("status");
    expect(tip.textContent).toContain("5月");
    expect(tip.textContent).toContain("—");
    await userEvent.click(screen.getByRole("button", { name: "EC" }));
    expect(screen.getByRole("button", { name: "EC" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("status").textContent).not.toContain("EC");
    expect(screen.getByRole("table", { name: "売上" }).querySelectorAll("tbody tr")).toHaveLength(2);
  });
});

describe("EventCalendar", () => {
  const events: CalendarEvent[] = [
    { id: "a", title: "展示会", start: "2026-11-10", end: "2026-11-12" },
    { id: "b", title: "会議", start: "2026-11-11", time: "10:00" },
    { id: "c", title: "面接", start: "2026-11-11", time: "09:00" },
    { id: "d", title: "勉強会", start: "2026-11-11", time: "18:00" },
  ];
  it("6 週のマス目（週の始まりを選べる）と、日をまたぐ予定", () => {
    const sun = monthGrid(2026, 11, 0);
    expect([sun[0], sun[41]]).toEqual(["2026-11-01", "2026-12-12"]);
    expect(monthGrid(2026, 11, 1)[0]).toBe("2026-10-26");
    expect(eventsOn("2026-11-11", events).map((e) => e.id)).toEqual(["a", "c", "b", "d"]);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("入りきらない予定は「+n 件」、矢印で月をまたいで移動", async () => {
    const onDate = vi.fn();
    render(<EventCalendar events={events} today="2026-11-30" month={undefined} maxPerDay={3} onDateClick={onDate} />);
    expect(screen.getByRole("button", { name: "+2 件" })).toBeTruthy();
    const cell = screen.getByRole("gridcell", { name: /11月30日/ });
    cell.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("heading").textContent).toBe("2026年12月");
    expect(document.activeElement?.getAttribute("data-date")).toBe("2026-12-01");
    await userEvent.keyboard("{Enter}");
    expect(onDate).toHaveBeenCalledWith("2026-12-01");
  });
});

describe("Stack / Typography", () => {
  it("SimpleGrid の列指定", () => {
    expect(gridColumns(3)).toBe("repeat(3, minmax(0, 1fr))");
    expect(gridColumns(undefined, "12rem")).toBe("repeat(auto-fill, minmax(min(12rem, 100%), 1fr))");
  });
  it("ul の Stack の区切りは li", () => {
    const { container } = render(
      <Stack as="ul" divider>
        <li>a</li>
        <li>b</li>
      </Stack>
    );
    expect([...container.querySelector("ul")!.children].map((c) => c.tagName)).toEqual(["LI", "LI", "LI"]);
  });
  it("外部リンクの判定と表示", () => {
    expect(isExternal("https://other.example/x", "https://app.example")).toBe(true);
    expect(isExternal("https://app.example/x", "https://app.example")).toBe(false);
    expect(isExternal("/docs", "https://app.example")).toBe(false);
    expect(isExternal("mailto:a@b.c", "https://app.example")).toBe(false);
    render(<TextLink href="https://example.org/help">ヘルプ</TextLink>);
    const a = screen.getByRole("link", { name: /ヘルプ/ });
    expect([a.getAttribute("target"), a.getAttribute("rel")]).toEqual(["_blank", "noopener noreferrer"]);
  });
});

describe("ThemeToggle", () => {
  it("保存値の読み取り（壊れた値・例外は system）と解決", () => {
    expect(readPreference({ getItem: () => "dark" })).toBe("dark");
    expect(readPreference({ getItem: () => "blue" })).toBe("system");
    expect(
      readPreference({
        getItem: () => {
          throw new Error("blocked");
        },
      })
    ).toBe("system");
    expect(resolveScheme("system", true)).toBe("dark");
    expect(resolveScheme("light", true)).toBe("light");
  });
  it("選ぶと html に dark を付けて保存し、同じ画面の別のトグルも同期する", async () => {
    localStorage.clear();
    act(() => setColorScheme("system"));
    render(
      <>
        <ThemeToggle />
        <ThemeToggle showLabels />
      </>
    );
    const [first] = screen.getAllByRole("radio", { name: "ダーク" });
    await userEvent.click(first);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("color-scheme")).toBe("dark");
    expect(screen.getAllByRole("radio", { name: "ダーク" }).map((r) => r.getAttribute("aria-checked"))).toEqual(["true", "true"]);
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    const { result } = renderHook(() => useColorScheme());
    expect(result.current.preference).toBe("light");
  });
});

describe("PullToRefresh", () => {
  it("抵抗付きの距離", () => {
    expect(pullDistance(-10, 120)).toBe(0);
    expect(pullDistance(100, 120)).toBe(50);
    expect(pullDistance(1000, 120)).toBe(120);
  });
  it("しきい値を超えて離すと 1 回だけ更新し、横スワイプでは反応しない", async () => {
    let resolve = () => {};
    const onRefresh = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    const { container } = render(
      <PullToRefresh onRefresh={onRefresh} threshold={40}>
        <p>一覧</p>
      </PullToRefresh>
    );
    const root = container.firstElementChild!;
    fireEvent.touchStart(root, { touches: [{ clientX: 0, clientY: 0 }] });
    fireEvent.touchMove(root, { touches: [{ clientX: 100, clientY: 10 }] });
    fireEvent.touchEnd(root);
    expect(onRefresh).not.toHaveBeenCalled();
    fireEvent.touchStart(root, { touches: [{ clientX: 0, clientY: 0 }] });
    fireEvent.touchMove(root, { touches: [{ clientX: 0, clientY: 120 }] });
    expect(screen.getByText("離して更新")).toBeTruthy();
    fireEvent.touchEnd(root);
    expect(onRefresh).toHaveBeenCalledOnce();
    expect(screen.getByText("更新中…")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "再読み込み" }));
    expect(onRefresh).toHaveBeenCalledOnce();
    await act(async () => resolve());
    expect(screen.queryByText("更新中…")).toBeNull();
  });
});

describe("フック", () => {
  it("throttle は先頭と末尾を実行し、間の呼び出しはまとめる。cancel で捨てる", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const t = throttle(fn, 100);
    t(1);
    t(2);
    t(3);
    expect(fn.mock.calls).toEqual([[1]]);
    vi.advanceTimersByTime(100);
    expect(fn.mock.calls).toEqual([[1], [3]]);
    t(4);
    t.cancel();
    vi.advanceTimersByTime(200);
    expect(fn.mock.calls).toEqual([[1], [3]]);
    t(5);
    t(6);
    t.flush();
    expect(fn.mock.calls.at(-1)).toEqual([6]);
  });
  it("useThrottle は間隔ごとに最新値へ追従する", async () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ v }) => useThrottle(v, 100), { initialProps: { v: "a" } });
    rerender({ v: "b" });
    expect(result.current).toBe("b");
    rerender({ v: "c" });
    rerender({ v: "d" });
    expect(result.current).toBe("b");
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(result.current).toBe("d");
  });
  it("useIntersectionObserver は observer の通知を返し、once で監視をやめる", () => {
    const instances: { cb: IntersectionObserverCallback; disconnect: ReturnType<typeof vi.fn> }[] = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        disconnect = vi.fn();
        constructor(cb: IntersectionObserverCallback) {
          instances.push({ cb, disconnect: this.disconnect });
        }
        observe() {}
        unobserve() {}
        takeRecords() {
          return [];
        }
      }
    );
    const Host = () => {
      const { ref, isIntersecting } = useIntersectionObserver<HTMLDivElement>({ once: true });
      return <div ref={ref}>{isIntersecting ? "見えた" : "まだ"}</div>;
    };
    render(<Host />);
    expect(screen.getByText("まだ")).toBeTruthy();
    act(() => instances[0].cb([{ isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(screen.getByText("見えた")).toBeTruthy();
    expect(instances[0].disconnect).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  it("useElementSize は borderBoxSize を優先し、古い形式は contentRect", () => {
    expect(sizeFromEntry({ contentRect: { width: 10.4, height: 5 } as DOMRectReadOnly, borderBoxSize: [{ inlineSize: 12.6, blockSize: 7 }] as unknown as ResizeObserverSize[] }, "border-box")).toEqual({ width: 13, height: 7 });
    expect(sizeFromEntry({ contentRect: { width: 10.4, height: 5 } as DOMRectReadOnly }, "content-box")).toEqual({ width: 10, height: 5 });
  });
  it("useDocumentVisibility は minHiddenMs 以上裏にいたときだけ onVisible", () => {
    expect(shouldNotify(null, 1000, 0)).toBe(false);
    expect(shouldNotify(0, 2000, 3000)).toBe(false);
    expect(shouldNotify(0, 3000, 3000)).toBe(true);
    let state: DocumentVisibilityState = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => state);
    vi.useFakeTimers();
    const onVisible = vi.fn();
    const { result } = renderHook(() => useDocumentVisibility({ onVisible, minHiddenMs: 1000 }));
    act(() => {
      state = "hidden";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current.visible).toBe(false);
    vi.advanceTimersByTime(1500);
    act(() => {
      state = "visible";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(onVisible).toHaveBeenCalledOnce();
    expect(onVisible.mock.calls[0][0]).toBeGreaterThanOrEqual(1500);
  });
  it("useFullscreen は対応判定・失敗時の error・状態の追従", async () => {
    expect(isFullscreenSupported({})).toBe(false);
    expect(isFullscreenSupported({ webkitRequestFullscreen: () => {} })).toBe(true);
    let current: Element | null = null;
    // jsdom には fullscreenElement が無いので定義する
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => current });
    const Host = ({ fail }: { fail: boolean }) => {
      const { ref, fullscreen, enter, error } = useFullscreen<HTMLDivElement>();
      return (
        <div
          ref={(el) => {
            ref(el);
            if (el)
              el.requestFullscreen = async () => {
                if (fail) throw new Error("拒否されました");
                current = el;
                document.dispatchEvent(new Event("fullscreenchange"));
              };
          }}
        >
          <button onClick={enter}>全画面</button>
          <span>{fullscreen ? "全画面中" : "通常"}</span>
          <span>{error?.message}</span>
        </div>
      );
    };
    const { rerender } = render(<Host fail />);
    await userEvent.click(screen.getByRole("button"));
    expect(screen.getByText("拒否されました")).toBeTruthy();
    rerender(<Host fail={false} />);
    await userEvent.click(screen.getByRole("button"));
    expect(screen.getByText("全画面中")).toBeTruthy();
    delete (document as { fullscreenElement?: unknown }).fullscreenElement;
  });
});
