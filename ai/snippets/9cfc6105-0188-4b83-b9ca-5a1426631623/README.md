# App Store Connect 売上レポートのTSV取り込みと純ユニット集計

ID: 9cfc6105-0188-4b83-b9ca-5a1426631623
Revision: 1
Fingerprint: 451abc1c7979b099d876734108665c10629fdf1550de77660c270a1f33d87ede

## 用途
App Store ConnectのSales and Trendsレポートから、SKUと国ごとの正負のUnitsを集計します。
- App Store Connect 売上レポートのTSV取り込みと純ユニット集計が必要な案件の実装で。
- App Store ConnectのSales and Trendsレポートから、SKUと国ごとの正負のUnitsを集計します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- appStoreSalesUnits.ts
- csv.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル appStoreSalesUnits.ts、csv.ts を同じフォルダへ配置し、import パスを調整する。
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
- 解凍・UTF-8デコード済みのSummary Sales Reportが対象です。対象商品種別の選択は利用先で行います。Unitsは金額や純ダウンロード数とは別の指標です。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/appStoreSalesUnits.ts",
    "commit": null,
    "sha256": "159ae6c62da359688a80c1fe6223cdea16befc95891d98223b78a0b591e2569c",
    "modified": false
  },
  "provenance": [
    {
      "file": "appStoreSalesUnits.ts",
      "path": "scripts/catalog/biz-library/appStoreSalesUnits.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "csv.ts",
      "path": "scripts/catalog/biz-library/csv.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
