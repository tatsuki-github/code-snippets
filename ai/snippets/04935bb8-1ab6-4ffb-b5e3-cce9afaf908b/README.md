# バックアップの世代管理と古いファイルの整理の計画（直近N個・日・週・月・年ごとの最新・保持期間）

ID: 04935bb8-1ab6-4ffb-b5e3-cce9afaf908b
Revision: 2
Fingerprint: e4f921c7f64b61fea1222ec1b3c61d49ab80d4e3663b72372c5bf1f2cbae9ffc

## 用途
バックアップの世代管理（どれを残しどれを消すか）の計画を作る。restic / Borg と同じ考え方で、直近 N 個・過去の期間・日ごと / 週ごと（ISO 週）/ 月ごと / 年ごとの最新を N 期間分残す。時差（日本は 540 分）、最低限残す個数、未来の時刻（時計のずれ）の保護、古いファイルの削除計画も備える。
- バックアップの世代管理と古いファイルの整理の計画（直近N個・日・週・月・年ごとの最新・保持期間）が必要な案件の実装で。
- バックアップの世代管理（どれを残しどれを消すか）の計画を作る。restic / Borg と同じ考え方で、直近 N 個・過去の期間・日ごと / 週ごと（ISO 週）/ 月ごと / 年ごとの最新を N 期間分残す。時差（日本は 540 分）、最低限残す個数、未来の時刻（時計のずれ）の保護、古いファイルの削除計画も備える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- fs: 対応バージョン未確認 (builtin) 標準ライブラリ。
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- path: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- fsRetention.ts
- fsPlan.ts
- fsScan.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル fsRetention.ts、fsPlan.ts、fsScan.ts を同じフォルダへ配置し、import パスを調整する。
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
- 何も指定しない方針は例外（全部消す事故を防ぐ）。時刻は UTC 基準で tzOffsetMinutes で日の区切りを動かす。計画は fsPlan の delete（ごみ箱へ）。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（fsRetention.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/fsRetention.ts",
    "commit": null,
    "sha256": "0763655350a11dea5a2c9547ba7d8ab3667273dbf2feef450456e702215043d8",
    "modified": false
  },
  "provenance": [
    {
      "file": "fsRetention.ts",
      "path": "scripts/catalog/pc-library/fsRetention.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "fsPlan.ts",
      "path": "scripts/catalog/pc-library/fsPlan.ts",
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
