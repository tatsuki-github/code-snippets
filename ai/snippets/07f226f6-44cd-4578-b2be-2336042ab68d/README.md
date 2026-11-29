# 生成AI回答のブラインドA/B評価と対応表の分離

ID: 07f226f6-44cd-4578-b2be-2336042ab68d
Revision: 3
Fingerprint: 0abd0b5b2b95295d052004f37e482c8b24adeebc6cbac130c19cb563b9f62edb

## 用途
同じ設問の回答をモデル名を伏せてA/Bに並べ、評価者ごとに再現可能な割り当てを作ります。
- 生成AI回答のブラインドA/B評価と対応表の分離が必要な案件の実装で。
- 同じ設問の回答をモデル名を伏せてA/Bに並べ、評価者ごとに再現可能な割り当てを作ります。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- llmBlindReview.ts
- webhookSignature.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル llmBlindReview.ts、webhookSignature.ts を同じフォルダへ配置し、import パスを調整する。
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
- 対応表はサーバー側だけで保管します。回答本文にモデル名が含まれる場合は別途取り除きます。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（llmBlindReview.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/llmBlindReview.ts",
    "commit": null,
    "sha256": "d7f40b070fbc8784163a85d9d019bece2efaca78f9734fad548e3e0abe01842e",
    "modified": false
  },
  "provenance": [
    {
      "file": "llmBlindReview.ts",
      "path": "scripts/catalog/biz-library/llmBlindReview.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "webhookSignature.ts",
      "path": "scripts/catalog/biz-library/webhookSignature.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
