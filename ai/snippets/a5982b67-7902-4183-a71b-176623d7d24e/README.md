# Google Calendar の同期トークンと差分取り込み

ID: a5982b67-7902-4183-a71b-176623d7d24e
Revision: 1
Fingerprint: d0355be03531892934e6cb6b662f1c50ca417203088376c2f95f609b3cd8dd18

## 用途
予定をページングし、最終ページの同期トークンと変更を返す。410 は全件同期し直し、繰り返し予定の取消例外を保持する。
- Google Calendar の同期トークンと差分取り込みが必要な案件の実装で。
- 予定をページングし、最終ページの同期トークンと変更を返す。410 は全件同期し直し、繰り返し予定の取消例外を保持する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- googleCalendarSync.ts
- googleApi.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル googleCalendarSync.ts、googleApi.ts を同じフォルダへ配置し、import パスを調整する。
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
- カレンダー別に変更とトークンを同時保存し、mode が full のときはローカルの該当スナップショットを置換する。展開済みの繰り返し予定と日時範囲フィルターは対象外。最大 200 ページ。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/googleCalendarSync.ts",
    "commit": null,
    "sha256": "c799ede782c8c6e63a487719de85e8ea89e6525176d3cb000935c8513dc4410f",
    "modified": false
  },
  "provenance": [
    {
      "file": "googleCalendarSync.ts",
      "path": "scripts/catalog/biz-library/googleCalendarSync.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "googleApi.ts",
      "path": "scripts/catalog/biz-library/googleApi.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
