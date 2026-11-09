# einvoice-gateway(電子インボイス: 発行・規則の検査・送信状態・受信・登録番号の確認・保存)

2026年に需要が見込まれる類型(デジタルインボイス・JP PINT の送受信ゲートウェイ)をもとにした、71 本目のダミー案件。**API とテスト**まで(Peppol のアクセスポイントとの実際の送受信・署名・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 発行・送信の状態・受信・受理・検索: `src/service.ts`
- XML の作成・検査: `src/lib/jpPintInvoice.ts`、XML の読み取り: `src/lib/xmlLite.ts`、書類番号: `src/lib/documentNumber.ts`、改ざん検知: `src/lib/hashChain.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 16 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `PUT /api/company`(管理者)→ `POST /api/invoices`(営業・Idempotency-Key 必須)・`POST /api/invoices/preview`
2. `GET /api/invoices/:id/xml`、`POST /api/invoices/:id/send`・`/result`(アクセスポイント連携用 ap)
3. `POST /api/received`(ap: XML の原本を本文で)→ `POST /api/received/:id/accept`・`/reject`(経理)
4. `PUT /api/registry`(経理: 登録番号の照会結果の控え)
5. `GET /api/received?from&to&min&max&seller&status`・`GET /api/ledger/verify`

## 未実装・制約
- Peppol のアクセスポイントとの実際の送受信・請求書の署名・タイムスタンプ・訂正請求(381)・画面は未実装(送信は依頼と結果の通知の状態だけ)
- JP PINT の規則は公開されている一部のみ。本番の前に公式の検証ツール(Schematron)で確認する
- 登録番号の照会は経理が控えを登録する方式(国税庁の Web-API は使わない)
- ロール: sales・accounting・ap・admin
