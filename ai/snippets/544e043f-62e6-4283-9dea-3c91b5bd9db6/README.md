# Google Apps Script: シートの読み書きと Web API

ID: 544e043f-62e6-4283-9dea-3c91b5bd9db6
Revision: 6
Fingerprint: 98b8da54b46d5cd24d0aaca5acc849eac7e726d661ab2a7bc3a6513b7dfdc153

## 用途
スプレッドシートをテーブルとして読み書きし、排他制御つき追記と doPost の簡易 Web API を提供する。
- Google Apps Script: シートの読み書きと Web APIが必要な案件の実装で。
- スプレッドシートをテーブルとして読み書きし、排他制御つき追記と doPost の簡易 Web API を提供する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Google Apps Script プロジェクトへ貼り付ける。

## 配置する実装
- gasSheets.js

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル gasSheets.js を同じフォルダへ配置し、import パスを調整する。
3. example.js を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.js

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- GAS 環境の API はスタブで検証（実環境の実行は未確認）。Web アプリは「全員がアクセス可」で公開する場合、本文のトークン照合が唯一の認証になる点に注意。クォータに注意。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.js）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/gasSheets.js",
    "commit": null,
    "sha256": "bb7595febf5ea26f9bda1326b138eefa31147eda92af548fe3006536169d1aeb",
    "modified": false
  },
  "provenance": [
    {
      "file": "gasSheets.js",
      "path": "scripts/catalog/biz-library/gasSheets.js",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
