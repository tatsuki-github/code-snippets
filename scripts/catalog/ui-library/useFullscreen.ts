/**
 * useFullscreen — 要素（動画・図面・スライド・ダッシュボード）を全画面表示にし、状態を返すフック
 *
 * 設計参考: Mantine useFullscreen, react-use useFullscreen
 * - Fullscreen API を使う。Safari の webkit 接頭辞版にも対応。対応していない環境では supported = false
 * - Esc やブラウザの操作で全画面が解除されても、fullscreenchange で状態を正しく戻す
 * - 全画面にした要素がアンマウントされたら自動で解除する
 * - 全画面はユーザー操作（クリック・キー）から呼ばないとブラウザに拒否される。失敗は例外にせず error に入れる
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

type FsDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
type FsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

const fsElement = (doc: FsDocument) => doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;

const subscribe = (cb: () => void) => {
  document.addEventListener("fullscreenchange", cb);
  document.addEventListener("webkitfullscreenchange", cb);
  return () => {
    document.removeEventListener("fullscreenchange", cb);
    document.removeEventListener("webkitfullscreenchange", cb);
  };
};
const snapshot = () => fsElement(document as FsDocument);
const noopSubscribe = () => () => {};

export function isFullscreenSupported(el: Partial<FsElement> | null | undefined = typeof document !== "undefined" ? document.documentElement : undefined): boolean {
  return !!el && (typeof el.requestFullscreen === "function" || typeof el.webkitRequestFullscreen === "function");
}

export function useFullscreen<T extends HTMLElement = HTMLElement>() {
  const [el, setEl] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const current = useSyncExternalStore(subscribe, snapshot, () => null);
  const fullscreen = !!el && current === el;
  const supported = useSyncExternalStore(noopSubscribe, () => isFullscreenSupported(), () => false);

  const enter = useCallback(async () => {
    const target = el as FsElement | null;
    if (!target) return;
    setError(null);
    try {
      if (target.requestFullscreen) await target.requestFullscreen();
      else if (target.webkitRequestFullscreen) await target.webkitRequestFullscreen();
      else throw new Error("このブラウザは全画面表示に対応していません");
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
    }
  }, [el]);

  const exit = useCallback(async () => {
    const doc = document as FsDocument;
    if (!fsElement(doc)) return;
    try {
      if (doc.exitFullscreen) await doc.exitFullscreen();
      else await doc.webkitExitFullscreen?.();
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
    }
  }, []);

  const toggle = useCallback(() => (fullscreen ? exit() : enter()), [fullscreen, enter, exit]);

  // 全画面中の要素が消えたら解除する
  useEffect(() => {
    if (!el) return;
    return () => {
      if (typeof document !== "undefined" && fsElement(document as FsDocument) === el) void (document as FsDocument).exitFullscreen?.();
    };
  }, [el]);

  const ref = useCallback((node: T | null) => setEl(node), []);
  return { ref, fullscreen, supported, enter, exit, toggle, error };
}
