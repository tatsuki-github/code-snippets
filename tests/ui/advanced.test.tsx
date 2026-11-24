// @vitest-environment jsdom
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MultiSelect, summarize, toggleAllVisible } from "../../scripts/catalog/ui-library/MultiSelect";
import { TimePicker, parseTime, timeOptions } from "../../scripts/catalog/ui-library/TimePicker";
import { DateRangePicker, addDays, nextRange, presetRanges, type DateRange } from "../../scripts/catalog/ui-library/DateRangePicker";
import { TransferList, moveItems } from "../../scripts/catalog/ui-library/TransferList";
import { KanbanBoard, canDrop, moveCard, type KanbanCard } from "../../scripts/catalog/ui-library/KanbanBoard";
import { ChatThread, isNearBottom, type ChatMessage } from "../../scripts/catalog/ui-library/ChatThread";
import { InlineEdit } from "../../scripts/catalog/ui-library/InlineEdit";
import { CurrencyInput, formatAmount, groupDigits, normalizeNumeric } from "../../scripts/catalog/ui-library/CurrencyInput";
import { ImageCompare, clampPercent } from "../../scripts/catalog/ui-library/ImageCompare";
import { buildWeeks, ContributionHeatmap, defaultThresholds, levelOf } from "../../scripts/catalog/ui-library/ContributionHeatmap";
import { Countdown, remaining } from "../../scripts/catalog/ui-library/Countdown";
import { NotificationCenter, badgeText, relativeTime, type NotificationItem } from "../../scripts/catalog/ui-library/NotificationCenter";
import { SignaturePad } from "../../scripts/catalog/ui-library/SignaturePad";
import { idleStateOf, useIdleTimeout } from "../../scripts/catalog/ui-library/useIdleTimeout";
import { historyReducer, useUndoRedo } from "../../scripts/catalog/ui-library/useUndoRedo";
import { parseQuery, useUrlState, writeQuery } from "../../scripts/catalog/ui-library/useUrlState";
import { probe, useOnlineStatus } from "../../scripts/catalog/ui-library/useOnlineStatus";

afterEach(() => vi.useRealTimers());

const opts = ["東京", "大阪", "京都", "福岡"].map((v) => ({ value: v, label: v }));

describe("MultiSelect", () => {
  it("すべて選択は表示中の項目だけ・無効と上限を守る。要約は 3 件目から「ほか n 件」", () => {
    const withDisabled = [...opts, { value: "x", label: "x", disabled: true }];
    expect(toggleAllVisible([], withDisabled)).toEqual(["東京", "大阪", "京都", "福岡"]);
    expect(toggleAllVisible(["京都"], withDisabled.slice(0, 2), 2)).toEqual(["京都", "東京"]);
    expect(toggleAllVisible(["東京", "大阪", "京都"], opts.slice(0, 2))).toEqual(["京都"]);
    expect(summarize(["東京", "大阪", "京都"], opts, "-")).toBe("東京、大阪 ほか 1 件");
    expect(summarize([], opts, "未選択")).toBe("未選択");
  });
  it("絞り込み → Enter で選択、Esc でボタンにフォーカスが戻る", async () => {
    const onChange = vi.fn();
    render(<MultiSelect label="地域" options={opts} value={[]} onChange={onChange} />);
    const button = screen.getByRole("button", { name: /地域/ });
    await userEvent.click(button);
    await userEvent.type(screen.getByLabelText("選択肢を絞り込む"), "京都");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["京都"]);
    await userEvent.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith(["京都"]);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});

describe("TimePicker", () => {
  it("全角・区切りなし・「時」の入力を HH:MM にする", () => {
    expect(parseTime("930")).toBe("09:30");
    expect(parseTime("９：０５")).toBe("09:05");
    expect(parseTime("21時")).toBe("21:00");
    expect(parseTime("9時半")).toBe("09:30");
    expect(parseTime("2130")).toBe("21:30");
    expect(parseTime("7")).toBe("07:00");
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("9:75")).toBeNull();
    expect(parseTime("abc")).toBeNull();
    expect(timeOptions(30, "09:00", "10:30")).toEqual(["09:00", "09:30", "10:00", "10:30"]);
  });
  it("blur で確定し、範囲外はエラー", async () => {
    const Host = () => {
      const [v, setV] = useState("");
      return (
        <>
          <TimePicker label="開始" value={v} onChange={setV} min="09:00" max="18:00" />
          <output>{v}</output>
        </>
      );
    };
    render(<Host />);
    const input = screen.getByRole("combobox", { name: "開始" });
    await userEvent.type(input, "1015");
    await userEvent.tab();
    expect(screen.getByRole("status", { hidden: true }).textContent).toBe("10:15");
    expect((input as HTMLInputElement).value).toBe("10:15");
    await userEvent.clear(input);
    await userEvent.type(input, "7");
    await userEvent.tab();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(/09:00〜18:00/)).toBeTruthy();
  });
});

describe("DateRangePicker", () => {
  it("2 クリックで範囲。逆順は入れ替え、3 回目は新しい開始日", () => {
    let r: DateRange = { start: "", end: "" };
    r = nextRange(r, "2026-03-10");
    expect(r).toEqual({ start: "2026-03-10", end: "" });
    r = nextRange(r, "2026-03-02");
    expect(r).toEqual({ start: "2026-03-02", end: "2026-03-10" });
    expect(nextRange(r, "2026-04-01")).toEqual({ start: "2026-04-01", end: "" });
  });
  it("プリセットはうるう年・年またぎを正しく計算する", () => {
    const p = Object.fromEntries(presetRanges("2028-03-05").map((x) => [x.label, x.range]));
    expect(p["先月"]).toEqual({ start: "2028-02-01", end: "2028-02-29" });
    expect(p["過去 7 日"]).toEqual({ start: "2028-02-28", end: "2028-03-05" });
    expect(Object.fromEntries(presetRanges("2026-01-15").map((x) => [x.label, x.range]))["先月"]).toEqual({ start: "2025-12-01", end: "2025-12-31" });
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("クリックで範囲を選び、maxDays を超える日は押せない", async () => {
    const Host = () => {
      const [v, setV] = useState<DateRange>({ start: "", end: "" });
      return <DateRangePicker value={v} onChange={setV} today="2026-11-24" maxDays={3} presets={false} />;
    };
    render(<Host />);
    await userEvent.click(screen.getByRole("gridcell", { name: "11月10日" }));
    expect((screen.getByRole("gridcell", { name: "11月13日" }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole("gridcell", { name: "11月12日" }));
    expect(screen.getByText(/2026-11-10 〜 2026-11-12（3 日間）/)).toBeTruthy();
  });
  it("矢印キーで日を移動し、月をまたぐと表示月も変わる", async () => {
    render(<DateRangePicker value={{ start: "2026-11-30", end: "2026-11-30" }} onChange={() => {}} today="2026-11-24" presets={false} />);
    const cell = screen.getByRole("gridcell", { name: "11月30日" });
    cell.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByText("2026年12月")).toBeTruthy();
    expect(document.activeElement?.getAttribute("data-day")).toBe("2026-12-01");
  });
});

describe("TransferList", () => {
  const items = [
    { value: "a", label: "閲覧" },
    { value: "b", label: "編集" },
    { value: "c", label: "管理", disabled: true },
  ];
  it("moveItems は無効な項目を動かさず、右側の順序を保って末尾に足す", () => {
    expect(moveItems(["b"], items, ["a", "c"], "right")).toEqual(["b", "a"]);
    expect(moveItems(["b", "a"], items, ["b"], "left")).toEqual(["a"]);
  });
  it("選んで右へ・絞り込み中の全件移動は見えている項目だけ", async () => {
    const Host = () => {
      const [v, setV] = useState<string[]>([]);
      return (
        <>
          <TransferList items={items} value={v} onChange={setV} />
          <output>{v.join(",")}</output>
        </>
      );
    };
    render(<Host />);
    await userEvent.click(screen.getByText("編集"));
    await userEvent.click(screen.getByRole("button", { name: "選択した項目を右へ" }));
    expect(screen.getByRole("status", { hidden: true }).textContent).toBe("b");
    await userEvent.type(screen.getByLabelText("候補を絞り込む"), "閲");
    await userEvent.click(screen.getByRole("button", { name: "表示中をすべて右へ" }));
    expect(screen.getByRole("status", { hidden: true }).textContent).toBe("b,a");
  });
});

describe("KanbanBoard", () => {
  const cols = [{ id: "todo", title: "未着手" }, { id: "doing", title: "対応中", limit: 1 }, { id: "done", title: "完了" }];
  const cards: KanbanCard[] = [
    { id: "1", columnId: "todo", title: "A" },
    { id: "2", columnId: "todo", title: "B" },
    { id: "3", columnId: "doing", title: "C" },
  ];
  it("moveCard は列内の位置を守り、列の末尾・空の列にも置ける", () => {
    expect(moveCard(cards, "2", "todo", 0).map((c) => c.id)).toEqual(["2", "1", "3"]);
    expect(moveCard(cards, "1", "done", 99).filter((c) => c.columnId === "done").map((c) => c.id)).toEqual(["1"]);
    expect(moveCard(cards, "1", "doing", 0).filter((c) => c.columnId === "doing").map((c) => c.id)).toEqual(["1", "3"]);
    expect(moveCard(cards, "x", "done", 0)).toBe(cards);
  });
  it("WIP 上限の列へは移せない（同じ列内の並べ替えは可）", () => {
    expect(canDrop(cards, cols, "1", "doing")).toBe(false);
    expect(canDrop(cards, cols, "3", "doing")).toBe(true);
    expect(canDrop(cards, cols, "1", "done")).toBe(true);
  });
  it("Alt+→ で隣の列へ。上限の列へは移らずに理由を読み上げる", () => {
    const onChange = vi.fn();
    render(<KanbanBoard columns={cols} cards={cards} onChange={onChange} />);
    const a = screen.getByText("A");
    fireEvent.keyDown(a, { key: "ArrowRight", altKey: true });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(/上限に達しているため/)).toBeTruthy();
    fireEvent.keyDown(screen.getByText("C"), { key: "ArrowRight", altKey: true });
    expect(onChange.mock.calls[0]![1]).toEqual({ cardId: "3", from: "doing", to: "done", index: 0 });
  });
});

describe("ChatThread", () => {
  it("isNearBottom", () => {
    expect(isNearBottom({ scrollTop: 560, scrollHeight: 1000, clientHeight: 400 })).toBe(true);
    expect(isNearBottom({ scrollTop: 100, scrollHeight: 1000, clientHeight: 400 })).toBe(false);
  });
  it("Enter で送信・Shift+Enter は改行・変換中の Enter は送らない・HTML は文字として出す", async () => {
    const onSend = vi.fn();
    const msgs: ChatMessage[] = [{ id: "1", role: "assistant", content: "<b>太字</b>" }];
    render(<ChatThread messages={msgs} onSend={onSend} />);
    expect(screen.getByText("<b>太字</b>")).toBeTruthy();
    const box = screen.getByLabelText("メッセージ");
    await userEvent.type(box, "こんにちは");
    fireEvent.keyDown(box, { key: "Enter", isComposing: true });
    expect(onSend).not.toHaveBeenCalled();
    await userEvent.type(box, "{Shift>}{Enter}{/Shift}2 行目");
    await userEvent.keyboard("{Enter}");
    expect(onSend).toHaveBeenCalledWith("こんにちは\n2 行目");
    expect((box as HTMLTextAreaElement).value).toBe("");
  });
  it("応答中は停止ボタン、失敗したメッセージは再送できる", async () => {
    const onStop = vi.fn();
    const onRetry = vi.fn();
    render(<ChatThread messages={[{ id: "u", role: "user", content: "質問", status: "error" }]} onSend={() => {}} streaming onStop={onStop} onRetry={onRetry} />);
    await userEvent.click(screen.getByRole("button", { name: "停止" }));
    await userEvent.click(screen.getByRole("button", { name: "再送" }));
    expect(onStop).toHaveBeenCalled();
    expect(onRetry).toHaveBeenCalledWith("u");
  });
});

describe("InlineEdit", () => {
  it("Enter で保存・Esc で取り消し・変更なしなら onSave を呼ばない", async () => {
    const onSave = vi.fn();
    render(<InlineEdit label="件名" value="旧" onSave={onSave} />);
    await userEvent.click(screen.getByRole("button", { name: /件名: 旧/ }));
    await userEvent.keyboard("{Enter}");
    expect(onSave).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /件名: 旧/ }));
    await userEvent.keyboard("新しい{Escape}");
    expect(onSave).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /件名: 旧/ }));
    await userEvent.click(screen.getByRole("button", { name: /件名: 旧/ }));
    await userEvent.keyboard("  新 {Enter}");
    expect(onSave).toHaveBeenCalledWith("新");
  });
  it("保存に失敗したら編集を続け、エラーを出す。検証エラーなら保存しない", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("権限がありません"));
    render(<InlineEdit label="件名" value="a" onSave={onSave} validate={(v) => (v ? null : "必須です")} />);
    await userEvent.click(screen.getByRole("button", { name: /件名/ }));
    await userEvent.keyboard("{Backspace}{Enter}");
    expect(screen.getByRole("alert").textContent).toBe("必須です");
    await userEvent.keyboard("b{Enter}");
    expect(await screen.findByText("権限がありません")).toBeTruthy();
    expect((screen.getByLabelText("件名") as HTMLInputElement).value).toBe("b");
  });
});

describe("CurrencyInput", () => {
  it("全角・記号・小数を正規化し、3 桁区切りにする", () => {
    expect(normalizeNumeric("¥１，２３４円")).toBe("1234");
    expect(normalizeNumeric("-1,000", 0, true)).toBe("-1000");
    expect(normalizeNumeric("-1,000")).toBe("1000");
    expect(normalizeNumeric("12.345", 2)).toBe("12.34");
    expect(normalizeNumeric("1.2.3", 2)).toBe("1.23");
    expect(normalizeNumeric("007")).toBe("7");
    expect(normalizeNumeric(".5", 1)).toBe("0.5");
    expect(groupDigits("-1234567.5")).toBe("-1,234,567.5");
    expect(groupDigits("1234.")).toBe("1,234.");
    expect(formatAmount(1500000)).toBe("1,500,000");
    expect(formatAmount(10, 2)).toBe("10");
    expect(formatAmount(10.5, 2)).toBe("10.5");
    expect(formatAmount(null)).toBe("");
  });
  it("入力しながら区切りが付き、数値で受け取る。範囲外は blur 後にエラー", async () => {
    const Host = () => {
      const [v, setV] = useState<number | null>(null);
      return (
        <>
          <CurrencyInput label="金額" value={v} onChange={setV} max={100000} />
          <output>{String(v)}</output>
        </>
      );
    };
    render(<Host />);
    const input = screen.getByLabelText("金額") as HTMLInputElement;
    await userEvent.type(input, "1234567");
    expect(input.value).toBe("1,234,567");
    expect(screen.getByRole("status", { hidden: true }).textContent).toBe("1234567");
    await userEvent.tab();
    expect(screen.getByText(/100,000 の範囲/)).toBeTruthy();
    await userEvent.clear(input);
    expect(screen.getByRole("status", { hidden: true }).textContent).toBe("null");
  });
});

describe("ImageCompare", () => {
  it("キーボードで境目を動かす（Shift で 10%・Home / End）", () => {
    expect(clampPercent(120)).toBe(100);
    expect(clampPercent(-3)).toBe(0);
    render(<ImageCompare before={{ src: "a.png", alt: "前" }} after={{ src: "b.png", alt: "後" }} />);
    const s = screen.getByRole("slider");
    fireEvent.keyDown(s, { key: "ArrowRight" });
    expect(s.getAttribute("aria-valuenow")).toBe("51");
    fireEvent.keyDown(s, { key: "ArrowLeft", shiftKey: true });
    expect(s.getAttribute("aria-valuenow")).toBe("41");
    fireEvent.keyDown(s, { key: "End" });
    expect(s.getAttribute("aria-valuenow")).toBe("100");
    expect((screen.getByAltText("前") as HTMLElement).style.clipPath).toBe("inset(0 0% 0 0)");
  });
});

describe("ContributionHeatmap", () => {
  it("週の列は日曜始まりで、終了日より後は空", () => {
    const w = buildWeeks("2026-11-24", 2); // 2026-11-24 は火曜
    expect(w).toHaveLength(2);
    expect(w[1]).toEqual(["2026-11-22", "2026-11-23", "2026-11-24", null, null, null, null]);
    expect(w[0]![0]).toBe("2026-11-15");
  });
  it("しきい値は 1 以上の件数の四分位で、段階は 0〜4", () => {
    const th = defaultThresholds([0, 0, 1, 2, 3, 4, 5, 6, 7, 100]);
    expect(th).toEqual([3, 5, 7]); // 1 以上の 8 件 [1..7, 100] の 25/50/75% 位置 = xs[2], xs[4], xs[6]
    expect([0, 1, 4, 6, 100].map((c) => levelOf(c, th))).toEqual([0, 1, 2, 3, 4]);
    expect(defaultThresholds([0, 0])).toEqual([1, 2, 3]);
    expect(defaultThresholds([5, 5, 5])).toEqual([5, 6, 7]);
  });
  it("同じ日の件数は合算し、要約を出す", () => {
    render(<ContributionHeatmap data={[{ date: "2026-11-24", count: 2 }, { date: "2026-11-24", count: 3 }, { date: "2026-11-01", count: 1 }]} weeks={5} />);
    expect(screen.getByRole("img", { name: "11月24日: 5 件" })).toBeTruthy();
    expect(screen.getByText(/合計 6 件・活動 2 日・最多 5 件\/日/)).toBeTruthy();
  });
});

describe("Countdown", () => {
  it("remaining は日・時・分・秒に分け、過ぎたら 0", () => {
    expect(remaining(90_061_000, 0)).toEqual({ total: 90_061_000, days: 1, hours: 1, minutes: 1, seconds: 1 });
    expect(remaining(0, 5).total).toBe(0);
  });
  it("時間が来たら onComplete を 1 回だけ呼び、終了表示にする", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-24T00:00:00Z"));
    const done = vi.fn();
    render(<Countdown target="2026-11-24T00:00:03Z" onComplete={done} completedText="終了" />);
    expect(screen.getByText("03")).toBeTruthy();
    act(() => void vi.advanceTimersByTime(5000));
    expect(done).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toBe("終了");
  });
});

describe("NotificationCenter", () => {
  const now = Date.parse("2026-11-24T12:00:00");
  it("相対時刻とバッジ", () => {
    expect(relativeTime(now - 10_000, now)).toBe("たった今");
    expect(relativeTime(now - 5 * 60_000, now)).toBe("5 分前");
    expect(relativeTime(now - 3 * 3600_000, now)).toBe("3 時間前");
    expect(relativeTime(now - 30 * 3600_000, now)).toBe("昨日");
    expect(relativeTime(now - 3 * 86400_000, now)).toBe("3 日前");
    expect(relativeTime(Date.parse("2026-10-01T09:00:00"), now)).toBe("10月1日");
    expect(badgeText(150)).toBe("99+");
  });
  it("開いて通知を押すと既読になり、すべて既読・Esc でベルへ戻る", async () => {
    const items: NotificationItem[] = [
      { id: "1", title: "承認されました", createdAt: Date.now(), read: false },
      { id: "2", title: "コメント", createdAt: Date.now(), read: false },
      { id: "3", title: "お知らせ", createdAt: Date.now(), read: true },
    ];
    const onRead = vi.fn();
    const onOpen = vi.fn();
    render(<NotificationCenter items={items} onRead={onRead} onOpen={onOpen} />);
    const bell = screen.getByRole("button", { name: "通知（未読 2 件）" });
    await userEvent.click(bell);
    await userEvent.click(screen.getByRole("tab", { name: "未読 2" }));
    expect(screen.queryByText("お知らせ")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "すべて既読にする" }));
    expect(onRead).toHaveBeenLastCalledWith(["1", "2"]);
    await userEvent.click(screen.getByText("承認されました"));
    expect(onRead).toHaveBeenLastCalledWith(["1"]);
    expect(onOpen).toHaveBeenCalledWith(items[0]);
    await userEvent.click(bell);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(bell);
  });
});

describe("SignaturePad", () => {
  it("canvas の無い環境でも描画して記入済みになり、取り消しで空に戻る（getContext を呼ばない空の状態では警告も出ない）", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const onChange = vi.fn();
    const ref = { current: null as null | import("../../scripts/catalog/ui-library/SignaturePad").SignaturePadHandle };
    render(<SignaturePad ref={ref} onChange={onChange} />);
    expect(err).not.toHaveBeenCalled();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const canvas = screen.getByRole("img", { name: "署名欄（未記入）" });
    fireEvent.pointerDown(canvas, { button: 0, clientX: 5, clientY: 5, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 20, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith([[{ x: 5, y: 5 }, { x: 20, y: 10 }]]);
    expect(screen.getByRole("img", { name: "署名欄（記入済み）" })).toBeTruthy();
    act(() => ref.current!.undo());
    expect(ref.current!.isEmpty()).toBe(true);
    expect(ref.current!.toDataURL()).toBeNull();
    err.mockRestore();
  });
});

describe("useIdleTimeout", () => {
  it("idleStateOf", () => {
    expect(idleStateOf(0, 10_000, 60_000, 20_000)).toEqual({ state: "active", remaining: 50 });
    expect(idleStateOf(0, 45_000, 60_000, 20_000)).toEqual({ state: "warning", remaining: 15 });
    expect(idleStateOf(0, 60_000, 60_000, 20_000).state).toBe("timedOut");
  });
  it("警告中は操作しても延長せず、stay で延長、時間切れで onTimeout は 1 回", () => {
    vi.useFakeTimers();
    localStorage.clear();
    const onTimeout = vi.fn();
    const { result } = renderHook(() => useIdleTimeout({ timeout: 10_000, warning: 4_000, onTimeout }));
    act(() => void vi.advanceTimersByTime(7_000));
    expect(result.current.state).toBe("warning");
    act(() => {
      window.dispatchEvent(new Event("mousemove"));
      vi.advanceTimersByTime(1_000);
    });
    expect(result.current.state).toBe("warning");
    act(() => result.current.stay());
    act(() => void vi.advanceTimersByTime(5_000));
    expect(result.current.state).toBe("active");
    act(() => void vi.advanceTimersByTime(6_000));
    expect(result.current.state).toBe("timedOut");
    act(() => void vi.advanceTimersByTime(3_000));
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });
  it("ほかのタブの操作（localStorage の時刻）で延長される", () => {
    vi.useFakeTimers();
    localStorage.clear();
    const { result } = renderHook(() => useIdleTimeout({ timeout: 10_000, warning: 4_000, onTimeout: () => {} }));
    act(() => void vi.advanceTimersByTime(7_000));
    expect(result.current.state).toBe("warning");
    localStorage.setItem("idle-timeout:last-active", String(Date.now()));
    act(() => void vi.advanceTimersByTime(1_000));
    expect(result.current.state).toBe("active");
  });
});

describe("useUndoRedo", () => {
  it("reducer: 上限・まとめキー・新しい set で future を捨てる", () => {
    let h = { past: [] as number[], present: 0, future: [] as number[] };
    for (let i = 1; i <= 5; i++) h = historyReducer(h, { type: "set", value: i, limit: 3 });
    expect(h.past).toEqual([2, 3, 4]);
    h = historyReducer(h, { type: "undo" });
    h = historyReducer(h, { type: "set", value: 9, limit: 3 });
    expect(h.future).toEqual([]);
    const g1 = historyReducer({ past: [], present: "", future: [] }, { type: "set", value: "a", group: "x", limit: 10 });
    const g2 = historyReducer(g1, { type: "set", value: "ab", group: "x", limit: 10 });
    expect(g2.past).toEqual([""]);
    expect(historyReducer(g2, { type: "undo" }).present).toBe("");
  });
  it("フックの undo / redo と更新関数、入力欄の外での Ctrl+Z", () => {
    const { result } = renderHook(() => useUndoRedo(1, { hotkeys: true }));
    act(() => result.current.set((n) => n + 1));
    act(() => result.current.set((n) => n * 10));
    expect(result.current.value).toBe(20);
    act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true })));
    expect(result.current.value).toBe(2);
    act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true, shiftKey: true })));
    expect(result.current.value).toBe(20);
    expect(result.current.canRedo).toBe(false);
  });
});

describe("useUrlState", () => {
  const defaults = { q: "", page: 1, tags: [] as string[], archived: false };
  it("型に合わせて読み、既定値と同じ値は書かない。schema 外のキーは残す", () => {
    expect(parseQuery("?q=abc&page=3&tags=a&tags=b&archived=1", defaults)).toEqual({ q: "abc", page: 3, tags: ["a", "b"], archived: true });
    expect(parseQuery("?page=x&archived=maybe", defaults)).toEqual(defaults);
    expect(writeQuery("?utm=1&page=2", { ...defaults, q: "請求", tags: ["a"] }, defaults)).toBe("?utm=1&q=%E8%AB%8B%E6%B1%82&tags=a");
    expect(writeQuery("?page=2", defaults, defaults)).toBe("");
  });
  it("URL と同期し、ほかのフックや戻る操作にも追従する", () => {
    window.history.replaceState(null, "", "/orders?page=2");
    const a = renderHook(() => useUrlState(defaults));
    const b = renderHook(() => useUrlState(defaults));
    expect(a.result.current[0].page).toBe(2);
    act(() => a.result.current[1]({ q: "x", page: 1 }));
    expect(window.location.search).toBe("?q=x");
    expect(b.result.current[0].q).toBe("x");
    act(() => {
      window.history.replaceState(null, "", "/orders?page=5");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(a.result.current[0]).toEqual({ ...defaults, page: 5 });
    act(() => a.result.current[2]());
    expect(window.location.search).toBe("");
  });
});

describe("useOnlineStatus", () => {
  it("probe は失敗・タイムアウト・5xx を届かないとみなす", async () => {
    expect(await probe("/h", 100, (async () => new Response(null, { status: 204 })) as typeof fetch)).toBe(true);
    expect(await probe("/h", 100, (async () => new Response(null, { status: 503 })) as typeof fetch)).toBe(false);
    expect(await probe("/h", 100, (async () => { throw new TypeError("network"); }) as typeof fetch)).toBe(false);
    const hang = ((_: unknown, init?: RequestInit) => new Promise((_r, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))) as typeof fetch;
    expect(await probe("/h", 20, hang)).toBe(false);
  });
  it("offline / online イベントに追従し、復帰直後は wasOffline", () => {
    vi.useFakeTimers();
    let online = true;
    vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
    const { result } = renderHook(() => useOnlineStatus({ recoveredFor: 1000 }));
    expect(result.current.online).toBe(true);
    act(() => {
      online = false;
      window.dispatchEvent(new Event("offline"));
    });
    expect(result.current.online).toBe(false);
    expect(result.current.since).not.toBeNull();
    act(() => {
      online = true;
      window.dispatchEvent(new Event("online"));
    });
    expect(result.current.wasOffline).toBe(true);
    act(() => void vi.advanceTimersByTime(1500));
    expect(result.current.wasOffline).toBe(false);
  });
});
