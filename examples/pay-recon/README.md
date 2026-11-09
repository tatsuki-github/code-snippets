# pay-recon(決済の突合: 台帳と決済会社の精算ファイルの照合・二重請求の検知・振込の消込)

The Forward の「大手エンタメサービス決済基盤のモダナイゼーション」(案件一覧の題名)をもとにした、31 本目のダミー案件。**API とテスト**まで(画面・決済会社ごとのファイル形式・口座明細との連携は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 台帳・取り込み・突合・消込: `src/service.ts`
- 突合と組み合わせ探し: `src/lib/reconcile.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 9 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/ledger`(自社の台帳) / `POST /api/settlements/import`(精算ファイルの CSV)
2. `POST /api/reconciliations`(期間) → `GET /api/reconciliations/:id`(.csv は `/items.csv`) → `POST /api/recon-items/:id/resolve`
3. `POST /api/payouts`(入金額。複数候補なら settlementIds で選ぶ)

## 未実装・制約
- 画面・決済会社ごとの形式・全銀の口座明細との連携は未実装
- 返金を含む振込の消込・部分返金・チャージバック・分割払いは未対応
- 金額の許容額(手数料の端数)は使っていない(キーが一致して金額が違えば差異)
