# price-quote(価格査定: 外部価格フィードの取り込みと見積)

BizDev Tech の価格査定まわりの案件例をもとにした、17 本目のダミー案件。**API とテスト**まで(画面は未作成)。
経緯・要件対応表・見積・見つかった不足は [docs/案件概要.md](docs/案件概要.md)。

- 取り込み・差分・承認・見積: `src/service.ts`
- 査定ルールと説明つきの計算: `src/pricing.ts`
- 差分と異常検知: `src/lib/feedDiff.ts`、表の読み取り: `src/lib/tableImport.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 17 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 仕入れ担当(buyer): `POST /api/feeds?supplier=acme`(本文は CSV / xlsx のバイト列。`X-File-Name`)→ 差分と異常が返る(まだ反映されない)
2. 承認者(approver、取り込んだ本人は不可): `POST /api/feeds/:id/approve`。警告があれば `{ "acknowledge": true, "reason": "…" }`。却下は `/reject`
3. 管理者(admin): `POST /api/rulesets`(査定ルールの新しい版)
4. 査定担当(appraiser): `POST /api/quotes`(顧客区分・商品・数量・状態ランク・経過月)→ 行ごとの説明つきの見積。`POST /api/quotes/:id/accept`(期限内・相場が変わっていなければ確定。100 万円以上は承認者)
5. 参照: `GET /api/products`、`GET /api/products/:sku/history`、`GET /api/feeds/:id`

## 未実装・制約
- 画面、外部データの自動取得(API / スクレイピング)、通貨・税の扱い(税抜の円のみ)、在庫連携は未実装
- 異常検知のしきい値(急変 30%・外れ値・削除 20%)は `feedDiff` の既定値のまま。商材に合わせて調整してください
