/**
 * useWakeLock — 画面の自動消灯・スリープを止めるフック（Screen Wake Lock API）
 *
 * 用途: レシピ表示・QR の提示・動画・ライブ配信・長い入力フォーム・店舗の呼び出し画面
 * - 未対応のブラウザでは supported=false（request は何もしない）
 * - タブが隠れるとブラウザが自動で解除するので、戻ってきたときに（要求中なら）取り直す
 * - HTTPS（または localhost）でのみ動く。ユーザー操作のあとに request すると確実
 */
import { useCallback, useEffect, useRef, useState } from "react";

type Sentinel = { release: () => Promise<void>; addEventListener: (t: "release", f: () => void) => void };
type WakeNav = { wakeLock?: { request: (type: "screen") => Promise<Sentinel> } };

export function useWakeLock() {
  const supported = typeof navigator !== "undefined" && "wakeLock" in navigator;
  const [active, setActive] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const sentinel = useRef<Sentinel | null>(null);
  const wanted = useRef(false);

  const acquire = useCallback(async () => {
    const wl = (navigator as unknown as WakeNav).wakeLock;
    if (!wl) return;
    try {
      const s = await wl.request("screen");
      sentinel.current = s;
      setActive(true);
      setError(null);
      s.addEventListener("release", () => {
        if (sentinel.current === s) { sentinel.current = null; setActive(false); }
      });
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e))); // 省電力モードなどで拒否されることがある
      setActive(false);
    }
  }, []);

  const request = useCallback(async () => {
    wanted.current = true;
    if (!sentinel.current) await acquire();
  }, [acquire]);

  const release = useCallback(async () => {
    wanted.current = false;
    const s = sentinel.current;
    sentinel.current = null;
    setActive(false);
    await s?.release().catch(() => {});
  }, []);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && wanted.current && !sentinel.current) void acquire();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      wanted.current = false;
      void sentinel.current?.release().catch(() => {});
      sentinel.current = null;
    };
  }, [acquire]);

  return { supported, active, error, request, release };
}
