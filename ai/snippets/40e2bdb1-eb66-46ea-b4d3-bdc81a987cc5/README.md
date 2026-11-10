# JUnit XML の入れ子スイート集計とCI判定

ID: 40e2bdb1-eb66-46ea-b4d3-bdc81a987cc5
Revision: 1
Fingerprint: 1ade4e0eccca642cbfb5e8c42076cf301ff21e6a686fd36c0f322a85dfeb9863

## 用途
複数のJUnit XMLを読み、実際のtestcaseから成功・失敗・エラー・スキップを集計します。
- JUnit XML の入れ子スイート集計とCI判定が必要な案件の実装で。
- 複数のJUnit XMLを読み、実際のtestcaseから成功・失敗・エラー・スキップを集計します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- junitSummary.ts
- xmlLite.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル junitSummary.ts、xmlLite.ts を同じフォルダへ配置し、import パスを調整する。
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
- pytestなどのtestsuiteとtestsuites形式を対象にします。再実行の結果をまとめる場合は、利用先で集計対象のファイルを選びます。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: unverified
未確認

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/junitSummary.ts",
    "commit": null,
    "sha256": "6fc39f5818fe4fa1d0de4a16a52ca2050c69884b602f14f44e6b406f70f0dd42",
    "modified": false
  },
  "provenance": [
    {
      "file": "junitSummary.ts",
      "path": "scripts/catalog/biz-library/junitSummary.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "xmlLite.ts",
      "path": "scripts/catalog/biz-library/xmlLite.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
