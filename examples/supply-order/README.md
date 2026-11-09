# supply-order(需要家向けの補充発注: 発注点の提案・発注の確定と入荷予定日・入荷の取り込み)

TechReach の「需要家サプライチェーンシステム新規開発」(案件一覧の題名)をもとにした、29 本目のダミー案件。**API とテスト**まで(画面・仕入先への発注の送信・需要予測は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 商品・販売・提案・発注・入荷: `src/service.ts`
- 発注点と発注量の計算: `src/lib/reorderPlan.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 8 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/suppliers` → `POST /api/items` → `PUT /api/items/:sku/sales`(日次の販売)
2. `GET /api/proposals`(.csv) → `POST /api/purchase-orders` → `POST /api/purchase-orders/:id/place`
3. `POST /api/purchase-orders/:id/receive`、`PUT /api/items/:sku/stock`(棚卸)

## 未実装・制約
- 画面・仕入先への発注の送信(EDI)・承認の流れは未実装
- 需要の季節変動・曜日・販促・新商品の予測は未対応(直近 28 日の平均と標準偏差)
- 複数拠点・拠点間移動・返品は未対応
