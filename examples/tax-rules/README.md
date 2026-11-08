# tax-rules(税制改正に追随できる税額パラメータ管理)

nice-anken の税額計算まわりの案件例(NA002771)をもとにした、16 本目のダミー案件。**API とテスト**まで(画面は未作成)。
経緯・要件対応表・見積・見つかった不足は [docs/案件概要.md](docs/案件概要.md)。

- 設定値の形と計算(請求書・継続料金・社会保険料): `src/rules.ts`
- 改正の提案 → 影響確認 → 承認 → 調整: `src/service.ts`
- 施行日つきの設定値: `src/lib/effectiveDated.ts`(MCP で取得したスニペット)

> 説明用の数値です。実際の税額は最新の制度を確認し、税理士・社労士の判断を受けてください。

## 動かす

```bash
npm ci
npm test         # 15 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. 会計担当(accountant): `POST /api/calc/invoice`(取引日と明細)/ `subscription`(期間と金額)/ `insurance`(月と標準報酬月額)。結果に使った版が付く。`GET /api/calcs/:id/verify` で再現性を確認
2. 改正があったら会計担当が `POST /api/proposals`(種類・施行日・値・根拠)→ `GET /api/proposals/:id/impact`(または `impact.csv`)で影響を確認
3. 承認者(approver、提案者本人は不可): `POST /api/proposals/:id/approve` に `impactHash` を渡す。遡及は `allowRetroactive: true` も。却下は `/reject`
4. 承認すると版が追加され、影響のあった計算に差額が追記される(`GET /api/proposals/:id/adjustments`、`GET /api/calcs/:id`)
5. 設定の参照: `GET /api/params/:kind`、`GET /api/params/:kind/at?date=2027-04-01`

## 未実装・制約
- 画面、確定済みの請求書そのものの再発行(差額は調整として記録するのみ)、経過措置の特例、源泉所得税・住民税は未実装
- 社会保険料は簡易計算(標準報酬月額の等級表・賞与・介護保険料は含まない)
