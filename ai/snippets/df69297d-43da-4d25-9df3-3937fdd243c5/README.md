# 冪等なメッセージ消費（受信箱パターン・重複配信の排除・処理中のリース・失敗時の再処理）

ID: df69297d-43da-4d25-9df3-3937fdd243c5
Revision: 2
Fingerprint: 61c4f945a3982b95211d1f940470e51761a997357f1e97273bc9056efea162d4

## 用途
Kafka・RabbitMQ・SQS・Pub/Sub など少なくとも 1 回届く配信で、同じメッセージ ID の二重処理を防ぐ。処理中・完了を記録し、失敗したら記録を消して再配信でやり直せる。保存先は InboxStore を実装して差し替える。
- 冪等なメッセージ消費（受信箱パターン・重複配信の排除・処理中のリース・失敗時の再処理）が必要な案件の実装で。
- Kafka・RabbitMQ・SQS・Pub/Sub など少なくとも 1 回届く配信で、同じメッセージ ID の二重処理を防ぐ。処理中・完了を記録し、失敗したら記録を消して再配信でやり直せる。保存先は InboxStore を実装して差し替える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- idempotentConsumer.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル idempotentConsumer.ts を同じフォルダへ配置し、import パスを調整する。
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
- メモリ版は単一プロセス用。複数台では DB の一意制約や Redis で InboxStore を実装する。副作用と完了記録を同じトランザクションに入れられない場合、handler 自身も冪等にする（完了記録の直前で落ちると再実行される）。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（idempotentConsumer.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/idempotentConsumer.ts",
    "commit": null,
    "sha256": "606a1fc4700d333fe2eb3c960546c2b590a6307b75bb4590ac857cdae9a7a136",
    "modified": false
  },
  "provenance": [
    {
      "file": "idempotentConsumer.ts",
      "path": "scripts/catalog/biz-library/idempotentConsumer.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
