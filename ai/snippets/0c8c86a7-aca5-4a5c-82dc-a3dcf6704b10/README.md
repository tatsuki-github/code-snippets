# API の契約テスト（型で照合する matcher・例の値の生成・提供側での再生）

ID: 0c8c86a7-aca5-4a5c-82dc-a3dcf6704b10
Revision: 2
Fingerprint: a96f717e9091f3caa0b470d54eaeb4d9f8bc9cd28efd866c5ea9dffee541d7af

## 用途
利用者側が必要とする応答の形を like / eachLike / regex / integer / iso8601 / uuid / nullable / optional で書き、実際の応答と照合して違いを JSON のパスつきで返す。契約から例の値を組み立ててモック応答に使い、同じ契約を提供側のテストで再生して両者のずれを防ぐ。
- API の契約テスト（型で照合する matcher・例の値の生成・提供側での再生）が必要な案件の実装で。
- 利用者側が必要とする応答の形を like / eachLike / regex / integer / iso8601 / uuid / nullable / optional で書き、実際の応答と照合して違いを JSON のパスつきで返す。契約から例の値を組み立ててモック応答に使い、同じ契約を提供側のテストで再生して両者のずれを防ぐ。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- contractMatch.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル contractMatch.ts を同じフォルダへ配置し、import パスを調整する。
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
- Pact Broker との連携・契約ファイルの共有は含まない（契約は TypeScript のモジュールとして両者で共有する前提）。追加の項目は互換として合格にする（禁じるなら strict で囲む）。日時の照合は形と暦の妥当性だけで、時差の解釈はしない。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（contractMatch.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/contractMatch.ts",
    "commit": null,
    "sha256": "c3fe44228ebdd18da67f6ea879306d819e1d04c69b2f1315062e3fcb8b3562a9",
    "modified": false
  },
  "provenance": [
    {
      "file": "contractMatch.ts",
      "path": "scripts/catalog/biz-library/contractMatch.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
