# 隔離ジョブ成果物の内容と提出先照合

ID: 998ba578-d048-4371-8a04-61f43ded4e92
Revision: 2
Fingerprint: 37166f7fd53a9949d9489fb887cb021cd7f0f5519825c85b9e2b9e1e1eacda06

## 用途
実行ID・成果物名・MIME・バイト列を許可された出力宣言と照合します。
- 隔離ジョブ成果物の内容と提出先照合が必要な案件の実装で。
- 実行ID・成果物名・MIME・バイト列を許可された出力宣言と照合します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- sandboxOutputContentVerification.ts
- ociBlobDescriptorVerify.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル sandboxOutputContentVerification.ts、ociBlobDescriptorVerify.ts を同じフォルダへ配置し、import パスを調整する。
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
- 宣言は実行台帳で管理します。MIMEはファイル型を判別した後に渡し、受け渡し先のストレージでも上限を適用します。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（sandboxOutputContentVerification.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/sandboxOutputContentVerification.ts",
    "commit": null,
    "sha256": "2fc32abce3312d1abccd7b61a531078d662ce20f69f1a5ea3b27144eedd48e72",
    "modified": false
  },
  "provenance": [
    {
      "file": "sandboxOutputContentVerification.ts",
      "path": "scripts/catalog/biz-library/sandboxOutputContentVerification.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "ociBlobDescriptorVerify.ts",
      "path": "scripts/catalog/biz-library/ociBlobDescriptorVerify.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
