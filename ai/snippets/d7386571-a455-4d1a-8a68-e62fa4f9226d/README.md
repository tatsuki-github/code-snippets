# Search Console Search Analytics の行オフセット取得

ID: d7386571-a455-4d1a-8a68-e62fa4f9226d
Revision: 2
Fingerprint: 5d2479df3b134d352f68e36b5c8a857568c2dd1f33305d9698223a1178b285cf

## 用途
Search ConsoleのSearch Analyticsを行オフセットで取得し、APIから得られる行をまとめます。
- Search Console Search Analytics の行オフセット取得が必要な案件の実装で。
- Search ConsoleのSearch Analyticsを行オフセットで取得し、APIから得られる行をまとめます。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- searchConsoleRows.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル searchConsoleRows.ts を同じフォルダへ配置し、import パスを調整する。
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
- Search Analyticsは上位データのみを返すことがあるため、結果を検索全体の完全な集計とみなしません。期間・プロパティ・ディメンション・認証は呼び出し側が固定します。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（searchConsoleRows.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/searchConsoleRows.ts",
    "commit": null,
    "sha256": "66b937ef42e34f9eda81caeca013a4ff5965921f5cf03f7922a53a08e390d92d",
    "modified": false
  },
  "provenance": [
    {
      "file": "searchConsoleRows.ts",
      "path": "scripts/catalog/biz-library/searchConsoleRows.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
