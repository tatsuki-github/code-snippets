# 品質評価用チャットログの仮名化と連絡先マスク

ID: 12a97889-bfc0-4c27-8665-74a86894b4ec
Revision: 2
Fingerprint: 0cd495c70ba6a64d65b0523797cac2240132fe7b087c0b0c8b9d582a80039b26

## 用途
同じ評価エクスポート内だけで発言者を関連付け、別テナントのログと連絡先を除きます。
- 品質評価用チャットログの仮名化と連絡先マスクが必要な案件の実装で。
- 同じ評価エクスポート内だけで発言者を関連付け、別テナントのログと連絡先を除きます。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- chatExportPseudonyms.ts
- piiMask.ts
- webhookSignature.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル chatExportPseudonyms.ts、piiMask.ts、webhookSignature.ts を同じフォルダへ配置し、import パスを調整する。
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
- エクスポートごとに異なる秘密鍵を使います。仮名化したログにも機密記述が残り得るため保管権限を管理します。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（chatExportPseudonyms.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/chatExportPseudonyms.ts",
    "commit": null,
    "sha256": "74d6fe1a3152f3e9fa6b0c11605298e49505a47b069a77281fe037e6f284ca2f",
    "modified": false
  },
  "provenance": [
    {
      "file": "chatExportPseudonyms.ts",
      "path": "scripts/catalog/biz-library/chatExportPseudonyms.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "piiMask.ts",
      "path": "scripts/catalog/biz-library/piiMask.ts",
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
