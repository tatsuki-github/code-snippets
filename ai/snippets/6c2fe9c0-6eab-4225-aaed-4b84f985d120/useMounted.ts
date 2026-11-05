/**
 * useMounted — クライアントサイドのマウント状態を検出する Hook
 *
 * 用途:
 * - SSR（Next.js 等）でクライアントのみのコードを安全に実行
 * - ハイドレーションのミスマッチを防ぐ
 * - window / document / localStorage など、サーバーで未定義な API の利用を遅延
 *
 * 設計:
 * - useEffect は必ずクライアントでのみ実行されるため、
 *   mounted が true = クライアント確定
 * - useIsClient は SSR のハイドレーション安全性のために推奨パターン
 */

import { useEffect, useState } from "react";

// ================================================================
// useMounted — マウント済みかどうか
// ================================================================

/**
 * コンポーネントがクライアントでマウントされているかを返す
 *
 * @example
 * // SSR でクラッシュしうるコンポーネントを安全にレンダリング
 * const isMounted = useMounted();
 * if (!isMounted) return null; // サーバーではスキップ
 * return <ClientOnlyComponent />;
 */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return mounted;
}

// ================================================================
// useIsClient — クライアントサイドかどうか（エイリアス）
// ================================================================

/**
 * クライアントサイドで実行中かどうかを返す（useMounted のエイリアス）
 *
 * 命名の好みで使い分けてください。
 *
 * @example
 * const isClient = useIsClient();
 * return (
 *   <div>
 *     {isClient && <ThemeToggle />}
 *   </div>
 * );
 */
export const useIsClient = useMounted;

// ================================================================
// useHasMounted — ref ベース（再レンダリングしない版）
// ================================================================

/**
 * マウント状態を ref で追跡する（state 更新による再レンダリングなし）
 *
 * マウント後の非同期処理でステート更新が安全かどうかを確認する用途に使う。
 *
 * @example
 * const isMountedRef = useIsMountedRef();
 * useEffect(() => {
 *   fetchData().then(data => {
 *     if (isMountedRef.current) {
 *       setData(data); // アンマウント後の setState を防ぐ
 *     }
 *   });
 * }, []);
 */
export function useIsMountedRef(): React.MutableRefObject<boolean> {
  const isMounted = { current: false } as React.MutableRefObject<boolean>;

  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  return isMounted;
}

// 使用例:
// // SSR 対応コンポーネント
// function ThemeToggle() {
//   const isMounted = useMounted();
//   if (!isMounted) return <div className="w-8 h-8" />; // ハイドレーション用プレースホルダー
//   return <button onClick={toggleTheme}>{currentTheme}</button>;
// }
//
// // アンマウント後の setState を防ぐ
// const isMountedRef = useIsMountedRef();
// useEffect(() => {
//   fetch("/api/data")
//     .then(r => r.json())
//     .then(data => { if (isMountedRef.current) setData(data); });
// }, []);
