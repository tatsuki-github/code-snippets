# LINE Bot（Webhook・返信・分割送信）

ID: dfa6caeb-2b50-46b0-bc29-6b231c02d67c
Revision: 4
Fingerprint: e2201549a1f4864696262528b0aa564dbbc284e18ea3f55d4ee9902b09f95273

## 用途
LINE Messaging API の Webhook 受信イベント抽出、返信/プッシュ、UTF-16 の 5000 コード単位・5 件制限に合わせた分割。
- LINE Bot（Webhook・返信・分割送信）が必要な案件の実装で。
- LINE Messaging API の Webhook 受信イベント抽出、返信/プッシュ、UTF-16 の 5000 コード単位・5 件制限に合わせた分割。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- lineBot.ts
- webhookSignature.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル lineBot.ts、webhookSignature.ts を同じフォルダへ配置し、import パスを調整する。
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
- 実際の LINE チャネルとの接続は未検証（API 仕様に基づき fetch モックで検証）。再送イベントは webhookEventId で重複排除すること。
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
    "path": "scripts/catalog/biz-library/lineBot.ts",
    "commit": null,
    "sha256": "6d9ffd4257df352bcdbf712f16363c391c72bba209a1a38fe6e67583c3ac8162",
    "modified": false
  },
  "provenance": [
    {
      "file": "lineBot.ts",
      "path": "scripts/catalog/biz-library/lineBot.ts",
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
