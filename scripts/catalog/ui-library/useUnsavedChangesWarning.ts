/**
 * useUnsavedChangesWarning — 未保存の変更があるとき、ページを閉じる・リロードする・別のサイトへ移動する前にブラウザの確認を出すフック
 *
 * 用途: 入力途中のフォーム・編集画面・長い申込フォーム
 * - dirty が true の間だけ beforeunload を登録する（false に戻る・アンマウントで解除。保存後に確認が出続けない）
 * - 確認の文言はブラウザが決める（コードで変えられない）
 * - アプリ内の画面遷移（SPA のルーター）はブラウザの確認では止まらない。遷移の前に confirmLeave() を呼ぶと、未保存なら window.confirm で確認する
 */
import { useCallback, useEffect } from "react";

export function useUnsavedChangesWarning(dirty: boolean, message = "保存されていない変更があります。このページを離れますか？") {
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = ""; // 古いブラウザ向け
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  /** 画面遷移の前に呼ぶ。未保存でなければ true、未保存なら確認の結果（離れてよければ true）。 */
  const confirmLeave = useCallback(() => !dirty || window.confirm(message), [dirty, message]);
  return { confirmLeave };
}
