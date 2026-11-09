# webtoon-coins(電子コミックの課金: コイン・待てば無料のチケット・話ごとの閲覧権)

GEECHS の「急成長電子コミック決裁基盤」(案件の例)をもとにした、61 本目のダミー案件。**API とテスト**まで(決済代行・ストア課金・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 作品・話・コイン・閲覧権: `src/service.ts`
- チケットの回復と閲覧権の判定: `src/lib/waitFree.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 8 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/works`・`POST /api/works/:id/episodes`(管理者)
2. `POST /api/coins/topup`(coins・paymentRef)、`GET /api/coins`
3. `GET /api/episodes/:id/access`、`GET /api/works/:id/tickets`
4. `POST /api/episodes/:id/unlock`(method: ticket / coins)

## 未実装・制約
- ストア課金・決済代行・返金・コインの有効期限・画面は未実装
- ロール: admin(作品・話)・reader(閲覧権・コイン)。読者は管理者が作成する想定
