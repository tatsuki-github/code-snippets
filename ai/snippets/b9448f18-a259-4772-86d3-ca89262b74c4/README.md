# LLM の構造化出力（JSON 抽出・検証・再生成）

ID: b9448f18-a259-4772-86d3-ca89262b74c4
Revision: 4
Fingerprint: 1e5a902bd15db44838df87eda0b8d5585698360354eb456c3db19b7d6bba56b7

## 用途
LLM 出力から JSON を取り出して JSON Schema 互換の検証を行い、不正なら誤りを伝えて再生成する。
- LLM の構造化出力（JSON 抽出・検証・再生成）が必要な案件の実装で。
- LLM 出力から JSON を取り出して JSON Schema 互換の検証を行い、不正なら誤りを伝えて再生成する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- structuredOutput.ts
- claudeClient.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル structuredOutput.ts、claudeClient.ts を同じフォルダへ配置し、import パスを調整する。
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
- 対応するスキーマ機能は主要なものに限る（oneOf/$ref 等は未対応）。ツール利用による強制 JSON 出力の方が堅牢な場合がある。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/structuredOutput.ts",
    "commit": null,
    "sha256": "f17878e9826a546aa374a79f275c5d1d94628c1aaad216020206e8ca454b624c",
    "modified": false
  },
  "provenance": [
    {
      "file": "structuredOutput.ts",
      "path": "scripts/catalog/biz-library/structuredOutput.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "claudeClient.ts",
      "path": "scripts/catalog/biz-library/claudeClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
