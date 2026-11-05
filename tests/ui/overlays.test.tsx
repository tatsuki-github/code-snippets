// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "../../scripts/catalog/ui-library/Toast";
import { Drawer } from "../../scripts/catalog/ui-library/Drawer";
import { Popover } from "../../scripts/catalog/ui-library/Popover";
import { DropdownMenu } from "../../scripts/catalog/ui-library/DropdownMenu";
import { ConfirmProvider, useConfirm } from "../../scripts/catalog/ui-library/ConfirmDialog";
import { CommandPalette } from "../../scripts/catalog/ui-library/CommandPalette";
import { ContextMenu } from "../../scripts/catalog/ui-library/ContextMenu";
import { Lightbox } from "../../scripts/catalog/ui-library/Lightbox";
import { HoverCard } from "../../scripts/catalog/ui-library/HoverCard";

describe("Toast", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function Btn({ opts }: { opts: Parameters<ReturnType<typeof useToast>["show"]>[0] }) {
    const t = useToast();
    return <button onClick={() => t.show(opts)}>show</button>;
  }
  it("duration 後に消える・最大件数を超えると古いものから消える", () => {
    render(<ToastProvider max={2}><Btn opts={{ title: "T", duration: 1000 }} /></ToastProvider>);
    fireEvent.click(screen.getByText("show"));
    fireEvent.click(screen.getByText("show"));
    fireEvent.click(screen.getByText("show"));
    expect(screen.getAllByText("T").length).toBe(2);
    act(() => { vi.advanceTimersByTime(1100); });
    expect(screen.queryAllByText("T").length).toBe(0);
  });
  it("ホバー中は消えず、離れると残り時間で消える", () => {
    render(<ToastProvider><Btn opts={{ title: "H", duration: 1000 }} /></ToastProvider>);
    fireEvent.click(screen.getByText("show"));
    act(() => { vi.advanceTimersByTime(600); });
    fireEvent.mouseEnter(screen.getByText("H").closest("[role=status]")!);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.queryByText("H")).not.toBeNull();
    fireEvent.mouseLeave(screen.getByText("H").closest("[role=status]")!);
    act(() => { vi.advanceTimersByTime(450); });
    expect(screen.queryByText("H")).toBeNull();
  });
  it("別のトーストを追加しても、既存トーストの消える時刻が延びない", () => {
    function Two() {
      const t = useToast();
      return <><button onClick={() => t.show({ title: "A", duration: 1000 })}>a</button><button onClick={() => t.show({ title: "B", duration: 10000 })}>b</button></>;
    }
    render(<ToastProvider><Two /></ToastProvider>);
    fireEvent.click(screen.getByText("a"));
    act(() => { vi.advanceTimersByTime(800); });
    fireEvent.click(screen.getByText("b"));
    act(() => { vi.advanceTimersByTime(300); });
    expect(screen.queryByText("A")).toBeNull();
  });
  it("Provider 外で useToast は明確なエラー", () => {
    const Bad = () => { useToast(); return null; };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Bad />)).toThrow(/ToastProvider/);
    spy.mockRestore();
  });
});

describe("Drawer", () => {
  it("Esc・背景クリックで閉じ、フォーカスをトリガーへ戻す", async () => {
    const Wrapper = () => { const [o, setO] = useState(false); return <><button onClick={() => setO(true)}>open</button><Drawer open={o} onClose={() => setO(false)} title="T"><button>inner</button></Drawer></>; };
    render(<Wrapper />);
    const trigger = screen.getByText("open");
    trigger.focus();
    await userEvent.click(trigger);
    expect(screen.getByRole("dialog")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
  it("親の再レンダー（onClose が毎回新しい関数）でも、内部の入力フォーカスが奪われない", async () => {
    const Wrapper = () => {
      const [o, setO] = useState(true);
      const [text, setText] = useState("");
      return <><button>outside</button><Drawer open={o} onClose={() => setO(false)} title="T"><input aria-label="field" value={text} onChange={(e) => setText(e.target.value)} /></Drawer></>;
    };
    render(<Wrapper />);
    const input = screen.getByLabelText("field") as HTMLInputElement;
    await userEvent.click(input);
    await userEvent.keyboard("abc");
    expect(input.value).toBe("abc");
    expect(document.activeElement).toBe(input);
  });
  it("開いている間は背面スクロール固定、閉じると元に戻る", () => {
    const { rerender } = render(<Drawer open onClose={() => {}}>x</Drawer>);
    expect(document.body.style.overflow).toBe("hidden");
    rerender(<Drawer open={false} onClose={() => {}}>x</Drawer>);
    expect(document.body.style.overflow).toBe("");
  });
  it("Tab はパネル内を循環する", async () => {
    render(<Drawer open onClose={() => {}} title="T"><button>a</button><button>b</button></Drawer>);
    const buttons = screen.getAllByRole("button");
    buttons[buttons.length - 1].focus();
    await userEvent.tab();
    expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);
  });
});

describe("Popover", () => {
  it("開閉・外側クリック・Esc", async () => {
    render(<Popover trigger={(p) => <button {...p}>t</button>}><p>content</p></Popover>);
    await userEvent.click(screen.getByText("t"));
    expect(screen.getByText("content")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByText("content")).toBeNull();
    await userEvent.click(screen.getByText("t"));
    await userEvent.click(document.body);
    expect(screen.queryByText("content")).toBeNull();
  });
  it("制御モード", async () => {
    const onOpenChange = vi.fn();
    render(<Popover open={false} onOpenChange={onOpenChange} trigger={(p) => <button {...p}>t</button>}>c</Popover>);
    await userEvent.click(screen.getByText("t"));
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.queryByText("c")).toBeNull();
  });
});

describe("DropdownMenu", () => {
  it("キーボード操作と選択", async () => {
    const a = vi.fn(); const b = vi.fn();
    render(<DropdownMenu trigger="menu" items={[{ type: "item", label: "Alpha", onSelect: a }, { type: "separator" }, { type: "item", label: "Beta", onSelect: b, disabled: true }, { type: "item", label: "Gamma", onSelect: b }]} />);
    screen.getByText("menu").focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement?.textContent).toBe("Alpha");
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement?.textContent).toBe("Gamma");
    await userEvent.keyboard("{Enter}");
    expect(b).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement?.textContent).toBe("menu");
  });
  it("文字キーで先頭一致に移動、Esc で閉じる", async () => {
    render(<DropdownMenu trigger="menu" items={[{ type: "item", label: "Alpha", onSelect: () => {} }, { type: "item", label: "Gamma", onSelect: () => {} }]} />);
    await userEvent.click(screen.getByText("menu"));
    await userEvent.keyboard("g");
    expect(document.activeElement?.textContent).toBe("Gamma");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
  });
  it("全項目が無効でも例外にならない", async () => {
    render(<DropdownMenu trigger="menu" items={[{ type: "item", label: "X", onSelect: () => {}, disabled: true }]} />);
    await userEvent.click(screen.getByText("menu"));
    await userEvent.keyboard("{ArrowDown}{ArrowUp}{Home}{End}");
    expect(screen.getByRole("menu")).toBeTruthy();
  });
});

describe("ConfirmDialog", () => {
  function Harness({ onResult }: { onResult: (v: boolean) => void }) {
    const confirm = useConfirm();
    return <button onClick={async () => onResult(await confirm({ title: "sure?", danger: true }))}>ask</button>;
  }
  it("OK / キャンセル / Esc の結果が Promise に返る", async () => {
    const results: boolean[] = [];
    render(<ConfirmProvider><Harness onResult={(v) => results.push(v)} /></ConfirmProvider>);
    await userEvent.click(screen.getByText("ask"));
    await userEvent.click(screen.getByText("OK"));
    await userEvent.click(screen.getByText("ask"));
    await userEvent.click(screen.getByText("キャンセル"));
    await userEvent.click(screen.getByText("ask"));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(results).toEqual([true, false, false]));
  });
  it("開いたまま再度 confirm しても、先の Promise が未解決のまま残らない", async () => {
    const results: boolean[] = [];
    function Twice() {
      const confirm = useConfirm();
      return <button onClick={() => { void confirm({ title: "first" }).then((v) => results.push(v)); void confirm({ title: "second" }); }}>go</button>;
    }
    render(<ConfirmProvider><Twice /></ConfirmProvider>);
    await userEvent.click(screen.getByText("go"));
    await waitFor(() => expect(results).toEqual([false]));
  });
  it("既定フォーカスはキャンセル側", async () => {
    render(<ConfirmProvider><Harness onResult={() => {}} /></ConfirmProvider>);
    await userEvent.click(screen.getByText("ask"));
    expect(document.activeElement?.textContent).toBe("キャンセル");
  });
});

describe("CommandPalette", () => {
  const cmds = (run: () => void) => [
    { id: "a", label: "新規ファイル", group: "ファイル", onRun: run },
    { id: "b", label: "テーマ", keywords: ["dark"], group: "表示", onRun: () => {} },
  ];
  it("絞り込み・Enter 実行・閉じる", async () => {
    const run = vi.fn(); const onOpenChange = vi.fn();
    render(<CommandPalette open onOpenChange={onOpenChange} commands={cmds(run)} />);
    await userEvent.type(screen.getByRole("combobox"), "新規");
    expect(screen.getAllByRole("option").length).toBe(1);
    await userEvent.keyboard("{Enter}");
    expect(run).toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
  it("キーワードで検索できる / 該当なし表示", async () => {
    render(<CommandPalette open onOpenChange={() => {}} commands={cmds(() => {})} />);
    await userEvent.type(screen.getByRole("combobox"), "dark");
    expect(screen.getAllByRole("option").length).toBe(1);
    await userEvent.clear(screen.getByRole("combobox"));
    await userEvent.type(screen.getByRole("combobox"), "zzz");
    expect(screen.getByText("該当するコマンドがありません")).toBeTruthy();
  });
  it("Ctrl+K でトグル", () => {
    const onOpenChange = vi.fn();
    render(<CommandPalette open={false} onOpenChange={onOpenChange} commands={[]} />);
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });
});

describe("ContextMenu", () => {
  it("右クリックで開き、項目クリックで実行されて閉じる（mousedown で先に閉じない）", async () => {
    const onSelect = vi.fn();
    render(<ContextMenu items={[{ label: "開く", onSelect }]}><div>area</div></ContextMenu>);
    fireEvent.contextMenu(screen.getByText("area"), { clientX: 10, clientY: 10 });
    const item = screen.getByRole("menuitem", { name: "開く" });
    await userEvent.click(item);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });
  it("外側 mousedown / Esc で閉じる", async () => {
    render(<ContextMenu items={[{ label: "x", onSelect: () => {} }]}><div>area</div></ContextMenu>);
    fireEvent.contextMenu(screen.getByText("area"));
    expect(screen.getByRole("menu")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.contextMenu(screen.getByText("area"));
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("Lightbox", () => {
  const images = [{ src: "a.png", alt: "A" }, { src: "b.png", alt: "B" }, { src: "c.png", alt: "C" }];
  it("矢印キーで循環・Esc で閉じる", async () => {
    const Wrapper = () => { const [i, setI] = useState<number | null>(0); return <Lightbox images={images} index={i} onIndexChange={setI} />; };
    render(<Wrapper />);
    expect(screen.getByAltText("A")).toBeTruthy();
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByAltText("C")).toBeTruthy();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByAltText("B")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });
  it("範囲外 index では何も描画しない", () => {
    render(<Lightbox images={images} index={9} onIndexChange={() => {}} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("HoverCard", () => {
  it("遅延して開き、Esc で閉じる", () => {
    vi.useFakeTimers();
    render(<HoverCard trigger={<button>t</button>}>card</HoverCard>);
    fireEvent.mouseEnter(screen.getByText("t").parentElement!);
    expect(screen.queryByText("card")).toBeNull();
    act(() => { vi.advanceTimersByTime(300); });
    expect(screen.getByText("card")).toBeTruthy();
    fireEvent.keyDown(screen.getByText("t"), { key: "Escape" });
    expect(screen.queryByText("card")).toBeNull();
    vi.useRealTimers();
  });
});
