// @vitest-environment jsdom
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Breadcrumb } from "../../scripts/catalog/ui-library/Breadcrumb";
import { Stepper } from "../../scripts/catalog/ui-library/Stepper";
import { Accordion } from "../../scripts/catalog/ui-library/Accordion";
import { Avatar, AvatarGroup } from "../../scripts/catalog/ui-library/Avatar";
import { Timeline } from "../../scripts/catalog/ui-library/Timeline";
import { StatCard } from "../../scripts/catalog/ui-library/StatCard";
import { Chip } from "../../scripts/catalog/ui-library/Chip";
import { Divider } from "../../scripts/catalog/ui-library/Divider";
import { Kbd } from "../../scripts/catalog/ui-library/Kbd";
import { CopyButton } from "../../scripts/catalog/ui-library/CopyButton";
import { Calendar } from "../../scripts/catalog/ui-library/Calendar";
import { DatePicker, formatDate, parseDate } from "../../scripts/catalog/ui-library/DatePicker";
import { Carousel } from "../../scripts/catalog/ui-library/Carousel";
import { TreeView, TreeNode } from "../../scripts/catalog/ui-library/TreeView";
import { Fab } from "../../scripts/catalog/ui-library/Fab";
import { BottomNavigation } from "../../scripts/catalog/ui-library/BottomNavigation";
import { Sidebar } from "../../scripts/catalog/ui-library/Sidebar";
import { AppBar } from "../../scripts/catalog/ui-library/AppBar";
import { SplitPane } from "../../scripts/catalog/ui-library/SplitPane";
import { SortableList } from "../../scripts/catalog/ui-library/SortableList";
import { VirtualList } from "../../scripts/catalog/ui-library/VirtualList";
import { ErrorBoundary } from "../../scripts/catalog/ui-library/ErrorBoundary";
import { Banner } from "../../scripts/catalog/ui-library/Banner";
import { LoginForm } from "../../scripts/catalog/ui-library/LoginForm";
import { PricingCard } from "../../scripts/catalog/ui-library/PricingCard";
import { SearchHighlight } from "../../scripts/catalog/ui-library/SearchHighlight";
import { CountUp } from "../../scripts/catalog/ui-library/CountUp";
import { Spinner } from "../../scripts/catalog/ui-library/Spinner";
import { CircularProgress, ProgressBar } from "../../scripts/catalog/ui-library/ProgressBar";
import { matchesHotkey, useHotkeys } from "../../scripts/catalog/ui-library/useHotkeys";
import { breakpointOf, useWindowSize } from "../../scripts/catalog/ui-library/useWindowSize";
import { usePrevious } from "../../scripts/catalog/ui-library/usePrevious";
import { useToggle } from "../../scripts/catalog/ui-library/useToggle";
import { useAsync } from "../../scripts/catalog/ui-library/useAsync";

afterEach(() => vi.restoreAllMocks());

describe("Breadcrumb", () => {
  const items = ["a", "b", "c", "d", "e", "f"].map((l) => ({ label: l, href: "#" }));
  it("長い階層は省略し、… で展開できる", async () => {
    render(<Breadcrumb items={items} maxItems={4} />);
    expect(screen.queryByText("b")).toBeNull();
    await userEvent.click(screen.getByLabelText("省略された階層を表示"));
    expect(screen.getByText("b")).toBeTruthy();
  });
  it("maxItems が小さすぎても全件を表示して壊れない（先頭＋省略＋末尾の最小構成になる）", () => {
    render(<Breadcrumb items={items} maxItems={2} />);
    expect(screen.queryByText("b")).toBeNull();
    expect(screen.getByText("f").getAttribute("aria-current")).toBe("page");
  });
  it("現在地は aria-current", () => {
    render(<Breadcrumb items={[{ label: "home", href: "#" }, { label: "now" }]} />);
    expect(screen.getByText("now").getAttribute("aria-current")).toBe("page");
  });
});

describe("Stepper", () => {
  it("現在・完了の状態と戻れるクリック", async () => {
    const onStepClick = vi.fn();
    render(<Stepper steps={[{ label: "A" }, { label: "B" }, { label: "C" }]} current={1} onStepClick={onStepClick} />);
    expect(screen.getByText("B").closest("li")?.getAttribute("aria-current")).toBe("step");
    await userEvent.click(screen.getByLabelText("A に戻る"));
    expect(onStepClick).toHaveBeenCalledWith(0);
    expect(screen.queryByLabelText("C に戻る")).toBeNull();
  });
});

describe("Accordion", () => {
  const items = [{ value: "a", title: "A", content: <button>inner-a</button> }, { value: "b", title: "B", content: "bb" }];
  it("単一展開・複数展開", async () => {
    const { rerender } = render(<Accordion items={items} />);
    await userEvent.click(screen.getByText("A"));
    await userEvent.click(screen.getByText("B"));
    expect(screen.getByText("A").closest("button")?.getAttribute("aria-expanded")).toBe("false");
    rerender(<Accordion items={items} multiple defaultOpen={["a", "b"]} key="m" />);
    expect(screen.getByText("A").closest("button")?.getAttribute("aria-expanded")).toBe("true");
  });
  it("閉じているパネル内の要素はキーボード・支援技術から到達できない", () => {
    render(<Accordion items={items} />);
    const inner = screen.getByText("inner-a");
    const hidden = (el: Element | null): boolean => { while (el) { const s = getComputedStyle(el); if (s.visibility === "hidden" || s.display === "none" || el.hasAttribute("inert") || el.getAttribute("aria-hidden") === "true") return true; el = el.parentElement; } return false; };
    expect(hidden(inner)).toBe(true);
  });
  it("矢印キーでヘッダー間を移動", async () => {
    render(<Accordion items={items} />);
    screen.getByText("A").closest("button")!.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement?.textContent).toContain("B");
  });
});

describe("Avatar", () => {
  it("イニシャル（日本語・英語・空）と決定的な色", () => {
    const { container, rerender } = render(<Avatar name="山田 太郎" />);
    expect(screen.getByRole("img").textContent).toBe("山太");
    const c1 = screen.getByRole("img").className;
    rerender(<Avatar name="山田 太郎" />);
    expect(screen.getByRole("img").className).toBe(c1);
    rerender(<Avatar name="Alice Brown" />);
    expect(screen.getByRole("img").textContent).toBe("AB");
    rerender(<Avatar name="   " />);
    expect(screen.getByRole("img").textContent).toBe("?");
    expect(container).toBeTruthy();
  });
  it("画像の読み込み失敗でイニシャルへフォールバック", () => {
    const { container } = render(<Avatar name="Bob Lee" src="x.png" />);
    fireEvent.error(container.querySelector("img")!);
    expect(screen.getByRole("img").textContent).toBe("BL");
  });
  it("AvatarGroup は +N を表示", () => {
    render(<AvatarGroup people={["a", "b", "c", "d", "e", "f"].map((name) => ({ name }))} max={4} />);
    expect(screen.getByText("+2")).toBeTruthy();
  });
});

describe("Timeline / StatCard / Chip / Divider / Kbd", () => {
  it("Timeline の現在地", () => {
    render(<Timeline events={[{ id: "1", title: "done" }, { id: "2", title: "now", state: "current" }]} />);
    expect(screen.getByText("now").closest("li")?.getAttribute("aria-current")).toBe("step");
  });
  it("StatCard: 増減と inverse、データ 1 点でも壊れない", () => {
    const { container, rerender } = render(<StatCard label="L" value="1" delta={5} trend={[1]} />);
    expect(container.textContent).toContain("5%");
    rerender(<StatCard label="L" value="1" delta={-3} inverse trend={[3, 3, 3]} />);
    expect(container.querySelector(".bg-emerald-50")).toBeTruthy();
    expect(container.querySelector("polyline")?.getAttribute("points")).not.toContain("NaN");
  });
  it("Chip: 選択と削除", async () => {
    const onClick = vi.fn(); const onDelete = vi.fn();
    render(<Chip onClick={onClick} onDelete={onDelete} selected>tag</Chip>);
    expect(screen.getByText("tag").closest("button")?.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(screen.getByText("tag"));
    await userEvent.click(screen.getByLabelText("削除"));
    expect(onClick).toHaveBeenCalled();
    expect(onDelete).toHaveBeenCalled();
  });
  it("Divider / Kbd が描画できる", () => {
    render(<><Divider>or</Divider><Divider orientation="vertical" /><Kbd keys={["Ctrl", "K"]} /></>);
    expect(screen.getByText("or")).toBeTruthy();
    expect(screen.getByText("K").tagName).toBe("KBD");
  });
});

describe("CopyButton", () => {
  it("コピー成功で表示が変わり、時間で戻る", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const onCopy = vi.fn();
    render(<CopyButton text="hello" resetMs={500} onCopy={onCopy} />);
    await act(async () => { fireEvent.click(screen.getByRole("button")); });
    expect(writeText).toHaveBeenCalledWith("hello");
    expect(screen.getByText("コピーしました")).toBeTruthy();
    expect(onCopy).toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(600); });
    expect(screen.getByText("コピー")).toBeTruthy();
    vi.useRealTimers();
  });
  it("clipboard API が無い・失敗する環境では execCommand にフォールバックし、失敗も通知する", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }, configurable: true });
    (document as unknown as { execCommand: () => boolean }).execCommand = vi.fn().mockReturnValue(false);
    render(<CopyButton text="x" />);
    await act(async () => { fireEvent.click(screen.getByRole("button")); });
    expect(screen.getByText("失敗しました")).toBeTruthy();
  });
  it("アンマウント後にタイマーが残っても例外にならない", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true });
    const { unmount } = render(<CopyButton text="x" resetMs={10} />);
    await act(async () => { fireEvent.click(screen.getByRole("button")); });
    unmount();
    await new Promise((r) => setTimeout(r, 30));
  });
});

describe("Calendar / DatePicker", () => {
  const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
  it("日付選択・範囲外と無効日は選べない", async () => {
    const onChange = vi.fn();
    render(<Calendar value={d(2026, 11, 10)} onChange={onChange} min={d(2026, 11, 5)} max={d(2026, 11, 20)} isDisabled={(x) => x.getDay() === 0} />);
    const day = (n: string) => screen.getAllByText(n).map((e) => e.closest("button") as HTMLButtonElement).find((b) => /11月/.test(b.getAttribute("aria-label") ?? ""))!;
    expect(day("3").disabled).toBe(true);
    expect(day("22").disabled).toBe(true);
    expect(day("8").disabled).toBe(true); // 2026-11-08 は日曜
    await userEvent.click(day("12"));
    expect(onChange.mock.calls[0][0].getDate()).toBe(12);
  });
  it("月の切り替えと、週開始日（月曜）の曜日見出し", async () => {
    render(<Calendar value={d(2026, 11, 10)} onChange={() => {}} weekStartsOn={1} />);
    const group = screen.getByRole("group", { name: "2026年11月" });
    const heads = [...group.children].slice(0, 7).map((e) => e.textContent);
    expect(heads[0]).toBe("月");
    expect(heads[6]).toBe("日");
    await userEvent.click(screen.getByLabelText("次の月"));
    expect(screen.getByText("2026年12月")).toBeTruthy();
  });
  it("12 月 → 翌年 1 月、1 月 → 前年 12 月へ正しく遷移（年またぎ）", async () => {
    render(<Calendar value={d(2026, 12, 15)} onChange={() => {}} />);
    await userEvent.click(screen.getByLabelText("次の月"));
    expect(screen.getByText("2027年1月")).toBeTruthy();
    await userEvent.click(screen.getByLabelText("前の月"));
    await userEvent.click(screen.getByLabelText("前の月"));
    expect(screen.getByText("2026年11月")).toBeTruthy();
  });
  it("月末日（31日）から翌月へ PageDown で月が飛ばない", async () => {
    render(<Calendar value={d(2026, 1, 31)} onChange={() => {}} />);
    const focused = screen.getAllByText("31").map((e) => e.closest("button") as HTMLButtonElement).find((b) => /1月/.test(b.getAttribute("aria-label") ?? ""))!;
    focused.focus();
    await userEvent.keyboard("{PageDown}");
    // 2 月は 28 日まで。3 月へ飛んではならない
    expect(screen.getByText("2026年2月")).toBeTruthy();
  });
  it("42 マスで年・月が固定され key が重複しない", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Calendar value={d(2026, 3, 29)} onChange={() => {}} />); // 夏時間のある地域でも一意
    expect(err).not.toHaveBeenCalled();
  });
  it("parseDate / formatDate", () => {
    expect(formatDate(d(2026, 3, 5))).toBe("2026-03-05");
    expect(parseDate("2026-3-5")?.getDate()).toBe(5);
    expect(parseDate("2026/02/30")).toBeNull();
    expect(parseDate("abc")).toBeNull();
  });
  it("DatePicker: 手入力・不正値・カレンダー選択", async () => {
    const Wrapper = () => { const [v, setV] = useState<Date | null>(null); return <><DatePicker label="日" value={v} onChange={setV} /><output data-testid="o">{v ? formatDate(v) : "-"}</output></>; };
    render(<Wrapper />);
    const input = screen.getByLabelText("日") as HTMLInputElement;
    await userEvent.type(input, "2026-02-30");
    expect(screen.getByTestId("o").textContent).toBe("-");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    await userEvent.clear(input);
    await userEvent.type(input, "2026-02-27");
    expect(screen.getByTestId("o").textContent).toBe("2026-02-27");
    await userEvent.click(screen.getByLabelText("カレンダーを開く"));
    await userEvent.click(screen.getAllByText("14").map((e) => e.closest("button") as HTMLButtonElement).find((b) => /2月/.test(b.getAttribute("aria-label") ?? ""))!);
    expect(screen.getByTestId("o").textContent).toBe("2026-02-14");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("Carousel", () => {
  it("1 枚だけ渡しても壊れない", () => {
    expect(() => render(<Carousel>{[<div key="1">one</div>]}</Carousel>)).not.toThrow();
  });
  it("子が配列でなく単一要素でも壊れない", () => {
    expect(() => render(<Carousel>{(<div>solo</div>) as unknown as React.ReactNode[]}</Carousel>)).not.toThrow();
  });
  it("前へ／次へは端で無効（loop なし）", () => {
    render(<Carousel>{[<div key="1">1</div>, <div key="2">2</div>]}</Carousel>);
    expect((screen.getByLabelText("前へ") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("次へ") as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("TreeView", () => {
  const nodes: TreeNode[] = [{ id: "p", label: "parent", children: [{ id: "c", label: "child" }] }, { id: "q", label: "other" }];
  it("矢印キーで展開・移動・選択", async () => {
    const onSelect = vi.fn();
    render(<TreeView nodes={nodes} selectedId={null} onSelect={onSelect} />);
    const parent = screen.getByText("parent").closest("[role=treeitem]") as HTMLElement;
    parent.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByText("child")).toBeTruthy();
    await userEvent.keyboard("{ArrowRight}");
    expect(document.activeElement?.textContent).toContain("child");
    await userEvent.keyboard("{ArrowLeft}");
    expect(document.activeElement?.textContent).toContain("parent");
    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith("p");
  });
  it("フォーカス中のノードが折りたたまれて消えても、ツリーへキーボードで再到達できる", async () => {
    render(<TreeView nodes={nodes} selectedId={null} onSelect={() => {}} defaultExpanded={["p"]} />);
    const child = screen.getByText("child").closest("[role=treeitem]") as HTMLElement;
    child.focus();
    await userEvent.click(screen.getByText("parent")); // 親を折りたたむ（子は消える）
    const tabbable = screen.getAllByRole("treeitem").filter((el) => el.getAttribute("tabindex") === "0");
    expect(tabbable.length).toBe(1);
  });
});

describe("Fab / BottomNavigation / Sidebar / AppBar", () => {
  it("Fab は拡張でなければ aria-label を持つ", () => {
    render(<Fab icon="+" label="追加" />);
    expect(screen.getByLabelText("追加")).toBeTruthy();
  });
  it("BottomNavigation: 現在地とバッジの読み上げ", async () => {
    const onChange = vi.fn();
    render(<BottomNavigation value="a" onChange={onChange} items={[{ value: "a", label: "A", icon: "x" }, { value: "b", label: "B", icon: "y", badge: 120 }]} />);
    expect(screen.getByText("A").closest("button")?.getAttribute("aria-current")).toBe("page");
    expect(screen.getByText("99+")).toBeTruthy();
    await userEvent.click(screen.getByText("B"));
    expect(onChange).toHaveBeenCalledWith("b");
  });
  it("Sidebar: 折りたたみ時もアクセシブルな名前を保つ", () => {
    render(<Sidebar value="a" onChange={() => {}} collapsed onToggleCollapsed={() => {}} groups={[{ items: [{ value: "a", label: "Dash", icon: "D" }] }]} />);
    expect(screen.getByLabelText("Dash")).toBeTruthy();
    expect(screen.getByLabelText("サイドバーを開く").getAttribute("aria-expanded")).toBe("false");
  });
  it("AppBar: モバイルメニューの開閉とリンク選択", async () => {
    const onNavigate = vi.fn();
    render(<AppBar brand="b" current="home" onNavigate={onNavigate} links={[{ value: "home", label: "Home" }, { value: "docs", label: "Docs" }]} />);
    await userEvent.click(screen.getByLabelText("メニュー"));
    const mobile = screen.getByLabelText("モバイルメニュー");
    await userEvent.click(mobile.querySelector("a[href='#']:last-child")!);
    expect(onNavigate).toHaveBeenCalledWith("docs");
    expect(screen.queryByLabelText("モバイルメニュー")).toBeNull();
  });
});

describe("SplitPane", () => {
  it("キーボードで幅を調整し、範囲に収める", async () => {
    render(<SplitPane first="L" second="R" defaultSize={40} min={20} max={60} />);
    const sep = screen.getByRole("separator");
    sep.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(sep.getAttribute("aria-valuenow")).toBe("42");
    await userEvent.keyboard("{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}");
    expect(sep.getAttribute("aria-valuenow")).toBe("60");
    await userEvent.keyboard("{Home}");
    expect(sep.getAttribute("aria-valuenow")).toBe("20");
  });
});

describe("SortableList", () => {
  it("Alt+矢印で並べ替えでき、フォーカスは移動先へ追従する（例外にならない）", async () => {
    const Wrapper = () => { const [items, setItems] = useState(["a", "b", "c"]); return <SortableList items={items} getKey={(x) => x} renderItem={(x) => x} onReorder={setItems} />; };
    render(<Wrapper />);
    const handles = () => screen.getAllByRole("button");
    handles()[0].focus();
    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");
    await waitFor(() => expect(screen.getAllByRole("listitem").map((l) => l.textContent?.replace("⋮⋮", ""))).toEqual(["b", "a", "c"]));
    await waitFor(() => expect(document.activeElement).toBe(handles()[1]));
  });
  it("D&D で並べ替え", () => {
    const onReorder = vi.fn();
    render(<SortableList items={["a", "b", "c"]} getKey={(x) => x} renderItem={(x) => x} onReorder={onReorder} />);
    const li = screen.getAllByRole("listitem");
    fireEvent.dragStart(li[0]);
    fireEvent.dragOver(li[2]);
    fireEvent.drop(li[2]);
    expect(onReorder).toHaveBeenCalledWith(["b", "c", "a"]);
  });
});

describe("VirtualList", () => {
  it("可視範囲 + overscan の行だけを描画する", () => {
    render(<VirtualList items={Array.from({ length: 10000 }, (_, i) => i)} height={100} itemHeight={20} overscan={2} renderItem={(n) => <span>{`row-${n}`}</span>} />);
    expect(screen.getAllByRole("listitem").length).toBeLessThanOrEqual(10);
    expect(screen.getByText("row-0")).toBeTruthy();
  });
  it("スクロールで描画範囲が移動する", () => {
    render(<VirtualList items={Array.from({ length: 10000 }, (_, i) => i)} height={100} itemHeight={20} overscan={0} renderItem={(n) => <span>{`row-${n}`}</span>} />);
    const list = screen.getByRole("list");
    list.scrollTop = 2000;
    fireEvent.scroll(list);
    expect(screen.getByText("row-100")).toBeTruthy();
    expect(screen.queryByText("row-0")).toBeNull();
  });
  it("0 件でも壊れない", () => {
    render(<VirtualList items={[]} height={100} itemHeight={20} renderItem={() => null} />);
    expect(screen.getByRole("list")).toBeTruthy();
  });
});

describe("ErrorBoundary / Banner", () => {
  const Bomb = ({ boom }: { boom: boolean }) => { if (boom) throw new Error("kaboom"); return <p>fine</p>; };
  it("エラーを捕捉して復帰（resetKeys）", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(<ErrorBoundary resetKeys={[1]}><Bomb boom /></ErrorBoundary>);
    expect(screen.getByRole("alert").textContent).toContain("kaboom");
    rerender(<ErrorBoundary resetKeys={[2]}><Bomb boom={false} /></ErrorBoundary>);
    expect(screen.getByText("fine")).toBeTruthy();
  });
  it("再試行ボタンと onError", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const onError = vi.fn();
    render(<ErrorBoundary onError={onError}><Bomb boom /></ErrorBoundary>);
    expect(onError).toHaveBeenCalled();
    await userEvent.click(screen.getByText("再試行"));
  });
  it("Banner は閉じられる", async () => {
    const onDismiss = vi.fn();
    render(<Banner onDismiss={onDismiss}>msg</Banner>);
    await userEvent.click(screen.getByLabelText("閉じる"));
    expect(screen.queryByText("msg")).toBeNull();
    expect(onDismiss).toHaveBeenCalled();
  });
});

describe("LoginForm / PricingCard", () => {
  it("検証エラー → 送信 → サーバーエラー表示", async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error("bad credentials"));
    render(<LoginForm onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole("button", { name: "ログイン" }));
    expect(screen.getByText("メールアドレスの形式が正しくありません")).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(/メールアドレス/), "a@b.co");
    await userEvent.type(screen.getByLabelText(/パスワード/), "12345678");
    await userEvent.click(screen.getByRole("button", { name: "ログイン" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("bad credentials"));
  });
  it("二重送信を防ぐ", async () => {
    let resolve!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((r) => { resolve = r; }));
    render(<LoginForm onSubmit={onSubmit} />);
    await userEvent.type(screen.getByLabelText(/メールアドレス/), "a@b.co");
    await userEvent.type(screen.getByLabelText(/パスワード/), "12345678");
    await userEvent.click(screen.getByRole("button", { name: "ログイン" }));
    await userEvent.click(screen.getByRole("button", { name: "ログイン中…" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await act(async () => { resolve(); });
  });
  it("PricingCard: 含まれない機能は読み上げ可能", () => {
    render(<PricingCard name="Pro" price="¥1" features={[{ label: "x", included: false }]} />);
    expect(screen.getByText("（含まれません）")).toBeTruthy();
  });
});

describe("SearchHighlight / CountUp / Spinner / Progress", () => {
  it("正規表現の特殊文字・複数語・大文字小文字", () => {
    const { container } = render(<SearchHighlight text="C++ (v2) and c++" query="c++ (v2)" />);
    expect(container.querySelectorAll("mark").length).toBeGreaterThanOrEqual(2);
    expect(container.textContent).toBe("C++ (v2) and c++");
  });
  it("空クエリは素のテキスト", () => {
    const { container } = render(<SearchHighlight text="abc" query="  " />);
    expect(container.querySelector("mark")).toBeNull();
  });
  it("CountUp: 初期表示は即値、reduced-motion では即時更新", () => {
    window.matchMedia = ((q: string) => ({ matches: q.includes("reduce"), addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    const { rerender, container } = render(<CountUp value={10} />);
    expect(container.textContent).toBe("10");
    rerender(<CountUp value={99} />);
    expect(container.textContent).toBe("99");
  });
  it("Spinner / ProgressBar / CircularProgress の境界値", () => {
    render(<><Spinner /><ProgressBar value={150} max={100} label="p" /><ProgressBar value={0} max={0} label="z" /><CircularProgress value={-5} /></>);
    const bars = screen.getAllByRole("progressbar");
    expect(bars.length).toBe(3);
    expect(screen.getByRole("status").textContent).toBe("読み込み中");
  });
});

describe("hooks", () => {
  it("matchesHotkey: mod / shift / 記号キー", () => {
    const ev = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init);
    expect(matchesHotkey(ev({ key: "k", ctrlKey: true }), "ctrl+k")).toBe(true);
    expect(matchesHotkey(ev({ key: "K", ctrlKey: true, shiftKey: true }), "ctrl+shift+k")).toBe(true);
    expect(matchesHotkey(ev({ key: "k" }), "ctrl+k")).toBe(false);
    // 記号キー（US 配列で Shift+/ は key="?"）でもショートカットとして書ける
    expect(matchesHotkey(ev({ key: "?", shiftKey: true }), "shift+/")).toBe(true);
    expect(matchesHotkey(ev({ key: "?", shiftKey: true }), "?")).toBe(true);
  });
  it("useHotkeys: 入力欄では無効、allowInInput で有効、アンマウントで解除", () => {
    const handler = vi.fn();
    const { unmount } = renderHook(() => useHotkeys({ "ctrl+s": handler }));
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true }));
    expect(handler).not.toHaveBeenCalled();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true }));
    expect(handler).toHaveBeenCalledTimes(1);
    unmount();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true }));
    expect(handler).toHaveBeenCalledTimes(1);
  });
  it("breakpointOf", () => {
    expect([0, 639, 640, 768, 1024, 1280, 1536].map(breakpointOf)).toEqual(["base", "base", "sm", "md", "lg", "xl", "2xl"]);
  });
  it("useWindowSize: resize に追従しアンマウントで解除", async () => {
    const { result, unmount } = renderHook(() => useWindowSize());
    await waitFor(() => expect(result.current.width).toBe(window.innerWidth));
    unmount();
  });
  it("usePrevious / useToggle", () => {
    const { result, rerender } = renderHook(({ v }) => usePrevious(v), { initialProps: { v: 1 } });
    expect(result.current).toBeUndefined();
    rerender({ v: 2 });
    expect(result.current).toBe(1);
    const t = renderHook(() => useToggle(false));
    const first = t.result.current.toggle;
    act(() => t.result.current.toggle());
    expect(t.result.current.value).toBe(true);
    expect(t.result.current.toggle).toBe(first);
  });
  it("useAsync: 古い結果を無視し、reload で再実行、エラーを保持", async () => {
    let n = 0;
    const { result, rerender } = renderHook(({ id }) => useAsync(async (signal) => { const my = ++n; await new Promise((r) => setTimeout(r, my === 1 ? 50 : 5)); if (signal.aborted) throw new Error("aborted"); if (id === 3) throw new Error("boom"); return id; }, [id]), { initialProps: { id: 1 } });
    rerender({ id: 2 });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toBe(2);
    await new Promise((r) => setTimeout(r, 80));
    expect(result.current.data).toBe(2);
    rerender({ id: 3 });
    await waitFor(() => expect(result.current.error?.message).toBe("boom"));
  });
});
