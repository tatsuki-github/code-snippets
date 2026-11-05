/**
 * useEventListener — addEventListener を React に安全に統合する Hook
 *
 * 用途:
 * - キーボードショートカットの登録（Cmd+K でコマンドパレット等）
 * - document/window レベルのイベント（scroll, resize, keydown）
 * - カスタムイベントのリスニング
 * - ドラッグ操作のグローバルイベント
 *
 * 設計:
 * - handler を ref で保持してクロージャ問題を回避
 * - ElementEventMap / WindowEventMap / DocumentEventMap の型を使って型安全に
 * - SSR 対応（サーバーサイドでは何もしない）
 */

import { useEffect, useRef, RefObject } from "react";

// オーバーロード: Window イベント
export function useEventListener<K extends keyof WindowEventMap>(
  eventName: K,
  handler: (event: WindowEventMap[K]) => void,
  element?: undefined,
  options?: AddEventListenerOptions,
): void;

// オーバーロード: HTML 要素イベント
export function useEventListener<
  K extends keyof HTMLElementEventMap,
  T extends HTMLElement = HTMLDivElement,
>(
  eventName: K,
  handler: (event: HTMLElementEventMap[K]) => void,
  element: RefObject<T>,
  options?: AddEventListenerOptions,
): void;

// オーバーロード: Document イベント
export function useEventListener<K extends keyof DocumentEventMap>(
  eventName: K,
  handler: (event: DocumentEventMap[K]) => void,
  element: RefObject<Document>,
  options?: AddEventListenerOptions,
): void;

/**
 * イベントリスナーを React ライフサイクルに安全に登録する
 *
 * @param eventName - イベント名
 * @param handler - ハンドラ関数（毎回最新の値を参照できる）
 * @param element - 対象要素の ref（省略時は window）
 * @param options - addEventListener のオプション
 *
 * @example
 * // Escape キーでモーダルを閉じる
 * useEventListener("keydown", (e) => {
 *   if (e.key === "Escape") closeModal();
 * });
 *
 * @example
 * // 特定要素のクリックを監視
 * const buttonRef = useRef<HTMLButtonElement>(null);
 * useEventListener("click", handleClick, buttonRef);
 */
export function useEventListener<
  KW extends keyof WindowEventMap,
  KH extends keyof HTMLElementEventMap,
  KD extends keyof DocumentEventMap,
  T extends HTMLElement | void = void,
>(
  eventName: KW | KH | KD,
  handler: (event: WindowEventMap[KW] | HTMLElementEventMap[KH] | DocumentEventMap[KD] | Event) => void,
  element?: RefObject<T>,
  options?: AddEventListenerOptions,
): void {
  const savedHandler = useRef(handler);

  useEffect(() => {
    savedHandler.current = handler;
  });

  useEffect(() => {
    const target = element?.current ?? window;
    if (!target || !target.addEventListener) return;

    const listener = (event: Event) => savedHandler.current(event as never);
    target.addEventListener(eventName, listener, options);
    return () => target.removeEventListener(eventName, listener, options);
  }, [eventName, element, options?.capture, options?.once, options?.passive]);
}

// 使用例:
// // Cmd/Ctrl+K でコマンドパレットを開く
// useEventListener("keydown", (e) => {
//   if ((e.metaKey || e.ctrlKey) && e.key === "k") {
//     e.preventDefault();
//     openCommandPalette();
//   }
// });
//
// // スクロール位置を追跡
// useEventListener("scroll", () => setScrollY(window.scrollY), undefined, { passive: true });
