# AIエージェントの承認を操作・担当者・引数へ暗号的に束縛

ID: 739209cd-cc89-490e-a954-0518bf4a1802
Revision: 2
Fingerprint: 2242a1d01bc2cf0ae534a58e125e0025d6b03c0b45173c1004245d2ccb1c3771

## 用途
人が承認した操作を署名し、操作実行時に担当者・期限・変更されていない引数を照合します。
- AIエージェントの承認を操作・担当者・引数へ暗号的に束縛が必要な案件の実装で。
- 人が承認した操作を署名し、操作実行時に担当者・期限・変更されていない引数を照合します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) 標準ライブラリ。
- Node.js 20 以上。

## 配置する実装
- agentActionGrant.ts
- canonicalJson.ts
- webhookSignature.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル agentActionGrant.ts、canonicalJson.ts、webhookSignature.ts を同じフォルダへ配置し、import パスを調整する。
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
- 発行は本人確認と承認が済んだサーバーで行います。grantIdの一度限りの消費を実行記録と原子的に処理します。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（agentActionGrant.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/agentActionGrant.ts",
    "commit": null,
    "sha256": "45ee333b8b9ffc941f7ec9a34d7ef35e1ae8b38d4aa5e3693cd94552e63e836b",
    "modified": false
  },
  "provenance": [
    {
      "file": "agentActionGrant.ts",
      "path": "scripts/catalog/biz-library/agentActionGrant.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "canonicalJson.ts",
      "path": "scripts/catalog/biz-library/canonicalJson.ts",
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
