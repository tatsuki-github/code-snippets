# Webhook 配信（署名・再試行間隔・安全な宛先・結果の分類）

ID: a5624dfa-1d23-42e7-a142-19b751822095
Revision: 1
Fingerprint: 77954b509467a98a599568e4d7e83e34fea94746effe2820569a3fdb7a8daa81

## 用途
顧客のサーバーへ署名つきで Webhook を送る。Stripe 互換の署名、https の公開アドレスのみ、リダイレクト非追従、タイムアウト、再試行する失敗としない失敗の分類、再試行の間隔(ゆらぎつき)。
- Webhook 配信（署名・再試行間隔・安全な宛先・結果の分類）が必要な案件の実装で。
- 顧客のサーバーへ署名つきで Webhook を送る。Stripe 互換の署名、https の公開アドレスのみ、リダイレクト非追従、タイムアウト、再試行する失敗としない失敗の分類、再試行の間隔(ゆらぎつき)。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- webhookDelivery.ts
- safeUrl.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル webhookDelivery.ts、safeUrl.ts を同じフォルダへ配置し、import パスを調整する。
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
- 配信状況の保存・定期実行・手動再送は呼び出し側で作る。受信側は x-webhook-id で重複を除く（同じイベントが複数回届く前提）。署名は再送のたびに作り直す。宛先の登録時と送信直前の両方で検査し、秘密鍵は顧客ごとに別の値にしてローテーションできるようにする。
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
    "path": "scripts/catalog/biz-library/webhookDelivery.ts",
    "commit": null,
    "sha256": "2f2bbc382357b095ba3d1953a90cdc012eea6047eb4c1be4b636df16e271e0b6",
    "modified": false
  },
  "provenance": [
    {
      "file": "webhookDelivery.ts",
      "path": "scripts/catalog/biz-library/webhookDelivery.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "safeUrl.ts",
      "path": "scripts/catalog/biz-library/safeUrl.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
