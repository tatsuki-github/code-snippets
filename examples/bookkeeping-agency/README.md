# bookkeeping-agency(士業向けの記帳代行: 明細の取り込み・仕訳の候補・確定と赤伝・試算表・月の締め)

テックタレントフリーランスの「士業向け記帳代行システム開発支援」(案件一覧)をもとにした、46 本目のダミー案件。**API とテスト**まで(画面・会計ソフトへの出力・消費税区分は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 顧問先・取り込み・確定・締め: `src/service.ts`
- 仕訳の候補と試算表: `src/lib/bookkeeping.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 8 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/clients` → `POST /api/clients/:id/rules` → `POST /api/clients/:id/statements`(明細)
2. `GET /api/clients/:id/entries?status=suggested` → `POST /api/entries/:id/confirm`(account・learn) / `reverse`
3. `GET /api/clients/:id/trial-balance?month=2026-11`(.csv)、`POST /api/clients/:id/close`

## 未実装・制約
- 画面・会計ソフトへの出力・消費税区分と税額の内訳(`jpTax` を組み合わせる)は未実装
- 複合仕訳・源泉徴収・預り金・現金出納帳は未対応
- 締めの解除(再オープン)は未対応
