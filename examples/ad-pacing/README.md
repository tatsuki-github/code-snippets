# ad-pacing(広告配信の予算ペーシング: 日予算を超えない判断・曲線にそった消化・期間予算)

The Forward の「広告事業向けツール開発・技術選定支援」「広告事業会社の社内AI基盤構築」(案件一覧の題名)をもとにした、38 本目のダミー案件。**API とテスト**まで(画面・配信量の学習・複数サーバーの同期は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- キャンペーン・配信の判断・戻し: `src/service.ts`
- ペーシングの計算: `src/lib/budgetPacing.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/campaigns`(dailyBudget か totalBudget、hourWeights)
2. `POST /api/campaigns/:id/auction`(requestId・cost → serve か断る理由)
3. `GET /api/campaigns/:id/pacing`、`POST /api/campaigns/:id/refund`

## 未実装・制約
- 画面・時間帯の曲線の学習・複数の配信サーバー間の消化の同期は未実装
- 入札額の決定(オークション)・フリークエンシーキャップ(`frequencyCap` を組み合わせる)は含めない
- 配信サーバー向けの経路は認証つき(本番は内部ネットワークやサービス用の署名で保護し、レート制限を設計する)
