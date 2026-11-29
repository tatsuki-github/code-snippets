# フォルダの監視（書き込みが終わるまで待つ・一時ファイルの無視・まとめて通知・順番に処理・サブフォルダ・起動前のファイル）

ID: 1bb6ec80-6c15-4c96-9cbe-54fb2054ecce
Revision: 2
Fingerprint: 3ac44f884277d9f24a1e04c2cb47537a38357ca3d2e57a188208c2c1db396e62

## 用途
フォルダに置かれた・更新されたファイルを、コピーやダウンロードが終わってから（サイズと更新日時が一定時間変わらなくなってから）通知する。fs.watch のイベントと定期的な確認の両方を使うので取りこぼしにくい。一時ファイル（.tmp・.part・.crdownload・~$・.DS_Store）は無視し、同時にできたファイルは 1 回のまとめで渡し、処理は 1 つずつ順番に呼ぶ。サブフォルダ（あとから作られたもの）・起動前からあるファイル（initialScan）・include / ignore・停止時に実行中の処理を待つ close を備える。
- フォルダの監視（書き込みが終わるまで待つ・一時ファイルの無視・まとめて通知・順番に処理・サブフォルダ・起動前のファイル）が必要な案件の実装で。
- フォルダに置かれた・更新されたファイルを、コピーやダウンロードが終わってから（サイズと更新日時が一定時間変わらなくなってから）通知する。fs.watch のイベントと定期的な確認の両方を使うので取りこぼしにくい。一時ファイル（.tmp・.part・.crdownload・~$・.DS_Store）は無視し、同時にできたファイルは 1 回のまとめで渡し、処理は 1 つずつ順番に呼ぶ。サブフォルダ（あとから作られたもの）・起動前からあるファイル（initialScan）・include / ignore・停止時に実行中の処理を待つ close を備える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- fs: 対応バージョン未確認 (builtin) 標準ライブラリ。
- path: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- fsWatch.ts
- fsScan.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル fsWatch.ts、fsScan.ts を同じフォルダへ配置し、import パスを調整する。
3. example.ts を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.ts

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- ネットワークドライブ・一部のコンテナの共有フォルダはイベントが届かないことがあるので、定期的な確認（pollMs）が補う。「書き込み完了」は一定時間の変化なしによる判定で、stableMs より長く止まる書き込みは途中で通知されうる（ファイルの内容の検証は処理側で）。追跡できる数に上限（maxPending）があり、超えた分は onError で知らせる。常駐プロセスで使う前提。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（fsWatch.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/fsWatch.ts",
    "commit": null,
    "sha256": "b6ad839518671a15d1fe6cd1ca7b478abfbaba5679fb18de844244161a8b5bd8",
    "modified": false
  },
  "provenance": [
    {
      "file": "fsWatch.ts",
      "path": "scripts/catalog/pc-library/fsWatch.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "fsScan.ts",
      "path": "scripts/catalog/pc-library/fsScan.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
