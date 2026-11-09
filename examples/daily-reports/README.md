# daily-reports(全国の拠点の日報ダッシュボード: 前年同曜日との比較・週/月/会計四半期の集計・提出状況)

TechSpace の「Tableau含む全国日報ダッシュボードに関わる開発業務」(案件の例)をもとにした、48 本目のダミー案件。**API とテスト**まで(BI ツールへの接続・AWS の取り込みジョブ・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 拠点・日報・ダッシュボード・時系列: `src/service.ts`
- 期間の比較と集計: `src/lib/periodCompare.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/branches` → `PUT /api/branches/:id/reports`(date・sales・visits)
2. `GET /api/dashboard?month=2026-11&compare=yoy-weekday`(.csv)、`GET /api/series?by=week&from=...&to=...`
3. `GET /api/branches/:id/missing?from=...&to=...`

## 未実装・制約
- BI ツール(Tableau)への接続・AWS の取り込みジョブ(Step Functions)・画面は未実装
- 日報の提出の締め(過去月の変更禁止)・承認は未対応
- 指標は売上と訪問数のみ(割合の指標・目標との比較は含めない)
