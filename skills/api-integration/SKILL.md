---
name: api-integration
description: 「外部 API を呼ぶクライアントを作りたい／再試行・タイムアウト・レート制限・ページングを入れたい／API のモックサーバでテストしたい／WebSocket サーバ（リアルタイム通信）を作りたい」という依頼で使う。code-snippets カタログの httpClient・mockServer・wsServer を取得して組み立てる手順と、できないことを示す。
---

# API 連携・リアルタイム通信を作る手順

外部 API は **必ず失敗する**（遅い・落ちる・制限される・同じ要求が 2 回届く）。作る前に「失敗したときに何が起きるか」を決める。とくに **お金・在庫・通知を動かす POST の二重実行** を避ける。

## 部品の選び方

| 依頼 | 部品 | 使い方の要点 |
|---|---|---|
| API クライアント（再試行・タイムアウト・レート制限） | `httpClient` | `createHttpClient({ baseUrl, timeoutMs, retry, rateLimiter, circuitBreaker })` → `get` / `post` … 。GET などは自動で再試行、POST は `idempotencyKey` を付けたときだけ |
| 全件取得（ページング） | `httpClient` の `paginate` | page / offset / cursor / Link ヘッダー。無限ループと `maxPages` を検出して止まる |
| GraphQL | `httpClient` の `graphql` | `errors` があれば `GraphQLError`（部分的な `data` も持つ）。mutation は再試行しない |
| 連続の失敗でいったん呼ぶのをやめる | `createCircuitBreaker` | 開く → 待つ → 1 件だけ試す → 閉じる |
| 外部 API のモックでテスト | `mockServer` | 順番に返す・遅延・接続切断・少しずつ流す。届いたリクエストを記録するので、再試行の回数やヘッダーを検証できる |
| WebSocket サーバ | `wsServer` | `attachWebSocket(httpServer, { allowedOrigins, verifyClient, maxPayload, heartbeatMs })`。認証は接続時に行う |
| Webhook の受信・署名検証 | 既存の部品（Stripe・Slack・GitHub などの署名検証、Webhook 配信） | 検索で依頼文を探す |
| OAuth・JWT・CORS・SSE・S3 の署名付き URL | 既存の部品 | 検索で依頼文を探す |

使う前に `search_snippets` で依頼文を検索し、`get_integration_bundle` → `get_snippet_files` で取得する。

## 作り方の原則

1. **再試行してよいものだけ再試行する**: 読み取り（GET）・冪等な更新（PUT・DELETE）は再試行。POST は冪等キーがあるときだけ。サーバーが冪等キーを実際に扱うかを API の仕様で確認する。
2. **待ち方に気をつける**: 指数バックオフ + ジッターで、全員が同時に再試行するのを避ける。`Retry-After` があればそれに従う。
3. **すべての呼び出しにタイムアウトを付ける**: 付けないと、相手が応答しないとき呼び出し側が永久に待つ。
4. **認証情報の送り先を限定する**: `baseUrl` と別のオリジンへは送らない（`allowAbsoluteUrls` は必要なときだけ）。ログに出すときは `redactHeaders` で伏せる。
5. **ブラウザから WebSocket を使うなら Origin を確認する**: `allowedOrigins` を必ず指定する（別サイトのページからの接続を防ぐ）。認証は接続時（`verifyClient`）に行う。
6. **上限を決める**: 応答の大きさ（`maxResponseBytes`）・メッセージの大きさ（`maxPayload`）・同時接続数・ページ数。

## できないこと・注意

- **実在の外部サービスへの接続は未検証**（ローカルの HTTP サーバーで検証）。各サービスの仕様（認証方式・制限・エラーの形）は、そのサービスの文書で確認する。
- レート制限・サーキットブレーカー・WebSocket の接続は **1 プロセス内の状態**。複数台で共有するには Redis などが別途必要。
- WebSocket の圧縮（permessage-deflate）・サーバー間の broadcast・送信の背圧は含まない。
- IMAP・SMTP の受信・SFTP / FTP・メッセージキュー（SQS・RabbitMQ など）・OpenAPI からのクライアント生成は、まだ専用の部品がない（HTTP で扱える範囲は `httpClient` で足りる）。
