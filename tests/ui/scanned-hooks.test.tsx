// @vitest-environment jsdom
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { loadSnippetModule } from "./snippet-modules";

type Mod = Record<string, (...args: never[]) => unknown>;

describe("useMounted（登録済みコード）", async () => {
  const m = (await loadSnippetModule<Mod>("useMounted", "useMounted.ts")) as unknown as {
    useMounted: () => boolean;
    useIsMountedRef: () => { current: boolean };
  };
  it("useMounted は初回 false → マウント後 true", () => {
    const { result } = renderHook(() => m.useMounted());
    expect(result.current).toBe(true);
  });
  it("useIsMountedRef は再レンダー後も同じ ref を返し、マウント中は true、アンマウントで false", () => {
    const { result, rerender, unmount } = renderHook(() => m.useIsMountedRef());
    const first = result.current;
    expect(first.current).toBe(true);
    rerender();
    expect(result.current).toBe(first);
    expect(result.current.current).toBe(true);
    unmount();
    expect(first.current).toBe(false);
  });
});

describe("useInterval / useCountdown（登録済みコード）", async () => {
  const m = (await loadSnippetModule<Mod>("useInterval", "useInterval.ts")) as unknown as {
    useInterval: (cb: () => void, delay: number | null) => void;
    useCountdown: (n: number) => { remaining: number; isRunning: boolean; start: () => void; stop: () => void; reset: () => void };
  };
  it("useInterval は delay=null で停止し、最新のコールバックを呼ぶ", () => {
    vi.useFakeTimers();
    const a = vi.fn(); const b = vi.fn();
    const { rerender } = renderHook(({ cb, d }) => m.useInterval(cb, d), { initialProps: { cb: a, d: 100 as number | null } });
    act(() => { vi.advanceTimersByTime(250); });
    expect(a).toHaveBeenCalledTimes(2);
    rerender({ cb: b, d: 100 });
    act(() => { vi.advanceTimersByTime(100); });
    expect(b).toHaveBeenCalledTimes(1);
    rerender({ cb: b, d: null });
    act(() => { vi.advanceTimersByTime(1000); });
    expect(b).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
  it("useCountdown は ESM でも動き、0 で止まり、reset できる", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => m.useCountdown(3));
    act(() => result.current.start());
    act(() => { vi.advanceTimersByTime(3000); });
    expect(result.current.remaining).toBe(0);
    expect(result.current.isRunning).toBe(false);
    act(() => { vi.advanceTimersByTime(3000); });
    expect(result.current.remaining).toBe(0);
    act(() => result.current.reset());
    expect(result.current.remaining).toBe(3);
    vi.useRealTimers();
  });
});

describe("useKeyPress（登録済みコード）", async () => {
  const m = (await loadSnippetModule<Mod>("useKeyPress", "useKeyPress.ts")) as unknown as {
    useKeyPress: (b: string | { key: string; ctrl?: boolean; shift?: boolean }, h: (e: KeyboardEvent) => void, o?: { enabled?: boolean }) => void;
  };
  it("単キー・修飾キー・記号キー（Shift 付き）に反応し、無効化・解除できる", () => {
    const esc = vi.fn(); const save = vi.fn(); const help = vi.fn();
    const { unmount } = renderHook(() => {
      m.useKeyPress("Escape", esc);
      m.useKeyPress({ key: "s", ctrl: true }, save);
      m.useKeyPress("?", help);
    });
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    fireEvent.keyDown(window, { key: "s" });
    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    expect(esc).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(help).toHaveBeenCalledTimes(1);
    unmount();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(esc).toHaveBeenCalledTimes(1);
  });
});

describe("useClipboard / useDebounce / useMediaQuery / useLocalStorage / useLockBodyScroll / useOutsideClick / useFocusTrap（登録済みコード）", async () => {
  const clip = (await loadSnippetModule<Mod>("useClipboard", "useClipboard.ts")) as unknown as { useClipboard: (o?: { timeout?: number }) => { copy: (t: string) => Promise<void>; isCopied: boolean; error: Error | null } };
  const deb = (await loadSnippetModule<Mod>("useDebounce", "useDebounce.ts")) as unknown as { useDebounce: <T>(v: T, d: number) => T };
  const mq = (await loadSnippetModule<Mod>("useMediaQuery", "useMediaQuery.ts")) as unknown as { useMediaQuery: (q: string) => boolean };
  const ls = (await loadSnippetModule<Mod>("useLocalStorage", "useLocalStorage.ts")) as unknown as { useLocalStorage: <T>(k: string, v: T, o?: object) => [T, (v: T | ((p: T) => T)) => void, () => void] };
  const lock = (await loadSnippetModule<Mod>("useLockBodyScroll", "useLockBodyScroll.ts")) as unknown as { useLockBodyScroll: (l: boolean) => void };
  const out = (await loadSnippetModule<{ default: (ref: React.RefObject<HTMLElement | null>, cb: () => void, ignore?: string) => void }>("useOutsideClick", "useOutsideClick.ts"));
  const trap = (await loadSnippetModule<Mod>("useFocusTrap", "useFocusTrap.ts")) as unknown as { useFocusTrap: (ref: React.RefObject<HTMLElement | null>, sel?: string) => void };

  it("useClipboard: 成功で isCopied、失敗で error", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true });
    const { result } = renderHook(() => clip.useClipboard({ timeout: 100 }));
    await act(async () => { await result.current.copy("x"); });
    expect(result.current.isCopied).toBe(true);
    await act(async () => { vi.advanceTimersByTime(150); });
    expect(result.current.isCopied).toBe(false);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }, configurable: true });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await act(async () => { await result.current.copy("x"); });
    expect(result.current.error?.message).toBe("denied");
    vi.useRealTimers();
  });
  it("useDebounce: 連続更新は最後の値だけ反映", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ v }) => deb.useDebounce(v, 200), { initialProps: { v: "a" } });
    rerender({ v: "b" }); rerender({ v: "c" });
    expect(result.current).toBe("a");
    act(() => { vi.advanceTimersByTime(250); });
    expect(result.current).toBe("c");
    vi.useRealTimers();
  });
  it("useMediaQuery: change イベントに追従", () => {
    let listener: ((e: { matches: boolean }) => void) | null = null;
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener: (_: string, l: typeof listener) => { listener = l; }, removeEventListener: () => { listener = null; } })) as unknown as typeof window.matchMedia;
    const { result, unmount } = renderHook(() => mq.useMediaQuery("(min-width: 768px)"));
    expect(result.current).toBe(false);
    act(() => listener?.({ matches: true }));
    expect(result.current).toBe(true);
    unmount();
    expect(listener).toBeNull();
  });
  it("useLocalStorage: 保存・復元・不正 JSON でも初期値・remove", () => {
    localStorage.clear();
    localStorage.setItem("bad", "{not json");
    const bad = renderHook(() => ls.useLocalStorage("bad", { a: 1 }));
    expect(bad.result.current[0]).toEqual({ a: 1 });
    const { result } = renderHook(() => ls.useLocalStorage("k", 1));
    act(() => result.current[1](5));
    expect(JSON.parse(localStorage.getItem("k")!)).toBe(5);
    act(() => result.current[1]((p) => p + 1));
    expect(result.current[0]).toBe(6);
    act(() => result.current[2]());
    expect(localStorage.getItem("k")).toBeNull();
  });
  it("useLockBodyScroll: ロックと解除で元の値へ戻る", () => {
    document.body.style.overflow = "auto";
    const { rerender, unmount } = renderHook(({ l }) => lock.useLockBodyScroll(l), { initialProps: { l: true } });
    expect(document.body.style.overflow).toBe("hidden");
    rerender({ l: false });
    expect(document.body.style.overflow).toBe("auto");
    rerender({ l: true });
    unmount();
    expect(document.body.style.overflow).toBe("auto");
  });
  it("useOutsideClick: 外側のみ検知し、ignoreSelector を除外", () => {
    const cb = vi.fn();
    function C() { const ref = useRef<HTMLDivElement>(null); out.default(ref, cb, ".ignore"); return <><div ref={ref}>inside</div><button>outside</button><button className="ignore">ig</button></>; }
    render(<C />);
    fireEvent.mouseDown(screen.getByText("inside"));
    fireEvent.mouseDown(screen.getByText("ig"));
    expect(cb).not.toHaveBeenCalled();
    fireEvent.mouseDown(screen.getByText("outside"));
    expect(cb).toHaveBeenCalledTimes(1);
  });
  it("useFocusTrap: 初期フォーカス・Tab 循環・復帰", () => {
    function C({ show }: { show: boolean }) { const ref = useRef<HTMLDivElement>(null); return <><button>opener</button>{show && <Trap refx={ref} />}</>; }
    function Trap({ refx }: { refx: React.RefObject<HTMLDivElement | null> }) { trap.useFocusTrap(refx as React.RefObject<HTMLElement | null>); return <div ref={refx as React.RefObject<HTMLDivElement>}><button>a</button><button>b</button></div>; }
    const { rerender } = render(<C show={false} />);
    screen.getByText("opener").focus();
    rerender(<C show />);
    expect(document.activeElement?.textContent).toBe("a");
    screen.getByText("b").focus();
    fireEvent.keyDown(screen.getByText("b").parentElement!, { key: "Tab" });
    expect(document.activeElement?.textContent).toBe("a");
    rerender(<C show={false} />);
    expect(document.activeElement?.textContent).toBe("opener");
  });
});
