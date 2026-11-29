# BED 区間の重複を除いたターゲット被覆集計

ID: 1eafdacc-4e9c-4c71-baae-220bae93d54d
Revision: 2
Fingerprint: d58246b7a6d8359de0260702ce6b112ba0b46304839c6ed5c020c81d305714c5

## 用途
BED3の0始まり半開区間を重ね、指定領域に含まれる塩基数を二重計上せずに求めます。
- BED 区間の重複を除いたターゲット被覆集計が必要な案件の実装で。
- BED3の0始まり半開区間を重ね、指定領域に含まれる塩基数を二重計上せずに求めます。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- bedIntervalCoverage.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル bedIntervalCoverage.ts を同じフォルダへ配置し、import パスを調整する。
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
- 既に同じ参照ゲノムへ整列したBED3が対象です。染色体名の別表記やゲノム版の変換は利用先で行います。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（bedIntervalCoverage.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/bedIntervalCoverage.ts",
    "commit": null,
    "sha256": "560779287b6c7ae14cab13d3be3df1682d6749f8645de67702bef41e38d08699",
    "modified": false
  },
  "provenance": [
    {
      "file": "bedIntervalCoverage.ts",
      "path": "scripts/catalog/biz-library/bedIntervalCoverage.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
