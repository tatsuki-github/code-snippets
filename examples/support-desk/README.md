# support-desk(問い合わせ管理: 営業時間で進む SLA)

サポート窓口系の案件の類型をもとにした、18 本目のダミー案件。**API とテスト**まで(画面・メール連携は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 状態・返信・SLA・エスカレーション: `src/service.ts`
- 営業時間で進む時計: `src/lib/slaClock.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 11 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 担当者(agent): `POST /api/tickets`(件名・優先度・本文)→ `POST .../reply`(`awaitCustomer: true` で返信待ち、`internal: true` で社内メモ)→ お客様の返信を `POST .../customer-reply` → `POST .../resolve`(`reopen` で再開)
2. 各問い合わせの `sla` に、初回応答と解決の期限・経過した営業分・超過の有無が付く
3. マネージャー(manager): `GET /api/tickets/at-risk?withinMin=60`(期限超過・接近)、`POST .../reassign`

## 未実装・制約
- 営業時間は 1 種類(コード内の `CALENDAR`)。顧客ごとの営業時間・休業日は未対応
- 通知、メールの取り込み・送信、画面は未実装
