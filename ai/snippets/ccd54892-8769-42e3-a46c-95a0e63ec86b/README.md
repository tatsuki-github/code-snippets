# 重複ファイルの検出と整理の計画（サイズ → 部分ハッシュ → SHA-256。ハードリンクは除外・必ず 1 つ残す）

ID: ccd54892-8769-42e3-a46c-95a0e63ec86b
Revision: 1
Fingerprint: 81536a5a47d584277aad6efb0078782271cfe166f3673ba9fd6c16e68f8492fb

## 用途
中身が同じファイルを見つける。サイズ → 先頭と末尾の部分ハッシュ → 全体の SHA-256 の順に絞り、ハードリンクと空のファイルは対象外、走査後に変わったものは外し、verify で 1 バイトずつの照合もできる。整理の計画は各グループで必ず 1 つ残し（古い・新しい・パスの短い・優先フォルダ）、残りをごみ箱へ移す／別のフォルダへ移す。
- 重複ファイルの検出と整理の計画（サイズ → 部分ハッシュ → SHA-256。ハードリンクは除外・必ず 1 つ残す）が必要な案件の実装で。
- 中身が同じファイルを見つける。サイズ → 先頭と末尾の部分ハッシュ → 全体の SHA-256 の順に絞り、ハードリンクと空のファイルは対象外、走査後に変わったものは外し、verify で 1 バイトずつの照合もできる。整理の計画は各グループで必ず 1 つ残し（古い・新しい・パスの短い・優先フォルダ）、残りをごみ箱へ移す／別のフォルダへ移す。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- fs: 対応バージョン未確認 (builtin) 標準ライブラリ。
- path: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- fsDuplicates.ts
- fsScan.ts
- fsPlan.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル fsDuplicates.ts、fsScan.ts、fsPlan.ts を同じフォルダへ配置し、import パスを調整する。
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
- 全体のハッシュの計算は大きなファイルでは時間がかかる（候補にしぼってから読む）。ごみ箱（.fsplan-trash）は走査から除くこと。計画の実行は fsPlan（取り消せる）。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（fsDuplicates.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/fsDuplicates.ts",
    "commit": null,
    "sha256": "3fe883796a4b7c329a72273dfd995681516fae8b9829123de73158e5d0a29a26",
    "modified": false
  },
  "provenance": [
    {
      "file": "fsDuplicates.ts",
      "path": "scripts/catalog/pc-library/fsDuplicates.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "fsScan.ts",
      "path": "scripts/catalog/pc-library/fsScan.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "fsPlan.ts",
      "path": "scripts/catalog/pc-library/fsPlan.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
