// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDraft } from "../../scripts/catalog/ui-library/useDraft";
import { useOptimisticList } from "../../scripts/catalog/ui-library/useOptimisticList";
import { useWakeLock } from "../../scripts/catalog/ui-library/useWakeLock";

describe("useWakeLock", () => {
  afterEach(() => { delete (navigator as unknown as { wakeLock?: unknown }).wakeLock; });
  it("未対応なら supported=false で request しても何も起きない", async () => {
    const { result } = renderHook(() => useWakeLock());
    expect(result.current.supported).toBe(false);
    await act(async () => { await result.current.request(); });
    expect(result.current.active).toBe(false);
  });
  function mock() {
    const listeners: (() => void)[] = [];
    const sentinel = { release: vi.fn(async () => { listeners.forEach((l) => l()); }), addEventListener: (_: "release", f: () => void) => listeners.push(f) };
    const request = vi.fn(async () => sentinel);
    (navigator as unknown as { wakeLock: unknown }).wakeLock = { request };
    return { sentinel, request, fireRelease: () => listeners.forEach((l) => l()) };
  }
  it("request で有効、release で解除", async () => {
    const m = mock();
    const { result } = renderHook(() => useWakeLock());
    expect(result.current.supported).toBe(true);
    await act(async () => { await result.current.request(); });
    expect(result.current.active).toBe(true);
    await act(async () => { await result.current.release(); });
    expect(result.current.active).toBe(false);
    expect(m.sentinel.release).toHaveBeenCalled();
  });
  it("ブラウザが自動解除しても、タブに戻ったら取り直す（要求中のみ）", async () => {
    const m = mock();
    const { result } = renderHook(() => useWakeLock());
    await act(async () => { await result.current.request(); });
    act(() => m.fireRelease()); // タブが隠れて解除された
    expect(result.current.active).toBe(false);
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    await waitFor(() => expect(result.current.active).toBe(true));
    expect(m.request).toHaveBeenCalledTimes(2);
  });
  it("要求していなければ、戻っても取らない。拒否されたら error", async () => {
    const m = mock();
    renderHook(() => useWakeLock());
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(m.request).not.toHaveBeenCalled();
    m.request.mockRejectedValueOnce(new Error("省電力モード"));
    const { result } = renderHook(() => useWakeLock());
    await act(async () => { await result.current.request(); });
    expect(result.current.error?.message).toBe("省電力モード");
    expect(result.current.active).toBe(false);
  });
});

describe("useOptimisticList", () => {
  it("操作は即座に反映され、成功すれば確定する", async () => {
    const { result } = renderHook(() => useOptimisticList<number>([1, 2]));
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let p!: Promise<unknown>;
    act(() => { p = result.current.run((l) => [...l, 3], () => gate); });
    expect(result.current.items).toEqual([1, 2, 3]);
    expect(result.current.pending).toBe(1);
    await act(async () => { release(); await p; });
    expect(result.current.items).toEqual([1, 2, 3]);
    expect(result.current.pending).toBe(0);
  });
  it("失敗したら、その操作だけ元に戻して error を返す", async () => {
    const { result } = renderHook(() => useOptimisticList<number>([1]));
    let out: unknown;
    await act(async () => { out = await result.current.run((l) => [...l, 2], async () => { throw new Error("NG"); }); });
    expect(out).toMatchObject({ ok: false });
    expect(result.current.items).toEqual([1]);
    expect(result.current.error?.message).toBe("NG");
  });
  it("連続した操作: 後の操作が失敗しても、先に成功した分は残る", async () => {
    const { result } = renderHook(() => useOptimisticList<number>([]));
    let r1!: () => void, r2!: () => void;
    const g1 = new Promise<void>((r) => (r1 = r)), g2 = new Promise<void>((_, rej) => (r2 = () => rej(new Error("x"))));
    let p1!: Promise<unknown>, p2!: Promise<unknown>;
    act(() => { p1 = result.current.run((l) => [...l, 1], () => g1); });
    act(() => { p2 = result.current.run((l) => [...l, 2], () => g2); });
    expect(result.current.items).toEqual([1, 2]);
    await act(async () => { r2(); await p2; });
    expect(result.current.items).toEqual([1]); // 2 だけ取り消し
    await act(async () => { r1(); await p1; });
    expect(result.current.items).toEqual([1]);
    expect(result.current.pending).toBe(0);
  });
  it("confirm で仮の項目を本物に差し替えられる。reset で確定状態を置き換える", async () => {
    const { result } = renderHook(() => useOptimisticList<{ id: string }>([]));
    await act(async () => {
      await result.current.run((l) => [...l, { id: "tmp" }], async () => ({ id: "real-1" }), (res, l) => l.map((x) => (x.id === "tmp" ? res : x)));
    });
    expect(result.current.items).toEqual([{ id: "real-1" }]);
    act(() => result.current.reset([{ id: "a" }]));
    expect(result.current.items).toEqual([{ id: "a" }]);
  });
});

describe("useDraft", () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
  afterEach(() => vi.useRealTimers());
  it("入力が止まってから保存し、連続入力では保存しすぎない", () => {
    const set = vi.spyOn(Storage.prototype, "setItem");
    const { rerender } = renderHook(({ v }) => useDraft("k", v, { delay: 500 }), { initialProps: { v: "" } });
    rerender({ v: "a" }); act(() => { vi.advanceTimersByTime(300); });
    rerender({ v: "ab" }); act(() => { vi.advanceTimersByTime(300); });
    expect(set).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(500); });
    expect(set).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem("draft:k")!).value).toBe("ab");
    set.mockRestore();
  });
  it("次の表示で復元できる。復元した直後の値は保存し直さない", () => {
    localStorage.setItem("draft:k", JSON.stringify({ value: "前回", savedAt: 123 }));
    const set = vi.spyOn(Storage.prototype, "setItem");
    const { result } = renderHook(() => useDraft("k", "", { delay: 10 }));
    expect(result.current.restored).toBe("前回");
    expect(result.current.restoredAt).toBe(123);
    act(() => { vi.advanceTimersByTime(100); });
    expect(set).not.toHaveBeenCalled();
    set.mockRestore();
  });
  it("clear で消え、その後の保留中の保存も行われない。空の値は保存せず消す", () => {
    const { result, rerender } = renderHook(({ v }) => useDraft("k", v, { delay: 100, isEmpty: (x) => x === "" }), { initialProps: { v: "" } });
    rerender({ v: "text" });
    act(() => { result.current.clear(); vi.advanceTimersByTime(500); });
    expect(localStorage.getItem("draft:k")).toBeNull();
    rerender({ v: "again" });
    act(() => { vi.advanceTimersByTime(200); });
    expect(localStorage.getItem("draft:k")).not.toBeNull();
    rerender({ v: "" });
    act(() => { vi.advanceTimersByTime(200); });
    expect(localStorage.getItem("draft:k")).toBeNull();
  });
  it("壊れた JSON・保存先のエラーでも例外にしない", () => {
    localStorage.setItem("draft:k", "{broken");
    const { result, rerender } = renderHook(({ v }) => useDraft("k", v, { delay: 10 }), { initialProps: { v: "" } });
    expect(result.current.restored).toBeUndefined();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    expect(() => { rerender({ v: "x" }); act(() => { vi.advanceTimersByTime(100); }); }).not.toThrow();
    vi.restoreAllMocks();
  });
});
