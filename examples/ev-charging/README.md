# ev-charging(EV 充電のエネルギーマネジメント: 時間帯別料金で安い時間に充電・拠点の上限内で複数台)

GEECHS の「EV領域のエネルギーマネジメント事業プロダクトにおけるエンジニア」(案件の例)をもとにした、56 本目のダミー案件。**API とテスト**まで(充電器の制御・車両連携・画面は未作成)。
経緯・要件対応表・見積は [docs/案件概要.md](docs/案件概要.md)。

- 設定・充電器・予約・計画・請求: `src/service.ts`
- 充電計画の計算: `src/lib/chargePlan.ts`(MCP で取得したスニペット)

## 動かす

```bash
npm ci
npm test         # 7 件
npm run build && JWT_SECRET=$(openssl rand -hex 24) ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='長いパスワード' node dist/server.js
```

## 使い方(API の流れ)
1. `PUT /api/settings`(siteKw・tariff)、`POST /api/chargers`(管理者)
2. `POST /api/sessions`(chargerId・vehicle・needKwh・plugAt・readyBy)
3. `POST /api/plans/run`(管理者。from・to)→ `GET /api/sessions/:id`(スロット)→ `POST /api/sessions/:id/complete`(gridKwh で請求)

## 未実装・制約
- 充電器の制御(OCPP)・メーター値の取り込み・画面は未実装
- 料金は時間帯別の単価のみ(基本料金・燃料費調整・曜日/季節は含めない)。出力は一定として扱う
- ロール: admin(設定・充電器・計画)・operator(予約・完了)
