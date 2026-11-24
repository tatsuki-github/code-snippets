# 外部ソート（メモリに乗らない巨大ファイルの並べ替え・重複除去）

ID: d24142b6-5a83-4001-8ca8-65939f2520e1
Revision: 1
Fingerprint: 67c6c1bea1b4be44e86bfa91fd3ed977cf5410b766dd6af3fd93fc16ec4533bf

## 用途
巨大な NDJSON・CSV・ログを一定件数ずつ並べ替えて一時ファイルに書き、k-way マージで 1 本にする。安定ソート・降順・複合キー・重複キーの除去・見出し行の保持に対応し、一時ファイルは失敗時も消す。
- 外部ソート（メモリに乗らない巨大ファイルの並べ替え・重複除去）が必要な案件の実装で。
- 巨大な NDJSON・CSV・ログを一定件数ずつ並べ替えて一時ファイルに書き、k-way マージで 1 本にする。安定ソート・降順・複合キー・重複キーの除去・見出し行の保持に対応し、一時ファイルは失敗時も消す。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- fs: 対応バージョン未確認 (builtin) 標準ライブラリ。
- os: 対応バージョン未確認 (builtin) 標準ライブラリ。
- path: 対応バージョン未確認 (builtin) 標準ライブラリ。
- events: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- externalSort.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル externalSort.ts を同じフォルダへ配置し、import パスを調整する。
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
- 行の区切りは改行（引用符の中に改行を含む CSV は csvStream で 1 行ずつにしてから渡す）。一時ファイルは入力と同程度のディスクを使う。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（externalSort.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/externalSort.ts",
    "commit": null,
    "sha256": "dd8e460d2fb57df3f3c6c098599f47c87e3e764ad7d3fc68b81dde06712b9427",
    "modified": false
  },
  "provenance": [
    {
      "file": "externalSort.ts",
      "path": "scripts/catalog/pc-library/externalSort.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
