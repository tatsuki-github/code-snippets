# Cloudflare Workers の Cron Triggers と Queues の同居（export default の fetch / scheduled / queue：cron の文字列で処理を選ぶ・zod で検証したジョブを send / sendBatch で積む・メッセージごとの ack / retry と指数バックオフ・ポイズンメッセージ・並列数の制限）

ID: 6e0a491b-aba8-4171-8829-0473c75bfa49
Revision: 1
Fingerprint: ebcbf54d320eb50717387c8a73241cae378aa0e5f890ed44eaee42231c26a5f7

## 用途
defineWorker() で Hono アプリ（fetch）・Cron Triggers（scheduled）・Queues の consumer（queue）を 1 つの Worker にまとめる。scheduled は controller.cron の文字列で処理を選び、ジョブは zod の判別共用体で検証して send（1 件）か sendBatch（100 件ずつ）で積み、consumer はメッセージごとに ack / retry（指数バックオフの delaySeconds）し、形式が不正なものは ack して捨て、同時に処理する数を絞る。
- Cloudflare Workers（Hono / D1）を新しい案件に組み込むときの土台として。
- defineWorker() で Hono アプリ（fetch）・Cron Triggers（scheduled）・Queues の consumer（queue）を 1 つの Worker にまとめる。scheduled は controller.cron の文字列で処理を選び、ジョブは zod の判別共用体で検証して send（1 件）か sendBatch（100 件ずつ）で積み、consumer はメッセージごとに ack / retry（指数バックオフの delaySeconds）し、形式が不正なものは ack して捨て、同時に処理する数を絞る。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: universal; SSR: compatible
- hono: ^4.13.0 (runtime) fetch ハンドラーの Hono アプリ（POST /jobs を足す）。
- @cloudflare/workers-types: ^5.20261128.0 (runtime) Queue・MessageBatch・ScheduledController・ExecutionContext の型（import type だけ。npm install -D で入れる）。
- zod: ^4.6.7 (runtime) ジョブのメッセージの検証（判別共用体）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install hono zod @cloudflare/workers-types。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- workerCronQueue.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. workerCronQueue.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（workerCronQueue.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.ts

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- Queues は Workers Paid プランで使える。配信は少なくとも 1 回なので、ハンドラーは冪等にする（同じメッセージが 2 回来る）。max_retries を超えたメッセージは consumer の dead_letter_queue に移る（キューは先に作る）。1 メッセージは 128 KB まで、sendBatch は 100 件・合計 256 KB まで。Cron の時刻は UTC（日本時間 03:00 は 0 18 * * *）で、wrangler.json の triggers.crons と crons のキーの文字列を完全に一致させる（未登録の cron は例外にしてある）。POST /jobs には認証が付いていないので、本番では honoWorkerApi の認証ミドルウェアなどを掛ける。triggers と queues の設定は wrangler.json に足す（ファイルの先頭のコメントに例）。
- 同梱テスト（vitest。送ったものを記録する偽の Queue・ScheduledController・ack / retry を記録する偽の MessageBatch で 3 つのハンドラーを直接呼ぶ）で fetch の受け渡し、POST /jobs の検証と send / sendBatch、100 件ずつの分割、cron の文字列での振り分けと未登録の例外、成功の ack・失敗の指数バックオフの retry・形式の不正の ack、並列数の制限、待ち時間の上限を確認。hono 4.13.23・zod 4.6.7・Node 22 で実行。wrangler dev --test-scheduled・本物の Queues での動作は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（workerCronQueue.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/workers/workerCronQueue.ts",
    "commit": null,
    "sha256": "cfcc7638c956ed8548e961f7a804e222ea49d2a5382af0aff34167c12c885024",
    "modified": false
  },
  "provenance": [
    {
      "file": "workerCronQueue.ts",
      "path": "scripts/catalog/stack-library/workers/workerCronQueue.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
