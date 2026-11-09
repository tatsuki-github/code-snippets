# point-service(ポイントサービス: ロットごとの有効期限・先に期限が来るものから利用・失効・返品の戻し)

テックタレントフリーランスの「ポイントサービス基幹システムのリプレイス開発」(案件一覧)をもとにした、45 本目のダミー案件。**API とテスト**まで(画面・予告通知・既存残高の移行は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 会員・付与・利用・戻し・失効: `src/service.ts`
- ロットの計算: `src/lib/pointLedger.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 6 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/members` → `POST /api/members/:id/earn`(reference と amountYen)
2. `POST /api/members/:id/spend` / `POST /api/members/:id/reverse`(返品)
3. `POST /api/expire`(日次バッチ)、`GET /api/members/:id/balance`・`/expiring`・`/ledger`(.csv)

## 未実装・制約
- 画面・失効の予告通知・既存のポイント残高の移行は未実装
- 付与の取り消し(購入のキャンセルで付与したポイントを戻す)・ポイントの譲渡・提携先との交換は未対応
- 同じ会員の同時の操作は 1 つのトランザクションで直列化(複数台構成では DB の排他に頼る)
