# 依存関係の脆弱性検査の判定（npm audit / pip-audit・深刻度の基準・期限つきの例外・PR 向けの表）

ID: 896529f7-4c4f-4371-aa5c-ec48dbbd79f9
Revision: 2
Fingerprint: cf42ff798d269faad403d6cf01c7749077eb5f0bea30f5f911fa3e0f717894be

## 用途
npm audit --json と pip-audit -f json の結果を読み、深刻度の基準以上のものがあれば CI を失敗させる。すぐ直せないものは理由と期限つきの例外でだけ認め、期限切れ・書き方の誤り・長すぎる期限はかえって失敗にする。使われなくなった例外も知らせ、プルリクエストに貼れる Markdown の表を作る。
- 依存関係の脆弱性検査の判定（npm audit / pip-audit・深刻度の基準・期限つきの例外・PR 向けの表）が必要な案件の実装で。
- npm audit --json と pip-audit -f json の結果を読み、深刻度の基準以上のものがあれば CI を失敗させる。すぐ直せないものは理由と期限つきの例外でだけ認め、期限切れ・書き方の誤り・長すぎる期限はかえって失敗にする。使われなくなった例外も知らせ、プルリクエストに貼れる Markdown の表を作る。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- dependencyAudit.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル dependencyAudit.ts を同じフォルダへ配置し、import パスを調整する。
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
- pip-audit の結果には深刻度が無い（moderate 相当として数える。必要なら OSV で引いて埋める）。到達しないコードかどうかの判定はしない（例外の理由に書く）。npm audit は 0 以外で終わるので CI では || true で続ける。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（dependencyAudit.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/dependencyAudit.ts",
    "commit": null,
    "sha256": "ab02c42e5814ee4195527b049e45cf56ef0d63873cf37e809de36d1793655e0b",
    "modified": false
  },
  "provenance": [
    {
      "file": "dependencyAudit.ts",
      "path": "scripts/catalog/biz-library/dependencyAudit.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
