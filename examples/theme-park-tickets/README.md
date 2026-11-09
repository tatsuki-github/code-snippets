# theme-park-tickets(テーマパークの入場券: 日別ランク料金・前売割引・年齢区分・定員・返金・年間パス)

GEECHS の「テーマパーク向け基幹システム刷新開発」(案件の例)をもとにした、58 本目のダミー案件。**API とテスト**まで(ゲート機器・精算・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 設定・見積り・購入・取り消し・パス・一覧: `src/service.ts`
- 料金の計算: `src/lib/dayPricing.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 9 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `PUT /api/settings`(管理者。calendar・table・advance・blackoutRanks・defaultCapacity)、`PUT /api/capacity`(日付ごとの定員)
2. `POST /api/quote`(date・births)→ `POST /api/orders` → `POST /api/orders/:id/cancel`
3. `POST /api/passes` → `POST /api/passes/:id/entry`(当日の入場)、`GET /api/dates?from=&to=`

## 未実装・制約
- ゲート機器・精算・販売チャネル連携・画面・団体割引・クーポンは未実装
- 返金の段(7 日前・3 日前)は例(規約による)
- ロール: admin(設定・定員)・clerk(販売・パス)
