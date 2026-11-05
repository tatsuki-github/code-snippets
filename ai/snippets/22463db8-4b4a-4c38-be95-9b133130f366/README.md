# RAG 回答生成と引用検証

ID: 22463db8-4b4a-4c38-be95-9b133130f366
Revision: 1
Fingerprint: 679a34b257feecf2437c1105f50ba4464a75f7582e63b58492875d62f830f6c8

## 用途
資料つきプロンプトの構築と、回答中の引用番号の検証（grounded 判定）。検索・生成は注入式。
- RAG 回答生成と引用検証が必要な案件の実装で。
- 資料つきプロンプトの構築と、回答中の引用番号の検証（grounded 判定）。検索・生成は注入式。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- rag.ts
- promptTemplate.ts
- claudeClient.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル rag.ts、promptTemplate.ts、claudeClient.ts を同じフォルダへ配置し、import パスを調整する。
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
- 引用番号の存在確認のみで、回答内容の正しさは保証しない。重要な用途では人手確認・評価データでの測定を行う。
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
    "path": "scripts/catalog/biz-library/rag.ts",
    "commit": null,
    "sha256": "a6fec5be1cefbbb606cc7485dba5079518369ac89673405e9fe1555e0ed9f1bb",
    "modified": false
  },
  "provenance": [
    {
      "file": "rag.ts",
      "path": "scripts/catalog/biz-library/rag.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "promptTemplate.ts",
      "path": "scripts/catalog/biz-library/promptTemplate.ts",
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
