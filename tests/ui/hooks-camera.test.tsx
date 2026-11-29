// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useBarcodeScanner } from "../../scripts/catalog/ui-library/useBarcodeScanner";
import { useUnsavedChangesWarning } from "../../scripts/catalog/ui-library/useUnsavedChangesWarning";

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe("useUnsavedChangesWarning", () => {
  const fire = () => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
  it("未保存（dirty）の間だけ、ページを離れる前の確認を出す", () => {
    const { rerender } = renderHook(({ dirty }) => useUnsavedChangesWarning(dirty), { initialProps: { dirty: false } });
    expect(fire()).toBe(false);
    rerender({ dirty: true });
    expect(fire()).toBe(true);
    rerender({ dirty: false }); // 保存したら、確認は出なくなる
    expect(fire()).toBe(false);
  });
  it("アンマウントで確認を解除する", () => {
    const { unmount } = renderHook(() => useUnsavedChangesWarning(true));
    expect(fire()).toBe(true);
    unmount();
    expect(fire()).toBe(false);
  });
  it("confirmLeave: 未保存でなければ確認なしで true。未保存なら window.confirm の結果", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const clean = renderHook(() => useUnsavedChangesWarning(false));
    expect(clean.result.current.confirmLeave()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    const dirty = renderHook(() => useUnsavedChangesWarning(true, "離れますか"));
    expect(dirty.result.current.confirmLeave()).toBe(false);
    expect(confirm).toHaveBeenCalledWith("離れますか");
    confirm.mockReturnValue(true);
    expect(dirty.result.current.confirmLeave()).toBe(true);
  });
});

describe("useBarcodeScanner", () => {
  let detected: { rawValue: string; format: string }[][];
  const track = { stop: vi.fn() };
  const video = () => ({ srcObject: null as unknown, play: vi.fn(async () => {}) }) as unknown as HTMLVideoElement;
  beforeEach(() => {
    vi.useFakeTimers();
    detected = [];
    track.stop.mockClear();
    (window as unknown as { BarcodeDetector: unknown }).BarcodeDetector = class { async detect() { return detected.shift() ?? []; } };
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [track] })) } });
  });
  afterEach(() => { delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector; });

  it("未対応のブラウザ（BarcodeDetector なし）では supported=false で、start しても何も起きない", async () => {
    delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector;
    const { result } = renderHook(() => useBarcodeScanner({ onDetect: vi.fn() }));
    expect(result.current.supported).toBe(false);
    await act(async () => { await result.current.start(video()); });
    expect(result.current.scanning).toBe(false);
  });
  it("start でカメラを開いて読み取りを始め、見つけたコードを通知する。同じコードは dedupeMs の間 1 回だけ", async () => {
    const onDetect = vi.fn();
    const { result } = renderHook(() => useBarcodeScanner({ onDetect, intervalMs: 100, dedupeMs: 1000 }));
    await act(async () => { await result.current.start(video()); });
    expect(result.current.scanning).toBe(true);
    detected.push([{ rawValue: "ABC", format: "qr_code" }], [{ rawValue: "ABC", format: "qr_code" }]);
    await act(async () => { await vi.advanceTimersByTimeAsync(250); });
    expect(onDetect).toHaveBeenCalledTimes(1);
    expect(onDetect).toHaveBeenCalledWith("ABC", "qr_code");
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    detected.push([{ rawValue: "ABC", format: "qr_code" }]);
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    expect(onDetect).toHaveBeenCalledTimes(2); // 間隔を過ぎたので、もう一度通知
  });
  it("stop でカメラを止める（ランプが残らない）。アンマウントでも止める", async () => {
    const { result, unmount } = renderHook(() => useBarcodeScanner({ onDetect: vi.fn() }));
    const v = video();
    await act(async () => { await result.current.start(v); });
    act(() => result.current.stop());
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(v.srcObject).toBeNull();
    expect(result.current.scanning).toBe(false);
    await act(async () => { await result.current.start(video()); });
    unmount();
    expect(track.stop).toHaveBeenCalledTimes(2);
  });
  it("カメラの許可が拒否されたら、error に入り、scanning は false のまま", async () => {
    (navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("Permission denied"));
    const { result } = renderHook(() => useBarcodeScanner({ onDetect: vi.fn() }));
    await act(async () => { await result.current.start(video()); });
    expect(result.current.error?.message).toBe("Permission denied");
    expect(result.current.scanning).toBe(false);
  });
});
