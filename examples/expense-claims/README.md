# expense-claims(経費精算: 申請・承認・仮払の精算・インボイスの仕入税額控除・仕訳・支払い)

需要の大きい案件類型(インボイス制度・電子帳簿保存法に対応する経費精算)をもとにした、70 本目のダミー案件。**API とテスト**まで(領収書の画像の保存・OCR・全銀フォーマット・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 申請・承認・仮払・支払い・仕訳・検索: `src/service.ts`
- 控除の判定: `src/lib/invoiceDeduction.ts`、書類番号: `src/lib/documentNumber.ts`、改ざん検知: `src/lib/hashChain.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 24 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `POST /api/claims`(下書き)→ `POST /api/claims/:id/lines`(明細)→ `POST /api/claims/:id/submit`
2. `POST /api/claims/:id/approve`・`/reject`(承認者・管理者)、`/revise`・`/withdraw`(本人)
3. `PUT /api/registry`(経理: 登録番号の照会結果の控え)
4. `POST /api/advances` → `POST /api/advances/:id/issue`(経理)、申請に `advanceId` で紐付け
5. `POST /api/payments`(Idempotency-Key 必須)・`GET /api/payments/:id/csv`・`GET /api/journal.csv?month=YYYY-MM`
6. `GET /api/search`(取引年月日・金額・取引先)・`GET /api/ledger/verify`

## 未実装・制約
- 領収書の画像の保存・OCR・交通系 IC の取り込み・全銀フォーマット・会計ソフトへの連携・画面は未実装(領収書はハッシュだけを受け取る)
- 登録番号の照会は国税庁の公表サイトを使わず、経理が控えを登録する方式
- 経過措置の割合・少額特例の期限は報道・解説に基づく既定値で、最新の資料・税理士の確認が必要
- ロール: employee・approver・accounting・admin
