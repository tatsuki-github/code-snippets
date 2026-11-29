// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenRecorder } from "../../scripts/catalog/ui-library/useScreenRecorder";

class FakeRecorder {
  static instances: FakeRecorder[] = [];
  static isTypeSupported = (m: string) => m === "video/webm";
  state = "inactive"; mimeType = "video/webm";
  ondataavailable: ((e: { data: Blob }) => void) | null = null; onstop: (() => void) | null = null;
  constructor(public stream: unknown, public options?: unknown) { FakeRecorder.instances.push(this); }
  start() { this.state = "recording"; }
  stop() { this.ondataavailable?.({ data: new Blob(["frame"]) }); this.state = "inactive"; this.onstop?.(); }
}
const trackStop = vi.fn();
let endedListener: (() => void) | undefined;
const stream = () => ({ getTracks: () => [{ stop: trackStop }], getVideoTracks: () => [{ addEventListener: (_: string, f: () => void) => { endedListener = f; } }] });

beforeEach(() => {
  FakeRecorder.instances = []; trackStop.mockClear(); endedListener = undefined;
  (globalThis as unknown as { MediaRecorder: unknown }).MediaRecorder = FakeRecorder;
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getDisplayMedia: vi.fn(async () => stream()) } });
  URL.createObjectURL = vi.fn(() => "blob:fake");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => { cleanup(); vi.useRealTimers(); delete (globalThis as { MediaRecorder?: unknown }).MediaRecorder; });

describe("useScreenRecorder", () => {
  it("未対応なら supported=false で start しても何も起きない", async () => {
    delete (globalThis as { MediaRecorder?: unknown }).MediaRecorder;
    const { result } = renderHook(() => useScreenRecorder());
    expect(result.current.supported).toBe(false);
    await act(async () => { await result.current.start(); });
    expect(result.current.status).toBe("idle");
  });
  it("start で録画を始め、stop で動画の Blob と再生用の URL を返し、共有を止める", async () => {
    const { result } = renderHook(() => useScreenRecorder());
    await act(async () => { await result.current.start(); });
    expect(result.current.status).toBe("recording");
    expect(FakeRecorder.instances[0]!.options).toEqual({ mimeType: "video/webm" });
    act(() => result.current.stop());
    expect(result.current.status).toBe("stopped");
    expect(result.current.blob?.size).toBeGreaterThan(0);
    expect(result.current.url).toBe("blob:fake");
    expect(trackStop).toHaveBeenCalled();
  });
  it("ブラウザの「共有を停止」でも、そこまでの録画を残して止まる", async () => {
    const { result } = renderHook(() => useScreenRecorder());
    await act(async () => { await result.current.start(); });
    act(() => endedListener?.());
    expect(result.current.status).toBe("stopped");
    expect(result.current.blob).not.toBeNull();
  });
  it("maxDurationMs を過ぎたら自動で止める", async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useScreenRecorder({ maxDurationMs: 1000 }));
    await act(async () => { await result.current.start(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
    expect(result.current.status).toBe("stopped");
  });
  it("共有の選択を取り消す・拒否すると、error に入り idle のまま", async () => {
    (navigator.mediaDevices.getDisplayMedia as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error("Permission denied"));
    const { result } = renderHook(() => useScreenRecorder());
    await act(async () => { await result.current.start(); });
    expect(result.current.error?.message).toBe("Permission denied");
    expect(result.current.status).toBe("idle");
  });
  it("reset と再録画で、前の再生用 URL を解放する。アンマウントでも録画を止めて URL を解放する", async () => {
    const { result, unmount } = renderHook(() => useScreenRecorder());
    await act(async () => { await result.current.start(); });
    act(() => result.current.stop());
    act(() => result.current.reset());
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fake");
    expect(result.current.status).toBe("idle");
    await act(async () => { await result.current.start(); });
    unmount();
    expect(trackStop).toHaveBeenCalled();
    expect(FakeRecorder.instances[1]!.state).toBe("inactive");
  });
});
