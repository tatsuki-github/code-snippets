# 郵便番号の検証と住所検索

ID: ad4c9706-247d-48bf-952a-784727b13e40
Revision: 2
Fingerprint: ee367b6d25dd837e546de6c4964da3cd86724fa124727c0f5c8981af89bd8867

## 用途
郵便番号の正規化・検証・整形と、zipcloud API による住所候補の検索。
- 郵便番号の検証と住所検索が必要な案件の実装で。
- 郵便番号の正規化・検証・整形と、zipcloud API による住所候補の検索。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- postalCode.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル postalCode.ts を同じフォルダへ配置し、import パスを調整する。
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
- 住所検索は外部の無料 API（zipcloud）に依存する。障害・仕様変更・利用制限に備え、手入力へフォールバックできる設計にする。業務利用では提供元の利用規約を確認する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（postalCode.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/postalCode.ts",
    "commit": null,
    "sha256": "fec53404d0805fbd6ed2c956177c61de381a5282b5c5c0a2af66510089ff24f8",
    "modified": false
  },
  "provenance": [
    {
      "file": "postalCode.ts",
      "path": "scripts/catalog/biz-library/postalCode.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
