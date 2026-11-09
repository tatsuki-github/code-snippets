# freight-loading(物流の積載計画と運賃: 荷物の車両への振り分け・混載禁止・距離運賃)

TechReach の「物流業界向け自社プロダクト開発支援」(案件一覧の題名)をもとにした、39 本目のダミー案件。**API とテスト**まで(画面・配送順の最適化・3 次元の積み付けは未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 出荷・計画・運賃: `src/service.ts`
- 積載計画: `src/lib/binPack.ts`、距離運賃: `src/lib/tieredPricing.ts`(どちらも MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 6 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/shipments`(荷物つき) → `POST /api/plans`(shipmentIds)
2. `GET /api/plans/:id`(.csv は `/loads.csv`) → `POST /api/plans/:id/confirm`
3. `POST /api/plans/:id/cancel`

## 未実装・制約
- 画面・配送順の最適化・時間指定・3 次元の積み付け・軸重は未実装
- 同じ届け先の複数出荷の合積み、車両の台数の上限は未対応
- 運賃の消費税・割引は含めない
