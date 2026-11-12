# LINE プッシュ通知の Retry Key つき再試行

ID: d2dd0203-3fab-4cb0-b8c4-2ace1bb4b88e
Revision: 1
Fingerprint: 1a1c3662d2f6d7197187a1f0b414e244d29a1206d4f3aab2481384f0cd0bbdbe

## 用途
永続化済みの同一 UUID と本文で LINE プッシュを再試行する。24 時間の有効期間を守り、409 の受理済みリクエスト ID を区別する。
- LINE プッシュ通知の Retry Key つき再試行が必要な案件の実装で。
- 永続化済みの同一 UUID と本文で LINE プッシュを再試行する。24 時間の有効期間を守り、409 の受理済みリクエスト ID を区別する。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- linePushRetry.ts
- lineBot.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル linePushRetry.ts、lineBot.ts を同じフォルダへ配置し、import パスを調整する。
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
- 初回送信前に宛先・本文・キー・初回時刻を保存する。プラットフォームの受理を返す。相手への到達確認、送信キューの永続化、複数ジョブのレート制御は対象外。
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
    "path": "scripts/catalog/biz-library/linePushRetry.ts",
    "commit": null,
    "sha256": "09b91825a9e50570e3637dc0847af6bf0be21096fee72a3adb1f487b5fec9f32",
    "modified": false
  },
  "provenance": [
    {
      "file": "linePushRetry.ts",
      "path": "scripts/catalog/biz-library/linePushRetry.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "lineBot.ts",
      "path": "scripts/catalog/biz-library/lineBot.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
