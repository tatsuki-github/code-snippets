# 和暦と西暦の相互変換

ID: afd03f19-44b0-435a-b398-8c5f52ac2953
Revision: 4
Fingerprint: 399b96571e6b5739bb69afb30429a9849ae2a11236ddf3329e8dd258d37c0ce7

## 用途
令和・平成・昭和・大正・明治（1873 年以降）の和暦と西暦を変換する。元年・表記ゆれ対応。
- 和暦と西暦の相互変換が必要な案件の実装で。
- 令和・平成・昭和・大正・明治（1873 年以降）の和暦と西暦を変換する。元年・表記ゆれ対応。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- wareki.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル wareki.ts を同じフォルダへ配置し、import パスを調整する。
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
- 1873-01-01 より前は未対応。元号の改元日の境界は公式の日付を使用している。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（wareki.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v22.23.4; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/wareki.ts",
    "commit": null,
    "sha256": "83faf152ce0aed2ca508b2c145e068f83285a43bccdcc92468619d66eefa14fd",
    "modified": false
  },
  "provenance": [
    {
      "file": "wareki.ts",
      "path": "scripts/catalog/biz-library/wareki.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
