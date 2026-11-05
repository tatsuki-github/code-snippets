/** `/prv/new` および `/prv/[slug]/edit` のクエリ `error` / `message` を人が読める文にする */
export function privateFormErrorMessage(searchParams: {
  error?: string;
  message?: string;
}): string | null {
  const code = searchParams.error;
  if (!code) return null;
  if (code === "blocks_db" && searchParams.message) {
    try {
      return decodeURIComponent(searchParams.message);
    } catch {
      return "ブロック内のデータベース ID が無効です。";
    }
  }
  const map: Record<string, string> = {
    title: "タイトルを入力してください。",
    slug: "スラッグは英小文字・数字・ハイフンのみで指定してください。",
    slug_reserved: "このスラッグはシステム用のため使えません。別の値を指定してください。",
    slug_dup: "同じスラッグのページが既に存在します。",
    blocks: "ブロックを 1〜20 件にしてください。各ブロックに有効なデータベースと表示形式が必要です。",
    blocks_db: "ブロック内のデータベース ID が無効です。",
    save: "保存に失敗しました。もう一度お試しください。",
    missing: "必要な情報が不足しています。",
    notfound: "対象の非公開ページが見つかりません。",
  };
  return map[code] ?? "入力内容を確認してください。";
}
